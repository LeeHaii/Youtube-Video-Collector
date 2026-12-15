// Tools Handler - Manages 5-Sec Downloader and CapCut Shuffle UI

console.log('🔧 Tools Handler initializing...');

// ============================================================================
// QUERY ALL DOM ELEMENTS FIRST
// ============================================================================

// 5-Sec Downloader Elements
const csvPathInput = document.getElementById('csv-path');
const outputPathInput = document.getElementById('output-path');
const clipSleepMinInput = document.getElementById('clip-sleep-min');
const clipSleepMaxInput = document.getElementById('clip-sleep-max');
const rowSleepMinInput = document.getElementById('row-sleep-min');
const rowSleepMaxInput = document.getElementById('row-sleep-max');
const downloaderResolutionInput = document.getElementById('downloader-resolution');
const downloaderMinimumInput = document.getElementById('downloader-minimum');
const downloaderReplaceInput = document.getElementById('downloader-replace-existing');
const downloaderHighestInput = document.getElementById('downloader-highest');
const downloaderQualityHint = document.getElementById('downloader-quality-hint');
const QUALITY_RANGE_HINT = 'Clips below the minimum fail instead of saving low quality; choose a lower minimum for low-resolution originals. Quality uses the shorter side, so 1080 × 1920 portrait video counts as 1080p.';
const QUALITY_HIGHEST_HINT = 'Each video downloads at its best quality, from 144p up to 4K, so clips in one folder can have different sizes. All clips from the same video keep the same quality.';
const downloaderLog = document.getElementById('downloader-log');
const startBtn = document.getElementById('downloader-start-btn');
const stopBtn = document.getElementById('downloader-stop-btn');

// Error Extraction Elements
const extractRateLimitBtn = document.getElementById('extract-rate-limit-btn');
const extractAgeRestrictionBtn = document.getElementById('extract-age-restriction-btn');
const retryFailedBtn = document.getElementById('retry-failed-btn');
let lastDownloadRequest = null;  // { csvPath, outputPath } of the last started run

// Run card: counts come from per-clip results; the total from the downloader's
// "Processing N non-empty rows / T clips" log line.
const runStatusEl = document.getElementById('downloader-run-status');
const runProgressEl = document.getElementById('downloader-progress');
const runProgressBar = document.getElementById('downloader-progress-bar');
const runProgressText = document.getElementById('downloader-progress-text');
const failuresBox = document.getElementById('downloader-failures');
let downloadRun = { total: null, ok: 0, skipped: 0, failed: 0 };

function setRunStatus(label, tone = '') {
  runStatusEl.textContent = label;
  runStatusEl.className = `dl-badge ${tone}`.trim();
}

function renderDownloadRun() {
  const { total, ok, skipped, failed } = downloadRun;
  const done = ok + skipped + failed;
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  runProgressBar.style.width = `${percent}%`;
  runProgressEl.ariaValueNow = String(percent);
  runProgressText.textContent = total ? t('{done} of {total} clips', { done, total }) : (done ? t('{done} clips', { done }) : t('Waiting for the downloader…'));
  document.getElementById('downloader-stat-ok').textContent = ok;
  document.getElementById('downloader-stat-skipped').textContent = skipped;
  document.getElementById('downloader-stat-failed').textContent = failed;
  document.getElementById('downloader-stat-remaining').textContent = total ? Math.max(0, total - done) : '–';
}

// CapCut Shuffle Elements
const capcutFolderInput = document.getElementById('capcut-folder-path');
const capcutSearchInput = document.getElementById('capcut-search-input');
const capcutProjectsList = document.getElementById('capcut-projects-list');
const capcutLog = document.getElementById('capcut-log');
const capcutProcessBtn = document.getElementById('capcut-process-btn');
const capcutCacheBustCheckbox = document.getElementById('capcut-cache-bust');

console.log('✅ DOM elements queried');
console.log('   - Downloader Log:', !!downloaderLog);
console.log('   - Start Button:', !!startBtn);
console.log('   - Stop Button:', !!stopBtn);
console.log('   - CapCut Log:', !!capcutLog);
console.log('   - CapCut Process Button:', !!capcutProcessBtn);

// ============================================================================
// SETUP IPC EVENT LISTENERS (NOW THAT DOM ELEMENTS ARE READY)
// ============================================================================

console.log('📡 Setting up IPC event listeners...');

// Setup download log listener
window.electronAPI.onDownloadLog?.((message) => {
  console.log('📥 [Download Log Received]:', message);
  if (downloaderLog) {
    const timestamp = new Date().toLocaleTimeString();
    const line = `[${timestamp}] ${message.trim()}\n`;
    downloaderLog.textContent += line;
    downloaderLog.scrollTop = downloaderLog.scrollHeight;
  }
  const total = message.match(/non-empty rows \/ (\d+) clips/);
  if (total) {
    downloadRun.total = Number(total[1]);
    renderDownloadRun();
  }
});

