'use strict';
// Rebuild geometry only; imported markup is never attached to the document.
LumaForge.svgImport = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const attributes = {
    rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
    circle: ['cx', 'cy', 'r'], ellipse: ['cx', 'cy', 'rx', 'ry'],
    polygon: ['points'], path: ['d'],
  };
  function parse(text) {
    if (text.length > 2_000_000) throw Error('Choose an SVG smaller than 2 MB.');
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml'), root = doc.documentElement;
    if (doc.querySelector('parsererror') || root.localName !== 'svg') throw Error('This file is not a valid SVG.');
    const view = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    const dimension = (name) => {
      const value = root.getAttribute(name) || '';
      return /^\s*\d*\.?\d+(?:px)?\s*$/.test(value) ? parseFloat(value) : NaN;
    };
    const box = view || [0, 0, dimension('width'), dimension('height')];
    if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0)
      throw Error('The SVG needs a valid viewBox or pixel width and height.');
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', box.join(' '));
    svg.setAttribute('width', box[2]); svg.setAttribute('height', box[3]);
    svg.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none';
    let skipped = 0, visited = 0;
    const candidates = [];
    function copy(source, parent) {
      if (++visited > 2000) throw Error('This SVG has too many elements. Simplify it before importing.');
      const tag = source.localName;
      if (['defs', 'metadata', 'title', 'desc', 'style'].includes(tag)) return;
      if (source.getAttribute('display') === 'none' || source.getAttribute('visibility') === 'hidden' ||
          /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(source.getAttribute('style') || '')) return;
      if (source.hasAttribute('clip-path') || source.hasAttribute('mask') ||
          /(?:clip-path|mask)\s*:/i.test(source.getAttribute('style') || '')) { skipped++; return; }
      if (tag !== 'g' && tag !== 'svg' && !attributes[tag]) { skipped++; return; }
      if (tag === 'svg' && source !== root) { skipped++; return; }
      if (tag === 'path') {
        const d = source.getAttribute('d') || '';
        if ((d.match(/[mM]/g) || []).length !== 1 || !/[zZ]\s*$/.test(d)) { skipped++; return; }
      }
      const node = document.createElementNS(NS, tag === 'svg' ? 'g' : tag);
      if (source.hasAttribute('transform')) node.setAttribute('transform', source.getAttribute('transform'));
      for (const name of attributes[tag] || [])
        if (source.hasAttribute(name)) node.setAttribute(name, source.getAttribute(name));
      parent.append(node);
      if (attributes[tag]) {
        if (candidates.length >= 256) throw Error('Import at most 256 SVG shapes at a time.');
        candidates.push({ node, name: (source.getAttribute('aria-label') || source.id || tag).slice(0, 48) });
      } else for (const child of source.children) copy(child, node);
    }
    try {
      // Compare two descendants of the same viewport. Firefox's outer SVG
      // matrix omits the viewBox transform that is present on child elements.
      const frame = document.createElementNS(NS, 'g');
      svg.append(frame);
      copy(root, frame);
      document.body.append(svg);
      const inverse = frame.getCTM().inverse(), scale = Math.min(1920 / box[2], 1080 / box[3]);
      const left = (1920 - box[2] * scale) / 2, top = (1080 - box[3] * scale) / 2;
      const shapes = [];
      for (const { node, name } of candidates) {
        const matrix = inverse.multiply(node.getCTM());
        let points;
        if (node.localName === 'polygon')
          points = Array.from({ length: node.points.numberOfItems }, (_, i) => node.points.getItem(i));
        else if (node.localName === 'rect' && !node.hasAttribute('rx') && !node.hasAttribute('ry')) {
          const x = node.x.baseVal.value, y = node.y.baseVal.value;
          const w = node.width.baseVal.value, h = node.height.baseVal.value;
          points = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
        } else {
          const length = node.getTotalLength();
          if (!Number.isFinite(length) || length <= 0) { skipped++; continue; }
          points = Array.from({ length: 128 }, (_, i) => node.getPointAtLength(length * i / 128));
        }
        const converted = points.map(({ x, y }) => [
          left + (matrix.a * x + matrix.c * y + matrix.e - box[0]) * scale,
          top + (matrix.b * x + matrix.d * y + matrix.f - box[1]) * scale,
        ]);
        const shape = converted.length <= 256 && LumaForge.mapping.polygon(converted);
        if (shape) shapes.push({ name, ...shape }); else skipped++;
      }
      if (!shapes.length) throw Error('No supported closed shapes inside the output frame were found.');
      return { shapes, skipped };
    } finally { svg.remove(); }
  }
  return { parse };
})();
