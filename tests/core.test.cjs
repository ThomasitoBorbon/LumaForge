const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const site = fs.existsSync(path.join(root, 'LumaForge.html')) ? root : path.join(root, 'dist');
const entry = site === root ? 'LumaForge.html' : 'index.html';
const read = (file) => fs.readFileSync(path.join(site, file), 'utf8');
const context = vm.createContext({});
for (const file of ['js/geometry.js', 'js/mapping.js', 'js/project.js'])
  vm.runInContext(read(file), context, { filename: file });
const { geometry, project } = vm.runInContext('LumaForge', context);

test('the offline entry point loads each local asset once', () => {
  const html = read(entry);
  assert.doesNotMatch(html, /<style\b|<script(?![^>]*\bsrc=)|type="module"/i);
  const assets = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g), (m) => m[1]);
  const expected = ['css', 'js'].flatMap((folder) =>
    fs
      .readdirSync(path.join(site, folder))
      .filter((name) => name.endsWith('.' + folder))
      .map((name) => folder + '/' + name),
  );
  assert.deepEqual([...assets].sort(), expected.sort());
  assert.equal(assets.at(-1), 'js/main.js');
  for (const file of assets.filter((f) => f.endsWith('.js')))
    new vm.Script(read(file), { filename: file });
});

test('all four source corners map onto an asymmetric surface at preview scale', () => {
  const p = [
    [29, 70],
    [1630, 61],
    [1880, 1023],
    [190, 798],
  ];
  assert.ok(geometry.valid(p));
  const w = 640,
    h = 360,
    scale = 0.53;
  const m = geometry.matrix(p, w, h, scale).slice(9, -1).split(',').map(Number);
  [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].forEach(([x, y], i) => {
    const divisor = m[3] * x + m[7] * y + m[15];
    for (const axis of [0, 1]) {
      const projected = (m[axis] * x + m[axis + 4] * y + m[axis + 12]) / divisor;
      assert.ok(Math.abs(projected - p[i][axis] * scale) < 1e-6);
    }
  });
  assert.equal(geometry.valid([p[0], p[2], p[1], p[3]]), false);
  assert.ok(geometry.valid(geometry.moved(p, 3000, -3000)));
});

test('layouts round-trip through storage with shared geometry, per-scene looks and undo', () => {
  const cache = new Map();
  const storage = { getItem: (k) => cache.get(k), setItem: (k, v) => cache.set(k, v) };
  const model = project.createProject(storage);
  const initial = model.surface().p[0][0];
  const stage = model.state;
  model.surface().p[0][0] += 10;
  model.style().opacity = 42;
  model.record();
  model.save();
  assert.equal(JSON.parse(cache.get('lumaforge.stage.v1')).version, 1);
  const restored = project.createProject(storage);
  assert.equal(restored.style().opacity, 42);
  restored.state.current = 1;
  assert.equal(restored.style().opacity, 100);
  assert.equal(restored.surface().p[0][0], initial + 10);
  model.undo();
  model.save();
  assert.equal(model.surface().p[0][0], initial);
  model.redo();
  model.save();
  assert.equal(model.state, stage);
  assert.equal(model.style().opacity, 42);
  assert.equal(model.surface().p[0][0], initial + 10);
});

test('layouts retain all four mapping modes and reject unknown ones', () => {
  const model = project.createProject();
  const layout = project.example();
  for (const mode of ['contain', 'cover', 'fill', 'span']) {
    layout.scenes[0].looks[0].fit = mode;
    model.replace(project.clone(layout));
    assert.equal(model.style().fit, mode);
  }
  layout.scenes[0].looks[0].fit = 'invalid';
  assert.throws(() => model.replace(layout));
});

test('invalid layouts leave the active project intact', () => {
  const model = project.createProject();
  const before = JSON.stringify(model.state);
  const broken = project.example();
  broken.scenes[0].looks.pop();
  assert.throws(() => model.replace(broken));
  assert.equal(JSON.stringify(model.state), before);
  assert.equal(model.save(), false);
});

test('relink preserves mapping and appearance across scenes, including history and storage', () => {
  let stored;
  const storage = {
    getItem: (key) => key === 'lumaforge.stage.v1' ? stored : null,
    setItem: (key, json) => { if (key === 'lumaforge.stage.v1') stored = json; },
  };
  const model = project.createProject(storage);
  const old = 'local:old.webm', next = 'local:new.webm';
  model.style().src = model.state.scenes[2].looks[1].src = old;
  model.style().effects.push(project.newEffect('wave'));
  model.surface().locked = true;
  model.state.surfaces[1].visible = false;
  model.setClip(old, { start: 1.2, end: 8.7, loop: false, rate: 1.5 });
  model.save();
  const before = stored;
  model.relink(old, next, true);
  model.record();
  model.save();
  assert.equal(stored, before.replaceAll(old, next));
  const restored = project.createProject(storage);
  assert.equal(restored.clip(next).end, 8.7);
  assert.equal(restored.clip(next).loop, false);
  assert.equal(restored.state.clips.length, 1);
  model.undo();
  model.save();
  assert.equal(stored, before);
  model.redo();
  model.save();
  assert.equal(stored, before.replaceAll(old, next));
  model.relink(next, 'Test Grid', false);
  model.record();
  assert.equal(model.state.clips.length, 0);
});