window.electronAPI.onDownloadClipResult?.((record) => {
  if (record.status === 'OK') downloadRun[record.reused ? 'skipped' : 'ok'] += 1;
  else if (record.status !== 'CANCELED') downloadRun.failed += 1;
  renderDownloadRun();
  const dimensions = record.outputDimensions;
  const detail = record.status === 'OK' && dimensions
    ? t('{size} at {fps} fps', { size: `${dimensions[0]}×${dimensions[1]}`, fps: record.encoding.fps }) + (record.reused ? t(' (verified existing clip)') : '')
    : `${record.status}: ${record.message || t('Requested quality could not be delivered')}`;
  logDownloader(`Clip ${record.row}.${record.pair}.${record.clip}: ${detail}`);
});

// Setup download complete listener
window.electronAPI.onDownloadComplete?.((completion) => {
  setQualityControlsLocked(false);
  console.log('✅ [Download Complete]:', completion);
  if (startBtn && stopBtn && downloaderLog) {
    const result = typeof completion === 'boolean' ? { success: completion } : (completion || {});
    const summary = result.summary || {};
    const timestamp = new Date().toLocaleTimeString();
    if (result.protocolFailure) {
      downloaderLog.textContent += `[${timestamp}] ${t('❌ Download result could not be verified. Do not treat this run as complete; keep the output run report for diagnosis.')}\n`;
      setRunStatus(t('Not verified'), 'err');
    } else if (result.success) {
      downloaderLog.textContent += `[${timestamp}] ${t('✅ Download completed: {n} clip(s) met the requested quality.', { n: summary.succeeded })}\n`;
      setRunStatus(t('Completed'), 'ok');
    } else if (result.partial) {
      downloaderLog.textContent += `[${timestamp}] ${t('⚠️ {ok} met quality; {unavailable} quality unavailable; {failed} total failed. Use “Extract Failed Clips” and keep its quality settings file.', { ok: summary.succeeded ?? 0, unavailable: summary.qualityUnavailableCount ?? 0, failed: summary.failedCount ?? '?' })}\n`;
      setRunStatus(t('Finished with failures'), 'err');
    } else if (result.canceled) {
      downloaderLog.textContent += `[${timestamp}] ${t('⏹️ Download stopped by user.')}\n`;
      setRunStatus(t('Stopped'));
    } else {
      const exitDetail = Number.isInteger(result.code) ? t(' (exit code {code})', { code: result.code }) : '';
      downloaderLog.textContent += `[${timestamp}] ${t('❌ Downloader failed{detail}.', { detail: exitDetail })}\n`;
      setRunStatus(t('Failed'), 'err');
    }
    startBtn.disabled = false;
    stopBtn.disabled = true;
    stopBtn.textContent = t('Stop');
  }
});

// Each button is enabled only when it has something to do; the tooltip says why or why not.
function setRetryButton(button, label, enabled, tooltip) {
  button.textContent = label;
  button.disabled = !enabled;
  button.title = tooltip;
}

function updateRetryButtons(summary = null) {
  const failed = summary?.failedCount || 0;
  const ageRestricted = summary?.ageRestrictionCount || 0;
  // A stopped run (e.g. after a bot block) is resumable even when nothing failed yet.
  const canRetry = Boolean(summary) && (failed > 0 || summary.canceled);
  setRetryButton(retryFailedBtn, t('Retry Failed Clips'), canRetry, t(canRetry
    ? 'Run the same CSV into the same output folder again. Finished clips are checked and skipped; failed and missing clips download under their original names (e.g. 5.1.2).'
    : 'Available after a run that had failed clips or was stopped. It reruns the same CSV into the same folder, downloading only what is missing, under the original names.'));
  setRetryButton(extractRateLimitBtn, `${t('Extract Failed Clips')}${failed ? ` (${failed})` : ''}`, failed > 0, t(failed > 0
    ? 'Save a CSV listing every failed clip with its original name (e.g. 5.1.2) and error.'
    : 'Available after a run with failed clips. Saves a CSV listing each failed clip with its original name and error.'));
  setRetryButton(extractAgeRestrictionBtn, `${t('Extract Age Restriction Errors')}${ageRestricted ? ` (${ageRestricted})` : ''}`, ageRestricted > 0, t(ageRestricted > 0
    ? 'Save a CSV listing only the age-restricted clips, with their original names.'
    : 'Available after a run where some clips failed because the video is age-restricted.'));

  failuresBox.hidden = !canRetry;
  if (!canRetry) return;
  document.getElementById('downloader-failures-title').textContent = failed > 0
    ? (appLanguage === 'en' ? `${failed} clip${failed === 1 ? '' : 's'} failed` : t('{n} clip(s) failed', { n: failed }))
    : t('Run stopped before finishing');
  const reasons = [
    [summary.rateLimitCount, 'rate limited'], [ageRestricted, 'age-restricted'],
    [summary.qualityUnavailableCount, 'quality unavailable'], [summary.forbiddenCount, 'forbidden'],
    [summary.unavailableCount, 'video unavailable'], [summary.authenticationCount, 'sign-in required'],
    [summary.validationFailedCount, 'failed validation'], [summary.outputConflictCount, 'output conflict'],
    [summary.formatCount, 'format error'], [summary.otherErrorCount, 'other error'],
  ].filter(([count]) => count > 0).map(([count, label]) => `${count} ${t(label)}`);
  document.getElementById('downloader-failures-detail').textContent =
    `${reasons.length ? `${reasons.join(', ')}. ` : ''}${t('Retry reruns the same CSV and skips finished clips, or export the failed clips to a new CSV.')}`;
}
updateRetryButtons();

