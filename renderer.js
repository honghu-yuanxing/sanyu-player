const api2 = window.bridge;
const $ = (id) => document.getElementById(id);

const stage = $('stage');
const seek = $('seek');
const volume = $('volume');

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const EXTS = /\.(mp4|mkv|avi|mov|flv|wmv|webm|m4v|ts|m2ts|rmvb|rm|mpg|mpeg|3gp|vob|dat|asf)$/i;

let playlist = [];
let current = -1;
let seeking = false;
let toastTimer = null;

// mpv 状态镜像
const state = {
  time: 0, duration: 0, pause: true, volume: 0.5, speed: 1, muted: false, path: ''
};

const settings = loadJSON('hhv:settings', { volume: 0.5, speed: 1 });
// 续播位置：每个视频一条，最多保留最近 100 条，超出时清掉最旧的
const POS_PREFIX = 'hhv:pos:';
const POS_MAX = 100;
function savePos(path, t) {
  if (!path) return;
  try {
    localStorage.setItem(POS_PREFIX + path, String(t));
    let order = JSON.parse(localStorage.getItem('hhv:posOrder') || '[]');
    if (!Array.isArray(order)) order = [];
    order = order.filter(p => p !== path);
    order.push(path);
    while (order.length > POS_MAX) {
      const old = order.shift();
      if (old && old !== path) localStorage.removeItem(POS_PREFIX + old);
    }
    localStorage.setItem('hhv:posOrder', JSON.stringify(order));
  } catch {}
}
function prunePositions() {
  try {
    let order = JSON.parse(localStorage.getItem('hhv:posOrder') || '[]');
    if (!Array.isArray(order)) order = [];
    const all = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(POS_PREFIX)) all.push(k.slice(POS_PREFIX.length));
    }
    order = order.filter(p => all.includes(p));
    for (const p of all) if (!order.includes(p)) order.push(p);
    while (order.length > POS_MAX) {
      const old = order.shift();
      localStorage.removeItem(POS_PREFIX + old);
    }
    localStorage.setItem('hhv:posOrder', JSON.stringify(order));
  } catch {}
}
prunePositions();

