const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/media.js'), 'utf8');

function createLibrary(dimensions, indexedDB, paints = new Map()) {
  const revoked = [];
  const dom = {
    tell() {},
    el: (tag) => ({
      style: {},
      getBoundingClientRect: () => dimensions.layout || {},
      remove() {},
      removeAttribute() {},
      ...dimensions,
      set src(url) {
        this.url = url;
        if (tag === 'video') this.onloadeddata();
        else this.onload();
      },
    }),
    canvas: (width, height) => ({
      width,
      height,
      getContext() {
        return { drawImage: (...args) => (this.draw = args) };
      },
      toDataURL: () => width + 'x' + height,
    }),
  };
  const LumaForge = { dom };
  const URL = { createObjectURL: (blob) => 'blob:' + blob.type, revokeObjectURL: (url) => revoked.push(url) };
  const document = { body: { append() {} } };
  vm.runInNewContext(source, { LumaForge, URL, document, indexedDB, setTimeout, clearTimeout });
  return { library: LumaForge.createLibrary(paints), revoked };
}

async function load(name, type, dimensions) {
  const { library } = createLibrary(dimensions);
  const file = Object.assign(new Blob([], { type }), { name });
  await library.loadAsset(file, 'local:' + name, true);
  return library.sourceOf('local:' + name);
}

test('SVG imports preserve proportions by default with either a MIME type or an extension', async () => {
  for (const [name, type] of [['logo', 'image/svg+xml'], ['logo.SVG', '']]) {
    const asset = await load(name, type, { naturalWidth: 400, naturalHeight: 800 });
    assert.equal(asset.defaultFit, 'contain');
    assert.equal(asset.node.url, 'blob:image/svg+xml');
    assert.equal(asset.thumb, '75x150');
    assert.deepEqual(asset.still.draw, [asset.node, 0, 0, 75, 150]);
  }
});

test('viewBox-only SVGs use precise layout proportions when intrinsic dimensions round', async () => {
  const asset = await load('portrait.svg', 'image/svg+xml', {
    naturalWidth: 84,
    naturalHeight: 150,
    layout: { width: 607.5, height: 1080 },
  });
  assert.equal(asset.width / asset.height, 9 / 16);
  assert.equal(asset.thumb, '84x150');
});

test('photos and video keep fill mapping while thumbnails use the intrinsic aspect ratio', async () => {
  const photo = await load('photo.png', 'image/png', { naturalWidth: 512, naturalHeight: 512 });
  const video = await load('clip.mp4', 'video/mp4', { videoWidth: 1920, videoHeight: 1080 });
  assert.equal(photo.defaultFit, 'fill');
  assert.equal(video.defaultFit, 'fill');
  assert.equal(photo.thumb, '150x150');
  assert.equal(video.thumb, '240x135');
});

test('a very wide banner retains at least one row of pixels', async () => {
  const asset = await load('line.svg', 'image/svg+xml', { naturalWidth: 1000, naturalHeight: 1 });
  assert.equal(asset.thumb, '240x1');
});

test('removal waits for storage and keeps a video usable if deletion fails', async () => {
  const key = 'local:loop.mp4', events = [];
  let fail = true;
  const indexedDB = {
    open() {
      const request = { result: {
        transaction(name, mode) {
          assert.equal(name, 'files');
          assert.equal(mode, 'readwrite');
          const transaction = { objectStore: () => ({
            delete(id) {
              assert.equal(id, key);
              queueMicrotask(() => fail ? transaction.onabort(Error('aborted')) : transaction.oncomplete());
              return {};
            },
          }) };
          return transaction;
        },
      } };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  const { library, revoked } = createLibrary({
    videoWidth: 64, videoHeight: 32,
    pause: () => events.push('pause'),
    removeAttribute: (name) => events.push(name),
    load: () => events.push('load'),
  }, indexedDB);
  await library.loadAsset({ type: 'video/mp4' }, key, true);
  const asset = library.sourceOf(key);
  library.favorites.add(key);
  await assert.rejects(library.removeAsset(key, asset), /aborted/);
  assert.equal(library.sourceOf(key), asset);
  assert.ok(library.favorites.has(key));
  assert.deepEqual(events, []);
  assert.deepEqual(revoked, []);
  fail = false;
  assert.equal(await library.removeAsset(key, asset), true);
  assert.deepEqual(events, ['pause', 'src', 'load']);
  assert.deepEqual(revoked, [asset.url]);
  assert.equal(library.sourceOf(key), undefined);
  assert.equal(library.favorites.has(key), false);
  assert.equal(library.status([key]), 'Missing media');
  assert.equal(await library.removeAsset(key, asset), false);
});

test('session-only removal protects built-ins and rejects stale confirmations after replacement', async () => {
  const key = 'local:photo.png', file = { type: 'image/png' };
  const paints = new Map([['Test Grid', { draw() {} }]]);
  const { library, revoked } = createLibrary({ naturalWidth: 20, naturalHeight: 10 }, undefined, paints);
  assert.equal(await library.removeAsset('Test Grid', library.sourceOf('Test Grid')), false);
  await library.loadAsset(file, key);
  const previous = library.sourceOf(key);
  await library.loadAsset(file, key);
  const current = library.sourceOf(key);
  assert.ok(current.volatile);
  assert.equal(await library.removeAsset(key, previous), false);
  assert.equal(library.sourceOf(key), current);
  assert.equal(await library.removeAsset(key, current), true);
  assert.equal(revoked.length, 2);
  assert.equal(library.entries().length, 1);
  assert.ok(library.sourceOf('Test Grid'));
});
