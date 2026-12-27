const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Keep a deterministic animation clock and record canvas draws in all three views.
function stage() {
  let now = 0, frame, preview = true;
  const document = { createElement: element, body: { classList: { contains: () => preview } } };
  function element() {
    const node = {
      ownerDocument: document,
      style: {},
      children: [],
      getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
      setAttribute() {},
      prepend(child) { child.parentElement = this; this.children.unshift(child); },
      append(child) { child.parentElement = this; this.children.push(child); },
      remove() { this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1); },
      getContext: () => ctx,
    };
    const ctx = {
      canvas: node,
      save() {}, restore() {}, beginPath() {}, clip() {},
      moveTo() {}, lineTo() {}, closePath() {}, fillRect() {}, fill() {},
      setTransform(...matrix) { this.matrix = matrix; },
      rect(...args) { node.clip = args; },
      clearRect() { node.source = null; node.triangles = []; },
      drawImage(src, ...args) {
        if (args.length === 2 && this.globalCompositeOperation === 'destination-in') {
          node.mask = [src, ...args];
          return;
        }
        if (args.length === 8)
          node.triangles.push({ matrix: this.matrix, left: args[4], right: args[4] + args[6] });
        node.source = src.source;
        node.image = args;
      },
    };
    return node;
  }
  const window = { requestAnimationFrame(cb) { frame = cb; }, cancelAnimationFrame() {} };
  const context = vm.createContext({ document, window, performance: { now: () => now } });
  const nodes = {};
  const $ = (id) => (nodes[id] ??= element());
  $('speed').value = 2;
  const app = vm.runInContext(read('geometry') + '\nLumaForge', context);
  app.dom = { $, icon: () => '', canvas: (width, height) => Object.assign(element(), { width, height }) };
  function read(name) {
    return fs.readFileSync(path.join(__dirname, '../js/' + name + '.js'), 'utf8');
  }
  for (const file of ['mapping', 'project', 'beat', 'warp', 'effects', 'renderer'])
    vm.runInContext(read(file), context, { filename: file + '.js' });

  const project = app.project.createProject();
  const { state } = project;
  state.surfaces = [app.project.shape('Screen', app.geometry.rect)];
  const movies = new Map();
  state.scenes = ['A', 'B', 'C'].map((source) => {
    const node = {
      tagName: 'VIDEO', source, readyState: 2, videoWidth: 800, videoHeight: 600,
      async play() { this.paused = false; },
      pause() { this.paused = true; },
    };
    movies.set(source, { node, width: 800, height: 600 });
    return { name: source, looks: [app.project.look(source)] };
  });
  const library = { sourceOf: (id) => movies.get(id), imported: () => movies };
  const levels = app.beat.empty();
  const audio = { mode: 'demo', sample: () => levels, onframe() {}, setPlaying() {} };
  const renderer = app.createRenderer(project, library, audio);
  const body = element();
  renderer.setOutput({ ...window, document: { body } });
  function go(index, type, seconds = 2) {
    renderer.beginTransition(project.scene(), type, seconds);
    state.current = index;
    renderer.place();
    renderer.paint();
    renderer.syncVideo();
  }
  return {
    go, renderer, state, levels, mapping: app.mapping,
    video: (id) => movies.get(id).node,
    views: [$('art'), $('solo').children[0], body.children[0]],
    advance(ms) { now += ms; frame(); },
    closePreview() { preview = false; },
  };
}
const sources = (root) => root.children.map((layer) => layer.children[0].source);
const styles = (root, prop) => root.children.map((layer) => layer.style[prop]);