test('existing video settings win on relink and disappear after the last use', () => {
  const model = project.createProject();
  const a = 'local:a.webm', b = 'local:b.webm';
  model.style().src = a;
  model.scene().looks[1].src = b;
  model.setClip(a, { rate: 2 });
  model.setClip(b, { rate: 0.5 });
  model.relink(a, b, true);
  model.record();
  model.save();
  assert.equal(model.clip(b).rate, 0.5);
  model.style().src = 'Test Grid';
  model.record();
  model.save();
  assert.equal(model.clip(b).rate, 0.5);
  model.scene().looks[1].src = 'Test Grid';
  model.record();
  model.save();
  assert.equal(model.state.clips.length, 0);
  model.undo();
  assert.equal(model.clip(b).rate, 0.5);
});

test('legacy layouts loop at 1× and invalid video settings cannot replace the stage', () => {
  const model = project.createProject(), legacy = project.example(), src = 'local:movie.mp4';
  delete legacy.clips;
  legacy.scenes[0].looks[0].src = src;
  model.replace(legacy);
  const base = project.defaultClip(src);
  assert.equal(model.clip(src).loop, true);
  assert.equal(model.clip(src).rate, 1);
  const before = JSON.stringify(model.state);
  for (const clips of [
    null, {}, [null], [base, base], [{ ...base, src: 'local:unused' }],
    [{ ...base, src: 'Portal' }], [{ ...base, loop: 1 }], [{ ...base, rate: 0 }],
    [{ ...base, start: -1 }], [{ ...base, start: 5, end: 5 }], [{ ...base, end: Infinity }],
    [{ ...base, end: '2' }], [{ ...base, currentTime: 1 }], [{ ...base, held: true }],
  ]) {
    assert.throws(() => model.replace({ ...JSON.parse(before), clips }));
    assert.equal(JSON.stringify(model.state), before);
  }
});

function storedStages() {
  const cache = new Map();
  const key = 'lumaforge.stage.v1';
  const backup = key + '.previous';
  const storage = { getItem: (name) => cache.get(name) ?? null, setItem: (name, raw) => cache.set(name, raw) };
  const open = () => project.createProject(storage);
  return { cache, key, backup, open, storage };
}

test('the previous save survives reloading and scene selection, and can be restored and undone', () => {
  const { open } = storedStages();
  const model = open();
  model.state.title = 'First stage';
  model.save();
  model.state.title = 'Second stage';
  model.record();
  model.save();
  const next = open();
  next.state.current = 2;
  next.save();
  assert.equal(next.previousSave().title, 'First stage');
  next.replace(next.previousSave());
  next.record();
  next.save();
  assert.equal(open().state.title, 'First stage');
  next.undo();
  next.save();
  assert.equal(open().state.title, 'Second stage');
});

test('an unreadable primary is protected until explicit recovery even with a valid backup', () => {
  const { cache, key, backup, open } = storedStages();
  const good = project.example();
  good.title = 'Backup show';
  cache.set(backup, JSON.stringify(good));
  for (const raw of ['broken', '', '{"version":2}']) {
    cache.set(key, raw);
    const model = open();
    assert.equal(model.state.title, 'Backup show');
    assert.equal(model.saveProblem, 'damaged');
    assert.equal(model.damagedSave, raw);
    model.record();
    assert.equal(model.save(), false);
    assert.equal(cache.get(key), raw);
    assert.equal(model.resumeSaving(), true);
    assert.equal(open().state.title, 'Backup show');
    assert.equal(model.previousSave().title, 'Backup show');
  }
  cache.set(key, 'unreadable');
  cache.set(backup, 'also unreadable');
  const demo = open();
  assert.equal(demo.previousSave(), null);
  assert.equal(demo.save(), false);
  assert.equal(cache.get(key), 'unreadable');
});

test('stale tabs cannot overwrite a newer layout or resume over another recovery', () => {
  const { open, cache, key } = storedStages();
  const a = open(), b = open();
  a.state.title = 'Current show';
  a.save();
  b.state.title = 'Other show';
  assert.equal(b.save(), false);
  assert.equal(b.saveProblem, 'conflict');
  assert.equal(b.resumeSaving(), false);
  assert.equal(open().state.title, 'Current show');
  cache.set(key, 'broken');
  const repair = open();
  cache.set(key, JSON.stringify(project.example()));
  assert.equal(repair.resumeSaving(), false);
  assert.equal(repair.saveProblem, 'conflict');
});

test('quota failures preserve the last primary, allow retry and keep undo usable', () => {
  const { open, key, storage } = storedStages();
  const model = open();
  model.save();
  const write = storage.setItem;
  storage.setItem = (name, raw) => {
    if (name === key) throw Error('Full');
    write(name, raw);
  };
  model.state.title = 'Updated show';
  model.record();
  assert.equal(model.save(), false);
  assert.equal(model.saveProblem, 'write');
  assert.equal(open().state.title, 'Prism Stage');
  storage.setItem = write;
  assert.equal(model.save(), true);
  assert.equal(open().state.title, 'Updated show');
  model.undo();
  assert.equal(model.state.title, 'Prism Stage');
});

test('a failed recovery copy cannot prevent the primary save', () => {
  const { open, key, backup, storage } = storedStages();
  const model = open();
  model.save();
  const write = storage.setItem;
  const order = [];
  storage.setItem = (name, value) => {
    order.push(name);
    if (name === backup) throw Error('Too little space for a second copy');
    write(name, value);
  };
  model.state.title = 'Final layout';
  model.record();
  assert.equal(model.save(), true);
  assert.deepEqual(order, [key, backup]);
  assert.equal(open().state.title, 'Final layout');
});
