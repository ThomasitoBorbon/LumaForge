'use strict';
LumaForge.snapping = (() => {
  const { W, H } = LumaForge.geometry;
  function guides(surfaces, excluded = []) {
    const axes = [[0, W / 2, W], [0, H / 2, H]];
    for (const s of surfaces) {
      if (!s.visible || excluded.includes(s)) continue;
      for (let axis = 0; axis < 2; axis++) {
        const values = s.p.map((p) => p[axis]);
        axes[axis].push(...values, (Math.min(...values) + Math.max(...values)) / 2);
      }
    }
    return axes.map((a) => [...new Set(a)]);
  }
  function coordinate(value, axis, targets, tolerance = 8) {
    let result = null, distance = tolerance + 1e-9;
    for (const target of targets[axis]) {
      const delta = Math.abs(target - value);
      if (delta < distance) { result = target; distance = delta; }
    }
    return { value: result ?? 20 * Math.round(value / 20), guide: result };
  }
  function translation(frames, dx, dy, targets, tolerance = 8) {
    const delta = [dx, dy], lines = [null, null];
    for (let axis = 0; axis < 2; axis++) {
      const values = frames.flat().map((p) => p[axis]);
      const anchors = [...values, (Math.min(...values) + Math.max(...values)) / 2];
      let best = tolerance + 1e-9;
      for (const anchor of anchors) {
        const match = coordinate(anchor + delta[axis], axis, targets, tolerance);
        const correction = match.value - anchor - delta[axis];
        if (match.guide !== null && Math.abs(correction) < best) {
          best = Math.abs(correction); lines[axis] = match.guide;
        }
      }
      if (lines[axis] === null) delta[axis] = 20 * Math.round(delta[axis] / 20);
      else {
        const anchor = anchors.reduce((a, b) => Math.abs(lines[axis] - b - delta[axis]) < Math.abs(lines[axis] - a - delta[axis]) ? b : a);
        delta[axis] = lines[axis] - anchor;
      }
    }
    return { delta, lines };
  }
  return { guides, coordinate, translation };
})();
