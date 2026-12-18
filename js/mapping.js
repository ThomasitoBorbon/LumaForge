'use strict';
// The surface's unit square is the coordinate system for clipping and mesh edits.
// Forward and inverse use exactly the same projective divide as geometry.matrix.
LumaForge.mapping = (() => {
  const { W, H, clamp, valid } = LumaForge.geometry;
  const unit = () => [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  function frame(p) {
    const [[x, y], [r, s], , [u, v]] = p;
    const [B, D] = LumaForge.geometry.weights(p);
    const a = B * r - x,
      b = D * u - x,
      c = B * s - y,
      d = D * v - y,
      g = B - 1,
      h = D - 1;
    return {
      project([i, j]) {
        const z = 1 + g * i + h * j;
        return [(a * i + b * j + x) / z, (c * i + d * j + y) / z];
      },
      local([X, Y]) {
        const A = a - X * g,
          C = c - Y * g,
          F = b - X * h,
          E = d - Y * h,
          det = A * E - C * F;
        return [((X - x) * E - (Y - y) * F) / det, (A * (Y - y) - C * (X - x)) / det];
      },
    };
  }
  const inside = (point) =>
    Array.isArray(point) &&
    point.length === 2 &&
    point.every((n) => Number.isFinite(n) && n >= 0 && n <= 1);
  const bound = (point) => point.map((x) => clamp(x, 0, 1));
  const cross = ([x, y], [a, b], [c, d]) => (a - x) * (d - y) - (b - y) * (c - x);
  const middle = ([x, y], [u, v]) => [(x + u) / 2, (y + v) / 2];
  // Vertices optionally carry one quadratic Bezier control for the outgoing edge.
  function flatten(path) {
    const out = [];
    path.forEach(([x, y, c, d], i) => {
      out.push([x, y]);
      if (c === undefined) return;
      const [u, v] = path[(i + 1) % path.length];
      for (let j = 1; j < 24; j++) {
        const t = j / 24,
          q = 1 - t;
        out.push([q * q * x + 2 * q * t * c + t * t * u, q * q * y + 2 * q * t * d + t * t * v]);
      }
    });
    return out;
  }
  function contains(path, [x, y]) {
    let hit = false;
    const p = flatten(path);
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [a, b] = p[i],
        [u, v] = p[j];
      if (b > y !== v > y && x < ((u - a) * (y - b)) / (v - b) + a) hit = !hit;
    }
    return hit;
  }
  function accepts(s, p) {
    if (!s.outline && !s.mask) return true;
    const uv = frame(s.p).local(p);
    return (
      (!s.outline || contains(s.outline, uv)) &&
      (!s.mask || contains(s.mask.points, uv) === s.mask.invert)
    );
  }
  function validPath(p) {
    if (
      !Array.isArray(p) ||
      p.length < 3 ||
      p.length > 256 ||
      !p.every(
        (v) =>
          Array.isArray(v) &&
          (v.length === 2 || v.length === 4) &&
          v.every((x) => Number.isFinite(x) && x >= 0 && x <= 1),
      )
    )
      return false;
    // Even-odd fill allows crossing contours. Reject empty or collinear paths.
    const flat = flatten(p),
      a = flat[0],
      b = flat.find((v) => v[0] !== a[0] || v[1] !== a[1]);
    return !!b && flat.some((v) => Math.abs(cross(a, b, v)) > 1e-9);
  }
  function polygon(points) {
    const xs = points.map((v) => v[0]),
      ys = points.map((v) => v[1]);
    const x = Math.min(...xs),
      y = Math.min(...ys),
      r = Math.max(...xs),
      b = Math.max(...ys);
    const p = [
      [x, y],
      [r, y],
      [r, b],
      [x, b],
    ];
    if (!valid(p)) return null;
    const outline = points.map(([X, Y]) => [(X - x) / (r - x), (Y - y) / (b - y)]);
    return validPath(outline) ? { p, outline } : null;
  }
  function grid(n) {
    return Array.from({ length: (n + 1) ** 2 }, (_, i) => [
      (i % (n + 1)) / n,
      Math.floor(i / (n + 1)) / n,
    ]);
  }
  function cells(n, visit) {
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++) {
        const a = row * (n + 1) + col;
        visit(a, a + 1, a + n + 2, a + n + 1);
      }
  }
  function validMesh(mesh) {
    const { n, points } = mesh;
    if (![2, 3, 4, 6].includes(n) || !Array.isArray(points) || points.length !== (n + 1) ** 2)
      return false;
    const ref = grid(n);
    if (
      !points.every(
        (v, i) => inside(v) && ref[i].every((x, k) => (x !== 0 && x !== 1) || x === v[k]),
      )
    )
      return false;
    let ok = true;
    cells(n, (a, b, c, d) => {
      if (
        cross(points[a], points[b], points[c]) < 0.0001 ||
        cross(points[a], points[c], points[d]) < 0.0001
      )
        ok = false;
    });
    return ok;
  }
  function validate(s) {
    if (s.outline !== undefined && !validPath(s.outline)) return false;
    if (
      s.mask !== undefined &&
      (!s.mask ||
        !validPath(s.mask.points) ||
        typeof s.mask.invert !== 'boolean' ||
        !Number.isFinite(s.mask.feather) ||
        s.mask.feather < 0 ||
        s.mask.feather > 100)
    )
      return false;
    if (s.mesh !== undefined && (!s.mesh || !validMesh(s.mesh))) return false;
    return s.group === undefined || (Number.isSafeInteger(s.group) && s.group > 0 && s.group <= 16);
  }
  function translate(frames, dx, dy) {
    const p = frames.flat(),
      x = p.map((a) => a[0]),
      y = p.map((a) => a[1]);
    dx = clamp(dx, -Math.min(...x), W - Math.max(...x));
    dy = clamp(dy, -Math.min(...y), H - Math.max(...y));
    return frames.map((f) => f.map(([a, b]) => [a + dx, b + dy]));
  }
  return {
    unit,
    frame,
    inside,
    bound,
    middle,
    flatten,
    accepts,
    validPath,
    polygon,
    grid,
    cells,
    validMesh,
    validate,
    translate,
  };
})();
