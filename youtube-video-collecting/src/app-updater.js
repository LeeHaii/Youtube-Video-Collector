// Squirrel.Windows updates from the latest published (non-draft) GitHub Release.
const FEED_URL = 'https://github.com/LeeHaii/Youtube-Video-Collector/releases/latest/download';
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 10 * 1000; // Update.exe still holds its lock right after install.

function createUpdater({ autoUpdater, supported, currentVersion, onStatus, setTimer = setTimeout, setRepeat = setInterval }) {
  let status = { state: supported ? 'idle' : 'unsupported', currentVersion };
  const set = (next) => { status = { ...next, currentVersion }; onStatus(status); };
  if (supported) {
    autoUpdater.setFeedURL({ url: FEED_URL });
    autoUpdater.on('checking-for-update', () => set({ state: 'checking' }));
    // Squirrel downloads as soon as it finds a newer version.
    autoUpdater.on('update-available', () => set({ state: 'downloading' }));
    autoUpdater.on('update-not-available', () => set({ state: 'latest' }));
    autoUpdater.on('update-downloaded', (_event, _notes, version) => set({ state: 'ready', version }));
    autoUpdater.on('error', (error) => set({ state: 'error', error: error.message }));
  }
  function check() {
    if (supported && !['checking', 'downloading', 'ready'].includes(status.state)) autoUpdater.checkForUpdates();
    return status;
  }
  return {
    status: () => status,
    check,
    start() {
      if (!supported) return;
      setTimer(check, FIRST_CHECK_DELAY_MS);
      setRepeat(check, CHECK_EVERY_MS);
    },
    install() { if (status.state === 'ready') autoUpdater.quitAndInstall(); },
  };
}

module.exports = { FEED_URL, createUpdater };
