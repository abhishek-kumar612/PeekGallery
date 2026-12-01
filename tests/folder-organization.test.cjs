const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadModule(storage) {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/folderOrganization.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  class File {
    async text() { return storage.value; }
    write(value) { storage.value = value; }
  }
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => ({ File, Paths: { document: 'document' } }) });
  return exports;
}

test('pinned folders retain pin order after reload and normal sorting stays between pinned and hidden', async () => {
  const storage = {};
  const library = loadModule(storage);
  let value = await library.loadFolderOrganization();
  value = library.toggleFolderAction(value, 'Camera', 'pin');
  value = library.toggleFolderAction(value, 'Downloads', 'pin');
  value = library.toggleFolderAction(value, 'Hidden', 'hide');
  library.saveFolderOrganization(value);

  const reloaded = loadModule(storage);
  const saved = await reloaded.loadFolderOrganization();
  const folders = ['all', 'Camera', 'Downloads', 'Hidden', 'Movies', 'Recordings'];
  assert.deepEqual(Array.from(reloaded.organizeFolders(folders, (name) => name, saved)), ['all', 'Camera', 'Downloads', 'Movies', 'Recordings', 'Hidden']);
  assert.deepEqual(Array.from(reloaded.organizeFolders([...folders].reverse(), (name) => name, saved)), ['all', 'Camera', 'Downloads', 'Recordings', 'Movies', 'Hidden']);
});

test('All stays first and ignores folder actions and saved pin or hide entries', async () => {
  const { loadFolderOrganization, organizeFolders, toggleFolderAction } = loadModule({ value: '{"pinned":["B","all"],"hidden":["all"]}' });
  const saved = await loadFolderOrganization();
  assert.deepEqual(Array.from(saved.pinned), ['B']);
  assert.equal(saved.hidden.length, 0);
  assert.equal(toggleFolderAction(saved, 'all', 'hide'), saved);
  assert.equal(toggleFolderAction(saved, 'all', 'pin'), saved);
  assert.deepEqual(Array.from(organizeFolders(['A', 'B', 'all'], (name) => name, saved)), ['all', 'B', 'A']);
});

test('pinning a hidden folder restores it and unpinning returns it to regular sorting', () => {
  const { toggleFolderAction, organizeFolders } = loadModule({});
  const folders = ['A', 'B', 'C'];
  const hidden = toggleFolderAction({ pinned: [], hidden: [] }, 'B', 'hide');
  assert.deepEqual(Array.from(organizeFolders(folders, (name) => name, hidden)), ['A', 'C', 'B']);
  const pinned = toggleFolderAction(hidden, 'B', 'pin');
  assert.deepEqual(Array.from(organizeFolders(folders, (name) => name, pinned)), ['B', 'A', 'C']);
  const restored = toggleFolderAction(pinned, 'B', 'pin');
  assert.deepEqual(Array.from(organizeFolders(folders, (name) => name, restored)), folders);
  const unhidden = toggleFolderAction(hidden, 'B', 'hide');
  assert.deepEqual(Array.from(organizeFolders(folders, (name) => name, unhidden)), folders);
});

test('hiding a pinned folder clears its pin and persists only the hidden state', async () => {
  const storage = {};
  const library = loadModule(storage);
  const pinned = library.toggleFolderAction({ pinned: ['A'], hidden: [] }, 'B', 'pin');
  library.saveFolderOrganization(library.toggleFolderAction(pinned, 'B', 'hide'));

  const reloaded = await loadModule(storage).loadFolderOrganization();
  assert.deepEqual(Array.from(reloaded.pinned), ['A']);
  assert.deepEqual(Array.from(reloaded.hidden), ['B']);
});
