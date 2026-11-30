const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function createStore(storage) {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/favourites.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  class File {
    get exists() { return storage.value !== undefined; }
    async text() { return storage.value; }
    write(value) { if (storage.fail) throw new Error('write failed'); storage.value = value; }
  }
  const exports = {};
  vm.runInNewContext(code, { exports, require: (name) => name === 'react' ? { useEffect() {}, useSyncExternalStore: (_, get) => get() } : { File, Paths: { document: 'document' } } });
  return exports;
}

test('favourites persist across reloads and queued toggles', async () => {
  const storage = {};
  const store = createStore(storage);
  const one = { id: '1', uri: 'file://one' };
  const two = { id: '2', uri: 'file://two' };
  await Promise.all([store.toggleFavourite(one), store.toggleFavourite(two), store.toggleFavourite(one)]);
  assert.deepEqual(JSON.parse(storage.value), [two]);
  const reloaded = createStore(storage);
  await reloaded.loadFavourites();
  assert.equal(reloaded.useFavourites().videos[0].id, '2');
  await reloaded.toggleFavourite(two);
  assert.deepEqual(JSON.parse(storage.value), []);
});

test('failed writes and invalid data do not overwrite saved favourites', async () => {
  const storage = { value: JSON.stringify([{ id: '1', uri: 'file://one' }]), fail: true };
  const store = createStore(storage);
  await assert.rejects(store.toggleFavourite({ id: '2', uri: 'file://two' }));
  assert.equal(JSON.parse(storage.value)[0].id, '1');
  const damaged = { value: 'invalid json' };
  const invalidStore = createStore(damaged);
  await assert.rejects(invalidStore.toggleFavourite({ id: '2', uri: 'file://two' }));
  assert.equal(damaged.value, 'invalid json');
});
