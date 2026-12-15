(() => {
  const status = document.querySelector('#update-status');
  const check = document.querySelector('#update-check-btn');
  const install = document.querySelector('#update-install-btn');
  const banner = document.querySelector('#update-banner');
  const bannerText = document.querySelector('#update-banner-text');
  const bannerRestart = document.querySelector('#update-banner-restart-btn');
  const bannerLater = document.querySelector('#update-banner-later-btn');
  const messages = {
    unsupported: 'Version {current}. Updates only work in the installed app.',
    idle: 'Version {current}.',
    checking: 'Version {current}. Checking for updates…',
    downloading: 'Version {current}. Downloading the new version…',
    latest: 'Version {current} is the latest version.',
    ready: 'Version {version} is ready. Restart to update.',
    error: 'Version {current}. Update check failed: {error}',
  };
  let bannerDismissed = false;

  function render(state) {
    const vars = { current: state.currentVersion, version: state.version, error: state.error };
    status.textContent = t(messages[state.state] || messages.idle, vars);
    check.disabled = ['unsupported', 'checking', 'downloading', 'ready'].includes(state.state);
    install.hidden = state.state !== 'ready';
    bannerText.textContent = t('Version {version} is ready.', vars);
    banner.hidden = state.state !== 'ready' || bannerDismissed;
  }

  async function restart() {
    if (!(await autosaveCollector())
      && !confirm(t('Your collected rows could not be saved. Restart anyway?'))) return;
    const result = await window.electronAPI.installUpdate();
    if (result.busy && confirm(t('A download or CapCut job is still running. Restarting now stops it. Restart anyway?'))) {
      await window.electronAPI.installUpdate(true);
    }
  }

  check.addEventListener('click', async () => render(await window.electronAPI.checkForUpdates()));
  install.addEventListener('click', restart);
  bannerRestart.addEventListener('click', restart);
  bannerLater.addEventListener('click', () => { bannerDismissed = true; banner.hidden = true; });
  window.electronAPI.onUpdateStatus(render);
  window.electronAPI.getUpdateStatus().then(render, (error) => { status.textContent = error.message; });
})();
