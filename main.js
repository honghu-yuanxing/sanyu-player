const { app, BrowserWindow, ipcMain, dialog, shell, screen, Menu } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const MpvController = require('./mpv-controller');

// 视频由 mpv 原生窗口渲染，Electron 层不需要 GPU；
// 关闭硬件加速并使用 no-sandbox，避免部分无 GPU 环境下
// GPU 进程崩溃（FATAL: GPU process isn't usable. Goodbye）
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

const VIDEO_EXT = ['mp4', 'mkv', 'avi', 'mov', 'flv', 'wmv', 'webm', 'm4v', 'ts', 'm2ts', 'rmvb', 'rm', 'mpg', 'mpeg', '3gp', 'vob', 'dat', 'asf'];

// 简易文件日志：打包后没有控制台，出问题时可直接看 %TEMP%\sanyu-debug.log
const LOGF = path.join(require('os').tmpdir(), 'sanyu-debug.log');
function dbg(...a) {
  try {
    // 限制日志大小（约 512KB），超过后归档为 .old 重新开始，避免无限增长
    const st = fs.statSync(LOGF, { throwIfNoEntry: false });
    if (st && st.size > 512 * 1024) fs.renameSync(LOGF, LOGF + '.old');
  } catch {}
  try { fs.appendFileSync(LOGF, `${new Date().toISOString()} ${a.map(x => (x && x.stack) || String(x)).join(' ')}\n`); } catch {}
}

let win = null;
let pendingFile = null;
let mpv = null;
let containerHelper = null;   // 常驻 win-helper 进程，持有视频容器子窗口
let quitting = false;         // 正在退出程序（此时不要自动恢复）
let lastFile = null;          // 最近加载的文件，mpv/helper 异常退出后用于自动恢复
let restartTimer = null;
let restartTimes = 0;
let restartWindowStart = 0;
let tearingDown = false;      // 正在主动销毁旧的 mpv/helper（此时触发 exit 不算崩溃）
let justRecovered = false;    // 本次启动是自动恢复，就绪后通知界面重设音量/倍速
const KEY_MAP = { SPACE: ' ', LEFT: 'ArrowLeft', UP: 'ArrowUp', RIGHT: 'ArrowRight', DOWN: 'ArrowDown', PRIOR: 'PageUp', NEXT: 'PageDown', ESC: 'Escape' };

// 主动停掉当前 mpv 与 helper（不触发自动恢复）
function teardownPlayers() {
  tearingDown = true;
  const m = mpv; mpv = null;
  if (m) { try { m.destroy(); } catch {} }
  const h = containerHelper; containerHelper = null;
  if (h) { try { h.stdin.write('quit\n'); } catch {} try { h.kill(); } catch {} }
  setTimeout(() => { tearingDown = false; }, 400);
}