/* ---------- 界面语言（跟随系统，可手动切换） ---------- */
const I18N = {
  zhHans: {
    no_video: '未打开视频', open_video: '选择视频', empty_hint: '拖入视频文件，或点击打开',
    drop_open: '松开以打开视频', playlist: '播放列表', clear: '清空', total: '共', files: '个文件',
    remove: '移除',
    minimize: '最小化', maximize: '最大化', close: '关闭',
    prev: '上一个 (PageUp)', playpause: '播放/暂停 (空格)', next: '下一个 (PageDown)',
    stop: '停止 (S)', mute: '静音 (M)', speed: '倍速', shot: '截图 (C)',
    folder: '打开所在文件夹 (D)', list: '播放列表 (L)', full: '全屏 (F)',
    no_format: '未找到支持的视频格式', added: (n) => `已添加 ${n} 个文件`,
    resumed: '已恢复到上次播放位置', need_video: '请先打开视频', shot_saved: '截图已保存',
    shot_fail: '截图失败：', folder_opened: '已打开所在文件夹',
    app: '三羽播放器'
  },
  zhHant: {
    no_video: '未開啟影片', open_video: '選擇影片', empty_hint: '拖入影片檔案，或點擊開啟',
    drop_open: '放開以開啟影片', playlist: '播放清單', clear: '清空', total: '共', files: '個檔案',
    remove: '移除',
    minimize: '最小化', maximize: '最大化', close: '關閉',
    prev: '上一個 (PageUp)', playpause: '播放/暫停 (空格)', next: '下一個 (PageDown)',
    stop: '停止 (S)', mute: '靜音 (M)', speed: '倍速', shot: '截圖 (C)',
    folder: '開啟所在資料夾 (D)', list: '播放清單 (L)', full: '全螢幕 (F)',
    no_format: '未找到支援的影片格式', added: (n) => `已新增 ${n} 個檔案`,
    resumed: '已恢復到上次播放位置', need_video: '請先開啟影片', shot_saved: '截圖已儲存',
    shot_fail: '截圖失敗：', folder_opened: '已開啟所在資料夾',
    app: '三羽播放器'
  },
  en: {
    no_video: 'No video opened', open_video: 'Open Video', empty_hint: 'Drop a video here, or click to open',
    drop_open: 'Drop to open video', playlist: 'Playlist', clear: 'Clear', total: '', files: 'file(s)',
    remove: 'Remove',
    minimize: 'Minimize', maximize: 'Maximize', close: 'Close',
    prev: 'Previous (PageUp)', playpause: 'Play/Pause (Space)', next: 'Next (PageDown)',
    stop: 'Stop (S)', mute: 'Mute (M)', speed: 'Speed', shot: 'Screenshot (C)',
    folder: 'Open Folder (D)', list: 'Playlist (L)', full: 'Fullscreen (F)',
    no_format: 'No supported video format found', added: (n) => `${n} file(s) added`,
    resumed: 'Resumed to last position', need_video: 'Open a video first', shot_saved: 'Screenshot saved',
    shot_fail: 'Screenshot failed: ', folder_opened: 'Folder opened',
    app: 'SANYU PLAYER'
  },
  ja: {
    no_video: '動画未読み込み', open_video: '動画を開く', empty_hint: '動画ファイルをドラッグ、またはクリックして開く',
    drop_open: 'ドロップして開く', playlist: '再生リスト', clear: 'クリア', total: '', files: '件',
    remove: '削除',
    minimize: '最小化', maximize: '最大化', close: '閉じる',
    prev: '前へ (PageUp)', playpause: '再生/一時停止 (Space)', next: '次へ (PageDown)',
    stop: '停止 (S)', mute: 'ミュート (M)', speed: '速度', shot: 'スクリーンショット (C)',
    folder: 'フォルダを開く (D)', list: '再生リスト (L)', full: '全画面 (F)',
    no_format: '対応する動画形式が見つかりません', added: (n) => `${n} 件のファイルを追加しました`,
    resumed: '前回の再生位置から再開しました', need_video: '先に動画を開いてください', shot_saved: 'スクリーンショットを保存しました',
    shot_fail: 'スクリーンショット失敗: ', folder_opened: 'フォルダを開きました',
    app: 'SANYU PLAYER'
  },
  ko: {
    no_video: '동영상 없음', open_video: '동영상 열기', empty_hint: '동영상 파일을 끌어다 놓거나 클릭하여 열기',
    drop_open: '놓아서 열기', playlist: '재생 목록', clear: '지우기', total: '', files: '개',
    remove: '삭제',
    minimize: '최소화', maximize: '최대화', close: '닫기',
    prev: '이전 (PageUp)', playpause: '재생/일시정지 (Space)', next: '다음 (PageDown)',
    stop: '정지 (S)', mute: '음소거 (M)', speed: '속도', shot: '스크린샷 (C)',
    folder: '폴더 열기 (D)', list: '재생 목록 (L)', full: '전체 화면 (F)',
    no_format: '지원되는 동영상 형식을 찾을 수 없습니다', added: (n) => `${n}개 파일 추가됨`,
    resumed: '마지막 재생 위치에서 이어서 재생합니다', need_video: '먼저 동영상을 열어 주세요', shot_saved: '스크린샷 저장됨',
    shot_fail: '스크린샷 실패: ', folder_opened: '폴더를 열었습니다',
    app: 'SANYU PLAYER'
  },
  es: {
    no_video: 'Sin video', open_video: 'Abrir video', empty_hint: 'Arrastra un video aquí o haz clic para abrir',
    drop_open: 'Suelta para abrir el video', playlist: 'Lista de reproducción', clear: 'Vaciar', total: '', files: 'archivo(s)',
    remove: 'Quitar',
    minimize: 'Minimizar', maximize: 'Maximizar', close: 'Cerrar',
    prev: 'Anterior (PageUp)', playpause: 'Reproducir/Pausa (Espacio)', next: 'Siguiente (PageDown)',
    stop: 'Detener (S)', mute: 'Silenciar (M)', speed: 'Velocidad', shot: 'Captura (C)',
    folder: 'Abrir carpeta (D)', list: 'Lista (L)', full: 'Pantalla completa (F)',
    no_format: 'No se encontró un formato de video compatible', added: (n) => `${n} archivo(s) añadidos`,
    resumed: 'Continuando desde la última posición', need_video: 'Abre un video primero', shot_saved: 'Captura guardada',
    shot_fail: 'Error al capturar: ', folder_opened: 'Carpeta abierta',
    app: 'SANYU PLAYER'
  },
  fr: {
    no_video: 'Aucune vidéo', open_video: 'Ouvrir une vidéo', empty_hint: 'Glissez une vidéo ici, ou cliquez pour ouvrir',
    drop_open: 'Déposez pour ouvrir', playlist: 'Liste de lecture', clear: 'Vider', total: '', files: 'fichier(s)',
    remove: 'Retirer',
    minimize: 'Réduire', maximize: 'Agrandir', close: 'Fermer',
    prev: 'Précédent (PageUp)', playpause: 'Lecture/Pause (Espace)', next: 'Suivant (PageDown)',
    stop: 'Arrêter (S)', mute: 'Muet (M)', speed: 'Vitesse', shot: 'Capture (C)',
    folder: 'Ouvrir le dossier (D)', list: 'Liste (L)', full: 'Plein écran (F)',
    no_format: 'Aucun format vidéo pris en charge', added: (n) => `${n} fichier(s) ajouté(s)`,
    resumed: 'Reprise à la dernière position', need_video: "Ouvrez d'abord une vidéo", shot_saved: 'Capture enregistrée',
    shot_fail: 'Échec de la capture : ', folder_opened: 'Dossier ouvert',
    app: 'SANYU PLAYER'
  },
  de: {
    no_video: 'Kein Video geöffnet', open_video: 'Video öffnen', empty_hint: 'Video hierher ziehen oder klicken zum Öffnen',
    drop_open: 'Fallenlassen zum Öffnen', playlist: 'Wiedergabeliste', clear: 'Leeren', total: '', files: 'Datei(en)',
    remove: 'Entfernen',
    minimize: 'Minimieren', maximize: 'Maximieren', close: 'Schließen',
    prev: 'Zurück (PageUp)', playpause: 'Wiedergabe/Pause (Leertaste)', next: 'Weiter (PageDown)',
    stop: 'Stopp (S)', mute: 'Stumm (M)', speed: 'Tempo', shot: 'Screenshot (C)',
    folder: 'Ordner öffnen (D)', list: 'Liste (L)', full: 'Vollbild (F)',
    no_format: 'Kein unterstütztes Videoformat gefunden', added: (n) => `${n} Datei(en) hinzugefügt`,
    resumed: 'An letzter Position fortgesetzt', need_video: 'Zuerst ein Video öffnen', shot_saved: 'Screenshot gespeichert',
    shot_fail: 'Screenshot fehlgeschlagen: ', folder_opened: 'Ordner geöffnet',
    app: 'SANYU PLAYER'
  },
  pt: {
    no_video: 'Nenhum vídeo aberto', open_video: 'Abrir vídeo', empty_hint: 'Arraste um vídeo aqui, ou clique para abrir',
    drop_open: 'Solte para abrir o vídeo', playlist: 'Lista de reprodução', clear: 'Limpar', total: '', files: 'arquivo(s)',
    remove: 'Remover',
    minimize: 'Minimizar', maximize: 'Maximizar', close: 'Fechar',
    prev: 'Anterior (PageUp)', playpause: 'Reproduzir/Pausar (Espaço)', next: 'Próximo (PageDown)',
    stop: 'Parar (S)', mute: 'Mudo (M)', speed: 'Velocidade', shot: 'Captura de tela (C)',
    folder: 'Abrir pasta (D)', list: 'Lista (L)', full: 'Tela cheia (F)',
    no_format: 'Nenhum formato de vídeo compatível encontrado', added: (n) => `${n} arquivo(s) adicionados`,
    resumed: 'Retomado da última posição', need_video: 'Abra um vídeo primeiro', shot_saved: 'Captura salva',
    shot_fail: 'Falha na captura: ', folder_opened: 'Pasta aberta',
    app: 'SANYU PLAYER'
  },
  ru: {
    no_video: 'Видео не открыто', open_video: 'Открыть видео', empty_hint: 'Перетащите видео сюда или нажмите, чтобы открыть',
    drop_open: 'Отпустите, чтобы открыть', playlist: 'Список воспроизведения', clear: 'Очистить', total: '', files: 'файл(ов)',
    remove: 'Удалить',
    minimize: 'Свернуть', maximize: 'Развернуть', close: 'Закрыть',
    prev: 'Предыдущее (PageUp)', playpause: 'Воспроизведение/Пауза (Пробел)', next: 'Следующее (PageDown)',
    stop: 'Стоп (S)', mute: 'Без звука (M)', speed: 'Скорость', shot: 'Снимок экрана (C)',
    folder: 'Открыть папку (D)', list: 'Список (L)', full: 'Во весь экран (F)',
    no_format: 'Поддерживаемый формат видео не найден', added: (n) => `Добавлено файлов: ${n}`,
    resumed: 'Продолжение с последней позиции', need_video: 'Сначала откройте видео', shot_saved: 'Снимок сохранён',
    shot_fail: 'Ошибка снимка: ', folder_opened: 'Папка открыта',
    app: 'SANYU PLAYER'
  },
  it: {
    no_video: 'Nessun video aperto', open_video: 'Apri video', empty_hint: 'Trascina un video qui, oppure clicca per aprire',
    drop_open: 'Rilascia per aprire il video', playlist: 'Playlist', clear: 'Svuota', total: '', files: 'file',
    remove: 'Rimuovi',
    minimize: 'Riduci', maximize: 'Ingrandisci', close: 'Chiudi',
    prev: 'Precedente (PageUp)', playpause: 'Riproduci/Pausa (Spazio)', next: 'Successivo (PageDown)',
    stop: 'Stop (S)', mute: 'Muto (M)', speed: 'Velocità', shot: 'Screenshot (C)',
    folder: 'Apri cartella (D)', list: 'Playlist (L)', full: 'Schermo intero (F)',
    no_format: 'Nessun formato video supportato trovato', added: (n) => `${n} file aggiunti`,
    resumed: "Ripresa dall'ultima posizione", need_video: 'Apri prima un video', shot_saved: 'Screenshot salvato',
    shot_fail: 'Screenshot non riuscito: ', folder_opened: 'Cartella aperta',
    app: 'SANYU PLAYER'
  },
  tr: {
    no_video: 'Video açılmadı', open_video: 'Video Aç', empty_hint: 'Bir video sürükleyip bırakın veya açmak için tıklayın',
    drop_open: 'Bırakarak aç', playlist: 'Oynatma listesi', clear: 'Temizle', total: '', files: 'dosya',
    remove: 'Kaldır',
    minimize: 'Küçült', maximize: 'Büyüt', close: 'Kapat',
    prev: 'Önceki (PageUp)', playpause: 'Oynat/Duraklat (Boşluk)', next: 'Sonraki (PageDown)',
    stop: 'Durdur (S)', mute: 'Sessiz (M)', speed: 'Hız', shot: 'Ekran görüntüsü (C)',
    folder: 'Klasörü aç (D)', list: 'Liste (L)', full: 'Tam ekran (F)',
    no_format: 'Desteklenen video biçimi bulunamadı', added: (n) => `${n} dosya eklendi`,
    resumed: 'Son konumdan devam ediliyor', need_video: 'Önce bir video açın', shot_saved: 'Ekran görüntüsü kaydedildi',
    shot_fail: 'Ekran görüntüsü başarısız: ', folder_opened: 'Klasör açıldı',
    app: 'SANYU PLAYER'
  },
  vi: {
    no_video: 'Chưa mở video', open_video: 'Mở video', empty_hint: 'Kéo thả video vào đây, hoặc bấm để mở',
    drop_open: 'Thả để mở video', playlist: 'Danh sách phát', clear: 'Xóa', total: '', files: 'tệp',
    remove: 'Gỡ bỏ',
    minimize: 'Thu nhỏ', maximize: 'Phóng to', close: 'Đóng',
    prev: 'Trước (PageUp)', playpause: 'Phát/Tạm dừng (Space)', next: 'Sau (PageDown)',
    stop: 'Dừng (S)', mute: 'Tắt tiếng (M)', speed: 'Tốc độ', shot: 'Chụp màn hình (C)',
    folder: 'Mở thư mục (D)', list: 'Danh sách (L)', full: 'Toàn màn hình (F)',
    no_format: 'Không tìm thấy định dạng video được hỗ trợ', added: (n) => `Đã thêm ${n} tệp`,
    resumed: 'Tiếp tục từ vị trí phát gần nhất', need_video: 'Hãy mở video trước', shot_saved: 'Đã lưu ảnh chụp',
    shot_fail: 'Chụp màn hình thất bại: ', folder_opened: 'Đã mở thư mục',
    app: 'SANYU PLAYER'
  },
  th: {
    no_video: 'ยังไม่ได้เปิดวิดีโอ', open_video: 'เปิดวิดีโอ', empty_hint: 'ลากไฟล์วิดีโอมาวาง หรือคลิกเพื่อเปิด',
    drop_open: 'วางเพื่อเปิดวิดีโอ', playlist: 'เพลย์ลิสต์', clear: 'ล้าง', total: '', files: 'ไฟล์',
    remove: 'นำออก',
    minimize: 'ย่อ', maximize: 'ขยาย', close: 'ปิด',
    prev: 'ก่อนหน้า (PageUp)', playpause: 'เล่น/หยุด (Space)', next: 'ถัดไป (PageDown)',
    stop: 'หยุด (S)', mute: 'ปิดเสียง (M)', speed: 'ความเร็ว', shot: 'จับภาพหน้าจอ (C)',
    folder: 'เปิดโฟลเดอร์ (D)', list: 'เพลย์ลิสต์ (L)', full: 'เต็มจอ (F)',
    no_format: 'ไม่พบรูปแบบวิดีโอที่รองรับ', added: (n) => `เพิ่ม ${n} ไฟล์แล้ว`,
    resumed: 'เล่นต่อจากตำแหน่งล่าสุด', need_video: 'กรุณาเปิดวิดีโอก่อน', shot_saved: 'บันทึกภาพแล้ว',
    shot_fail: 'จับภาพไม่สำเร็จ: ', folder_opened: 'เปิดโฟลเดอร์แล้ว',
    app: 'SANYU PLAYER'
  },
  ar: {
    no_video: 'لم يُفتح أي فيديو', open_video: 'فتح فيديو', empty_hint: 'اسحب ملف فيديو إلى هنا، أو انقر للفتح',
    drop_open: 'أفلت لفتح الفيديو', playlist: 'قائمة التشغيل', clear: 'مسح', total: '', files: 'ملف',
    remove: 'إزالة',
    minimize: 'تصغير', maximize: 'تكبير', close: 'إغلاق',
    prev: 'السابق (PageUp)', playpause: 'تشغيل/إيقاف مؤقت (Space)', next: 'التالي (PageDown)',
    stop: 'إيقاف (S)', mute: 'كتم الصوت (M)', speed: 'السرعة', shot: 'لقطة شاشة (C)',
    folder: 'فتح المجلد (D)', list: 'القائمة (L)', full: 'ملء الشاشة (F)',
    no_format: 'لم يتم العثور على صيغة فيديو مدعومة', added: (n) => `تمت إضافة ${n} ملف`,
    resumed: 'تم الاستئناف من آخر موضع', need_video: 'افتح فيديو أولاً', shot_saved: 'تم حفظ اللقطة',
    shot_fail: 'فشلت اللقطة: ', folder_opened: 'تم فتح المجلد',
    app: 'SANYU PLAYER'
  }
};
// 语言循环顺序（下拉菜单按此排列）
const LANG_ORDER = ['zhHans', 'zhHant', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'pt', 'ru', 'it', 'tr', 'vi', 'th', 'ar'];
const LANG_LABEL = { zhHans: '简体中文', zhHant: '繁體中文', en: 'English', ja: '日本語', ko: '한국어', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', ru: 'Русский', it: 'Italiano', tr: 'Türkçe', vi: 'Tiếng Việt', th: 'ไทย', ar: 'العربية' };
function detectLang() {
  const nav = (navigator.language || 'en').toLowerCase();
  if (nav.startsWith('zh')) {
    return /(tw|hk|mo|hant)/.test(nav) ? 'zhHant' : 'zhHans';
  }
  for (const code of LANG_ORDER) { if (nav.startsWith(code)) return code; }
  return 'en';
}
let LANG = (settings.lang && I18N[settings.lang]) ? settings.lang : detectLang();
function t(key, ...args) {
  const v = (I18N[LANG] || I18N.zhHans)[key];
  if (v === undefined) return key;
  return typeof v === 'function' ? v(...args) : v;
}
function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
  const btn = $('btnLang');
  if (btn) {
    btn.textContent = (LANG_LABEL[LANG] || LANG) + ' ▾';
    btn.title = 'Language / 语言';
  }
  document.documentElement.lang = LANG === 'zhHant' ? 'zh-Hant' : (LANG === 'zhHans' ? 'zh-Hans' : (LANG === 'en' ? 'en' : LANG));
  // 切换语言时恢复标题栏文件名（data-i18n 会把它清成"未打开视频"）
  if (current >= 0 && playlist[current]) {
    const nm = nameOf(playlist[current].path);
    $('titleFile').textContent = nm;
    document.title = nm + ' - ' + t('app');
  } else {
    $('titleFile').textContent = t('no_video');
    document.title = t('app');
  }
}

