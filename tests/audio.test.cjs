const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const site = fs.existsSync(path.join(root, 'LumaForge.html')) ? root : path.join(root, 'dist');
const context = vm.createContext({});
for (const file of ['geometry', 'mapping', 'project', 'beat', 'audio']) {
  vm.runInContext(fs.readFileSync(path.join(site, 'js', file + '.js'), 'utf8'), context, {
    filename: file + '.js',
  });
}
const { beat, project, createAudio } = vm.runInContext('LumaForge', context);

for (const bpm of [90, 120, 150])
  for (const fps of [30, 60]) {
    test('detects ' + bpm + ' BPM at ' + fps + ' fps with offbeat hi-hats', () => {
      const d = beat.create(),
        p = 60 / bpm;
      for (let frame = 0; frame < fps * 8; frame++) {
        const t = frame / fps + Math.sin(frame) * 0.003;
        d.update(t, [
          0.88 * Math.exp(-((t + 0.002) % p) * 16),
          0.04,
          0.7 * Math.exp(-((t + 0.002) % (p / 2)) * 22),
        ]);
      }
      assert.ok(Math.abs(d.values.bpm - bpm) <= 2, d.values.bpm);
      assert.ok(d.values.confidence > 70);
    });
  }
test('rejects sustained levels, forgets stale tempo, tolerates a missed beat', () => {
  const d = beat.create();
  for (let i = 0; i < 180; i++) d.update(i / 60, [0.5, 0.3, 0.3]);
  assert.equal(d.values.bpm, 0);
  for (let i = 180; i < 450; i++) d.update(i / 60, [i % 30 === 0 && i !== 300 ? 0.9 : 0, 0, 0]);
  assert.equal(d.values.bpm, 120);
  d.update(11, [0, 0, 0]);
  assert.equal(d.values.bpm, 0);
  assert.ok(d.values.beat < 0.001);
});
test('manual tempo drives pulses between taps and clears on Auto', () => {
  const d = beat.create();
  d.tap(0.1);
  d.tap(0.7);
  d.tap(0.75);
  d.update(0.9, [0, 0, 0]);
  assert.equal(d.values.bpm, 100);
  assert.equal(d.values.manual, true);
  assert.ok(d.update(1.301, [0, 0, 0]).beat > 0.98);
  d.clearTap();
  assert.equal(d.update(1.4, [0, 0, 0]).bpm, 0);
});
test('FFT sample routes frequency bins and clears the display in silence', () => {
  for (const [i, key] of [
    [3, 'bass'],
    [27, 'mid'],
    [300, 'high'],
  ]) {
    const db = new Float32Array(1024).fill(-Infinity),
      d = beat.create();
    db[i] = -20;
    const v = d.sample(0, db, 48000);
    assert.ok(v[key] > 0.1);
    assert.equal(v.level, v[key]);
    assert.equal(v.spectrum.filter((x) => x > 0).length, 1);
    d.sample(3, db.fill(-Infinity), 48000);
    assert.equal(
      v.spectrum.some((x) => x > 0),
      false,
    );
    assert.ok(v.level < 0.001);
  }
});
test('legacy scenes gain independent routes and invalid edits are rejected', () => {
  const x = project.example();
  for (const scene of x.scenes) for (const look of scene.looks) delete look.reaction;
  project.validate(x);
  const route = x.scenes[0].looks[0].reaction;
  route.band = 'high';
  route.effect = 'hue';
  route.amount = 90;
  assert.equal(x.scenes[0].looks[1].reaction.band, 'beat');
  assert.equal(x.scenes[1].looks[0].reaction.effect, 'pulse');
  assert.equal(
    project.validate(JSON.parse(JSON.stringify(x))).scenes[0].looks[0].reaction.amount,
    90,
  );
  for (const invalid of [
    { amount: 101 },
    { amount: -1 },
    { amount: '20' },
    { effect: 'spin' },
    { band: 'bpm' },
  ]) {
    const bad = project.clone(x);
    Object.assign(bad.scenes[0].looks[0].reaction, invalid);
    assert.throws(() => project.validate(bad));
  }
});
test('a cancelled microphone request releases a late stream without connecting it', async () => {
  let resolveMic,
    stopped = false,
    closed = false;
  context.window = {
    AudioContext: class {
      async resume() {}
      async close() {
        closed = true;
      }
    },
    addEventListener() {},
  };
  context.navigator = {
    mediaDevices: {
      getUserMedia() {
        return new Promise((resolve) => {
          resolveMic = resolve;
        });
      },
    },
  };
  vm.runInContext('LumaForge.dom={tell(){}}', context);
  const audio = createAudio();
  const pending = audio.start('mic');
  await new Promise((resolve) => setImmediate(resolve));
  audio.stop();
  resolveMic({
    getTracks: () => [
      {
        stop() {
          stopped = true;
        },
      },
    ],
  });
  await pending;
  assert.equal(stopped, true);
  assert.equal(closed, true);
  assert.equal(audio.mode, 'off');
});