// Setup download error summary listener
window.electronAPI.onDownloadErrorSummary?.((summary) => {
  console.log('📊 [Download Error Summary]:', summary);
  updateRetryButtons(summary);
});

// Setup CapCut log listener
window.electronAPI.onCapcutLog?.((message) => {
  console.log('📥 [CapCut Log Received]:', message);
  if (capcutLog) {
    const timestamp = new Date().toLocaleTimeString();
    const line = `[${timestamp}] ${message.trim()}\n`;
    capcutLog.textContent += line;
    capcutLog.scrollTop = capcutLog.scrollHeight;
  }
});

console.log('✅ All IPC event listeners registered');

// ============================================================================
// TAB SWITCHING
// ============================================================================
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tabName = btn.getAttribute('data-tab');
    switchTab(tabName);
  });
});

function switchTab(tabName) {
  // Hide all tabs
  document.querySelectorAll('.tab-content').forEach(tab => {
    tab.classList.remove('active');
  });

  // Deactivate all buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });

  // Show selected tab
  document.getElementById(tabName).classList.add('active');

  // Activate selected button
  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

  console.log(`📑 Switched to tab: ${tabName}`);
}

// ============================================================================
// 5-SEC DOWNLOADER TOOL
// ============================================================================

// CSV Browse Button
document.getElementById('csv-browse-btn').addEventListener('click', async () => {
  console.log('🔵 CSV Browse button clicked');
  try {
    const result = await window.electronAPI.openFileDialog({
      filters: [{ name: t('CSV Files'), extensions: ['csv'] }],
    });
    console.log('✅ openFileDialog returned:', result);
    if (result.filePath) {
      csvPathInput.value = result.filePath;
      console.log('📝 CSV path set:', result.filePath);
      logDownloader(t('✓ CSV selected: {path}', { path: result.filePath }));
    }
  } catch (err) {
    console.error('❌ openFileDialog error:', err);
    logDownloader(t('❌ Error selecting file: {error}', { error: err.message }));
  }
});

// Output Folder Browse Button
document.getElementById('output-browse-btn').addEventListener('click', async () => {
  console.log('🔵 Output Folder Browse button clicked');
  try {
    const result = await window.electronAPI.openFolderDialog();
    console.log('✅ openFolderDialog returned:', result);
    if (result.folderPath) {
      outputPathInput.value = result.folderPath;
      console.log('📝 Output path set:', result.folderPath);
      logDownloader(t('✓ Output folder selected: {path}', { path: result.folderPath }));
    }
  } catch (err) {
    console.error('❌ openFolderDialog error:', err);
    logDownloader(t('❌ Error selecting folder: {error}', { error: err.message }));
  }
});

// Quality: "highest" disables the range selects (their values are kept for when it is turned off).
function setQualityControlsLocked(locked) {
  downloaderHighestInput.disabled = locked;
  downloaderResolutionInput.disabled = locked || downloaderHighestInput.checked;
  downloaderMinimumInput.disabled = locked || downloaderHighestInput.checked;
  downloaderReplaceInput.disabled = locked;
}

function syncQualityMode() {
  setQualityControlsLocked(false);
  downloaderQualityHint.textContent = t(downloaderHighestInput.checked ? QUALITY_HIGHEST_HINT : QUALITY_RANGE_HINT);
}
downloaderHighestInput.addEventListener('change', syncQualityMode);
syncQualityMode();  // the checkbox starts ticked in index.html