// mpv 或 helper 意外退出后自动重建（1 分钟内最多 5 次，避免死循环）
function scheduleRestart(reason) {
  if (quitting || tearingDown || restartTimer) return;
  const now = Date.now();
  if (now - restartWindowStart > 60000) { restartWindowStart = now; restartTimes = 0; }
  if (++restartTimes > 5) { dbg('auto-restart: 次数超限，放弃', reason); return; }
  dbg('auto-restart: 计划重启', reason, '第', restartTimes, '次');
  restartTimer = setTimeout(() => {
    restartTimer = null;
    if (quitting || !win || win.isDestroyed()) return;
    teardownPlayers();
    if (lastFile) pendingFile = lastFile;
    justRecovered = true;
    startMpv();
  }, 1200);
}

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1280, width - 120),
    height: Math.min(800, height - 120),
    minWidth: 760,
    minHeight: 520,
    frame: false,
    backgroundColor: '#0e1015',
    icon: path.join(__dirname, 'app-icon-v4.ico'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.webContents.on('console-message', (_e, level, message) => {
    console.log('[RENDERER]', message);
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  win.once('ready-to-show', () => {
    dbg('window ready-to-show');
    win.show();
    startMpv();
  });

  win.on('resize', () => { if (mpv && mpv.ready) setTimeout(syncGeometry, 60); });
  win.on('maximize', () => { win.webContents.send('window-state', 'maximized'); setTimeout(syncGeometry, 120); });
  win.on('unmaximize', () => { win.webContents.send('window-state', 'normal'); setTimeout(syncGeometry, 120); });
  win.on('enter-full-screen', () => { win.webContents.send('window-state', 'fullscreen'); setTimeout(syncGeometry, 200); });
  win.on('leave-full-screen', () => { win.webContents.send('window-state', 'normal'); setTimeout(syncGeometry, 200); });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// 标题栏40 + 控制栏84（CSS像素）；播放列表显示时占260宽
const TITLE_H = 40, CTRL_H = 84, PLAYLIST_W = 260;
let lastPlaylistVisible = false;

// 计算视频区几何，通过常驻 helper 的 stdin 让容器窗口 MoveWindow
// mpv 用 --wid 嵌入该容器，无论如何重置都只能填满容器（视频区）
function setContainerVisible(v) {
  if (!containerHelper) return;
  try { containerHelper.stdin.write((v ? 'show' : 'hide') + '\n'); } catch {}
}

function syncGeometry(playlistVisible) {
  if (!win || !containerHelper) return;
  if (typeof playlistVisible === 'boolean') lastPlaylistVisible = playlistVisible;
  const [cw, ch] = win.getContentSize();
  const dpr = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
  // 全屏：标题栏隐藏(y=0)，控制栏是浮层——隐藏时铺满整屏，显示时让出底部 84px
  const fs = win.isFullScreen();
  const topH = fs ? 0 : TITLE_H;
  const bottomH = fs ? (ctrlBarVisible ? CTRL_H : 0) : CTRL_H;
  const w = Math.max(64, Math.round((cw - (lastPlaylistVisible ? PLAYLIST_W : 0)) * dpr));
  const h = Math.max(64, Math.round((ch - topH - bottomH) * dpr));
  const x = 0, y = Math.round(topH * dpr);
  try { containerHelper.stdin.write(`${x} ${y} ${w} ${h}\n`); } catch {}
}

function startMpv() {
  if (mpv) return;
  dbg('startMpv: enter, dirname=', __dirname);
  const hbuf = win.getNativeWindowHandle();
  const parentHwnd = process.platform === 'win32'
    ? (hbuf.length >= 8 ? hbuf.readBigUInt64LE(0).toString() : String(hbuf.readUInt32LE(0)))
    : String(hbuf);

  const [cw, ch] = win.getContentSize();
  const dpr = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
  const gx = 0, gy = Math.round(TITLE_H * dpr);
  const gw = Math.max(64, Math.round(cw * dpr));
  const gh = Math.max(64, Math.round((ch - TITLE_H - CTRL_H) * dpr));

  // 1) 先创建容器窗口，拿到它的 HWND
  // 打包后优先用 win-helper.exe（对方电脑不需要装 Python）；开发时回退到 .py
  const helperExe = path.join(__dirname, 'win-helper.exe');
  const helperPy = path.join(__dirname, 'win-helper.py');
  const useExe = fs.existsSync(helperExe);
  const helperCmd = useExe ? helperExe : 'python';
  const helperArgs = useExe ? [] : [helperPy];
  dbg('startMpv: useExe=', useExe, 'cmd=', helperCmd, 'existsPy=', fs.existsSync(helperPy));
  const helper = spawn(helperCmd, helperArgs.concat(['serve', parentHwnd,
    String(gx), String(gy), String(gw), String(gh)]), { windowsHide: true });
  containerHelper = helper;
  dbg('startMpv: spawned pid=', helper.pid);
  helper.on('error', (e) => dbg('helper spawn error:', e));
  helper.stdout.on('close', () => dbg('helper stdout closed, exitCode=', helper.exitCode));
  helper.stderr.on('data', d => console.log('[HELPER]', d.toString().trim()));
  helper.on('exit', (code) => {
    dbg('helper exit code=', code);
    if (containerHelper === helper) containerHelper = null;
    if (!quitting && !tearingDown) scheduleRestart('helper exit ' + code);
  });

  let started = false;
  let outBuf = '';
  helper.stdout.on('data', (d) => {
    outBuf += d.toString();
    let idx;
    while ((idx = outBuf.indexOf('\n')) >= 0) {
      const line = outBuf.slice(0, idx).trim();
      outBuf = outBuf.slice(idx + 1);
      if (!started) {
        const m = line.match(/HWND=(\d+)/);
        if (m) { started = true; onContainerReady(parseInt(m[1], 10)); }
      } else if (line === 'CLICK') {
        // 点击视频画面 = 播放/暂停（mpv 原生窗口不转发鼠标，只能在容器层捕获）
        if (mpv && mpv.ready) mpv.command(['cycle', 'pause']);
        // 点完把键盘焦点还给界面，保证快捷键始终可用
        try { if (win && !win.isDestroyed()) win.webContents.focus(); } catch {}
      } else if (line.startsWith('KEY ')) {
        // 容器若拿到了键盘焦点，把按键转发给界面走同一套快捷键
        const tok = line.slice(4).trim();
        const key = KEY_MAP[tok] || (/^[A-Z]$/.test(tok) ? tok.toLowerCase() : null);
        if (key && win && !win.isDestroyed()) win.webContents.send('helper-key', key);
      }
    }
  });

  function onContainerReady(containerHwnd) {
    console.log('[HELPER] container hwnd', containerHwnd);

    // 2) mpv 嵌入容器（不是整个 Electron 窗口）
    mpv = new MpvController();
    mpv.onEvent = (msg) => {
      if (!win || win.isDestroyed()) return;
      if (msg.event === 'file-loaded') {
        setTimeout(() => { if (win && !win.isDestroyed()) syncGeometry(); }, 250);
      }
      try { win.webContents.send('mpv-event', msg); } catch {}
    };
    mpv.onExit = (code) => {
      dbg('mpv exit code=', code);
      if (!quitting && !tearingDown) scheduleRestart('mpv exit ' + code);
    };
    mpv.start(containerHwnd);

    // 3) 连接后加载启动文件并订阅属性
    const init = async () => {
      if (!mpv.ready) return setTimeout(init, 300);
      if (pendingFile) {
        console.log('[MPV] auto-load startup file:', pendingFile);
        const f = pendingFile;
        pendingFile = null;
        lastFile = f;
        await mpv.command(['loadfile', f, 'replace']);
        setContainerVisible(true);
        if (win) win.webContents.send('file-loaded', f);
      }
      ['time-pos', 'duration', 'pause', 'volume', 'speed'].forEach((p, idx) => {
        mpv.command(['observe_property', 100 + idx, p]);
      });
      if (justRecovered) {
        justRecovered = false;
        try { if (win) win.webContents.send('mpv-restarted'); } catch {}
      }
    };
    init();
    setTimeout(syncGeometry, 500);
  }
}

function quitHelper() {
  if (containerHelper) {
    try { containerHelper.stdin.write('quit\n'); } catch {}
    try { containerHelper.kill(); } catch {}
    containerHelper = null;
  }
}
app.on('window-all-closed', () => {
  quitting = true;
  if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
  if (mpv) mpv.destroy();
  quitHelper();
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => {
  quitting = true;
  if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
  if (mpv) mpv.destroy();
  quitHelper();
});

// 单实例：必须在 ready 之前申请锁，第二个实例直接退出并把文件交给已有窗口
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.exit(0);
} else {
  app.on('second-instance', (_event, argv) => {
    const file = argv.slice(1).find((a) => VIDEO_EXT.includes(path.extname(a).slice(1).toLowerCase()));
    if (file) {
      if (win) win.webContents.send('open-file', file);
      else pendingFile = file;
    }
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.sanyu.video');
    // 启动时预先建好截图文件夹，客户打开「图片」就能看到
    try { fs.mkdirSync(shotDir(), { recursive: true }); } catch {}
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}
const startFile = process.argv.slice(1).find((a) => VIDEO_EXT.includes(path.extname(a).slice(1).toLowerCase()));
if (startFile) pendingFile = startFile;

/* ---------- 界面语言（主进程侧：对话框标题/过滤器） ---------- */
// 默认跟随系统语言；渲染层可经 IPC 覆盖（手动切换）
const I18N_MAIN = {
  zhHans: {
    openTitle: '打开视频', videoFiles: '视频文件', allFiles: '所有文件',
    saveTitle: '保存截图', pngFiles: 'PNG 图片', screenshot: '截图.png'
  },
  zhHant: {
    openTitle: '開啟影片', videoFiles: '影片檔案', allFiles: '所有檔案',
    saveTitle: '儲存截圖', pngFiles: 'PNG 圖片', screenshot: '截圖.png'
  },
  en: {
    openTitle: 'Open Video', videoFiles: 'Video Files', allFiles: 'All Files',
    saveTitle: 'Save Screenshot', pngFiles: 'PNG Image', screenshot: 'screenshot.png'
  },
  ja: {
    openTitle: '動画を開く', videoFiles: '動画ファイル', allFiles: 'すべてのファイル',
    saveTitle: 'スクリーンショットを保存', pngFiles: 'PNG 画像', screenshot: 'screenshot.png'
  },
  ko: {
    openTitle: '동영상 열기', videoFiles: '동영상 파일', allFiles: '모든 파일',
    saveTitle: '스크린샷 저장', pngFiles: 'PNG 이미지', screenshot: 'screenshot.png'
  },
  es: {
    openTitle: 'Abrir video', videoFiles: 'Archivos de video', allFiles: 'Todos los archivos',
    saveTitle: 'Guardar captura', pngFiles: 'Imagen PNG', screenshot: 'captura.png'
  },
  fr: {
    openTitle: 'Ouvrir une vidéo', videoFiles: 'Fichiers vidéo', allFiles: 'Tous les fichiers',
    saveTitle: 'Enregistrer la capture', pngFiles: 'Image PNG', screenshot: 'capture.png'
  },
  de: {
    openTitle: 'Video öffnen', videoFiles: 'Videodateien', allFiles: 'Alle Dateien',
    saveTitle: 'Screenshot speichern', pngFiles: 'PNG-Bild', screenshot: 'screenshot.png'
  },
  pt: {
    openTitle: 'Abrir vídeo', videoFiles: 'Arquivos de vídeo', allFiles: 'Todos os arquivos',
    saveTitle: 'Salvar captura', pngFiles: 'Imagem PNG', screenshot: 'captura.png'
  },
  ru: {
    openTitle: 'Открыть видео', videoFiles: 'Видеофайлы', allFiles: 'Все файлы',
    saveTitle: 'Сохранить снимок', pngFiles: 'Изображение PNG', screenshot: 'screenshot.png'
  },
  it: {
    openTitle: 'Apri video', videoFiles: 'File video', allFiles: 'Tutti i file',
    saveTitle: 'Salva screenshot', pngFiles: 'Immagine PNG', screenshot: 'screenshot.png'
  },
  tr: {
    openTitle: 'Video Aç', videoFiles: 'Video Dosyaları', allFiles: 'Tüm Dosyalar',
    saveTitle: 'Ekran Görüntüsünü Kaydet', pngFiles: 'PNG Görüntüsü', screenshot: 'ekran-goruntusu.png'
  },
  vi: {
    openTitle: 'Mở video', videoFiles: 'Tệp video', allFiles: 'Tất cả tệp',
    saveTitle: 'Lưu ảnh chụp', pngFiles: 'Ảnh PNG', screenshot: 'anh-chup.png'
  },
  th: {
    openTitle: 'เปิดวิดีโอ', videoFiles: 'ไฟล์วิดีโอ', allFiles: 'ทุกไฟล์',
    saveTitle: 'บันทึกภาพหน้าจอ', pngFiles: 'ภาพ PNG', screenshot: 'screenshot.png'
  },
  ar: {
    openTitle: 'فتح فيديو', videoFiles: 'ملفات الفيديو', allFiles: 'كل الملفات',
    saveTitle: 'حفظ اللقطة', pngFiles: 'صورة PNG', screenshot: 'screenshot.png'
  }
};
const LANG_LIST = ['zhHans', 'zhHant', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'pt', 'ru', 'it', 'tr', 'vi', 'th', 'ar'];
function detectLang(locale) {
  const l = String(locale || 'en').toLowerCase();
  if (l.startsWith('zh')) {
    return /(tw|hk|mo|hant)/.test(l) ? 'zhHant' : 'zhHans';
  }
  for (const code of LANG_LIST) { if (l.startsWith(code)) return code; }
  return 'en';
}
let mainLang = detectLang(app.getLocale());
const t = (k) => (I18N_MAIN[mainLang] || I18N_MAIN.en)[k];

// 截图目录名按界面语言本地化；已有旧中文目录时继续沿用，避免老用户找不到旧截图
const LEGACY_SHOT_DIR = '三羽播放器截图';
const SHOT_DIR_NAMES = {
  zhHans: '三羽播放器截图',
  zhHant: '三羽播放器截圖',
  en: 'Sanyu Player Screenshots',
  ja: 'SANYU PLAYER スクリーンショット',
  ko: 'SANYU PLAYER 스크린샷',
  es: 'Capturas de Sanyu Player',
  fr: 'Captures Sanyu Player',
  de: 'Sanyu Player Bildschirmfotos',
  pt: 'Capturas do Sanyu Player',
  ru: 'Снимки Sanyu Player',
  it: 'Schermate Sanyu Player',
  tr: 'Sanyu Player Ekran Görüntüleri',
  vi: 'Ảnh chụp Sanyu Player',
  th: 'ภาพหน้าจอ Sanyu Player',
  ar: 'لقطات Sanyu Player'
};
function resolveShotDir(picturesRoot, lang, exists) {
  const legacy = path.join(picturesRoot, LEGACY_SHOT_DIR);
  const localized = path.join(picturesRoot, SHOT_DIR_NAMES[lang] || SHOT_DIR_NAMES.en);
  if (localized !== legacy && exists(legacy) && !exists(localized)) return legacy;
  return localized;
}
function shotDir() {
  return resolveShotDir(app.getPath('pictures'), mainLang, p => fs.existsSync(p));
}

// 语言下拉菜单用系统原生菜单：原生菜单绘制在 mpv 原生视频窗口之上，
// 不需要隐藏/挪动视频容器，播放中的画面不会黑屏或中断。
// 顺序/显示名由渲染层排好后传入（系统语言优先、其余按使用频率）。
/* ---------- IPC ---------- */
ipcMain.handle('show-lang-menu', (_e, order, labels, current, x, y) => {
  if (!win || win.isDestroyed()) return;
  const list = Array.isArray(order) && order.length ? order : LANG_LIST;
  const menu = Menu.buildFromTemplate(list.map(code => ({
    label: ((labels && labels[code]) || code) + (code === current ? '  ✓' : ''),
    click: () => { if (win && !win.isDestroyed()) win.webContents.send('lang-chosen', code); }
  })));
  menu.popup({ window: win, x: Math.round(x) || undefined, y: Math.round(y) || undefined });
});
ipcMain.handle('app-version', () => app.getVersion());
ipcMain.handle('app-locale', () => mainLang);
ipcMain.on('set-language', (_e, lang) => { if (LANG_LIST.includes(lang)) mainLang = lang; });

ipcMain.handle('open-file-dialog', async () => {
  const res = await dialog.showOpenDialog(win, {
    title: t('openTitle'),
    filters: [{ name: t('videoFiles'), extensions: VIDEO_EXT }, { name: t('allFiles'), extensions: ['*'] }],
    properties: ['openFile', 'multiSelections']
  });
  return res.canceled ? [] : res.filePaths;
});

ipcMain.handle('save-image', async (_e, dataUrl, defaultName) => {
  const res = await dialog.showSaveDialog(win, {
    title: t('saveTitle'),
    defaultPath: defaultName || t('screenshot'),
    filters: [{ name: t('pngFiles'), extensions: ['png'] }]
  });
  if (res.canceled) return false;
  fs.writeFileSync(res.filePath, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return true;
});

// 截图统一保存到「图片\三羽播放器截图」，不弹保存对话框，文件名：视频名_日期-时间.png
ipcMain.handle('save-mpv-screenshot', async (_e, baseName) => {
  if (!mpv || !mpv.ready) return { ok: false, error: 'player not ready' };
  try {
    const dir = shotDir();
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    const clean = String(baseName || 'screenshot').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '_').trim() || 'screenshot';
    let file = path.join(dir, `${clean}_${stamp}.png`);
    for (let i = 1; fs.existsSync(file); i++) file = path.join(dir, `${clean}_${stamp}_${i}.png`);
    const r = await mpv.command(['screenshot-to-file', file, 'video']);
    if (!r || r.error !== 'success') throw new Error((r && r.error) || 'mpv 未响应');
    if (!fs.existsSync(file)) throw new Error('file not created');
    return { ok: true, path: file };
  } catch (e) {
    dbg('screenshot failed', e);
    return { ok: false, error: String((e && e.message) || e) };
  }
});

// 打开当前视频所在文件夹，并选中该文件
ipcMain.on('open-folder', (_e, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return;
  shell.showItemInFolder(filePath);
});

// 渲染层通知播放列表显隐，用于重算视频区几何
ipcMain.on('playlist-visibility', (_e, visible) => syncGeometry(!!visible));

// 渲染层通知是否有视频：有则显示容器，无则隐藏以露出空状态提示
ipcMain.on('video-visibility', (_e, visible) => { dbg('ipc video-visibility', visible); setContainerVisible(!!visible); });

// 全屏时控制栏显隐：控制栏浮在 mpv 原生子窗口之上不可能，所以控制栏出现时
// 让容器让出底部高度，隐藏时容器铺满整屏（真沉浸）
let ctrlBarVisible = false;
ipcMain.on('controls-visibility', (_e, visible) => {
  ctrlBarVisible = !!visible;
  dbg('ipc controls-visibility', ctrlBarVisible);
  syncGeometry();
});

// 通用 mpv 命令转发
ipcMain.handle('mpv-command', async (_e, cmd) => {
  if (!mpv || !mpv.ready) return { error: 'mpv not ready' };
  return await mpv.command(cmd);
});

// 批量加载：第一个 replace，后续 append
ipcMain.handle('mpv-load', async (_e, files) => {
  if (!mpv || !mpv.ready) return { error: 'mpv not ready' };
  if (files && files[0]) lastFile = files[0];
  for (let i = 0; i < files.length; i++) {
    await mpv.command(['loadfile', files[i], i === 0 ? 'replace' : 'append']);
  }
  // 加载后重新订阅关键属性，触发初始 property-change 事件
  ['time-pos', 'duration', 'pause', 'volume', 'speed'].forEach((p, idx) => {
    mpv.command(['observe_property', 200 + idx, p]);
  });
  return { ok: true };
});

ipcMain.handle('mpv-state', async () => {
  if (!mpv || !mpv.ready) return null;
  const out = {};
  for (const p of ['time-pos', 'duration', 'pause', 'volume', 'speed', 'path']) {
    const r = await mpv.get(p);
    out[p] = r && r.data;
  }
  return out;
});

ipcMain.on('window-action', (_e, action) => {
  if (!win) return;
  if (action === 'minimize') win.minimize();
  else if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (action === 'fullscreen') win.setFullScreen(!win.isFullScreen());
  else if (action === 'close') win.close();
});
ipcMain.on('open-external', (_e, url) => shell.openExternal(url));
