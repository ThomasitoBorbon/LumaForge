'use strict';

// Times are seconds on the audio clock. Keep detection independent of the display's frame rate.
LumaForge.beat = (() => {
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const minPeriod = 60 / 190,
    maxPeriod = 60 / 60;
  function tempo(times) {
    if (times.length < 4) return { bpm: 0, confidence: 0 };
    const gaps = times.slice(1).map((v, i) => v - times[i]);
    // Score consistent gaps, allowing a missed beat. Prefer direct observations.
    let best = 0,
      period = 0;
    for (const candidate of gaps) {
      if (candidate < minPeriod - 0.025 || candidate > maxPeriod + 0.025) continue;
      let score = 0,
        total = 0,
        count = 0;
      for (const gap of gaps) {
        const n = Math.round(gap / candidate);
        if (n < 1 || n > 2) continue;
        const error = Math.abs(gap - n * candidate);
        if (error > Math.max(0.066, candidate * 0.16)) continue;
        score += (1 - error / candidate) / n;
        total += gap;
        count += n;
      }
      if (score > best) {
        best = score;
        period = total / count;
      }
    }
    const confidence = best / gaps.length;
    if (confidence < 0.53 || best < 2.2 || period < minPeriod - 0.01 || period > maxPeriod + 0.01)
      return { bpm: 0, confidence: 0 };
    return { bpm: Math.round(60 / period), confidence: Math.round(100 * confidence) };
  }
  function empty() {
    return {
      bass: 0,
      mid: 0,
      high: 0,
      level: 0,
      beat: 0,
      bpm: 0,
      confidence: 0,
      manual: false,
      spectrum: new Float32Array(40),
    };
  }
  function create() {
    let lastTime = null,
      lastHit = -Infinity,
      noise = 0,
      peak = 0,
      lastBass = -Infinity;
    const values = empty(),
      hits = [],
      taps = [],
      prev = [0, 0, 0];
    let auto = { bpm: 0, confidence: 0 },
      manualPeriod = 0,
      origin = 0;
    function tap(t) {
      if (t - taps.at(-1) < minPeriod - 0.02) return;
      if (t - taps.at(-1) > maxPeriod + 0.03) taps.length = 0;
      taps.push(t);
      if (taps.length > 6) taps.shift();
      if (taps.length >= 2) {
        manualPeriod = (t - taps[0]) / (taps.length - 1);
        origin = t;
      }
    }
    function clearTap() {
      taps.length = 0;
      manualPeriod = 0;
    }
    function update(t, bands, sensitivity = 1) {
      const dt = lastTime === null ? 1 / 60 : Math.max(0, t - lastTime);
      if (dt === 0) return values;
      lastTime = t;
      const [bass, mid, high] = bands;
      const rise = (x, i) => Math.max(0, x - prev[i]);
      // Use low-frequency attacks when available, otherwise follow louder mid/high transients.
      const lowRise = rise(bass, 0);
      if (lowRise > 0.075 && bass > 0.14) lastBass = t;
      const flux =
        lowRise + (t - lastBass < 1.3 ? 0.1 : 1) * (0.72 * rise(mid, 1) + 0.48 * rise(high, 2));
      const threshold = Math.max(0.055, noise * 2.8, peak * 0.23) / sensitivity;
      if (flux > threshold && t - lastHit > 0.275) {
        if (t - lastHit > 1.65) hits.length = 0;
        hits.push(t);
        if (hits.length > 13) hits.shift();
        auto = tempo(hits);
        lastHit = t;
      }
      if (hits.length && t - lastHit > 2.2) {
        hits.length = 0;
        auto = { bpm: 0, confidence: 0 };
      }
      noise += (flux - noise) * (1 - Math.exp(-dt / 0.48));
      peak = Math.max(flux, peak * Math.exp(-dt / 1.7));
      for (const [i, key] of ['bass', 'mid', 'high'].entries()) {
        prev[i] = bands[i];
        const target = clamp(bands[i] * sensitivity);
        values[key] +=
          (target - values[key]) * (1 - Math.exp(-dt / (target > values[key] ? 0.022 : 0.18)));
      }
      values.level = Math.max(values.bass, values.mid, values.high);
      values.manual = manualPeriod > 0;
      values.bpm = manualPeriod ? Math.round(60 / manualPeriod) : auto.bpm;
      values.confidence = manualPeriod ? 0 : auto.confidence;
      const age = manualPeriod ? Math.max(0, t - origin) % manualPeriod : t - lastHit;
      values.beat = Math.exp(-age / 0.145);
      return values;
    }
    // Convert logarithmic FFT bins to energy before combining them.
    function sample(t, db, rate, sensitivity = 1) {
      const binHz = rate / (2 * db.length),
        bands = [0, 0, 0],
        bars = values.spectrum;
      bars.fill(0);
      for (let i = Math.max(1, Math.round(32 / binHz)); i < db.length && i * binHz < 16000; i++) {
        const hz = i * binHz;
        if (!(db[i] > -72)) continue;
        const band = hz < 220 ? 0 : hz < 2200 ? 1 : 2;
        bands[band] += 10 ** (db[i] / 10);
        const j = Math.max(0, Math.min(39, Math.floor((Math.log2(hz / 32) * 40) / 9)));
        bars[j] = Math.max(bars[j], clamp(((db[i] + 78) / 70) * sensitivity));
      }
      for (let i = 0; i < 3; i++) bands[i] = clamp((Math.sqrt(bands[i]) * 2.8) ** 0.63);
      return update(t, bands, sensitivity);
    }
    return { values, update, sample, tap, clearTap };
  }
  return { create, empty, tempo };
})();