/* ---------- 工具 ---------- */
function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}
function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
               : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
}
function nameOf(p) { return p.split(/[\\/]/).pop(); }
function cmd(c) { return api2.mpvCommand(c); }

/* ---------- 播放列表 ---------- */
function renderList() {
  $('plItems').innerHTML = '';
  playlist.forEach((item, i) => {
    const li = document.createElement('li');
    if (i === current) li.classList.add('active');
    li.innerHTML = `<span class="idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="name" title="${item.path.replace(/"/g, '&quot;')}">${item.name}</span>
      <span class="del" title="${t('remove')}">×</span>`;
    li.onclick = () => playAt(i);
    li.querySelector('.del').onclick = (e) => {
      e.stopPropagation();
      playlist.splice(i, 1);
      if (i < current) current--;
      else if (i === current) { current = -1; resetUI(); }
      renderList();
    };
    $('plItems').appendChild(li);
  });
  $('plCount').textContent = playlist.length;
  const active = $('plItems').querySelector('.active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

function resetUI() {
  api2.videoVisibility(false);
  stage.classList.remove('has-video');
  $('emptyState').classList.remove('hidden');
  $('titleFile').textContent = t('no_video');
  document.title = t('app');
  $('durTime').textContent = '00:00';
  $('curTime').textContent = '00:00';
  seek.value = 0;
}

async function addFiles(paths, autoplay = true) {
  const valid = paths.filter(p => EXTS.test(p));
  if (!valid.length) { toast(t('no_format')); return; }
  const startAt = playlist.length;
  valid.forEach(p => playlist.push({ path: p, name: nameOf(p) }));
  renderList();
  if (autoplay) await playAt(startAt);
  else toast(t('added', valid.length));
}

async function playAt(i) {
  if (i < 0 || i >= playlist.length) return;
  current = i;
  const item = playlist[i];
  api2.videoVisibility(true);
  stage.classList.add('has-video');
  $('emptyState').classList.add('hidden');
  $('titleFile').textContent = item.name;
  document.title = item.name + ' - ' + t('app');
  renderList();
  // 恢复上次位置
  const saved = parseFloat(localStorage.getItem('hhv:pos:' + item.path) || '0');
  await api2.mpvLoad([item.path]);
  // 主动拉取一次状态，避免事件竞态
  setTimeout(async () => {
    const s = await api2.mpvState();
    if (s) {
      if (s.duration) { state.duration = s.duration; $('durTime').textContent = fmtTime(s.duration); }
      if (typeof s['time-pos'] === 'number') state.time = s['time-pos'];
      if (typeof s.pause === 'boolean') state.pause = s.pause;
    }
  }, 800);
  if (saved > 5) {
    await cmd(['seek', saved, 'absolute']);
    toast(t('resumed'));
  }
  await cmd(['set_property', 'volume', Math.round(settings.volume * 200)]);
  await cmd(['set_property', 'speed', settings.speed || 1]);
}

/* ---------- 播放控制 ---------- */
async function togglePlay() {
  if (current < 0) { openFiles(); return; }
  await cmd(['cycle', 'pause']);
}
async function step(n) {
  if (!playlist.length) return;
  await playAt((current + n + playlist.length) % playlist.length);
}
async function stop() {
  await cmd(['set_property', 'pause', true]);
  await cmd(['seek', 0, 'absolute']);
}
async function setVolume(v) {
  v = Math.max(0, Math.min(1, v));
  state.volume = v;
  volume.value = v;
  $('volLabel').textContent = Math.round(v * 100);
  settings.volume = v;
  localStorage.setItem('hhv:settings', JSON.stringify(settings));
  // 滑块50% = 原声(mpv 100)，最高加强到2倍(mpv 200)
  await cmd(['set_property', 'volume', Math.round(v * 200)]);
}
async function toggleMute() {
  state.muted = !state.muted;
  await cmd(['set_property', 'mute', state.muted]);
  $('btnMute').style.opacity = state.muted ? '0.4' : '1';
}
async function cycleSpeed() {
  let i = SPEEDS.indexOf(state.speed);
  if (i < 0) i = 2;
  state.speed = SPEEDS[(i + 1) % SPEEDS.length];
  $('speedLabel').textContent = state.speed.toFixed(2).replace(/0$/, '') + 'x';
  settings.speed = state.speed;
  localStorage.setItem('hhv:settings', JSON.stringify(settings));
  await cmd(['set_property', 'speed', state.speed]);
}
async function toggleFullscreen() {
  // 嵌入模式下由 Electron 控制整窗全屏，mpv 子窗口随之重排
  api2.win('fullscreen');
}
async function screenshot() {
  if (current < 0) { toast(t('need_video')); return; }
  try {
    const item = playlist[current];
    const res = await api2.mpvScreenshot(item ? item.name : 'screenshot');
    if (res && res.ok) toast(t('shot_saved') + '：' + res.path);
    else toast(t('shot_fail') + ((res && res.error) || ''));
  } catch (e) { toast(t('shot_fail') + e.message); }
}
async function openFiles() {
  const paths = await api2.openFiles();
  if (paths && paths.length) await addFiles(paths, true);
}
function openCurrentFolder() {
  if (current < 0) { toast(t('need_video')); return; }
  api2.openFolder(playlist[current].path);
  toast(t('folder_opened'));
}
function togglePlaylist() {
  const pl = $('playlist');
  pl.classList.toggle('hidden');
  api2.playlistVisibility(!pl.classList.contains('hidden'));
}

/* ---------- 事件绑定 ---------- */
$('btnOpenBig').onclick = openFiles;
$('btnPlay').onclick = togglePlay;
$('btnPrev').onclick = () => step(-1);
$('btnNext').onclick = () => step(1);
$('btnStop').onclick = stop;
$('btnMute').onclick = toggleMute;
$('btnSpeed').onclick = cycleSpeed;
$('btnShot').onclick = screenshot;
$('btnFolder').onclick = openCurrentFolder;
$('btnFull').onclick = toggleFullscreen;
$('btnList').onclick = togglePlaylist;
$('btnClearList').onclick = () => {
  playlist = []; current = -1;
  cmd(['stop']);
  resetUI();
  renderList();
};

$('btnMin').onclick = () => api2.win('minimize');
$('btnMax').onclick = () => api2.win('maximize');
$('btnClose').onclick = () => api2.win('close');

// 语言菜单：用系统原生弹出菜单（主进程 Menu.popup），原生菜单绘制在 mpv
// 视频窗口之上，打开/切换语言都不需要隐藏视频，播放中的画面不会黑屏。
// 排序：客户系统已安装的语言排最前（按系统偏好顺序），其余按使用频率，再按默认顺序
function langSortedOrder() {
  const use = settings.langUse || {};
  const sys = (navigator.languages || [navigator.language || 'en']).map(l => String(l).toLowerCase());
  const sysMatch = [];
  for (const l of sys) {
    let m = null;
    if (l.startsWith('zh')) m = /(tw|hk|mo|hant)/.test(l) ? 'zhHant' : 'zhHans';
    else { const c = LANG_ORDER.find(c => c !== 'zhHant' && l.startsWith(c)); if (c) m = c; }
    if (m && !sysMatch.includes(m)) sysMatch.push(m);
  }
  const rest = LANG_ORDER.filter(c => !sysMatch.includes(c))
    .sort((a, b) => (use[b] || 0) - (use[a] || 0));
  return [...sysMatch, ...rest];
}
function setLang(code) {
  LANG = code;
  settings.lang = code;
  const langUse = settings.langUse || {};
  settings.langUse = { ...langUse, [code]: (langUse[code] || 0) + 1 };
  localStorage.setItem('hhv:settings', JSON.stringify(settings));
  api2.setLanguage(code);
  applyLang();
}
$('btnLang').onclick = (e) => {
  e.stopPropagation();
  const r = e.currentTarget.getBoundingClientRect();
  api2.showLangMenu(langSortedOrder(), LANG_LABEL, LANG, Math.round(r.left), Math.round(r.bottom + 2));
};
api2.onLangChosen((code) => setLang(code));

volume.oninput = () => setVolume(parseFloat(volume.value));
seek.oninput = () => {
  seeking = true;
  if (state.duration) $('curTime').textContent = fmtTime((seek.value / 1000) * state.duration);
};
seek.onchange = async () => {
  if (state.duration) await cmd(['seek', (seek.value / 1000) * state.duration, 'absolute']);
  seeking = false;
};

stage.onclick = () => {
  if (current >= 0) togglePlay();
};

// 拖放
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; $('dropMask').classList.remove('hidden'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  if (--dragDepth <= 0) { dragDepth = 0; $('dropMask').classList.add('hidden'); }
});
window.addEventListener('drop', (e) => {
  e.preventDefault(); dragDepth = 0;
  $('dropMask').classList.add('hidden');
  const files = Array.from(e.dataTransfer.files);
  addFiles(files.map(f => api2.getPathForFile(f)), true);
});

// 快捷键：界面自己的键盘事件 与 容器窗口转发来的按键 共用同一处理
function handleKey(key, e) {
  if (e && e.ctrlKey || e && e.altKey || e && e.metaKey) return;
  switch (key) {
    case ' ': if (e) e.preventDefault(); togglePlay(); break;
    case 'ArrowLeft': cmd(['seek', -5, 'relative']); break;
    case 'ArrowRight': cmd(['seek', 5, 'relative']); break;
    case 'ArrowUp': setVolume(state.volume + 0.05); break;
    case 'ArrowDown': setVolume(state.volume - 0.05); break;
    case 'PageUp': step(-1); break;
    case 'PageDown': step(1); break;
    case 'f': case 'F': toggleFullscreen(); break;
    case 'Escape': if (isFullscreen()) { if (e) e.preventDefault(); toggleFullscreen(); } break;
    case 'm': case 'M': toggleMute(); break;
    case 's': case 'S': stop(); break;
    case 'c': case 'C': screenshot(); break;
    case 'd': case 'D': openCurrentFolder(); break;
    case 'l': case 'L': togglePlaylist(); break;
    case 'o': case 'O': openFiles(); break;
  }
}
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  handleKey(e.key, e);
});
api2.onHelperKey((k) => handleKey(k));
// mpv/helper 异常退出后已自动恢复：重设音量与倍速
api2.onMpvRestarted(() => {
  cmd(['set_property', 'volume', Math.round(settings.volume * 200)]);
  cmd(['set_property', 'speed', settings.speed || 1]);
});