// Start Download
startBtn.addEventListener('click', () => {
  const csvPath = csvPathInput.value;
  const outputPath = outputPathInput.value;
  const clipSleepMin = parseFloat(clipSleepMinInput.value) || 1;
  const clipSleepMax = parseFloat(clipSleepMaxInput.value) || 2;
  const rowSleepMin = parseFloat(rowSleepMinInput.value) || 10;
  const rowSleepMax = parseFloat(rowSleepMaxInput.value) || 15;
  const highest = downloaderHighestInput.checked;
  // Highest is capped at 4K: 8K re-encodes are slow, hit the per-clip deadline, and few editors open them.
  const resolution = highest ? '2160' : downloaderResolutionInput.value;
  const minimum = highest ? '144' : (downloaderMinimumInput.value || '1080');
  const replaceExisting = downloaderReplaceInput.checked;
  if (resolution !== 'auto' && Number(minimum) > Number(resolution)) {
    logDownloader('❌ Minimum quality cannot exceed maximum quality. Adjust the quality settings.');
    return;
  }

  console.log('🔵 Start Download button clicked');
  console.log('   CSV Path:', csvPath);
  console.log('   Output Path:', outputPath);
  console.log('   Clip Sleep:', `${clipSleepMin}-${clipSleepMax}s`);
  console.log('   Row Sleep:', `${rowSleepMin}-${rowSleepMax}s`);

  if (!csvPath) {
    console.warn('❌ CSV path is empty');
    logDownloader('❌ Please select a CSV file');
    return;
  }

  if (!outputPath) {
    console.warn('❌ Output path is empty');
    logDownloader('❌ Please select an output folder');
    return;
  }

  lastDownloadRequest = { csvPath, outputPath };
  clearDownloaderLog();
  logDownloader(highest ? t('🚀 Starting 5-Sec Download — highest available quality, up to 4K')
    : t('🚀 Starting 5-Sec Download — strict quality: minimum {min}p, maximum {max}', { min: minimum, max: resolution === 'auto' ? t('best available') : `${resolution}p` }));
  updateRetryButtons();
  downloadRun = { total: null, ok: 0, skipped: 0, failed: 0 };
  renderDownloadRun();
  setRunStatus(t('Running'), 'running');
  startBtn.disabled = true;
  stopBtn.disabled = false;
  stopBtn.textContent = t('Stop');
  setQualityControlsLocked(true);

  // Call IPC to start download
  console.log('📤 Calling window.electronAPI.startDownload()');
  window.electronAPI.startDownload(csvPath, outputPath, clipSleepMin, clipSleepMax, rowSleepMin, rowSleepMax, resolution, minimum, replaceExisting)
    .then((result) => {
      console.log('✅ startDownload IPC returned:', result);
      if (!result.success) {
        logDownloader(`❌ ${result.error}`);
        setRunStatus(t('Failed to start'), 'err');
        startBtn.disabled = false;
        stopBtn.disabled = true;
        setQualityControlsLocked(false);
      }
    })
    .catch((err) => {
      console.error('❌ startDownload IPC error:', err);
      logDownloader(t('❌ Download failed: {error}', { error: err.message }));
      setRunStatus(t('Failed to start'), 'err');
      startBtn.disabled = false;
      stopBtn.disabled = true;
      setQualityControlsLocked(false);
    });
});

// Stop Download
stopBtn.addEventListener('click', () => {
  console.log('🔵 Stop Download button clicked');
  logDownloader('⏹️ Stop requested; waiting for the current clip to finish safely...');
  startBtn.disabled = true;
  stopBtn.disabled = true;
  stopBtn.textContent = t('Stopping...');
  setRunStatus(t('Stopping…'), 'running');
  window.electronAPI.stopDownload()
    .then((result) => {
      console.log('✅ stopDownload IPC returned:', result);
      if (!result.success) {
        logDownloader(`❌ ${result.error}`);
        startBtn.disabled = false;
        stopBtn.textContent = t('Stop');
      }
    })
    .catch((err) => {
      console.error('❌ stopDownload IPC error:', err);
      logDownloader(t('❌ Error stopping: {error}', { error: err.message }));
      startBtn.disabled = false;
      stopBtn.textContent = t('Stop');
    });
});

// Open Output Folder
document.getElementById('open-output-btn').addEventListener('click', () => {
  const outputPath = outputPathInput.value;
  console.log('🔵 Open Output Folder button clicked:', outputPath);
  
  if (!outputPath) {
    console.warn('❌ Output path is empty');
    logDownloader('❌ Please select an output folder first');
    return;
  }

  window.electronAPI.openFolder(outputPath)
    .then((result) => {
      console.log('✅ openFolder IPC returned:', result);
    })
    .catch((err) => {
      console.error('❌ openFolder IPC error:', err);
      logDownloader(t('❌ Error opening folder: {error}', { error: err.message }));
    });
});

// Retry: rerun the last CSV into the same folder; verified clips are skipped, so names stay as in the original run.
retryFailedBtn.addEventListener('click', () => {
  if (!lastDownloadRequest) return;
  csvPathInput.value = lastDownloadRequest.csvPath;
  outputPathInput.value = lastDownloadRequest.outputPath;
  startBtn.click();
});