test('crossfade shares live video, uses real seconds and freezes on Space across all views', () => {
  const { go, video, renderer, views, advance, levels, closePreview } = stage();
  const ticks = [];
  renderer.onTick = (...args) => ticks.push(args);
  go(1, 'crossfade');
  assert.equal(video('A').playbackRate, 2);
  assert.equal(video('A').paused, false);
  assert.equal(video('B').paused, false);
  advance(500);
  for (const view of views) {
    assert.deepEqual(sources(view), ['A', 'B']);
    assert.deepEqual(styles(view, 'opacity'), [0.75, 0.25]);
    assert.equal(view.children[1].style.mixBlendMode, 'plus-lighter');
  }
  renderer.blackout(true);
  assert.deepEqual(views.map((v) => v.style.visibility), ['', 'hidden', 'hidden']);
  renderer.toggle();
  assert.equal(renderer.playing, false);
  advance(4000);
  assert.deepEqual(ticks, [[0.5, levels, true, 'demo'], [4, levels, false, 'demo']]);
  assert.equal(video('A').paused, true);
  assert.equal(video('B').paused, true);
  assert.deepEqual(styles(views[0], 'opacity'), [0.75, 0.25]);
  renderer.toggle();
  closePreview();
  advance(1500);
  for (const view of views) {
    assert.deepEqual(sources(view), ['B']);
    assert.deepEqual(styles(view, 'opacity'), ['']);
    assert.deepEqual(styles(view, 'mixBlendMode'), ['']);
  }
  assert.equal(video('A').paused, true);
  assert.equal(video('B').paused, false);
  assert.equal(views[2].style.visibility, 'hidden');
  renderer.blackout(false);
  assert.equal(views[2].style.visibility, '');
});

test('fade through black, interrupted wipe and cut discard old layers and playback', () => {
  const { go, advance, views, video } = stage();
  go(1, 'black');
  advance(1000);
  for (const view of views) assert.deepEqual(styles(view, 'opacity'), [0, 0]);
  go(2, 'wipe');
  advance(500);
  assert.equal(video('A').paused, true);
  for (const view of views) {
    assert.deepEqual(sources(view), ['B', 'C']);
    assert.deepEqual(styles(view, 'clipPath'), ['inset(0 0 0 25%)', 'inset(0 75% 0 0)']);
  }
  go(0, 'cut');
  for (const view of views) {
    assert.deepEqual(sources(view), ['A']);
    assert.deepEqual(styles(view, 'clipPath'), ['']);
  }
  assert.equal(video('B').paused, true);
  assert.equal(video('C').paused, true);
});

test('slide crops overscan inside a fixed, mapped frame and cancels without residual offsets', () => {
  const { go, advance, renderer, views: [editor], state } = stage();
  for (const sc of state.scenes) sc.looks[0].fit = 'cover';
  go(1, 'slide');
  advance(500);
  const [a, b] = editor.children.map((layer) => layer.children[0]);
  assert.equal(a.style.transform, b.style.transform);
  assert.deepEqual(a.clip, [-480, 0, 1920, 1080]);
  assert.deepEqual(b.clip, [1440, 0, 1920, 1080]);
  assert.equal(a.image[0], -480);
  assert.equal(b.image[0], 1440);
  renderer.cancelTransition();
  advance(16);
  assert.deepEqual(sources(editor), ['B']);
  assert.equal(b.image[0], 0);
});

test('slide boundaries bend with a deformed mesh while the mask stays fixed', () => {
  const { go, advance, video, mapping, state, views: [editor] } = stage();
  const surface = state.surfaces[0];
  surface.mesh = { n: 2, points: mapping.grid(2) };
  surface.mesh.points[4] = [0.7, 0.5];
  surface.masks = [{ points: [[0, 0], [0.1, 0], [0, 0.1]], feather: 0, invert: false }];
  // Exercise normalized image sampling and an overscanned video side by side.
  Object.assign(video('A'), { tagName: 'IMG', width: 800, height: 600 });
  surface.span = [0.25, 0.75];
  for (const sc of state.scenes) sc.looks[0].fit = 'span';
  go(1, 'slide');
  const [a, b] = editor.children.map((layer) => layer.children[0]);
  const stencil = a.mask[0];
  advance(1000);
  assert.equal(Math.max(...a.triangles.map((t) => t.right)), 0.5);
  assert.equal(Math.min(...b.triangles.map((t) => t.left)), 0.5);
  for (const plane of [a, b]) {
    // A rectangular destination clip at 50% would cut off the displaced center.
    assert.equal(plane.clip, undefined);
    assert.ok(plane.triangles.some(({ matrix: [m, , n, , x], left, right }) =>
      left <= 0.5 && right >= 0.5 && Math.abs((m + n) / 2 + x - 0.7 * plane.width) < 0.001));
    assert.equal(plane.mask[0], stencil);
    assert.deepEqual(plane.mask.slice(1), [0, 0]);
  }
});

