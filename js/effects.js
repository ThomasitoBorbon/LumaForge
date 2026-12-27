'use strict';
// Both renderers consume the same normalized controls. The source stays in
// media coordinates until the whole stack has run, preserving panorama seams.
LumaForge.effects = (() => {
  const count = (look) => look.bypass ? 0 : look.effects.reduce((n, fx) => n + Number(fx.enabled), 0);

  function parameters(fx, time, w, h, dt) {
    const radians = Math.PI / 180;
    switch (fx.type) {
      case 'kaleidoscope':
        return { mode: 0, args: [fx.segments, (fx.rotation + fx.speed * time) * radians, 0] };
      case 'mirror':
        return { mode: 1, args: [fx.axis, fx.center / 100, 0] };
      case 'glitch':
        return { mode: 2, args: [fx.intensity / 100, Math.floor(time * fx.speed) % 8192, 0] };
      case 'wave':
        return { mode: 3, args: [fx.amplitude / 500, fx.frequency, time * fx.speed * 0.09] };
      case 'bloom':
        return { mode: 4, args: [fx.strength / 25, fx.radius / 540, h / w] };
      case 'shader':
        return { mode: 6, shader: LumaForge.shader.compile(fx.rgb), args: [fx.mix / 100, time * fx.speed / 100, 0] };
      case 'trails': {
        const fade = fx.persistence ? Math.pow(0.5, dt / (0.001 + 1.8 * (fx.persistence / 100) ** 3)) : 0;
        return { mode: 5, args: [fade, Math.exp(-fx.drift * dt / 100), 0] };
      }
    }
  }

  function create(thumbnail = false) {
    const { canvas } = LumaForge.dom;
    const trails = new Map();
    let engine, input, previous, frame = 0, weight = 1, backend = 'Idle', quality = 'balanced';

    function fallback() {
      for (const trail of trails.values()) engine?.release?.(trail.buffer);
      trails.clear();
      engine = LumaForge.createCanvasEffects();
      backend = 'Canvas';
    }
    function initialize() {
      if (!thumbnail) {
        try {
          engine = LumaForge.createGLEffects(canvas(1, 1));
        } catch {
          // Some browsers advertise WebGL but reject a shader or context.
        }
      }
      if (engine) backend = 'WebGL 2';
      else fallback();
      input = canvas(1, 1);
      input.getContext('2d', { willReadFrequently: backend === 'Canvas' });
    }
    function begin(count) {
      previous = null;
      frame++;
      weight = Math.max(1, count);
    }
    function end() {
      previous = null;
      for (const [key, trail] of trails) {
        if (trail.frame !== frame) {
          engine.release?.(trail.buffer);
          trails.delete(key);
        }
      }
    }
    function render(look, src, time) {
      const node = thumbnail && src.still ? src.still : src.node;
      if (!count(look)) return node;
      // Adjacent panorama slices can sample the same scratch canvas. Trail
      // history is private to a surface, even when parameters match.
      const key = !thumbnail && !look.effects.some((fx) => fx.type === 'trails' && fx.enabled)
        ? JSON.stringify(look.effects) : null;
      if (key && previous?.node === node && previous.key === key && previous.time === time)
        return previous.image;
      previous = null;
      if (!engine) initialize();
      const gpu = backend === 'WebGL 2';
      const custom = look.effects.some((fx) => fx.type === 'shader' && fx.enabled);
      const limit = thumbnail ? 192 : custom && !gpu ? 320 : {
        draft: gpu ? 640 : 320,
        balanced: gpu ? 1024 : 512,
        high: gpu ? 1920 : 768,
      }[quality];
      // Bound aggregate work across both sides of a transition.
      const scale = Math.min(1, limit / Math.max(src.width, src.height),
        Math.sqrt((gpu ? 4e6 : 6e5) / (weight * src.width * src.height)));
      const w = Math.max(1, Math.round(src.width * scale));
      const h = Math.max(1, Math.round(src.height * scale));
      if (input.width !== w) input.width = w;
      if (input.height !== h) input.height = h;
      const ctx = input.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(node, 0, 0, w, h);
      const passes = [];
      for (const fx of look.effects) {
        if (!fx.enabled) continue;
        if (fx.type !== 'trails') {
          passes.push(parameters(fx, time, w, h));
          continue;
        }
        if (thumbnail) continue;
        let trail = trails.get(fx);
        if (trail && (trail.node !== node || trail.w !== w || trail.h !== h)) {
          engine.release?.(trail.buffer);
          trail = null;
        }
        if (!trail) {
          trail = { node, w, h, time };
          trails.set(fx, trail);
        }
        const dt = Math.min(60, Math.max(0, time - trail.time));
        const pass = parameters(fx, time, w, h, dt);
        pass.trail = trail;
        pass.advance = !trail.buffer || dt > 0;
        trail.frame = frame;
        trail.time = time;
        passes.push(pass);
      }
      if (!passes.length) return node;
      try {
        const image = engine.render(input, passes);
        if (key) previous = { node, key, time, image };
        return image;
      } catch (error) {
        if (!gpu) throw error;
        fallback();
        // Drop any GPU-owned history before the first software frame.
        return render(look, src, time);
      }
    }
    return {
      render, begin, end,
      get backend() { return backend; },
      get quality() { return quality; },
      set quality(value) {
        if (['draft', 'balanced', 'high'].includes(value)) quality = value;
      },
    };
  }
  return { count, parameters, create };
})();