// Extract every failed clip, regardless of root cause
extractRateLimitBtn.addEventListener('click', () => {
  console.log('🔵 Extract Failed Clips button clicked');
  logDownloader('📊 Extracting failed clips to CSV...');
  
  window.electronAPI.extractRateLimitErrors()
    .then((result) => {
      console.log('✅ extractRateLimitErrors IPC returned:', result);
      if (result.success) {
        logDownloader(t('✅ Failed clips saved to: {path}', { path: result.filePath }));
      } else {
        logDownloader(t('❌ Error: {error}', { error: result.error }));
      }
    })
    .catch((err) => {
      console.error('❌ extractRateLimitErrors IPC error:', err);
      logDownloader(t('❌ Failed to extract errors: {error}', { error: err.message }));
    });
});

// Extract Age Restriction Errors
extractAgeRestrictionBtn.addEventListener('click', () => {
  console.log('🔵 Extract Age Restriction Errors button clicked');
  logDownloader('📊 Extracting age restriction errors to CSV...');
  
  window.electronAPI.extractAgeRestrictionErrors()
    .then((result) => {
      console.log('✅ extractAgeRestrictionErrors IPC returned:', result);
      if (result.success) {
        logDownloader(t('✅ Age restriction errors saved to: {path}', { path: result.filePath }));
      } else {
        logDownloader(t('❌ Error: {error}', { error: result.error }));
      }
    })
    .catch((err) => {
      console.error('❌ extractAgeRestrictionErrors IPC error:', err);
      logDownloader(t('❌ Failed to extract errors: {error}', { error: err.message }));
    });
});

function logDownloader(message) {
  const timestamp = new Date().toLocaleTimeString();
  const line = `[${timestamp}] ${message}\n`;
  console.log(`📝 [Downloader Log]: ${message}`);
  downloaderLog.textContent += line;
  downloaderLog.scrollTop = downloaderLog.scrollHeight;
}

function clearDownloaderLog() {
  console.log('🗑️  Clearing downloader log');
  downloaderLog.textContent = '';
}

// Facebook link
document.getElementById('fb-link-downloader').addEventListener('click', (e) => {
  e.preventDefault();
  console.log('🔗 Opening Facebook link');
  window.electronAPI.openUrl('https://www.facebook.com/rhymx2k3/');
});

// ============================================================================
// CAPCUT SHUFFLE TOOL
// ============================================================================

let allCapcutProjects = {}; // {folderName: folderPath}
let capcutCovers = {}; // {folderName: draft_cover.jpg file URL or null}
let selectedProjects = {}; // {folderName: true/false}

// Browse CapCut Folder
document.getElementById('capcut-browse-btn').addEventListener('click', async () => {
  console.log('🔵 CapCut Browse button clicked');
  try {
    const result = await window.electronAPI.openFolderDialog();
    console.log('✅ openFolderDialog returned:', result);
    if (result.folderPath) {
      capcutFolderInput.value = result.folderPath;
      console.log('📝 CapCut path set:', result.folderPath);
      logCapcut(t('✓ CapCut folder selected: {path}', { path: result.folderPath }));
      await loadCapcutProjects(result.folderPath);
    }
  } catch (err) {
    console.error('❌ openFolderDialog error:', err);
    logCapcut(t('❌ Error selecting folder: {error}', { error: err.message }));
  }
});

// Refresh Projects
document.getElementById('capcut-refresh-btn').addEventListener('click', () => {
  const folderPath = capcutFolderInput.value;
  console.log('🔵 Refresh Projects button clicked:', folderPath);
  
  if (!folderPath) {
    console.warn('❌ Folder path is empty');
    logCapcut('❌ Please select a CapCut folder first');
    return;
  }
  logCapcut('🔄 Refreshing projects...');
  loadCapcutProjects(folderPath);
});

// Load CapCut Projects
async function loadCapcutProjects(folderPath) {
  try {
    console.log('📤 Calling window.electronAPI.scanCapcutProjects()');
    logCapcut('🔍 Scanning for CapCut projects...');
    const result = await window.electronAPI.scanCapcutProjects(folderPath);
    console.log('✅ scanCapcutProjects IPC returned:', result);

    if (result.projects && result.projects.length > 0) {
      console.log(`📊 Found ${result.projects.length} project(s)`);
      allCapcutProjects = {};
      capcutCovers = {};
      result.projects.forEach(project => {
        allCapcutProjects[project.name] = project.path;
        capcutCovers[project.name] = project.cover;
      });
      logCapcut(t('✓ Found {n} project(s)', { n: result.projects.length }));
      renderCapcutProjects();
    } else {
      console.warn('⚠️ No projects found');
      logCapcut(t('⚠️ No CapCut projects found in this folder'));
      capcutProjectsList.innerHTML = '';
    }
  } catch (err) {
    console.error('❌ scanCapcutProjects error:', err);
    logCapcut(t('❌ Error scanning projects: {error}', { error: err.message }));
  }
}

