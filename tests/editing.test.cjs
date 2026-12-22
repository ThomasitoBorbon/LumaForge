const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
for (const file of ['geometry', 'mapping', 'snapping', 'project'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8'), context);
const { geometry, mapping, snapping, project } = vm.runInContext('LumaForge', context);
const plain = (x) => JSON.parse(JSON.stringify(x));
const frame = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

test('numeric resizing uses rotated axes and rotation preserves dimensions and center', () => {
  const p = frame(600, 400, 400, 200);
  const original = geometry.selectionBox([p]);
  const rotated = geometry.transformFrame(p, original, 1, 1, 35);
  const box = geometry.selectionBox([rotated]);
  const resized = geometry.transformFrame(rotated, box, 1.5, 0.75);
  const result = geometry.selectionBox([resized]);
  assert.ok(Math.abs(result.width - 600) < 1e-8);
  assert.ok(Math.abs(result.height - 150) < 1e-8);
  assert.ok(Math.abs(result.angle - 35) < 1e-8);
  result.center.forEach((x, i) => assert.ok(Math.abs(x - original.center[i]) < 1e-8));
  assert.ok(geometry.valid(resized));
});

test('group transforms preserve spacing with one shared pivot', () => {
  const frames = [frame(200, 200, 200, 100), frame(500, 200, 200, 100)];
  const box = geometry.selectionBox(frames);
  const next = frames.map((p) => geometry.transformFrame(p, box, 0.5));
  assert.equal(next[1][0][0] - next[0][1][0], 50);
  assert.equal(geometry.selectionBox(next).width, 250);
});

test('snap targets exclude selected and hidden surfaces but include output guides', () => {
  const selected = { visible: true, p: frame(20, 20, 100, 100) };
  const hidden = { visible: false, p: frame(123, 234, 50, 50) };
  const other = { visible: true, p: frame(400, 300, 200, 100) };
  const targets = snapping.guides([selected, hidden, other], [selected]);
  assert.deepEqual(plain(targets), [[0, 960, 1920, 400, 600, 500], [0, 540, 1080, 300, 400, 350]]);
  assert.equal(snapping.coordinate(406, 0, targets).value, 400);
  assert.equal(snapping.coordinate(433, 0, targets).value, 440);
});

test('snapping moves a whole selection equally using absolute edges, not just drag deltas', () => {
  const frames = [frame(103, 203, 100, 100), frame(223, 203, 100, 100)];
  const targets = [[400], [300]];
  const result = snapping.translation(frames, 72, -8, targets, 8);
  assert.deepEqual(plain(result.delta), [77, -3]);
  assert.deepEqual(plain(result.lines), [400, 300]);
  const next = mapping.translate(frames, ...result.delta);
  assert.equal(next[1][1][0], 400);
  assert.equal(next[0][2][1], 300);
  assert.equal(next[1][0][0] - next[0][1][0], 20);
});

test('multiple masks round-trip, compose hit testing, and retain legacy layouts', () => {
  const model = project.createProject();
  const s = model.surface();
  const mask = (points, invert = false) => ({ points, invert, feather: 0 });
  s.masks = [mask([[0, 0], [0.4, 0], [0.4, 1], [0, 1]]), mask([[0.6, 0], [1, 0], [1, 1], [0.6, 1]])];
  const toStage = mapping.frame(s.p).project;
  assert.equal(mapping.accepts(s, toStage([0.2, 0.5])), false);
  assert.equal(mapping.accepts(s, toStage([0.8, 0.5])), false);
  assert.equal(mapping.accepts(s, toStage([0.5, 0.5])), true);
  const restored = project.createProject();
  restored.replace(project.clone(model.state));
  assert.equal(restored.surface().masks.length, 2);
  s.mask = s.masks[0];
  assert.equal(mapping.validate(s), false);
  delete s.masks;
  assert.equal(mapping.validate(s), true);
  assert.equal(mapping.masksOf(s).length, 1);
  s.masks = Array(9).fill(s.mask); delete s.mask;
  assert.equal(mapping.validate(s), false);
});