/* ---------- mpv 事件 ---------- */
api2.onMpvEvent((msg) => {
  if (msg.event !== 'property-change') return;
  const { name, data } = msg;
  if (name === 'time-pos') {
    state.time = data || 0;
    if (!seeking && state.duration) {
      seek.value = Math.round((state.time / state.duration) * 1000);
      $('curTime').textContent = fmtTime(state.time);
    }
    // 定期保存进度
    if (current >= 0 && Math.floor(state.time) % 10 === 0) {
      savePos(playlist[current].path, state.time);
    }
  } else if (name === 'duration') {
    state.duration = data || 0;
    $('durTime').textContent = fmtTime(state.duration);
  } else if (name === 'pause') {
    state.pause = !!data;
    $('btnPlay').innerHTML = state.pause
      ? '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8V4z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    if (!state.pause && current >= 0) {
      savePos(playlist[current].path, state.time);
    }
  } else if (name === 'volume') {
    if (typeof data === 'number') { state.volume = Math.min(1, data / 200); }
  } else if (name === 'speed') {
    if (typeof data === 'number') {
      state.speed = data;
      $('speedLabel').textContent = data.toFixed(2).replace(/0$/, '') + 'x';
    }
  }
});

api2.onOpenFile((p) => addFiles([p], true));
api2.onFileLoaded((p) => {
  // 启动文件已由主进程加载，只需同步列表与 UI
  if (!playlist.some(x => x.path === p)) playlist.push({ path: p, name: nameOf(p) });
  current = playlist.findIndex(x => x.path === p);
  api2.videoVisibility(true);
  stage.classList.add('has-video');
  $('emptyState').classList.add('hidden');
  $('titleFile').textContent = nameOf(p);
  document.title = nameOf(p) + ' - ' + t('app');
  renderList();
  setTimeout(pollState, 800);
});
/* ---------- 全屏控制栏自动隐藏 ---------- */
let ctrlIdleTimer = null;
const isFullscreen = () => document.body.classList.contains('fullscreen');

