const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/media.js'), 'utf8');

async function load(name, type, dimensions) {
  const dom = {
    el: (tag) => ({
      ...dimensions,
      style: {},
      getBoundingClientRect: () => dimensions.layout || {},
      remove() {},
      removeAttribute() {},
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
  const URL = { createObjectURL: (blob) => 'blob:' + blob.type, revokeObjectURL() {} };
  const document = { body: { append() {} } };
  vm.runInNewContext(source, { LumaForge, URL, document, setTimeout, clearTimeout });
  const library = LumaForge.createLibrary(new Map());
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
