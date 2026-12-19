const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');

function inputHarness({ toolConsumesDelete = false } = {}) {
  const source = fs.readFileSync(path.join(root, 'js/input.js'), 'utf8');
  let deleteClicks = 0;
  let toolKeyCalls = 0;
  const noop = () => {};
  const classList = { toggle: noop, add: noop, remove: noop, contains: () => false };
  const nodes = new Map();
  const node = (id) => {
    if (!nodes.has(id)) nodes.set(id, { onclick: null, classList, hidden: true, disabled: false });
    return nodes.get(id);
  };
  const area = Object.assign(node('workspace'), { style: {}, focus: noop });
  const del = Object.assign(node('delete'), { click: () => deleteClicks++ });
  const surface = { p: [[0, 0], [10, 0], [10, 10], [0, 10]], visible: true, locked: false };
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
    document: { body: { classList } },
    ResizeObserver: class { observe() {} },
    LumaForge: {
      dom: { $: node, q: () => null, tell: noop, closeDrawer: noop },
      geometry: { W: 10, H: 10, valid: () => true, clamp: (n) => n, hit: () => 0 },
      project: { clone: (value) => JSON.parse(JSON.stringify(value)) },
      bindInput: undefined,
    },
  });
  vm.runInContext(source, context, { filename: 'js/input.js' });
  context.LumaForge.bindInput(
    project,
    { layout: noop, place: noop, scaleView: noop, toggle: noop },
    {
      pins: noop,
      selectSurface: noop,
      switchTo: noop,
      commit: noop,
      copySelection: noop,
      pasteSelection: noop,
    },
    { help: noop, download: noop },
    { preview: noop },
    tools,
  );
  return {
    del,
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
