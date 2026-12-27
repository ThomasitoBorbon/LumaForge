'use strict';
// Compile the same bounded expression tree for GLSL and the Canvas fallback.
// Layouts provide scalar formulas, never executable browser or GLSL source.
LumaForge.shader = (() => {
  const examples = {
    'Chromatic sweep': ['r + 0.3*sin(x*12+t)', 'g', 'b + 0.3*cos(y*12+t)'],
    'Negative': ['1-r', '1-g', '1-b'],
    'Scan lines': ['r*abs(sin(160*y+t))', 'g*abs(sin(160*y+t))', 'b*abs(sin(160*y+t))'],
    'Duotone': ['0.8*r+0.3*g', '0.2*g', '0.1+0.9*b'],
  };
  const inputs = { r: 'pixel.r', g: 'pixel.g', b: 'pixel.b', x: 'uv.x', y: 'uv.y', t: 'args.y' };
  const functions = { sin: Math.sin, cos: Math.cos, abs: Math.abs, fract: (v) => v - Math.floor(v) };
  function parse(source) {
    if (typeof source !== 'string' || source.length > 100) throw Error('Use up to 100 characters.');
    const tokens = source.match(/[0-9]*\.?[0-9]+|[a-z]+|[^\s]/g) || [];
    if (tokens.length > 48) throw Error('Simplify this expression.');
    let i = 0;
    function primary() {
      const token = tokens[i++];
      if (token === '-') {
        const child = primary();
        return { gl: '(-' + child.gl + ')', run: (p) => -child.run(p) };
      }
      if (Object.hasOwn(inputs, token)) return { gl: inputs[token], run: (p) => p[token] };
      if (token === '(' || Object.hasOwn(functions, token)) {
        if (token !== '(' && tokens[i++] !== '(') throw Error('Expected ( after ' + token);
        const child = expression(0);
        if (tokens[i++] !== ')') throw Error('Expected a closing parenthesis.');
        if (token === '(') return child;
        return { gl: token + '(' + child.gl + ')', run: (p) => functions[token](child.run(p)) };
      }
      if (Number.isFinite(+token) && +token <= 1000) {
        const n = Number(Number(token).toFixed(6));
        return { gl: n.toFixed(6), run: () => n };
      }
      throw Error('Expected a channel, coordinate, time or number near ' + (token || 'the end'));
    }
    function binary(left, op, right) {
      const a = left.run, b = right.run;
      if (op === '/') return {
        gl: 'divide(' + left.gl + ',' + right.gl + ')',
        run: (p) => { const d = b(p); return Math.abs(d) < 0.00001 ? 0 : a(p) / d; },
      };
      return { gl: '(' + left.gl + op + right.gl + ')',
        run: op === '+' ? (p) => a(p) + b(p) : op === '-' ? (p) => a(p) - b(p) : (p) => a(p) * b(p) };
    }
    function expression(level) {
      let current = primary();
      while (i < tokens.length) {
        const op = tokens[i], priority = '+-'.includes(op) ? 1 : '*/'.includes(op) ? 2 : 0;
        if (priority <= level) break;
        i++;
        current = binary(current, op, expression(priority));
      }
      return current;
    }
    const tree = expression(0);
    if (i !== tokens.length) throw Error('Unexpected ' + tokens[i]);
    return tree;
  }
  const cache = new Map();
  function compile(rgb) {
    if (!Array.isArray(rgb) || rgb.length !== 3) throw Error('Expected three color channels.');
    const id = JSON.stringify(rgb);
    if (!cache.has(id)) {
      const trees = rgb.map((source, i) => {
        try { return parse(source); }
        catch (e) { throw Error(['Red', 'Green', 'Blue'][i] + ' · ' + e.message); }
      });
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(id, { gl: trees.map((tree) => tree.gl).join(','), run: trees.map((tree) => tree.run) });
    }
    return cache.get(id);
  }
  return { examples, compile };
})();
