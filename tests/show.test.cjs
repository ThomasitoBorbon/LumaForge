const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({});
for (const file of ['geometry', 'mapping', 'project', 'beat', 'show']) {
  const filename = path.resolve(__dirname, '../js', file + '.js');
  vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
}
const { project, beat, createShow } = vm.runInContext('LumaForge', context);

test('legacy layouts use independent cuts and the sample demonstrates crossfades', () => {
  const layout = project.example();
  assert.ok(layout.scenes.every((s) => s.cue.transition === 'crossfade'));
  delete layout.loopShow;
  for (const s of layout.scenes) delete s.cue;
  project.validate(layout);
  assert.equal(layout.loopShow, false);
  layout.scenes[0].cue.seconds = 15;
  assert.deepEqual({ ...layout.scenes[1].cue }, {
    transition: 'cut', duration: 1, seconds: 10, beats: 0,
  });
});

test('a reordered cue and loop setting survive undo, redo and reopening without playback', () => {
  const cache = new Map();
  const storage = { getItem: (k) => cache.get(k), setItem: (k, v) => cache.set(k, v) };
  const model = project.createProject(storage);
  const cue = { transition: 'black', duration: 2.5, seconds: 60, beats: 16 };
  const { scenes } = model.state;
  model.state.loopShow = true;
  model.scene().cue = cue;
  scenes.push(scenes.shift());
  model.state.current = scenes.length - 1;
  model.record();
  model.save();
  model.undo();
  assert.equal(model.state.loopShow, false);
  assert.equal(model.state.current, 0);
  assert.equal(model.scene().cue.beats, 0);
  model.redo();
  model.save();
  const copy = project.createProject(storage);
  assert.equal(copy.state.loopShow, true);
  assert.equal(copy.state.current, scenes.length - 1);
  assert.equal(copy.scene().name, 'Aurora');
  assert.deepEqual({ ...copy.scene().cue }, cue);
  assert.equal(createShow(copy, () => {}).running, false);
});

test('malformed show settings cannot replace the active project', () => {
  const model = project.createProject();
  const before = JSON.stringify(model.state);
  for (const field of [
    { transition: 'spin' }, { duration: -1 }, { duration: 11 }, { duration: '2' },
    { seconds: 0 }, { seconds: 3601 }, { seconds: NaN }, { beats: 2 }, { beats: '8' },
  ]) {
    const bad = project.example();
    Object.assign(bad.scenes[1].cue, field);
    assert.throws(() => model.replace(bad));
  }
  assert.throws(() => model.replace({ ...project.example(), loopShow: 1 }));
  assert.equal(JSON.stringify(model.state), before);
});

function setup() {
  const model = project.createProject();
  const { state } = model;
  const calls = [];
  function go(index) {
    calls.push(index);
    state.current = index;
    show.resetCue();
  }
  const show = createShow(model, go);
  return { state, show, go, calls, levels: beat.empty() };
}

test('play resumes at the current scene, respects both pauses and restarts after the last cue', () => {
  const { state, show, go, levels } = setup();
  go(2);
  show.play();
  show.tick(2.5, levels, true);
  show.pause();
  show.tick(20, levels, true);
  show.play();
  show.tick(20, levels, false);
  assert.equal(show.remaining, 7.5);
  show.tick(8, levels, true);
  assert.equal(state.current, 3);
  assert.equal(show.remaining, 9.5);
  show.tick(9.5, levels, true);
  assert.equal(state.current, 3);
  assert.equal(show.ended, true);
  assert.equal(show.running, false);
  assert.equal(show.remaining, 0);
  show.play();
  assert.equal(state.current, 0);
  assert.equal(show.ended, false);
  assert.equal(show.running, true);
  show.tick(8, levels, true);
  go(1);
  show.tick(3, levels, true);
  assert.equal(show.remaining, 7);
  show.stop();
  assert.equal(show.remaining, 10);
  assert.equal(show.running, false);
  show.restart();
  assert.equal(state.current, 0);
  assert.equal(show.running, true);
});

