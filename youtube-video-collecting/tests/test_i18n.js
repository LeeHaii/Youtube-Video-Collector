const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { I18N_VI, t, translateText } = require('../src/i18n.js');

test('every t() key used by the UI scripts has a Vietnamese entry', () => {
  for (const file of ['renderer.js', 'tools-handler.js', 'ublock-controls.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8');
    for (const [, literal] of source.matchAll(/\bt\('((?:[^'\\]|\\.)*)'/g)) {
      const key = literal.replace(/\\n/g, '\n').replace(/\\'/g, "'");
      assert.ok(key in I18N_VI, `${file}: missing translation for ${JSON.stringify(key)}`);
    }
  }
});

test('translations are unique so on-screen text can switch back to English', () => {
  const seen = new Map();
  for (const [en, vi] of Object.entries(I18N_VI)) {
    assert.ok(!seen.has(vi), `"${en}" and "${seen.get(vi)}" share the translation "${vi}"`);
    seen.set(vi, en);
  }
});

test('t() falls back to English and fills placeholders', () => {
  assert.equal(t('Error: {error}', { error: 'x' }), 'Error: x');
  assert.equal(t('not in the dictionary'), 'not in the dictionary');
  assert.equal(translateText('  Next Row\n'), '  Next Row\n');
  assert.equal(translateText('  Hàng tiếp theo '), '  Next Row ');
});
