const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

test('video queries skip invalid pages without losing the next playable candidate or cursor', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/media.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const video = { uri: 'file://clip.mp4', mediaType: 'video', duration: 5, width: 720, height: 1280, filename: 'clip.mp4' };
  const queries = [];
  const pages = [
    { assets: [{ ...video, duration: 0 }], totalCount: 4, endCursor: '1', hasNextPage: true },
    { assets: [{ ...video, filename: 'old.WMV' }, video], totalCount: 4, endCursor: '3', hasNextPage: true },
  ];
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (name) => name === 'react-native' ? { Platform: { OS: 'android' } } : {
      async getAssetsAsync(options) { queries.push(options); return pages.shift(); },
    },
  });

  const result = await exports.getFolderVideos(undefined, undefined, 1);
  assert.equal(queries[1].after, '1');
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0], video);
  assert.equal(result.skippedCount, 2);
  assert.equal(result.endCursor, '3');
  assert.equal(result.hasNextPage, true);
});
