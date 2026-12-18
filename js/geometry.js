'use strict';
// Deferred classic scripts use one shared namespace so file:// launches work offline.
const LumaForge = {};
LumaForge.geometry = (() => {
  const W = 1920,
    H = 1080,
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
      turns(p).every((x) => x > 24)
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

  function hit(surfaces, point) {
    return surfaces.findIndex(
      (s) =>
        s.visible &&
        s.p.every((a, i) => cross(a, s.p[(i + 1) % 4], point) >= 0) &&
        LumaForge.mapping.accepts(s, point),
    );
  }
  return { W, H, rect, clamp, valid, matrix, weights, moved, hit };
})();