// Render Projects List
function renderCapcutProjects(filter = '') {
  capcutProjectsList.innerHTML = '';
  const filterLower = filter.toLowerCase();

  for (const [projectName, projectPath] of Object.entries(allCapcutProjects)) {
    if (!filterLower || projectName.toLowerCase().includes(filterLower)) {
      const projectDiv = document.createElement('div');
      projectDiv.className = 'project-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `project-${projectName}`;
      checkbox.checked = selectedProjects[projectName] || false;
      checkbox.addEventListener('change', () => {
        selectedProjects[projectName] = checkbox.checked;
      });

      const label = document.createElement('label');
      label.htmlFor = `project-${projectName}`;
      label.textContent = projectName;

      const cover = document.createElement('img');
      cover.className = 'project-cover';
      cover.alt = '';
      cover.loading = 'lazy';
      if (capcutCovers[projectName]) cover.src = capcutCovers[projectName];
      cover.addEventListener('click', () => checkbox.click());

      projectDiv.appendChild(checkbox);
      projectDiv.appendChild(cover);
      projectDiv.appendChild(label);
      capcutProjectsList.appendChild(projectDiv);
    }
  }
}

// Search Filter
capcutSearchInput.addEventListener('input', (e) => {
  const filterText = e.target.value;
  console.log('🔍 Search filter changed:', filterText);
  renderCapcutProjects(filterText);
});

// Process Projects
capcutProcessBtn.addEventListener('click', async () => {
  const selectedNames = Object.keys(selectedProjects).filter(name => selectedProjects[name]);

  console.log('🔵 Process Projects button clicked');
  console.log('   Selected projects:', selectedNames);

  if (selectedNames.length === 0) {
    console.warn('❌ No projects selected');
    logCapcut(t('❌ Please select at least one project'));
    return;
  }

  logCapcut(t('🚀 Processing {n} project(s)...', { n: selectedNames.length }));
  capcutProcessBtn.disabled = true;

  const cacheBust = capcutCacheBustCheckbox.checked;
  const projectPaths = selectedNames.map(name => allCapcutProjects[name]);

  console.log('📤 Calling window.electronAPI.processCapcutProjects()');
  console.log('   Cache bust:', cacheBust);
  console.log('   Project paths:', projectPaths);

  try {
    const result = await window.electronAPI.processCapcutProjects(projectPaths, cacheBust);
    console.log('✅ processCapcutProjects IPC returned:', result);

    if (result.success) {
      logCapcut(t('✅ Successfully processed {n} project(s)', { n: result.processedCount }));
      if (result.failed && result.failed.length > 0) {
        logCapcut('⚠️ Failed projects:');
        result.failed.forEach(f => logCapcut(`  - ${f}`));
      }
    } else {
      console.error('❌ Processing failed:', result.error);
      logCapcut(t('❌ Error: {error}', { error: result.error }));
    }
  } catch (err) {
    console.error('❌ processCapcutProjects IPC error:', err);
    logCapcut(t('❌ Processing failed: {error}', { error: err.message }));
  }

  capcutProcessBtn.disabled = false;
  
  // Clear all selections after processing
  selectedProjects = {};
  renderCapcutProjects(capcutSearchInput.value);
});

function logCapcut(message) {
  const timestamp = new Date().toLocaleTimeString();
  const line = `[${timestamp}] ${message}\n`;
  console.log(`📝 [CapCut Log]: ${message}`);
  capcutLog.textContent += line;
  capcutLog.scrollTop = capcutLog.scrollHeight;
}

// Facebook link
document.getElementById('fb-link-capcut').addEventListener('click', (e) => {
  e.preventDefault();
  console.log('🔗 Opening Facebook link');
  window.electronAPI.openUrl('https://www.facebook.com/rhymx2k3/');
});

document.getElementById('fb-link-render').addEventListener('click', (e) => {
  e.preventDefault();
  console.log('🔗 Opening Facebook link');
  window.electronAPI.openUrl('https://www.facebook.com/rhymx2k3/');
});

document.getElementById('fb-link-trimmer').addEventListener('click', (e) => {
  e.preventDefault();
  console.log('🔗 Opening Facebook link');
  window.electronAPI.openUrl('https://www.facebook.com/rhymx2k3/');
});

// ============================================================================
// AUTO ADD EFFECT & TITLE TOOL
// ============================================================================

let allEffectTitleProjects = {}; // {folderName: folderPath}
let selectedEffectTitleProjects = {}; // {folderName: true/false}

// DOM Elements for Effect & Title Tab
const effectTitleFolderInput = document.getElementById('effect-title-folder-path');
const effectTitleSearchInput = document.getElementById('effect-title-search-input');
const effectTitleProjectsList = document.getElementById('effect-title-projects-list');
const effectTitleLog = document.getElementById('effect-title-log');
const effectTitleProcessBtn = document.getElementById('effect-title-process-btn');
const effectTitleAddEffectCheckbox = document.getElementById('effect-title-add-effect');
const effectTitleAddTitleCheckbox = document.getElementById('effect-title-add-title');
const effectTitleTextSection = document.getElementById('effect-title-text-section');
const effectTitleExtractedSection = document.getElementById('effect-title-extracted-section');
const effectTitleTextInput = document.getElementById('effect-title-text-input');
const effectTitleExtractedOutput = document.getElementById('effect-title-extracted-output');

