const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('bridge', {
  getVersion: () => ipcRenderer.invoke('app-version'),
  getLocale: () => ipcRenderer.invoke('app-locale'),
  setLanguage: (lang) => ipcRenderer.send('set-language', lang),
  openFiles: () => ipcRenderer.invoke('open-file-dialog'),
  saveImage: (dataUrl, name) => ipcRenderer.invoke('save-image', dataUrl, name),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  win: (action) => ipcRenderer.send('window-action', action),
  ready: () => ipcRenderer.send('renderer-ready'),

  // mpv 控制
  mpvCommand: (cmd) => ipcRenderer.invoke('mpv-command', cmd),
  mpvLoad: (files) => ipcRenderer.invoke('mpv-load', files),
  mpvState: () => ipcRenderer.invoke('mpv-state'),
  mpvScreenshot: (baseName) => ipcRenderer.invoke('save-mpv-screenshot', baseName),
  openFolder: (filePath) => ipcRenderer.send('open-folder', filePath),
  playlistVisibility: (visible) => ipcRenderer.send('playlist-visibility', visible),
  videoVisibility: (visible) => ipcRenderer.send('video-visibility', visible),
  controlsVisibility: (visible) => ipcRenderer.send('controls-visibility', visible),

  onOpenFile: (cb) => ipcRenderer.on('open-file', (_e, file) => cb(file)),
  onFileLoaded: (cb) => ipcRenderer.on('file-loaded', (_e, file) => cb(file)),
  onMpvEvent: (cb) => ipcRenderer.on('mpv-event', (_e, msg) => cb(msg)),
  onWindowState: (cb) => ipcRenderer.on('window-state', (_e, state) => cb(state)),
  showLangMenu: (order, labels, current, x, y) => ipcRenderer.invoke('show-lang-menu', order, labels, current, x, y),
  onLangChosen: (cb) => ipcRenderer.on('lang-chosen', (_e, code) => cb(code)),
  onHelperKey: (cb) => ipcRenderer.on('helper-key', (_e, key) => cb(key)),
  onMpvRestarted: (cb) => ipcRenderer.on('mpv-restarted', () => cb())
});
