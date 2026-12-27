const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function app() {
  const context = vm.createContext({});
  for (const file of ['geometry', 'mapping', 'shader', 'project', 'effects', 'effects-canvas'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8'), context);
  return vm.runInContext('LumaForge', context);
}
const { project, effects } = app();
const { newEffect, look, clone, validate, validEffects, effectTypes } = project;

test('older version 1 projects acquire independent empty stacks and remain visually unchanged', () => {
  const layout = project.example();
  for (const scene of layout.scenes) for (const l of scene.looks) {
    delete l.effects;
    delete l.bypass;
  }
  validate(layout);
  const l = layout.scenes[0].looks[0];
  assert.equal(effects.count(l), 0);
  assert.equal(l.bypass, false);
  l.effects.push(newEffect('bloom'));
  assert.equal(effects.count(layout.scenes[0].looks[1]), 0);
  assert.equal(effects.count(layout.scenes[1].looks[0]), 0);
});

test('all six effect types round-trip with order, enable flags, bypass and history', () => {
  let json;
  const storage = {
    getItem: (key) => key === 'lumaforge.stage.v1' ? json : null,
    setItem: (key, value) => { if (key === 'lumaforge.stage.v1') json = value; },
  };
  const model = project.createProject(storage);
  const list = Object.keys(effectTypes).filter((type) => type !== 'shader').map(newEffect);
  list[0].enabled = false;
  list[1].axis = 2;
  model.style().effects = list;
  model.record();
  model.save();
  assert.equal(effects.count(model.style()), 5);
  model.style().effects.reverse();
  model.style().bypass = true;
  model.record();
  model.save();
  const restored = project.createProject(storage);
  assert.equal(effects.count(restored.style()), 0);
  assert.deepEqual(clone(restored.style().effects), clone(list));
  model.undo();
  assert.equal(model.style().effects[0].type, 'kaleidoscope');
  assert.equal(model.style().effects[1].axis, 2);
  assert.equal(model.style().bypass, false);
  model.redo();
  assert.equal(model.style().effects[0].type, 'trails');
  assert.equal(model.style().bypass, true);
  assert.equal(json.includes('buffer'), false);
});

test('out-of-range settings, unknown effects, extra fields and oversized stacks fail atomically', () => {
  const model = project.createProject();
  const before = JSON.stringify(model.state);
  const wave = newEffect('wave');
  for (const bad of [
    { bypass: 'false' }, { effects: null }, { effects: [null] }, { effects: {} },
    { effects: [{ ...wave, type: 'constructor' }] }, { effects: [{ ...wave, type: 'unknown' }] },
    { effects: [{ ...wave, enabled: 1 }] }, { effects: [{ ...wave, frequency: 0 }] },
    { effects: [{ ...wave, speed: Infinity }] }, { effects: [{ ...wave, speed: 0.5 }] },
    { effects: [{ ...wave, amplitude: 101 }] }, { effects: [{ ...wave, history: [] }] },
    { effects: Array(7).fill(wave) },
  ]) {
    const layout = project.example();
    Object.assign(layout.scenes[1].looks[2], bad);
    assert.throws(() => model.replace(layout));
    assert.equal(JSON.stringify(model.state), before);
  }
  for (const [type, def] of Object.entries(effectTypes)) {
    for (const [key, , min, max] of def.controls) {
      const fx = newEffect(type);
      for (const value of [min, max]) assert.ok(validEffects([{ ...fx, [key]: value }]));
      for (const value of [min - 1, max + 1]) assert.ok(!validEffects([{ ...fx, [key]: value }]));
    }
  }
});

function canvas(w, h) {
  const node = { width: w, height: h };
  const ctx = {
    clearRect() {},
    drawImage(image) { node.data = image.data.slice(); },
    createImageData(width, height) {
      return { width, height, data: new Uint8ClampedArray(4 * width * height) };
    },
    getImageData() { return { width: node.width, height: node.height, data: node.data.slice() }; },
    putImageData(image) { node.data = image.data.slice(); },
  };
  node.getContext = () => ctx;
  return node;
}

function source() {
  const node = canvas(96, 48);
  node.data = Uint8ClampedArray.from({ length: 96 * 48 * 4 }, (_, i) => {
    const x = Math.floor(i / 4) % 96, y = Math.floor(i / 384);
    return [x * 2, y * 4, x + y, 255][i % 4];
  });
  return { node, width: node.width, height: node.height };
}

test('software effects alter the expected pixels and run in user order', () => {
  const lab = app();
  lab.dom = { canvas };
  const engine = lab.effects.create(true), src = source();
  function render(...types) {
    return engine.render({ effects: types.map(newEffect) }, src, 0.5).data.slice();
  }
  for (const type of ['mirror', 'wave', 'glitch', 'kaleidoscope', 'bloom'])
    assert.notDeepEqual(render(type), src.node.data);
  const mirrored = render('mirror');
  assert.equal(mirrored[0], mirrored[95 * 4]);
  assert.equal(mirrored[18 * 4], src.node.data[18 * 4]);
  assert.notDeepEqual(render('wave', 'mirror'), render('mirror', 'wave'));
});

test('trails survive pauses and discard old source, bypassed and inactive surface histories', () => {
  const lab = app();
  lab.dom = { canvas };
  lab.createGLEffects = () => null;
  const engine = lab.effects.create(), l = look('movie'), src = source();
  l.effects.push(newEffect('trails'));
  function render(time) {
    engine.begin(1);
    const value = engine.render(l, src, time).data[80];
    engine.end();
    return value;
  }
  const initial = render(0);
  src.node.data.fill(0);
  const faded = render(0.25);
  assert.ok(faded > 0 && faded < initial);
  assert.equal(render(0.25), faded);
  src.node = source().node;
  src.node.data.fill(0);
  assert.equal(render(0.3), 0);
  src.node.data.fill(255);
  render(1);
  src.node.data.fill(0);
  l.bypass = true;
  assert.equal(render(1.1), 0);
  l.bypass = false;
  assert.equal(render(1.2), 0);
  src.node.data.fill(255);
  render(2);
  engine.begin(0);
  engine.end();
  src.node.data.fill(0);
  assert.equal(render(2.1), 0);
});

test('unprocessed media skips allocation, identical panorama slices reuse work and context loss falls back', () => {
  const lab = app();
  lab.dom = { canvas };
  let allocations = 0, draws = 0;
  lab.createGLEffects = () => {
    allocations++;
    return { render(node) {
      if (++draws > 1) throw Error('Context lost');
      return node;
    } };
  };
  const engine = lab.effects.create(), l = look('image'), src = source();
  engine.begin(1);
  assert.equal(engine.render(l, src, 0), src.node);
  assert.equal(allocations, 0);
  l.effects.push(newEffect('mirror'));
  engine.render(l, src, 0);
  engine.render(clone(l), src, 0);
  engine.end();
  assert.equal(draws, 1);
  assert.equal(engine.backend, 'WebGL 2');
  engine.begin(1);
  assert.notDeepEqual(engine.render(l, src, 1).data, src.node.data);
  assert.equal(engine.backend, 'Canvas');
  engine.quality = 'draft';
  engine.quality = 'broken';
  assert.equal(engine.quality, 'draft');
  assert.equal(allocations, 1);
});

test('the offline Afterglow demo covers every effect and a complete 32-second loop', () => {
  const sample = validate(JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/Afterglow.json'))));
  assert.equal(sample.loopShow, true);
  assert.equal(sample.scenes.reduce((sum, sc) => sum + sc.cue.seconds, 0), 32);
  const used = new Set();
  for (const scene of sample.scenes) {
    for (const l of scene.looks) {
      assert.ok(!l.src.startsWith('local:'));
      for (const fx of l.effects) if (fx.enabled) used.add(fx.type);
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(effectTypes).sort());
});

test('custom expressions are bounded, reusable and reject script or GLSL input', () => {
  const { shader } = app(), fx = newEffect('shader');
  assert.equal(validEffects([fx]), true);
  for (const source of ['r;discard', '1e10', 't.constructor', 'sin()', '', 'x y', 'x+'.repeat(50) + 'r']) {
    fx.rgb[0] = source;
    assert.equal(validEffects([fx]), false);
  }
  const code = shader.compile(['1-r*0.5', 'sin(t)+.25', 'b/0']);
  const pixel = { r: 1, b: 0.25, t: 0 };
  assert.deepEqual(Array.from(code.run, (fn) => fn(pixel)), [0.5, 0.25, 0]);
  for (const rgb of Object.values(shader.examples)) assert.ok(shader.compile(rgb).gl);
});