// Browse Effect & Title Folder
document.getElementById('effect-title-browse-btn').addEventListener('click', async () => {
  console.log('🔵 Effect & Title Browse button clicked');
  try {
    const result = await window.electronAPI.openFolderDialog();
    console.log('✅ openFolderDialog returned:', result);
    if (result.folderPath) {
      effectTitleFolderInput.value = result.folderPath;
      console.log('📝 Effect & Title path set:', result.folderPath);
      logEffectTitle(t('✓ CapCut folder selected: {path}', { path: result.folderPath }));
      await loadEffectTitleProjects(result.folderPath);
    }
  } catch (err) {
    console.error('❌ openFolderDialog error:', err);
    logEffectTitle(t('❌ Error selecting folder: {error}', { error: err.message }));
  }
});

// Refresh Effect & Title Projects
document.getElementById('effect-title-refresh-btn').addEventListener('click', () => {
  const folderPath = effectTitleFolderInput.value;
  console.log('🔵 Refresh Projects button clicked:', folderPath);
  
  if (!folderPath) {
    console.warn('❌ Folder path is empty');
    logEffectTitle('❌ Please select a CapCut folder first');
    return;
  }
  logEffectTitle('🔄 Refreshing projects...');
  loadEffectTitleProjects(folderPath);
});

// Load Effect & Title Projects
async function loadEffectTitleProjects(folderPath) {
  try {
    console.log('📤 Calling window.electronAPI.scanCapcutProjects()');
    logEffectTitle('🔍 Scanning for CapCut projects...');
    const result = await window.electronAPI.scanCapcutProjects(folderPath);
    console.log('✅ scanCapcutProjects IPC returned:', result);

    if (result.projects && result.projects.length > 0) {
      console.log(`📊 Found ${result.projects.length} project(s)`);
      allEffectTitleProjects = {};
      result.projects.forEach(project => {
        allEffectTitleProjects[project.name] = project.path;
      });
      logEffectTitle(t('✓ Found {n} project(s)', { n: result.projects.length }));
      renderEffectTitleProjects();
    } else {
      console.warn('⚠️ No projects found');
      logEffectTitle(t('⚠️ No CapCut projects found in this folder'));
      effectTitleProjectsList.innerHTML = '';
    }
  } catch (err) {
    console.error('❌ scanCapcutProjects error:', err);
    logEffectTitle(t('❌ Error scanning projects: {error}', { error: err.message }));
  }
}

// Render Effect & Title Projects List
function renderEffectTitleProjects(filter = '') {
  effectTitleProjectsList.innerHTML = '';
  const filterLower = filter.toLowerCase();

  for (const [projectName, projectPath] of Object.entries(allEffectTitleProjects)) {
    if (!filterLower || projectName.toLowerCase().includes(filterLower)) {
      const projectDiv = document.createElement('div');
      projectDiv.className = 'project-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `effect-title-project-${projectName}`;
      checkbox.checked = selectedEffectTitleProjects[projectName] || false;
      checkbox.addEventListener('change', () => {
        selectedEffectTitleProjects[projectName] = checkbox.checked;
      });

      const label = document.createElement('label');
      label.htmlFor = `effect-title-project-${projectName}`;
      label.textContent = projectName;

      projectDiv.appendChild(checkbox);
      projectDiv.appendChild(label);
      effectTitleProjectsList.appendChild(projectDiv);
    }
  }
}

// Effect & Title Search Filter
effectTitleSearchInput.addEventListener('input', (e) => {
  const filterText = e.target.value;
  console.log('🔍 Search filter changed:', filterText);
  renderEffectTitleProjects(filterText);
});

// Toggle Auto Add Title Checkbox
effectTitleAddTitleCheckbox.addEventListener('change', () => {
  console.log('🔲 Auto Add Title checkbox changed:', effectTitleAddTitleCheckbox.checked);
  if (effectTitleAddTitleCheckbox.checked) {
    effectTitleTextSection.style.display = 'block';
    effectTitleExtractedSection.style.display = 'block';
  } else {
    effectTitleTextSection.style.display = 'none';
    effectTitleExtractedSection.style.display = 'none';
    effectTitleTextInput.value = '';
    effectTitleExtractedOutput.textContent = '';
  }
});

