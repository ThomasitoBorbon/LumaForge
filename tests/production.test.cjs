const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
function load(...names) {
  for (const name of names)
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/' + name + '.js'), 'utf8'), context);
}
load('geometry', 'mapping', 'project', 'performance');
const app = vm.runInContext('LumaForge', context);

test('MIDI distinguishes channels, CC, note releases and unsupported messages', () => {
  const read = app.midiMessage;
  assert.equal(read([144, 35, 127]).key, read([128, 35, 64]).key);
  assert.equal(read([128, 35, 64]).value, 0);
  assert.notEqual(read([144, 35, 127]).key, read([145, 35, 127]).key);
  assert.equal(read([176, 35, 75]).cc, true);
  assert.equal(read([240, 35, 75]), undefined);
  assert.equal(read([176, 1]), undefined);
});

test('scene keyframes interpolate from base, hold and survive history and storage', () => {
  const { sample, validKeys, createProject } = app.project;
  let saved;
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const project = createProject(storage), look = project.style();
  const key = { at: 500, opacity: 0, hue: 90, saturation: 150, bright: 130, ease: 'linear' };
  look.keys = [key, { ...key, at: 1000, opacity: 80, ease: 'hold' }];
  assert.equal(sample(look, 250).opacity, 50);
  assert.equal(sample(look, 999).opacity, 0);
  assert.equal(sample(look, 1000).opacity, 80);
  key.ease = 'smooth';
  assert.equal(sample(look, 125).opacity, 84.375);
  for (const list of [[key, key], [{ ...key, hue: 181 }], [{ ...key, at: -1 }], [{ ...key, ease: 'bad' }]])
    assert.equal(validKeys(list), false);
  project.record();
  project.save();
  assert.equal(createProject(storage).style().keys.length, 2);
  project.undo();
  assert.equal(project.style().keys.length, 0);
  project.redo();
  assert.equal(project.style().keys.length, 2);
});

test('projector slices cover the stage and overlap by the specified share of each display', () => {
  const { example, outputSlice, validate } = app.project;
  for (const count of [1, 2, 3, 4]) {
    const slices = Array.from({ length: count }, (_, i) => outputSlice({ count, overlap: 20 }, i));
    assert.equal(slices[0].start, 0);
    assert.ok(Math.abs(slices.at(-1).start + slices[0].span - 1) < 1e-9);
    slices.slice(1).forEach(({ start, span, fade }, i) => {
      assert.ok(Math.abs(start - slices[i].start - span + fade) < 1e-9);
      assert.equal(fade, span * 0.2);
    });
  }
  const stage = example();
  delete stage.outputs;
  assert.equal(validate(stage).outputs.count, 1);
  for (const bad of [{ count: 5 }, { axis: 'x' }, { gamma: 0 }, { overlap: 41 }])
    assert.throws(() => validate({ ...stage, outputs: { ...stage.outputs, ...bad } }));
});

test('complete preview demo with custom shaders, keys and projector settings round-trips', () => {
  load('shader');
  const demo = JSON.parse(fs.readFileSync(path.join(__dirname, '../docs/Afterglow.json')));
  let saved;
  const storage = { getItem: () => saved, setItem: (_, value) => { saved = value; } };
  const project = app.project.createProject(storage);
  project.replace(demo);
  project.state.outputs = { count: 3, axis: 'vertical', overlap: 18, gamma: 2.2 };
  project.record();
  project.save();
  const reopened = app.project.createProject(storage);
  assert.equal(reopened.state.outputs.gamma, 2.2);
  const look = reopened.state.scenes.at(-1).looks[0];
  assert.equal(look.effects.at(-1).type, 'shader');
  assert.equal(look.keys.length, 2);
  project.undo();
  assert.equal(project.state.outputs.count, 1);
  project.redo();
  assert.equal(project.state.outputs.count, 3);
});
