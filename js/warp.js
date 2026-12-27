'use strict';
// Render once in surface space, then copy the finished plane to every output.
LumaForge.warp = (() => {
  const { canvas } = LumaForge.dom;
  const { cells, grid, masksOf } = LumaForge.mapping;
  const stencils = new WeakMap();
  const meshImages = new WeakMap();
  function trace(ctx, path, w, h) {
    ctx.beginPath();
    ctx.moveTo(path[0][0] * w, path[0][1] * h);
    path.forEach(([, , cx, cy], i) => {
      const [x, y] = path[(i + 1) % path.length];
      if (cx === undefined) ctx.lineTo(x * w, y * h);
      else ctx.quadraticCurveTo(cx * w, cy * h, x * w, y * h);
    });
    ctx.closePath();
  }
  // Separable box blur on alpha only. No browser filter dependency or media readback.
  function feather(ctx, w, h, radius) {
    const image = ctx.getImageData(0, 0, w, h),
      pixels = image.data,
      tmp = new Uint8ClampedArray(w * h);
    const size = radius * 2 + 1;
    const edge = (i, n) => Math.min(n - 1, Math.max(0, i));
    for (let y = 0; y < h; y++) {
      const sample = (x) => pixels[(y * w + edge(x, w)) * 4 + 3];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += sample(i);
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / size;
        sum += sample(x + radius + 1) - sample(x - radius);
      }
    }
    for (let x = 0; x < w; x++) {
      const sample = (y) => tmp[edge(y, h) * w + x];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += sample(i);
      for (let y = 0; y < h; y++) {
        pixels[(y * w + x) * 4 + 3] = sum / size;
        sum += sample(y + radius + 1) - sample(y - radius);
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  // Combine all cutouts into one alpha image so playback needs one draw per surface.
  function stencil(surface, masks, w, h) {
    const key = JSON.stringify([w, h, masks]);
    const entry = stencils.get(surface);
    if (entry?.key === key) return entry.image;
    const image = entry?.image.width === w && entry.image.height === h ? entry.image : canvas(w, h),
      ctx = image.getContext('2d');
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillRect(0, 0, w, h);
    let soft;
    for (const mask of masks) {
      ctx.globalCompositeOperation = mask.invert ? 'destination-in' : 'destination-out';
      if (mask.feather) {
        // Blur this edge alone. Earlier cutouts must retain their own feather settings.
        soft ??= canvas(w, h).getContext('2d');
        soft.clearRect(0, 0, w, h);
        trace(soft, mask.points, w, h);
        soft.fill('evenodd');
        feather(soft, w, h, Math.max(1, Math.round((mask.feather * Math.min(w, h)) / 1000)));
        ctx.drawImage(soft.canvas, 0, 0);
      } else {
        trace(ctx, mask.points, w, h);
        ctx.fill('evenodd');
      }
    }
    stencils.set(surface, { key, image });
    return image;
  }
  function drawImage(ctx, src, [x, y, width, height], shift = 0) {
    const { width: w, height: h } = ctx.canvas;
    ctx.drawImage(src, (x + shift) * w, y * h, width * w, height * h);
  }
  function warp(ctx, mesh, src, rect, w, h, shift) {
    if (src.tagName === 'IMG') {
      // Draw once before sampling cells. Cropping a viewBox-only SVG directly can
      // give it a different viewport, and would redraw the vector for every triangle.
      let image = meshImages.get(ctx);
      if (!image || image.width !== w || image.height !== h) {
        image = canvas(w, h);
        meshImages.set(ctx, image);
      }
      const buffer = image.getContext('2d');
      buffer.clearRect(0, 0, w, h);
      drawImage(buffer, src, rect);
      src = image;
      rect = [0, 0, 1, 1];
    }
    const ref = grid(mesh.n);
    const target = mesh.points.map(([x, y]) => [x * w, y * h]);
    const [xOffset, top, width, height] = rect;
    // Clip both slides in texture coordinates, including Cover and Span overscan.
    // Their shared edge bends with the mesh while the outline and masks stay put.
    const left = xOffset + shift,
      start = Math.max(left, shift, 0),
      end = Math.min(left + width, shift + 1, 1);
    const sx = (src.videoWidth || src.width) / width,
      sy = (src.videoHeight || src.height) / height;
    function triangle(i, j, k) {
      const [x, y] = ref[i],
        [u, v] = ref[j],
        [r, s] = ref[k];
      const [X, Y] = target[i],
        [U, V] = target[j],
        [R, S] = target[k];
      const det = (u - x) * (s - y) - (r - x) * (v - y);
      const a = ((U - X) * (s - y) - (R - X) * (v - y)) / det;
      const b = ((V - Y) * (s - y) - (S - Y) * (v - y)) / det;
      const c = ((R - X) * (u - x) - (U - X) * (r - x)) / det;
      const d = ((S - Y) * (u - x) - (V - Y) * (r - x)) / det;
      // Expand the clip by a fraction of a pixel to cover antialiased shared edges.
      const p = Math.hypot(U - R, V - S),
        q = Math.hypot(X - R, Y - S),
        t = Math.hypot(X - U, Y - V);
      const perimeter = p + q + t,
        cx = (p * X + q * U + t * R) / perimeter,
        cy = (p * Y + q * V + t * S) / perimeter;
      const extra = Math.min(
        0.25,
        (0.85 * perimeter) / Math.abs((U - X) * (S - Y) - (V - Y) * (R - X)),
      );
      ctx.save();
      ctx.beginPath();
      for (const id of [i, j, k]) {
        const [tx, ty] = target[id];
        ctx.lineTo(tx + (tx - cx) * extra, ty + (ty - cy) * extra);
      }
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(a, b, c, d, X - a * x - c * y, Y - b * x - d * y);
      // Bound sampling to the part of this cell that intersects the image.
      const pad = 0.02 / mesh.n;
      const x0 = Math.max(start, Math.min(x, u, r) - pad),
        y0 = Math.max(top, 0, Math.min(y, v, s) - pad);
      const dx = Math.min(end, Math.max(x, u, r) + pad) - x0,
        dy = Math.min(top + height, 1, Math.max(y, v, s) + pad) - y0;
      if (dx > 0 && dy > 0)
        ctx.drawImage(src, (x0 - left) * sx, (y0 - top) * sy, dx * sx, dy * sy, x0, y0, dx, dy);
      ctx.restore();
    }
    cells(mesh.n, (a, b, c, d) => {
      triangle(a, b, c);
      triangle(a, c, d);
    });
  }
  function draw(ctx, s, src, rect = [0, 0, 1, 1], shift = 0) {
    const { width: w, height: h } = ctx.canvas;
    const slide = shift && !s.mesh;
    if (s.outline || slide) ctx.save();
    if (s.outline) {
      trace(ctx, s.outline, w, h);
      ctx.clip('evenodd');
    }
    if (slide) {
      ctx.beginPath();
      ctx.rect(shift * w, 0, w, h);
      ctx.clip();
    }
    if (s.mesh) warp(ctx, s.mesh, src, rect, w, h, shift);
    else drawImage(ctx, src, rect, shift);
    if (s.outline || slide) ctx.restore();
    const masks = masksOf(s);
    if (masks.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(stencil(s, masks, w, h), 0, 0);
      ctx.restore();
    } else stencils.delete(s);
  }
  return { draw };
})();
