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

const { geometry, project, mapping } = vm.runInContext('LumaForge', context);
const { frame, unit, grid, validMesh, polygon, translate } = mapping;
test('stage and surface coordinates match CSS perspective at every corner and inside', () => {
  const p = [
    [140, 250],
    [1600, 54],
    [1825, 940],
    [85, 730],
  ];
  const transform = frame(p);
  const m = geometry.matrix(p, 1, 1).slice(9, -1).split(',').map(Number);
  for (const v of [...unit(), [0.7, 0.25], [0.41, 0.7]]) {
    const [x, y] = v;
    const pos = transform.project(v),
      local = transform.local(pos);
    for (let i = 0; i < 2; i++) {
      assert.ok(Math.abs(v[i] - local[i]) < 1e-9);
      assert.ok(
        Math.abs(pos[i] - (m[i] * x + m[4 + i] * y + m[12 + i]) / (m[3] * x + m[7] * y + 1)) < 1e-9,
      );
    }
  }
});
test('concave outlines and inverted cutouts let clicks reach the surface behind them', () => {
  const front = {
    visible: true,
    ...polygon([
      [0, 0],
      [500, 0],
      [230, 230],
      [500, 500],
      [0, 500],
    ]),
  };
  const surfaces = [front, { visible: true, p: geometry.rect }];
  assert.equal(geometry.hit(surfaces, [420, 245]), 1);
  assert.equal(geometry.hit(surfaces, [100, 120]), 0);
  front.mask = {
    points: [
      [0.1, 0.1],
      [0.3, 0.1],
      [0.3, 0.4],
      [0.1, 0.4],
    ],
    feather: 0,
    invert: false,
  };
  assert.equal(geometry.hit(surfaces, [100, 120]), 1);
  front.mask.invert = true;
  assert.equal(geometry.hit(surfaces, [100, 120]), 0);
  assert.equal(geometry.hit(surfaces, [100, 400]), 1);
  assert.equal(
    polygon([
      [0, 0],
      [10, 10],
      [50, 50],
    ]),
    null,
  );
});
test('Bezier handles change hit testing without moving the corner frame', () => {
  const s = { p: geometry.rect, outline: unit(), visible: true };
  assert.equal(geometry.hit([s], [960, 100]), 0);
  s.outline[0].push(0.5, 0.6);
  assert.equal(geometry.hit([s], [960, 100]), -1);
  assert.equal(geometry.hit([s], [960, 480]), 0);
});
test('meshes reject foldovers, broken boundaries and invalid grids', () => {
  for (const n of [2, 3, 4, 6]) assert.ok(validMesh({ n, points: grid(n) }));
  const points = grid(3);
  points[5] = [0.49, 0.3];
  assert.ok(validMesh({ n: 3, points }));
  points[5] = [0.85, 0.3];
  assert.ok(!validMesh({ n: 3, points }));
  points[5] = [0.33, 0.33];
  points[0] = [0.3, 0.2];
  assert.ok(!validMesh({ n: 3, points }));
  assert.ok(!validMesh({ n: 5, points: grid(5) }));
});
test('groups persist while temporary selections clear, clamping all frames equally', () => {
  const p = project.createProject();
  p.select(1, true);
  assert.equal(p.selection().length, 2);
  const before = p.selection().map((s) => s.p);
  const after = translate(before, -9000, 9000);
  assert.equal(after[0][0][0] - before[0][0][0], after[1][0][0] - before[1][0][0]);
  assert.ok(after.every(geometry.valid));
  p.group(true);
  p.record();
  p.save();
  p.select(2);
  assert.equal(p.selection().length, 1);
  p.select(0);
  assert.equal(p.selection().length, 2);
  p.group(false);
  p.record();
  p.save();
  assert.equal(p.selection().length, 1);
  p.undo();
  assert.equal(p.selection().length, 2);
  p.redo();
  assert.equal(p.selection().length, 1);
});
test('surface details survive layout transfer and reject malformed edits atomically', () => {
  const p = project.createProject(),
    s = p.surface();
  s.mask = { points: unit(), invert: true, feather: 23 };
  s.mesh = { n: 3, points: grid(3) };
  s.outline = unit();
  s.outline[0].push(0.4, 0.6);
  p.style().reaction.band = 'mid';
  const copy = project.createProject();
  copy.replace(project.clone(p.state));
  assert.equal(JSON.stringify(copy.state), JSON.stringify(p.state));
  for (const bad of [
    { group: 0 },
    { mask: { ...s.mask, feather: -1 } },
    { mask: null },
    { mesh: { n: 2, points: [] } },
    {
      outline: [
        [0, 0],
        [1, 1],
      ],
    },
    {
      outline: [
        [0, 0, NaN, 0.1],
        [1, 1],
        [1, 0],
      ],
    },
  ]) {
    const broken = project.clone(p.state);
    Object.assign(broken.surfaces[0], bad);
    assert.throws(() => copy.replace(broken));
    assert.equal(JSON.stringify(copy.state), JSON.stringify(p.state));
  }
});

test('selection resets after deleting the last surface in the list', () => {
  const p = project.createProject();
  p.select(2);
  p.state.surfaces.pop();
  for (const scene of p.state.scenes) scene.looks.pop();
  p.select(0);
  assert.equal(p.selection().length, 1);
  assert.equal(p.surface(), p.state.surfaces[0]);
  project.validate(p.state);
});
