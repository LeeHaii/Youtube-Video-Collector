const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { FEED_URL, createUpdater } = require('../src/app-updater');

function fakeUpdater() {
  const updater = new EventEmitter();
  updater.checks = 0;
  updater.installs = 0;
  updater.setFeedURL = (options) => { updater.feed = options.url; };
  updater.checkForUpdates = () => { updater.checks += 1; updater.emit('checking-for-update'); };
  updater.quitAndInstall = () => { updater.installs += 1; };
  return updater;
}

test('unsupported builds never touch Squirrel', () => {
  const autoUpdater = fakeUpdater();
  const updater = createUpdater({ autoUpdater, supported: false, currentVersion: '1.0.2', onStatus() {} });
  updater.start();
  updater.check();
  updater.install();
  assert.equal(autoUpdater.feed, undefined);
  assert.equal(autoUpdater.checks + autoUpdater.installs, 0);
  assert.deepEqual(updater.status(), { state: 'unsupported', currentVersion: '1.0.2' });
});

test('walks check, download and install, without double checks', () => {
  const autoUpdater = fakeUpdater();
  const seen = [];
  const timers = [];
  const updater = createUpdater({
    autoUpdater, supported: true, currentVersion: '1.0.2', onStatus: (s) => seen.push(s.state),
    setTimer: (fn, ms) => timers.push(['once', ms]), setRepeat: (fn, ms) => timers.push(['every', ms]),
  });
  assert.equal(autoUpdater.feed, FEED_URL);
  updater.start();
  assert.deepEqual(timers.map(([kind]) => kind), ['once', 'every']);

  updater.install();
  assert.equal(autoUpdater.installs, 0, 'nothing to install yet');
  updater.check();
  updater.check();
  assert.equal(autoUpdater.checks, 1, 'second check ignored while checking');
  autoUpdater.emit('update-available');
  autoUpdater.emit('update-downloaded', {}, '', '1.0.3');
  updater.check();
  assert.equal(autoUpdater.checks, 1, 'no check once an update is ready');
  assert.deepEqual(updater.status(), { state: 'ready', version: '1.0.3', currentVersion: '1.0.2' });
  updater.install();
  assert.equal(autoUpdater.installs, 1);
  assert.deepEqual(seen, ['checking', 'downloading', 'ready']);
});

test('an error allows the next check', () => {
  const autoUpdater = fakeUpdater();
  const updater = createUpdater({ autoUpdater, supported: true, currentVersion: '1.0.2', onStatus() {} });
  updater.check();
  autoUpdater.emit('error', new Error('offline'));
  assert.deepEqual(updater.status(), { state: 'error', error: 'offline', currentVersion: '1.0.2' });
  updater.check();
  assert.equal(autoUpdater.checks, 2);
});
