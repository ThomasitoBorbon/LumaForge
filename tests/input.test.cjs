const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function inputHarness({ toolConsumesDelete = false } = {}) {
  let deleteClicks = 0;
  let toolKeyCalls = 0;
  let commits = 0;
  const selections = [];
  const noop = () => {};
  const classList = { toggle: noop, add: noop, remove: noop, contains: () => false };
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, { onclick: null, classList, hidden: true, disabled: false });
    return nodes.get(id);
  };
  const area = Object.assign(node('workspace'), { style: {}, focus: noop, setPointerCapture: noop });
  node('fitbox').getBoundingClientRect = () => ({ left: 10, top: 20, width: 960, height: 540 });
  const del = Object.assign(node('delete'), { click: () => deleteClicks++ });
  const surface = { p: [[400, 300], [800, 300], [800, 500], [400, 500]], visible: true, locked: false };
  const project = {
    state: { surfaces: [surface], selected: 0, scenes: [] },
    surface: () => surface,
    selection: () => [surface],
  };
  const tools = {
    exit: noop,
    down: () => false,
    move: () => false,
    up: () => false,
    key: () => {
      toolKeyCalls++;
      return toolConsumesDelete;
    },
  };
  const context = vm.createContext({
    window: {},
    document: { body: { classList }, querySelector: () => null },
    ResizeObserver: class { observe() {} },
  });
  for (const file of ['js/geometry.js', 'js/mapping.js', 'js/snapping.js', 'js/project.js', 'js/input.js'])
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  const LumaForge = vm.runInContext('LumaForge', context);
  LumaForge.dom = { $: node, q: () => null, tell: noop, closeDrawer: noop };
  LumaForge.bindInput(
    project,
    { layout: noop, place: noop, scaleView: noop, toggle: noop },
    {
      pins: noop,
      selectSurface: (...args) => selections.push(args),
      switchTo: noop,
      commit: () => commits++,
      copySelection: noop,
      pasteSelection: noop,
    },
    { help: noop, download: noop },
    { preview: noop },
    tools,
  );
  return {
    del,
    surface,
    selections,
    commits: () => commits,
    points: () => structuredClone(surface.p),
    pointer(action, x = 0, y = 0, { pin, shift = false } = {}) {
      const type = 'pointer' + action;
      area['on' + type]({
        type,
        pointerId: 1,
        clientX: 10 + x / 2,
        clientY: 20 + y / 2,
        shiftKey: shift,
        target: { closest: () => null, dataset: { id: pin?.toString() }, classList, focus: noop },
        preventDefault: noop,
      });
    },
    deleteClicks: () => deleteClicks,
    toolKeyCalls: () => toolKeyCalls,
    press(target = { matches: () => false, dataset: {} }, key = 'Delete') {
      let prevented = false;
      context.window.onkeydown({
        key,
        target,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        preventDefault: () => (prevented = true),
      });
      return prevented;
    },
  };
}

test('holding Shift mid-drag switches from a single pin to centered scaling in one edit', () => {
  const app = inputHarness();
  app.pointer('down', 800, 500, { pin: 2 });
  app.pointer('move', 900, 550);
  assert.deepEqual(app.points(), [[400, 300], [800, 300], [900, 550], [400, 500]]);
  app.pointer('move', 900, 550, { shift: true });
  assert.deepEqual(app.points(), [[300, 250], [900, 250], [900, 550], [300, 550]]);
  assert.equal(app.commits(), 0);
  app.pointer('up', 900, 550);
  assert.equal(app.commits(), 1);
});

test('a horizontal Shift drag scales both axes proportionally and cancel restores all pins', () => {
  const app = inputHarness();
  const original = app.points();
  app.pointer('down', 400, 300, { pin: 0, shift: true });
  app.pointer('move', 300, 300, { shift: true });
  const [[x, y], , [r, b]] = app.points();
  assert.ok(x < 400 && y < 300);
  assert.ok(Math.abs((r - x) / (b - y) - 2) < 1e-9);
  app.pointer('cancel');
  assert.deepEqual(app.points(), original);
});

test('Shift-click inside still toggles selection and locked pins cannot scale', () => {
  const app = inputHarness();
  app.pointer('down', 600, 400, { shift: true });
  assert.deepEqual(app.selections, [[0, true]]);
  const original = app.points();
  app.surface.locked = true;
  app.pointer('down', 800, 500, { pin: 2, shift: true });
  app.pointer('move', 900, 550, { shift: true });
  app.pointer('up');
  assert.deepEqual(app.points(), original);
  assert.equal(app.commits(), 0);
});

test('Delete reaches surface removal even when the map tool owns keyboard input', () => {
  const app = inputHarness({ toolConsumesDelete: true });
  assert.equal(app.press(), true);
  assert.equal(app.deleteClicks(), 1);
  assert.equal(app.toolKeyCalls(), 0);
});

test('Delete remains available while an inspector range control has focus', () => {
  const app = inputHarness();
  const range = { matches: (selector) => selector === 'input[type="range"]' };
  assert.equal(app.press(range), true);
  assert.equal(app.deleteClicks(), 1);
});

test('Delete does not remove a surface while editing text or a select control', () => {
  for (const selector of ['input[type="text"]', 'select']) {
    const app = inputHarness();
    const target = { matches: (query) => query.includes(selector.split('[')[0]) };
    assert.equal(app.press(target), false);
    assert.equal(app.deleteClicks(), 0);
  }
});

test('mixer sliders retain arrows and cannot delete or nudge a mapped surface', () => {
  const app = inputHarness();
  const target = { matches: (selector) => selector.includes('#audioMixer *'), dataset: {} };
  assert.equal(app.press(target, 'ArrowUp'), false);
  assert.equal(app.press(target, 'Delete'), false);
  assert.equal(app.commits(), 0);
  assert.equal(app.deleteClicks(), 0);
});
