// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts

const { contextBridge, ipcRenderer } = require('electron');

// Expose safe APIs to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  getUBlockStatus: () => ipcRenderer.invoke('ublock-status'),
  installUBlock: () => ipcRenderer.invoke('ublock-install'),
  resetUBlock: () => ipcRenderer.invoke('ublock-reset'),
  openUBlock: (viewerId) => ipcRenderer.invoke('ublock-open', viewerId),
  // YouTube Collector - Export CSV
  exportCSV: (rows) => ipcRenderer.invoke('export-csv', rows),

  // 5-Sec Downloader APIs
  openFileDialog: (options) => ipcRenderer.invoke('open-file-dialog', options),
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  startDownload: (csvPath, outputPath, clipSleepMin, clipSleepMax, rowSleepMin, rowSleepMax, resolution = '1080', minimum, replaceExisting = false) => ipcRenderer.invoke('start-download', csvPath, outputPath, clipSleepMin, clipSleepMax, rowSleepMin, rowSleepMax, resolution, minimum, replaceExisting),
  stopDownload: () => ipcRenderer.invoke('stop-download'),
  extractRateLimitErrors: () => ipcRenderer.invoke('extract-rate-limit-errors'),
  extractAgeRestrictionErrors: () => ipcRenderer.invoke('extract-age-restriction-errors'),
  openFolder: (folderPath) => ipcRenderer.invoke('open-folder', folderPath),

  // CapCut Shuffle APIs
  scanCapcutProjects: (folderPath) => ipcRenderer.invoke('scan-capcut-projects', folderPath),
  processCapcutProjects: (projectPaths, cacheBust) => ipcRenderer.invoke('process-capcut-projects', projectPaths, cacheBust),

  // Auto Add Effect & Title APIs
  processEffectTitle: (projectPaths, addEffect, addTitle, titleText, logMarkersTime, skipIntro) => ipcRenderer.invoke('process-effect-title', projectPaths, addEffect, addTitle, titleText, logMarkersTime, skipIntro),

  // CapCut Auto Render APIs
  scanRenderProjects: (folderPath) => ipcRenderer.invoke('scan-render-projects', folderPath),
  startCapcutAutoRender: (projectPaths, delays) => ipcRenderer.invoke('start-capcut-auto-render', projectPaths, delays),

  // YouTube Trimmer APIs
  trimYouTubeVideo: (url, startSeconds, endSeconds, outputPath, cookieHeader) => ipcRenderer.invoke('trim-youtube-video', url, startSeconds, endSeconds, outputPath, cookieHeader),
  getWebviewCookies: (webContentsId, url) => ipcRenderer.invoke('get-webview-cookies', webContentsId, url),

  // YouTube Filter APIs
  getFilterAssets: () => ipcRenderer.invoke('lyt-get-assets'),
  lytMessage: (msg) => ipcRenderer.invoke('lyt-message', msg),
  getLytSettings: () => ipcRenderer.invoke('lyt-get-settings'),
  saveLytSettings: (patch) => ipcRenderer.invoke('lyt-save-settings', patch),
  testLytKey: (key) => ipcRenderer.invoke('lyt-test-key', key),
  clearLytCache: () => ipcRenderer.invoke('lyt-clear-cache'),
  getLytQuota: () => ipcRenderer.invoke('lyt-get-quota'),

  // YouTube Collector - Load/Save
  openLoadDialog: () => ipcRenderer.invoke('open-load-dialog'),
  loadRowData: (filePath) => ipcRenderer.invoke('load-row-data', filePath),
  saveRowAutosave: (rows, currentRow, session) => ipcRenderer.invoke('save-row-autosave', rows, currentRow, session),
  getAutosavePath: () => ipcRenderer.invoke('get-autosave-path'),
  collectorReady: () => ipcRenderer.send('collector-ready'),
  collectorOpenResult: (requestId, result) => ipcRenderer.send('collector-open-result', requestId, result),
  onCollectorOpen: (callback) => {
    const listener = (event, request) => callback(request);
    ipcRenderer.on('collector-open-video', listener);
    return () => ipcRenderer.removeListener('collector-open-video', listener);
  },

  // Utility APIs
  openUrl: (url) => ipcRenderer.invoke('open-url', url),

  // App updates
  getUpdateStatus: () => ipcRenderer.invoke('update-status'),
  checkForUpdates: () => ipcRenderer.invoke('update-check'),
  installUpdate: (force = false) => ipcRenderer.invoke('update-install', force),
  onUpdateStatus: (callback) => { ipcRenderer.on('update-status', (_event, status) => callback(status)); },

  // Event Listeners for process completion
  onDownloadClipResult: (callback) => { ipcRenderer.on('download-clip-result', (_event, record) => callback(record)); },
  onDownloadComplete: (callback) => {
    ipcRenderer.on('download-complete', (event, success) => callback(success));
  },
  onDownloadLog: (callback) => {
    ipcRenderer.on('download-log', (event, message) => callback(message));
  },
  onDownloadErrorSummary: (callback) => {
    ipcRenderer.on('download-error-summary', (event, summary) => callback(summary));
  },
  onCapcutLog: (callback) => {
    ipcRenderer.on('capcut-log', (event, message) => callback(message));
  },
  onCapcutRenderLog: (callback) => {
    ipcRenderer.on('capcut-render-log', (event, message) => callback(message));
  },
  onTrimLog: (callback) => {
    ipcRenderer.on('trim-log', (event, message) => callback(message));
  },
});