test('zero duration, paused scene changes and project replacement leave one live layer', () => {
  const { go, renderer, views, state } = stage();
  go(1, 'crossfade', 0);
  for (const view of views) assert.deepEqual(sources(view), ['B']);
  renderer.toggle();
  go(2, 'slide');
  for (const view of views) assert.deepEqual(sources(view), ['C']);
  renderer.toggle();
  go(0, 'black');
  state.scenes = structuredClone(state.scenes);
  renderer.place();
  renderer.paint();
  for (const view of views) assert.deepEqual(sources(view), ['A']);
});

test('video trim, rate and temporary hold share one transport across all views', () => {
  const { renderer, state, advance, video, go } = stage();
  const a = video('A');
  Object.assign(a, { currentTime: 0, duration: 10 });
  state.clips = [{ src: 'A', start: 2, end: 5, rate: 1.5, loop: true }];
  renderer.syncVideo();
  assert.equal(a.playbackRate, 3);
  assert.equal(a.currentTime, 2);
  assert.equal(a.loop, false);
  a.currentTime = 5.2;
  advance(30);
  assert.equal(a.currentTime, 2);
  renderer.controlVideo(a, 'toggle');
  assert.equal(a.paused, true);
  renderer.controlVideo(a, 'seek', 3.5);
  renderer.toggle();
  renderer.toggle();
  assert.equal(a.paused, true);
  assert.equal(a.currentTime, 3.5);
  renderer.controlVideo(a, 'toggle');
  assert.equal(a.paused, false);
  go(1, 'wipe');
  a.currentTime = 5.2;
  advance(40);
  assert.equal(a.currentTime, 2);
  advance(2000);
  assert.equal(a.paused, true);
  assert.equal(video('B').paused, false);
  assert.equal(video('B').loop, true);
});

test('play once holds the out point through refresh, then replays on request or reuse', () => {
  const { renderer, state, advance, video, go } = stage();
  const a = video('A');
  Object.assign(a, { currentTime: 0, duration: 10 });
  state.clips = [{ src: 'A', start: 1, end: 4, rate: 0.5, loop: false }];
  renderer.syncVideo();
  a.currentTime = 4.1;
  advance(25);
  renderer.syncVideo();
  renderer.toggle();
  renderer.toggle();
  assert.equal(a.currentTime, 4);
  assert.equal(a.paused, true);
  renderer.controlVideo(a, 'toggle');
  assert.equal(a.currentTime, 1);
  assert.equal(a.paused, false);
  a.currentTime = 4;
  advance(40);
  go(1, 'cut');
  go(0, 'cut');
  assert.equal(a.currentTime, 1);
  assert.equal(a.paused, false);
});

test('opening a layout resets held videos to their saved in points even with transport paused', () => {
  const { renderer, state, video } = stage();
  const a = video('A');
  Object.assign(a, { currentTime: 3, duration: 10 });
  renderer.syncVideo();
  renderer.controlVideo(a, 'toggle');
  renderer.toggle();
  state.clips = [{ src: 'A', start: 2, end: null, rate: 1, loop: true }];
  renderer.resetVideo();
  renderer.syncVideo();
  assert.equal(a.currentTime, 2);
  assert.equal(a.paused, true);
  renderer.toggle();
  assert.equal(a.paused, false);
});

test('stacked reactions reach the editor, preview and projector without moving pins', () => {
  const { renderer, views, levels, state, advance } = stage();
  const look = state.scenes[0].looks[0];
  const corners = JSON.stringify(state.surfaces[0].p);
  look.extraReactions.push(
    { band: 'mid', effect: 'glow', amount: 50 },
    { band: 'high', effect: 'hue', amount: 80 }
  );
  levels.mid = 0.8;
  levels.high = 0.5;
  renderer.place();
  advance(60);
  for (const view of views)
    assert.equal(view.children[0].children[0].style.filter, 'brightness(130%) hue-rotate(50deg) saturate(100%)');
  look.reactionBypass = true;
  advance(60);
  for (const view of views) assert.equal(view.children[0].children[0].style.filter, 'none');
  assert.equal(JSON.stringify(state.surfaces[0].p), corners);
});