// Extract Text from Input
effectTitleTextInput.addEventListener('input', () => {
  const inputText = effectTitleTextInput.value;
  console.log('📝 Text input changed, extracting...');
  
  if (!inputText.trim()) {
    effectTitleExtractedOutput.textContent = '';
    return;
  }

  // Extract lines containing at least 2 keywords: "Number" and ":"
  const keywords = [
    'Number',
    ':',
    '번호',
    'Número',
    'Numéro',
    '番号',];
  const lines = inputText.split('\n');
  const extractedLines = [];

  for (const line of lines) {
    let keywordCount = 0;
    for (const keyword of keywords) {
      if (line.includes(keyword)) {
        keywordCount++;
      }
    }
    if (keywordCount >= 2) {
      const trimmedLine = line.trim();
      if (trimmedLine) {
        extractedLines.push(trimmedLine);
      }
    }
  }

  // Display extracted lines
  if (extractedLines.length > 0) {
    effectTitleExtractedOutput.textContent = extractedLines.join('\n');
    console.log(`✅ Extracted ${extractedLines.length} line(s)`);
  } else {
    effectTitleExtractedOutput.textContent = t('(No lines match the criteria)');
  }
});

// Process Effect & Title Projects
effectTitleProcessBtn.addEventListener('click', async () => {
  const selectedNames = Object.keys(selectedEffectTitleProjects).filter(name => selectedEffectTitleProjects[name]);

  console.log('🔵 Process Effect & Title Projects button clicked');
  console.log('   Selected projects:', selectedNames);
  console.log('   Add Effect:', effectTitleAddEffectCheckbox.checked);
  console.log('   Add Title:', effectTitleAddTitleCheckbox.checked);
  console.log('   Log Markers Time:', document.getElementById('effect-title-log-markers-time').checked);
  
  // Safe null-check for skip intro checkbox
  const skipIntroCheckbox = document.getElementById('effect-title-skip-intro');
  console.log('   Skip Intro Checkbox Element:', skipIntroCheckbox);
  console.log('   Skip Intro Checkbox Checked:', skipIntroCheckbox?.checked);

  if (selectedNames.length === 0) {
    console.warn('❌ No projects selected');
    logEffectTitle(t('❌ Please select at least one project'));
    return;
  }

  if (effectTitleAddTitleCheckbox.checked && !effectTitleTextInput.value.trim()) {
    console.warn('❌ Title text is empty');
    logEffectTitle('❌ Please enter text for Auto Add Title');
    return;
  }

  logEffectTitle(t('🚀 Processing {n} project(s)...', { n: selectedNames.length }));
  effectTitleProcessBtn.disabled = true;

  const projectPaths = selectedNames.map(name => allEffectTitleProjects[name]);
  const addEffect = effectTitleAddEffectCheckbox.checked;
  const addTitle = effectTitleAddTitleCheckbox.checked;
  const logMarkersTime = document.getElementById('effect-title-log-markers-time').checked;
  const skipIntro = skipIntroCheckbox?.checked || false;
  const titleText = addTitle ? effectTitleTextInput.value : '';

  console.log('📤 Calling window.electronAPI.processEffectTitle()');
  console.log('   Add Effect:', addEffect);
  console.log('   Add Title:', addTitle);
  console.log('   Log Markers Time:', logMarkersTime);
  console.log('   Skip Intro (final value):', skipIntro);
  console.log('   Project paths:', projectPaths);
  
  logEffectTitle(t('📝 Skip Intro enabled: {value}', { value: skipIntro }));

  try {
    const result = await window.electronAPI.processEffectTitle(projectPaths, addEffect, addTitle, titleText, logMarkersTime, skipIntro);
    console.log('✅ processEffectTitle IPC returned:', result);

    if (result.success) {
      logEffectTitle(t('✅ Successfully processed {n} project(s)', { n: result.processedCount }));
      if (result.failed && result.failed.length > 0) {
        logEffectTitle('⚠️ Failed projects:');
        result.failed.forEach(f => logEffectTitle(`  - ${f}`));
      }
    } else {
      console.error('❌ Processing failed:', result.error);
      logEffectTitle(t('❌ Error: {error}', { error: result.error }));
    }
  } catch (err) {
    console.error('❌ processEffectTitle IPC error:', err);
    logEffectTitle(t('❌ Processing failed: {error}', { error: err.message }));
  }

  effectTitleProcessBtn.disabled = false;
  
  // Clear all selections after processing
  selectedEffectTitleProjects = {};
  renderEffectTitleProjects(effectTitleSearchInput.value);
});

function logEffectTitle(message) {
  const timestamp = new Date().toLocaleTimeString();
  const line = `[${timestamp}] ${message}\n`;
  console.log(`📝 [Effect & Title Log]: ${message}`);
  effectTitleLog.textContent += line;
  effectTitleLog.scrollTop = effectTitleLog.scrollHeight;
}

// Facebook link
document.getElementById('fb-link-effect-title').addEventListener('click', (e) => {
  e.preventDefault();
  console.log('🔗 Opening Facebook link');
  window.electronAPI.openUrl('https://www.facebook.com/rhymx2k3/');
});

console.log('✅ Tools Handler fully initialized');
