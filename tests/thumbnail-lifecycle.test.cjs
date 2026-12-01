const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadQueue() {
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/thumbnails.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const releases = [];
  const loads = [];
  const mockVideo = {
    createVideoPlayer() {
      const id = loads.length;
      let resolveLoad;
      const load = new Promise((resolve) => { resolveLoad = resolve; });
      loads.push(resolveLoad);
      return {
        replaceAsync: () => load,
        generateThumbnailsAsync: async () => [{ id }],
        release: () => releases.push(id),
      };
    },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, require: () => mockVideo, console, AbortController });
  return { queue: exports, loads, releases };
}

test('limits players and removes a cancelled queued thumbnail', async () => {
  const { queue, loads, releases } = loadQueue();
  const first = queue.getVideoThumbnail('one', 'one');
  const second = queue.getVideoThumbnail('two', 'two');
  const controller = new AbortController();
  const third = queue.getVideoThumbnail('three', 'three', controller.signal);
  const cancelled = assert.rejects(third, /cancelled/);

  assert.equal(loads.length, 2);
  controller.abort();
  await cancelled;
  loads[0]();
  loads[1]();
  await Promise.all([first, second]);
  assert.equal(loads.length, 2);
  assert.equal(releases.length, 2);
});

test('releases a player when its active thumbnail request is cancelled', async () => {
  const { queue, loads, releases } = loadQueue();
  const controller = new AbortController();
  const request = queue.getVideoThumbnail('one', 'one', controller.signal);
  const cancelled = assert.rejects(request, /cancelled/);
  controller.abort();
  loads[0]();
  await cancelled;
  assert.deepEqual(releases, [0]);
  assert.equal(queue.getCachedVideoThumbnail('one'), undefined);
});

test('limits thumbnail decoding during playback and resumes the queue when playback closes', async () => {
  const { queue, loads, releases } = loadQueue();
  const restore = queue.limitThumbnailWorkDuringPlayback();
  const first = queue.getVideoThumbnail('one', 'one');
  const second = queue.getVideoThumbnail('two', 'two');
  assert.equal(loads.length, 1);

  restore();
  assert.equal(loads.length, 2);
  loads[0]();
  loads[1]();
  await Promise.all([first, second]);
  assert.equal(releases.length, 2);
});