test('delayed frames skip complete cycles and render just the destination', () => {
  const { state, show, calls, levels } = setup();
  state.loopShow = true;
  state.scenes[0].cue.seconds = 1;
  show.play();
  for (let i = 0; i < 60; i++) show.tick(1 / 60, levels, true);
  show.tick(31 * 1000 + 21.5, levels, true);
  assert.deepEqual(calls, [1, 3]);
  assert.equal(show.remaining, 8.5);
  show.tick(8.5, levels, true);
  assert.equal(state.current, 0);
  state.scenes.length = 1;
  show.tick(10.5, levels, true);
  assert.equal(show.remaining, 0.5);
});

test('beat cues consume only new hits and reset cleanly across changes of source and clock', () => {
  const { state, show, levels, go } = setup();
  state.scenes[0].cue.beats = 4;
  state.scenes[1].cue.beats = 8;
  levels.beatCount = 24;
  show.play();
  show.tick(60, levels, true);
  assert.equal(show.remaining, 4);
  levels.beatCount++;
  show.tick(1, levels, true);
  assert.equal(show.remaining, 3);
  go(0);
  show.pause();
  levels.beatCount += 10;
  show.tick(5, levels, true);
  show.play();
  show.tick(1, levels, true);
  assert.equal(show.remaining, 4);
  const changed = beat.empty();
  changed.beatCount = 42;
  show.tick(1, changed, true);
  assert.equal(show.remaining, 4);
  changed.beatCount += 6;
  show.tick(3, changed, true);
  assert.equal(state.current, 1);
  assert.equal(show.remaining, 6);
  changed.beatCount += 10;
  show.tick(5, changed, true);
  assert.equal(state.current, 2);
  assert.equal(show.remaining, 10);
  state.scenes[3].cue.beats = 32;
  changed.beatCount += 40;
  show.tick(20, changed, true);
  assert.equal(state.current, 3);
  assert.equal(show.remaining, 32);
});

test('decoded audio counts every attack between render frames', () => {
  const { state, show } = setup();
  state.scenes[0].cue.beats = 4;
  const d = beat.create();
  const rate = 48000;
  const pcm = Float32Array.from({ length: rate / 2 }, (_, i) =>
    0.8 * Math.sin((2 * Math.PI * 75 * i) / rate) * Math.exp((-14 * i) / rate),
  );
  const read = d.track({ sampleRate: rate, numberOfChannels: 1, getChannelData: () => pcm }, 0);
  const bins = new Float32Array(1024).fill(-Infinity);
  show.tick(0, d.sample(0.1, bins, rate, 1, read), true);
  show.play();
  show.tick(2, d.sample(2.1, bins, rate, 1, read), true);
  assert.equal(d.values.beatCount, 5);
  assert.equal(state.current, 1);
});

test('tap tempo counts elapsed periods once even if taps and automatic hits coincide', () => {
  const d = beat.create();
  d.tap(0);
  d.update(0.5, [1, 0, 0]);
  d.tap(0.5);
  assert.equal(d.values.beatCount, 1);
  d.update(0.8, [0, 0, 0]);
  d.update(1, [1, 0, 0]);
  d.tap(1);
  assert.equal(d.values.beatCount, 2);
  d.update(3, [0, 0, 0]);
  assert.equal(d.values.beatCount, 6);
  d.clearTap();
  d.update(3.1, [1, 0, 0]);
  assert.equal(d.values.beatCount, 6);
  d.update(3.3, [0, 0, 0]);
  d.update(3.5, [1, 0, 0]);
  assert.equal(d.values.beatCount, 7);
});

test('cue checkpoints preserve the undo target without writing playback progress to storage', () => {
  let writes = 0;
  const model = project.createProject({ getItem: () => null, setItem: () => writes++ });
  model.state.current = 2;
  model.checkpoint();
  assert.equal(writes, 0);
  assert.equal(model.canUndo, false);
  model.scene().cue.seconds = 8;
  model.record();
  model.save();
  assert.equal(writes, 1);
  model.undo();
  assert.equal(model.state.current, 2);
  assert.equal(model.scene().cue.seconds, 10);
});
