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
