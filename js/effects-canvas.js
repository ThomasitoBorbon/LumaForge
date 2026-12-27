'use strict';
// The compatibility renderer samples source pixels at a lower, bounded resolution.
LumaForge.createCanvasEffects = function createCanvasEffects() {
  const tau = 2 * Math.PI;
  const fold = (x) => 1 - Math.abs(Math.abs(x) % 2 - 1);
  let output, scratch, polar;

  // Cache the folded wedges so animating the spin just rotates their coordinates.
  function wedges(w, h, count) {
    if (polar?.w === w && polar.h === h && polar.count === count) return polar;
    const x = new Float32Array(w * h), y = new Float32Array(w * h);
    const slice = tau / count;
    for (let i = 0; i < x.length; i++) {
      const a = ((i % w) + 0.5) / w - 0.5, b = (Math.floor(i / w) + 0.5) / h - 0.5;
      const r = Math.sqrt(a * a + b * b);
      const angle = Math.abs(((Math.atan2(b, a) + tau + slice / 2) % slice) - slice / 2);
      x[i] = r * Math.cos(angle);
      y[i] = r * Math.sin(angle);
    }
    polar = { w, h, count, x, y };
    return polar;
  }

  function bloom(src, dst, w, h, intensity, radius) {
    if (scratch?.length !== src.length) scratch = new Uint8ClampedArray(src.length);
    // Separable box blur of highlights, with a running sum per channel.
    const stride = w * 4, n = radius * 2 + 1;
    for (let i = 0; i < src.length; i += 4) {
      for (let k = 0; k < 3; k++) scratch[i + k] = (src[i + k] - 82) * src[i + 3] / 255;
      scratch[i + 3] = Math.max(scratch[i], scratch[i + 1], scratch[i + 2]);
    }
    for (let row = 0; row < h; row++) {
      for (let k = 0; k < 4; k++) {
        const base = row * stride + k;
        let sum = 0;
        for (let i = -radius; i < w; i++) {
          if (i + radius < w) sum += scratch[base + 4 * (i + radius)];
          if (i > radius) sum -= scratch[base + 4 * (i - radius - 1)];
          if (i >= 0) dst[base + 4 * i] = sum / n;
        }
      }
    }
    for (let x = 0; x < stride; x++) {
      let sum = 0;
      for (let y = -radius; y < h; y++) {
        if (y + radius < h) sum += dst[x + (y + radius) * stride];
        if (y > radius) sum -= dst[x + (y - radius - 1) * stride];
        if (y >= 0) scratch[x + y * stride] = intensity * sum / n;
      }
    }
    for (let i = 0; i < dst.length; i++) dst[i] = src[i] + scratch[i];
  }
  function passPixels(src, dst, w, h, { mode, args: [a, b, c], trail, advance, shader }) {
    const source = new Uint32Array(src.buffer), result = new Uint32Array(dst.buffer);
    const column = (x) => Math.min(w - 1, Math.floor(x * w));
    const row = (y) => Math.min(h - 1, Math.floor(y * h)) * w;
    if (mode === 0) {
      const { x, y } = wedges(w, h, a);
      const cos = Math.cos(b), sin = Math.sin(b);
      for (let i = 0; i < source.length; i++) {
        const u = fold(0.5 + x[i] * cos - y[i] * sin);
        const v = fold(0.5 + x[i] * sin + y[i] * cos);
        result[i] = source[row(v) + column(u)];
      }
    } else if (mode === 1) {
      for (let y = 0; y < h; y++) {
        const start = a === 0 ? y * w : row(Math.abs(b - Math.abs((y + 0.5) / h - b)));
        for (let x = 0; x < w; x++) {
          const u = a === 1 ? x : column(Math.abs(b - Math.abs((x + 0.5) / w - b)));
          result[y * w + x] = source[start + u];
        }
      }
    } else if (mode === 2) {
      const split = Math.round(a * 0.028 * w);
      for (let y = 0; y < h; y++) {
        const rand = Math.sin(Math.floor((y + 0.5) * 44 / h) * 38.1 + b * 5.7) * 4375.65;
        const noise = rand - Math.floor(rand);
        const shift = noise > 0.72 ? Math.round((noise - 0.86) * a * w) : 0;
        for (let x = 0; x < w; x++) {
          const i = 4 * (y * w + x);
          const pos = 4 * (y * w + Math.min(w - 1, Math.max(0, x + shift)));
          const red = Math.min(4 * ((y + 1) * w - 1), pos + 4 * split);
          const blue = Math.max(4 * y * w, pos - 4 * split);
          dst[i] = src[red];
          dst[i + 1] = src[pos + 1];
          dst[i + 2] = src[blue + 2];
          dst[i + 3] = Math.max(src[red + 3], src[pos + 3], src[blue + 3]);
        }
      }
    } else if (mode === 3) {
      for (let y = 0; y < h; y++) {
        const shift = a * Math.sin((y + 0.5) / h * tau * b + c);
        for (let x = 0; x < w; x++)
          result[y * w + x] = source[y * w + column(fold((x + 0.5) / w + shift))];
      }
    } else if (mode === 6) {
      const p = { t: b };
      for (let i = 0; i < w * h; i++) {
        const j = i * 4;
        p.x = (i % w + 0.5) / w;
        p.y = (Math.floor(i / w) + 0.5) / h;
        p.r = src[j] / 255;
        p.g = src[j + 1] / 255;
        p.b = src[j + 2] / 255;
        for (let k = 0; k < 3; k++)
          dst[j + k] = src[j + k] * (1 - a) + 255 * a * Math.min(1, Math.max(0, shader.run[k](p)));
        dst[j + 3] = src[j + 3];
      }
    } else if (mode === 4) {
      bloom(src, dst, w, h, a, Math.max(1, Math.round(b * h)));
    } else {
      const old = trail?.buffer;
      if (!old) dst.set(src);
      else {
        for (let y = 0; y < h; y++) {
          const offset = row(Math.max(0, 0.5 + ((y + 0.5) / h - 0.5) * b));
          for (let x = 0; x < w; x++) {
            const col = column(Math.max(0, 0.5 + ((x + 0.5) / w - 0.5) * b));
            const i = (y * w + x) * 4;
            for (let k = 0; k < 4; k++)
              dst[i + k] = Math.max(src[i + k], old[(offset + col) * 4 + k] * a);
          }
        }
      }
      if (trail && advance) {
        trail.buffer ??= new Uint8ClampedArray(dst.length);
        trail.buffer.set(dst);
      }
    }
  }
  function render(canvas, passes) {
    const { width: w, height: h } = canvas;
    const ctx = canvas.getContext('2d');
    let input = ctx.getImageData(0, 0, w, h);
    if (output?.width !== w || output.height !== h) output = ctx.createImageData(w, h);
    for (const pass of passes) {
      passPixels(input.data, output.data, w, h, pass);
      [input, output] = [output, input];
    }
    ctx.putImageData(input, 0, 0);
    return canvas;
  }
  return { render };
};