test('looping audio keeps tempo when mesh rendering delays frames', () => {
  for (const bpm of [100, 120, 150]) {
    const sampleRate = 44100,
      period = 60 / bpm;
    const pcm = Float32Array.from({ length: Math.round(sampleRate * 4 * period) }, (_, i) => {
      const t = (i / sampleRate) % period;
      return 0.8 * Math.sin(2 * Math.PI * 75 * t) * Math.exp(-t * 14);
    });
    const d = beat.create(),
      read = d.track({ sampleRate, numberOfChannels: 1, getChannelData: () => pcm }, 2);
    const bins = new Float32Array(1024).fill(-Infinity);
    for (const time of [2.2, 2.61, 3.01, 3.25, 3.9, 4.2, 4.61, 5.88, 6.23, 6.8, 7.91]) {
      d.sample(time, bins, sampleRate, 1, read);
    }
    assert.ok(Math.abs(d.values.bpm - bpm) <= 1, d.values.bpm);
  }
});

test('old single reactions keep the exact pulse and gain editable layers on import', () => {
  const old = project.example();
  const look = old.scenes[0].looks[0];
  delete look.extraReactions;
  delete look.reactionBypass;
  project.validate(old);
  const levels = { ...beat.empty(), beat: 0.5 };
  const pulse = project.mixReactions(look, levels);
  assert.equal(pulse.zoom, 1 + 0.145 * 0.325);
  assert.equal(pulse.bright, 1 + 0.32 * 0.325);
  look.extraReactions.push({ band: 'mid', effect: 'hue', amount: 80 });
  assert.equal(old.scenes[1].looks[0].extraReactions.length, 0);
  assert.equal(project.mixReactions(look, { ...levels, mid: 0.5 }).hue, 50);
});

test('mixing caps additive destinations, preserves muted settings and supports surface bypass', () => {
  const look = project.look('Test Grid');
  const levels = { ...beat.empty(), bass: 1, beat: 1, mid: 1, high: 0.5 };
  look.extraReactions.push(
    { band: 'bass', effect: 'zoom', amount: 100 },
    { band: 'mid', effect: 'glow', amount: 100 },
    { band: 'high', effect: 'hue', amount: 40 }
  );
  const mix = () => project.mixReactions(look, levels);
  assert.equal(mix().bright, 1.75);
  assert.equal(mix().zoom, 1.34);
  assert.equal(mix().hue, 25);
  look.extraReactions[2].enabled = false;
  assert.equal(mix().hue, 0);
  look.reactionBypass = true;
  assert.deepEqual({ ...mix() }, { zoom: 1, bright: 1, hue: 0, peak: 0 });
  look.reactionBypass = false;
  assert.equal(mix().peak, 1);
  assert.equal(mix().hue, 0);
});