function showControls() {
  if (!isFullscreen()) return;
  if (document.body.classList.contains('show-controls')) return;
  document.body.classList.add('show-controls');
  api2.controlsVisibility(true);
}

function scheduleHideControls(delay = 2500) {
  clearTimeout(ctrlIdleTimer);
  ctrlIdleTimer = setTimeout(() => {
    if (!isFullscreen()) return;
    document.body.classList.remove('show-controls');
    api2.controlsVisibility(false);
  }, delay);
}

document.addEventListener('mousemove', () => {
  if (!isFullscreen()) return;
  showControls();
  scheduleHideControls();
});

// 鼠标停在控制栏上时保持显示（否则栏淡出后 mpv 重新铺满，控制栏会被原生窗口盖住点不到）
const ctrlEl = document.getElementById('controls');
ctrlEl.addEventListener('mouseenter', () => clearTimeout(ctrlIdleTimer));
ctrlEl.addEventListener('mouseleave', () => { if (isFullscreen()) scheduleHideControls(1200); });

api2.onWindowState((state_) => {
  document.body.classList.toggle('maximized', state_ === 'maximized');
  const fs = state_ === 'fullscreen';
  document.body.classList.toggle('fullscreen', fs);
  clearTimeout(ctrlIdleTimer);
  document.body.classList.remove('show-controls');
  api2.controlsVisibility(false);   // 进/出全屏都先让容器铺满，非全屏时主进程忽略此值
});

