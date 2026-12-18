'use strict';

LumaForge.createAudio = function createAudio() {
  const { tell } = LumaForge.dom;
  let context, source, analyser, gain, bins, stream, readTrack;
  let running = true,
    mode = 'off',
    label = '',
    serial = 0,
    sensitivity = 1,
    volume = 0.25;
  let detector = LumaForge.beat.create();
  const silent = LumaForge.beat.empty();
  const notify = () => {
    if (api.onchange) api.onchange();
  };
  function stop() {
    serial++;
    stream?.getTracks().forEach((track) => track.stop());
    source?.stop?.();
    source?.disconnect();
    analyser?.disconnect();
    gain?.disconnect();
    context?.close().catch(() => {});
    context = source = analyser = gain = stream = bins = readTrack = null;
    detector = LumaForge.beat.create();
    mode = 'off';
    label = '';
    notify();
  }
  function setPlaying(enabled) {
    running = enabled;
    if (!context) return;
    const action = enabled ? context.resume() : context.suspend();
    action.catch(() => {
      if (context) tell('Check audio playback permissions.');
    });
    notify();
  }
  async function start(kind, file) {
    stop();
    const id = serial;
    mode = 'loading';
    label = kind === 'mic' ? 'Waiting for permission…' : 'Loading audio…';
    notify();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('This browser does not support Web Audio.');
      if (kind === 'mic' && !navigator.mediaDevices?.getUserMedia)
        throw new Error('Microphone unavailable. Use HTTPS or localhost, or choose a file.');
      const ctx = (context = new AC());
      await ctx.resume();
      if (id !== serial) return;
      if (kind === 'mic') {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        });
        if (id !== serial) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mic;
        stream.getAudioTracks()[0].onended = () => {
          if (serial === id) {
            stop();
            tell('Microphone disconnected.');
          }
        };
        source = ctx.createMediaStreamSource(mic);
      } else {
        const buffer =
          kind === 'demo' ? demo(ctx) : await ctx.decodeAudioData(await file.arrayBuffer());
        if (id !== serial) return;
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
      }
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.18;
      bins = new Float32Array(analyser.frequencyBinCount);
      source.connect(analyser);
      // Never route microphone input to the speakers.
      if (kind !== 'mic') {
        gain = ctx.createGain();
        gain.gain.value = volume;
        analyser.connect(gain);
        gain.connect(ctx.destination);
        const startTime = ctx.currentTime;
        source.start(startTime);
        readTrack = detector.track(source.buffer, startTime);
      }
      mode = kind;
      label = kind === 'mic' ? 'Microphone' : kind === 'demo' ? 'Studio loop' : file.name;
      if (!running) setPlaying(false);
      notify();
    } catch (error) {
      if (id !== serial) return;
      stop();
      tell(
        error.name === 'Error'
          ? error.message
          : kind === 'mic'
            ? 'Microphone unavailable. Check device permissions or use a file.'
            : 'Could not play audio. Try a WAV or MP3 file.',
      );
    }
  }
  function sample() {
    if (!analyser) return silent;
    if (!running) return detector.values;
    analyser.getFloatFrequencyData(bins);
    return detector.sample(context.currentTime, bins, context.sampleRate, sensitivity, readTrack);
  }
  // Four bars of synthesized percussion and pads. Tempo is inferred from its audio.
  function demo(ctx) {
    const rate = ctx.sampleRate,
      buffer = ctx.createBuffer(1, rate * 8, rate),
      data = buffer.getChannelData(0);
    const tau = 2 * Math.PI;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        b = t % 0.5,
        bar = t % 2,
        f = [220, 164.81, 196, 146.83][Math.floor(t / 2)];
      const kick =
        0.74 * Math.sin(tau * (55 * b + 2.9 * (1 - Math.exp(-b * 35)))) * Math.exp(-b * 12);
      const hat = (Math.random() - 0.5) * 0.15 * Math.exp(-(t % 0.25) * 62);
      const snare = t % 1 < 0.5 ? 0 : (Math.random() - 0.5) * 0.24 * Math.exp(-b * 16);
      const pad =
        (Math.sin(tau * f * bar) +
          0.62 * Math.sin(tau * 1.5 * f * bar) +
          0.4 * Math.sin(tau * 2 * f * bar)) *
        0.055 *
        Math.sin((Math.PI * bar) / 2);
      data[i] = kick + hat + snare + pad;
    }
    return buffer;
  }
  const api = {
    start,
    stop,
    sample,
    setPlaying,
    get mode() {
      return mode;
    },
    get label() {
      return label;
    },
    get playing() {
      return running;
    },
    setSensitivity(n) {
      sensitivity = n;
    },
    setVolume(n) {
      volume = n;
      if (gain) gain.gain.setTargetAtTime(n, context.currentTime, 0.015);
    },
    tap() {
      if (context && running) detector.tap(context.currentTime);
    },
    auto() {
      detector.clearTap();
    },
  };
  window.addEventListener('pagehide', stop);
  return api;
};
