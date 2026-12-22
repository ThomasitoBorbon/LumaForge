'use strict';
// Deferred classic scripts use one shared namespace so file:// launches work offline.
const LumaForge = {};
LumaForge.geometry = (() => {
  const W = 1920,
    H = 1080,
    minTurn = 24,
    clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rect = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  function cross([x, y], [u, v], [a, b]) {
    return (u - x) * (b - y) - (v - y) * (a - x);
  }
  const turns = (p) => p.map((xy, i) => cross(xy, p[(i + 1) % 4], p[(i + 2) % 4]));
  function valid(p) {
    return (
      Array.isArray(p) &&
      p.length === 4 &&
      p.every(
        (v) =>
          Array.isArray(v) &&
          v.length === 2 &&
          v.every(Number.isFinite) &&
          v[0] >= 0 &&
          v[0] <= W &&
          v[1] >= 0 &&
          v[1] <= H,
      ) &&
      turns(p).every((x) => x > minTurn)
    );
  }
  // Project the unit square onto a convex quad. Preserve the projective divide.
  function weights(p) {
    const t = turns(p);
    return [t[2] / t[1], t[0] / t[1]];
  }
  function matrix(p, w, h, scale = 1) {
    const [[x, y], [r, s], , [u, v]] = p,
      [B, D] = weights(p);
    return (
      'matrix3d(' +
      [
        ((B * r - x) * scale) / w,
        ((B * s - y) * scale) / w,
        0,
        (B - 1) / w,
        ((D * u - x) * scale) / h,
        ((D * v - y) * scale) / h,
        0,
        (D - 1) / h,
        0,
        0,
        1,
        0,
        x * scale,
        y * scale,
        0,
        1,
      ].join(',') +
      ')'
    );
  }

  function moved(p, dx, dy) {
    let x = p.map((v) => v[0]),
      y = p.map((v) => v[1]);
    dx = clamp(dx, -Math.min(...x), W - Math.max(...x));
    dy = clamp(dy, -Math.min(...y), H - Math.max(...y));
    return p.map(([a, b]) => [a + dx, b + dy]);
  }

  // Measure along the first frame's top edge so dimensions stay stable during rotation.
  function selectionBox(frames) {
    const [[x, y], [r, s]] = frames[0];
    const angle = Math.atan2(s - y, r - x);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const points = frames.flat();
    const u = points.map(([a, b]) => a * cos + b * sin);
    const v = points.map(([a, b]) => b * cos - a * sin);
    const left = Math.min(...u), right = Math.max(...u);
    const top = Math.min(...v), bottom = Math.max(...v);
    const midX = (left + right) / 2, midY = (top + bottom) / 2;
    return {
      width: right - left,
      height: bottom - top,
      angle: (angle * 180) / Math.PI,
      // A lone skewed frame turns around the projected center of its artwork.
      center: frames.length === 1
        ? LumaForge.mapping.frame(frames[0]).project([0.5, 0.5])
        : [midX * cos - midY * sin, midX * sin + midY * cos],
    };
  }
  function transformFrame(p, box, scaleX, scaleY = scaleX, degrees = 0) {
    const [cx, cy] = box.center;
    const a = scaleX === scaleY ? 0 : (box.angle * Math.PI) / 180;
    const b = a + (degrees * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    const r = Math.cos(b), s = Math.sin(b);
    // Remove floating point noise at whole pixels, including the stage boundaries.
    const clean = (n) => Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : n;
    return p.map(([x, y]) => {
      const u = ((x - cx) * cos + (y - cy) * sin) * scaleX;
      const v = ((y - cy) * cos - (x - cx) * sin) * scaleY;
      return [clean(cx + u * r - v * s), clean(cy + u * s + v * r)];
    });
  }
  function scaleSelectionFromCorner(frames, index, at, dx, dy, snap) {
    const box = selectionBox(frames);
    const [cx, cy] = box.center;
    const vx = frames[index][at][0] - cx,
      vy = frames[index][at][1] - cy;
    const distance2 = vx * vx + vy * vy;
    if (distance2 < 1e-8) return { frames, factor: 1 };
    // Only motion along the original diagonal changes the scale.
    let factor = 1 + (dx * vx + dy * vy) / distance2;
    if (snap) {
      // Snap the dominant axis of the dragged pin, keeping one scale for both axes.
      const axis = Math.abs(vx) >= Math.abs(vy) ? 0 : 1;
      const center = box.center[axis], offset = axis === 0 ? vx : vy;
      factor = (snap(center + factor * offset, axis) - center) / offset;
    }
    // Stop the whole frame as soon as any pin reaches the output boundary.
    const limit = (x, center, size) =>
      x === center ? Infinity : ((x < center ? 0 : size) - center) / (x - center);
    for (const [x, y] of frames.flat())
      factor = Math.min(factor, limit(x, cx, W), limit(y, cy, H));
    // Corner cross products scale quadratically. Never collapse or flip the frame.
    const smallest = Math.min(...frames.flatMap(turns));
    const minimum = Math.min(1, Math.sqrt((minTurn + 1) / smallest));
    factor = Math.max(minimum, factor);
    return { frames: frames.map((p) => transformFrame(p, box, factor)), factor };
  }
  function scaleFromCorner(p, at, dx, dy, snap) {
    const { frames, factor } = scaleSelectionFromCorner([p], 0, at, dx, dy, snap);
    return { points: frames[0], factor };
  }

  function hit(surfaces, point) {
    return surfaces.findIndex(
      (s) =>
        s.visible &&
        s.p.every((a, i) => cross(a, s.p[(i + 1) % 4], point) >= 0) &&
        LumaForge.mapping.accepts(s, point),
    );
  }
  return {
    W, H, rect, clamp, valid, matrix, weights, moved, hit,
    selectionBox, transformFrame, scaleSelectionFromCorner, scaleFromCorner,
  };
})();
