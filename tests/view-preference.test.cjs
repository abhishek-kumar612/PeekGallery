const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadPreferences(storage) {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/viewPreference.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  class File {
    async text() { if (storage.value === undefined) throw new Error('missing'); return storage.value; }
    write(value) { storage.value = value; }
  }
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => ({ File, Paths: { document: 'document' } }) });
  return exports;
}

test('older preferences retain their values and default to fit', async () => {
  const preferences = loadPreferences({ value: JSON.stringify({ view: 'list', columns: 3, order: 'desc' }) });
  const value = await preferences.loadFolderSettings();
  assert.equal(value.view, 'list');
  assert.equal(value.columns, 3);
  assert.equal(value.order, 'desc');
  assert.equal(value.playbackFit, 'contain');
});

test('playback display persists and reads wait for pending saves', async () => {
  const storage = {};
  const preferences = loadPreferences(storage);
  const settings = { view: 'grid', columns: 2, order: 'asc', playbackFit: 'cover' };
  const saving = preferences.saveFolderSettings(settings);
  assert.equal((await preferences.loadFolderSettings()).playbackFit, 'cover');
  await saving;
  assert.equal((await loadPreferences(storage).loadFolderSettings()).playbackFit, 'cover');
});