test('mixer round trips through storage, undo and redo without live input state', () => {
  const store = new Map();
  const open = () => project.createProject({
    getItem: (key) => store.get(key), setItem: (key, value) => store.set(key, value),
  });
  const p = open();
  p.save();
  const route = { band: 'bass', effect: 'zoom', amount: 40, enabled: false };
  p.style().extraReactions.push(route);
  p.style().reactionBypass = true;
  p.record();
  p.save();
  const restored = open().style();
  assert.equal(restored.reactionBypass, true);
  assert.deepEqual({ ...restored.extraReactions[0] }, route);
  p.undo();
  assert.equal(p.style().extraReactions.length, 0);
  p.redo();
  assert.equal(p.style().extraReactions[0].amount, 40);
  assert.doesNotMatch([...store.values()].join(''), /AudioBuffer|loopOffset|currentTime|sensitivity/);
});

test('imports reject invalid or oversized reaction stacks', () => {
  const route = project.look('Test Grid').reaction;
  for (const invalid of [
    { extraReactions: {} }, { extraReactions: [null] }, { reactionBypass: 'false' },
    { extraReactions: Array(4).fill(route) }, { extraReactions: [{ ...route, enabled: 1 }] },
    { extraReactions: [{ ...route, band: 'constructor' }] },
    { extraReactions: [{ ...route, amount: Infinity }] },
    { reaction: { ...route, effect: ['pulse'] } },
  ]) {
    const x = project.example();
    Object.assign(x.scenes[0].looks[0], invalid);
    assert.throws(() => project.validate(x));
  }
});

test('a seek reads the new buffer region immediately without counting earlier onsets', () => {
  const pcm = new Float32Array(16000);
  pcm.fill(0.8, 8000, 8160);
  const buf = { sampleRate: 8000, numberOfChannels: 1, getChannelData: () => pcm };
  const bins = new Float32Array(1024).fill(-Infinity);
  const d = beat.create(), read = d.track(buf, 2, 1);
  d.sample(2.03, bins, 8000, 1, read);
  assert.equal(d.values.beatCount, 1);
  const silent = beat.create(), skip = silent.track(buf, 2, 1.3);
  silent.sample(2.03, bins, 8000, 1, skip);
  assert.equal(silent.values.beatCount, 0);
});

test('loop seeks reuse the output path, wrap position and release buffers on stop', async () => {
  const sources = [], gains = [];
  const pcm = new Float32Array(16000);
  const buffer = { duration: 2, sampleRate: 8000, numberOfChannels: 1, getChannelData: () => pcm };
  let ctx;
  context.window = {
    AudioContext: class {
      constructor() { ctx = this; this.currentTime = 7; }
      async resume() {}
      async suspend() {}
      async close() {}
      async decodeAudioData() { return buffer; }
      createGain() {
        return { gain: { setTargetAtTime: (level) => gains.push(level) }, connect() {}, disconnect() {} };
      }
      createAnalyser() {
        return { frequencyBinCount: 1024, connect() {}, disconnect() {}, getFloatFrequencyData(a) { a.fill(-Infinity); } };
      }
      createBufferSource() {
        const source = {
          start(at, offset) { this.at = at; this.offset = offset; },
          stop() { this.stopped = true; },
          connect(node) { this.node = node; },
          disconnect() { this.disconnected = true; },
        };
        sources.push(source);
        return source;
      }
    },
    addEventListener() {},
  };
  vm.runInContext('LumaForge.dom={tell(){}}', context);
  const audio = createAudio();
  await audio.start('file', { name: 'Test.wav', arrayBuffer: async () => new ArrayBuffer(0) });
  assert.equal(audio.buffer, buffer);
  const old = audio.sample();
  audio.setVolume(0);
  audio.setPlaying(false);
  audio.seek(1.75);
  assert.equal(audio.playing, false);
  assert.ok(sources[0].stopped && sources[0].disconnected);
  assert.equal(sources[1].node, sources[0].node);
  assert.equal(sources[1].offset, 1.75);
  assert.equal(audio.position, 1.75);
  assert.notEqual(audio.sample(), old);
  audio.setPlaying(true);
  ctx.currentTime += 0.5;
  assert.equal(audio.position, 0.25);
  audio.seek(NaN);
  assert.equal(sources.length, 2);
  assert.deepEqual(gains, [0]);
  audio.stop();
  assert.ok(sources[1].stopped && sources[1].disconnected);
  assert.equal(audio.buffer, null);
  assert.equal(audio.position, 0);
});