// 定时轮询 mpv 状态（主同步机制，property-change 事件作辅助）
async function pollState() {
  try {
    const s = await api2.mpvState();
    if (!s) return;
    if (typeof s.duration === 'number' && s.duration > 0) {
      state.duration = s.duration;
      $('durTime').textContent = fmtTime(s.duration);
    }
    if (typeof s['time-pos'] === 'number') {
      state.time = s['time-pos'];
      if (!seeking && state.duration) {
        seek.value = Math.round((state.time / state.duration) * 1000);
        $('curTime').textContent = fmtTime(state.time);
      }
    }
    if (typeof s.pause === 'boolean') {
      state.pause = s.pause;
      $('btnPlay').innerHTML = s.pause
        ? '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8V4z"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
    }
  } catch {}
}
setInterval(pollState, 400);

// 初始化
api2.setLanguage(LANG);   // 主进程对话框标题与渲染层语言保持一致
applyLang();
api2.ready();
api2.getVersion().then((v) => {
  const el = $('appVersion');
  if (el && v) el.textContent = 'v' + v;
}).catch(() => {});
// 音量：滑块位置 0-100 就是显示百分比，50% = 原声（mpv 100）
// 一次性复位：旧版迁移逻辑把数值弄乱（50%→25% / 50%→100%），统一重置为 50% 原声
if (!settings.volV4) {
  settings.volume = 0.5;
  settings.volV4 = true;
  settings.volV3 = true;
  localStorage.setItem('hhv:settings', JSON.stringify(settings));
}
if (typeof settings.volume !== 'number' || isNaN(settings.volume)) settings.volume = 0.5;
settings.volume = Math.max(0, Math.min(1, settings.volume));
volume.value = settings.volume;
$('volLabel').textContent = Math.round(settings.volume * 100);
$('speedLabel').textContent = (settings.speed || 1).toFixed(2).replace(/0$/, '') + 'x';
setTimeout(pollState, 1500);
