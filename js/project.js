'use strict';
// Layout serialization and undo history share the same versioned schema.
LumaForge.project = (() => {
  const { valid } = LumaForge.geometry;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  // Geometry belongs to the stage. Each scene stores its own looks and cue timing.
  const shape = (name, p, span = [0, 1], glyph = 'quad') => ({
    name,
    p,
    home: clone(p),
    span,
    glyph,
    visible: true,
    locked: false,
  });
  const defaultReaction = () => ({ band: 'beat', effect: 'pulse', amount: 65 });
  // Keep the first route in the original version 1 field for single-route editors.
  const maxReactions = 4;
  const signals = { beat: 'Beat', bass: 'Bass', mid: 'Mids', high: 'Highs', level: 'Level' };
  const reactions = { pulse: 'Pulse', zoom: 'Zoom', glow: 'Glow', hue: 'Hue', off: 'Off' };
  function routes(look) {
    return [look.reaction, ...look.extraReactions];
  }
  function validRoute(route) {
    return !!route && typeof route.band === 'string' && Object.hasOwn(signals, route.band) &&
      typeof route.effect === 'string' && Object.hasOwn(reactions, route.effect) &&
      Number.isFinite(route.amount) && route.amount >= 0 && route.amount <= 100 &&
      (route.enabled === undefined || typeof route.enabled === 'boolean');
  }
  function routeLevel(route, levels) {
    return route.enabled === false || route.effect === 'off' ? 0 : levels[route.band] * route.amount / 100;
  }
  // Sum contributions by destination, keeping zoom and brightness within single-effect peaks.
  function mixReactions(look, levels) {
    let zoom = 0, bright = 0, hue = 0, peak = 0;
    if (!look.reactionBypass) {
      for (const route of routes(look)) {
        const value = routeLevel(route, levels);
        peak = Math.max(peak, value);
        if (route.effect === 'pulse') {
          zoom += 0.145 * value;
          bright += 0.32 * value;
        } else if (route.effect === 'zoom') zoom += 0.34 * value;
        else if (route.effect === 'glow') bright += 0.75 * value;
        else if (route.effect === 'hue') hue += 125 * value;
      }
    }
    return { zoom: 1 + Math.min(0.34, zoom), bright: 1 + Math.min(0.75, bright),
      hue: Math.min(125, hue), peak };
  }
  const defaultCue = (transition = 'cut') => ({ transition, duration: 1, seconds: 10, beats: 0 });
  // The controls and the layout validator share these ranges. Each stack has
  // at most six passes, including disabled effects.
  const maxEffects = 6;
  const effectTypes = {
    kaleidoscope: {
      name: 'Kaleidoscope',
      controls: [
        ['segments', 'Segments', 3, 16, 8],
        ['rotation', 'Rotation', -180, 180, 12, '°'],
        ['speed', 'Spin', -90, 90, 9, '°/s'],
      ],
    },
    mirror: {
      name: 'Mirror',
      controls: [
        ['axis', 'Axis', 0, 2, 0, ['Left to right', 'Top to bottom', 'Both']],
        ['center', 'Fold', 10, 90, 50, '%'],
      ],
    },
    glitch: {
      name: 'RGB glitch',
      controls: [
        ['intensity', 'Intensity', 0, 100, 45, '%'],
        ['speed', 'Rate', 0, 24, 8, ' Hz'],
      ],
    },
    wave: {
      name: 'Wave',
      controls: [
        ['amplitude', 'Amplitude', 0, 100, 30, '%'],
        ['frequency', 'Waves', 1, 16, 4],
        ['speed', 'Speed', -100, 100, 35, '%'],
      ],
    },
    bloom: {
      name: 'Bloom',
      controls: [
        ['strength', 'Strength', 0, 100, 55, '%'],
        ['radius', 'Radius', 1, 50, 18],
      ],
    },
    shader: {
      name: 'Shader',
      controls: [['mix', 'Mix', 0, 100, 100, '%'], ['speed', 'Speed', -200, 200, 100, '%']],
    },
    trails: {
      name: 'Trails',
      controls: [
        ['persistence', 'Persistence', 0, 100, 72, '%'],
        ['drift', 'Drift', -100, 100, 35, '%'],
      ],
    },
  };
  function newEffect(type) {
    const effect = { type, enabled: true };
    for (const [key, , , , value] of effectTypes[type].controls) effect[key] = value;
    if (type === 'shader') effect.rgb = [...LumaForge.shader.examples['Chromatic sweep']];
    return effect;
  }
  function validEffects(list) {
    return Array.isArray(list) && list.length <= maxEffects && list.every((item) => {
      if (!item || typeof item.type !== 'string' || !Object.hasOwn(effectTypes, item.type) ||
          typeof item.enabled !== 'boolean') return false;
      const { controls } = effectTypes[item.type];
      if (item.type === 'shader') {
        try { LumaForge.shader.compile(item.rgb); } catch { return false; }
      }
      return Object.keys(item).length === controls.length + (item.type === 'shader' ? 3 : 2) &&
        controls.every(([key, , min, max]) =>
          Number.isInteger(item[key]) && item[key] >= min && item[key] <= max);
    });
  }
  const clipRates = [0.5, 0.75, 1, 1.5, 2];
  const defaultClip = (src) => ({ src, loop: true, rate: 1, start: 0, end: null });
  function validateClips(x) {
    if (x.clips === undefined) x.clips = [];
    if (!Array.isArray(x.clips) || x.clips.length > 384) throw Error();
    const available = new Set(x.scenes.flatMap((scene) => scene.looks.map((l) => l.src)));
    for (const clip of x.clips) {
      const { src, loop, rate, start, end } = clip;
      if (!available.delete(src) || !src.startsWith('local:') || Object.keys(clip).length !== 5 ||
          typeof loop !== 'boolean' || !clipRates.includes(rate) ||
          !Number.isFinite(start) || start < 0 ||
          (end !== null && (!Number.isFinite(end) || end <= start))) throw Error();
    }
  }
  const channels = { opacity: [0, 100], bright: [0, 200], hue: [-180, 180], saturation: [0, 200] };
  function validKeys(keys) {
    return Array.isArray(keys) && keys.length <= 32 && keys.every((key, i) =>
      key && Object.keys(key).length === 6 && Number.isInteger(key.at) && key.at >= 0 &&
      key.at <= 1000 && (!i || key.at > keys[i - 1].at) &&
      ['linear', 'smooth', 'hold'].includes(key.ease) &&
      Object.entries(channels).every(([prop, [min, max]]) =>
        Number.isFinite(key[prop]) && key[prop] >= min && key[prop] <= max));
  }
  function sample(look, at) {
    if (!look.keys?.length) return look;
    let left = look;
    for (const right of look.keys) {
      if (at < right.at) {
        const start = left === look ? 0 : left.at;
        let t = (at - start) / (right.at - start);
        if (right.ease === 'smooth') t = t * t * (3 - 2 * t);
        if (right.ease === 'hold') t = 0;
        const value = {};
        for (const prop of Object.keys(channels))
          value[prop] = left[prop] + t * (right[prop] - left[prop]);
        return value;
      }
      left = right;
    }
    return left;
  }
  const look = (src, fit = 'fill') => ({
    src,
    fit,
    opacity: 100,
    bright: 100,
    hue: 0,
    saturation: 100,
    blend: 'normal',
    reaction: defaultReaction(),
    extraReactions: [],
    reactionBypass: false,
    keys: [],
    effects: [],
    bypass: false,
  });
  const defaultOutputs = () => ({ count: 1, axis: 'horizontal', overlap: 10, gamma: 1 });
  function outputSlice({ count, overlap }, index) {
    const fraction = overlap / 100;
    const span = 1 / (count - (count - 1) * fraction);
    return { start: index * span * (1 - fraction), span, fade: span * fraction };
  }
  function example() {
    const surfaces = [
      shape(
        'Center stage',
        [
          [505, 151],
          [1415, 151],
          [1415, 929],
          [505, 929],
        ],
        [0.235, 0.765],
      ),
      shape(
        'Left wing',
        [
          [89, 286],
          [470, 157],
          [470, 923],
          [89, 794],
        ],
        [0, 0.235],
        'leftWing',
      ),
      shape(
        'Right wing',
        [
          [1450, 157],
          [1831, 286],
          [1831, 794],
          [1450, 923],
        ],
        [0.765, 1],
        'rightWing',
      ),
    ];
    const scenes = ['Silk Wave', 'Solar Flare', 'Portal', 'Contours'].map((src, i) => ({
      name: ['Aurora', 'Eclipse', 'Tunnel', 'Terrain'][i],
      cue: defaultCue('crossfade'),
      looks: surfaces.map(() => look(src, 'span')),
    }));
    return { version: 1, title: 'Prism Stage', surfaces, scenes, selected: 0, current: 0, loopShow: false, clips: [], outputs: defaultOutputs() };
  }

  function validate(x) {
    const str = (v) => typeof v === 'string' && v.length > 0 && v.length < 300;
    if (x.loopShow === undefined) x.loopShow = false;
    if (
      x.version !== 1 ||
      typeof x.loopShow !== 'boolean' ||
      !str(x.title) ||
      !Array.isArray(x.surfaces) ||
      !x.surfaces.length ||
      x.surfaces.length > 16 ||
      !Array.isArray(x.scenes) ||
      !x.scenes.length ||
      x.scenes.length > 24 ||
      !Number.isInteger(x.current) ||
      !Number.isInteger(x.selected) ||
      !x.scenes[x.current] ||
      !x.surfaces[x.selected]
    )
      throw Error();
    for (const s of x.surfaces)
      if (
        !str(s.name) ||
        !valid(s.p) ||
        !valid(s.home) ||
        !LumaForge.mapping.validate(s) ||
        !Array.isArray(s.span) ||
        s.span.length !== 2 ||
        !s.span.every(Number.isFinite) ||
        s.span[0] < 0 ||
        s.span[1] > 1 ||
        s.span[0] >= s.span[1] ||
        !['quad', 'leftWing', 'rightWing'].includes(s.glyph) ||
        typeof s.visible !== 'boolean' ||
        typeof s.locked !== 'boolean'
      )
        throw Error();
    for (const sc of x.scenes) {
      if (!str(sc.name) || !Array.isArray(sc.looks) || sc.looks.length !== x.surfaces.length)
        throw Error();
      // Retain instant manual switching for layouts created before show playback.
      if (sc.cue === undefined) sc.cue = defaultCue();
      const { transition, duration, seconds, beats } = sc.cue;
      if (
        !['cut', 'crossfade', 'black', 'slide', 'wipe'].includes(transition) ||
        !Number.isFinite(duration) ||
        duration < 0 ||
        duration > 10 ||
        !Number.isFinite(seconds) ||
        seconds < 1 ||
        seconds > 3600 ||
        ![0, 4, 8, 16, 32].includes(beats)
      )
        throw Error();
      for (const l of sc.looks) {
        // Older Version 1 layouts predate audio and saturation.
        if (l.reaction === undefined) l.reaction = defaultReaction();
        if (l.saturation === undefined) l.saturation = 100;
        if (l.keys === undefined) l.keys = [];
        if (!validKeys(l.keys)) throw Error();
        if (l.effects === undefined) l.effects = [];
        if (l.bypass === undefined) l.bypass = false;
        if (!validEffects(l.effects) || typeof l.bypass !== 'boolean') throw Error();
        if (l.extraReactions === undefined) l.extraReactions = [];
        if (l.reactionBypass === undefined) l.reactionBypass = false;
        if (!Array.isArray(l.extraReactions) || l.extraReactions.length >= maxReactions ||
            typeof l.reactionBypass !== 'boolean' || !validRoute(l.reaction) ||
            !l.extraReactions.every(validRoute)) throw Error();
        if (
          !str(l.src) ||
          !['span', 'contain', 'cover', 'fill'].includes(l.fit) ||
          ![l.opacity, l.bright, l.hue, l.saturation].every(Number.isFinite) ||
          l.opacity < 0 ||
          l.opacity > 100 ||
          l.bright < 0 ||
          l.bright > 200 ||
          Math.abs(l.hue) > 180 ||
          l.saturation < 0 ||
          l.saturation > 200 ||
          !['normal', 'lighten', 'screen', 'multiply', 'overlay', 'difference'].includes(l.blend)
        )
          throw Error();
      }
    }
    if (x.outputs === undefined) x.outputs = defaultOutputs();
    const { count, axis, overlap, gamma } = x.outputs;
    if (Object.keys(x.outputs).length !== 4 || !Number.isInteger(count) || count < 1 || count > 4 ||
        !['horizontal', 'vertical'].includes(axis) || !Number.isInteger(overlap) || overlap < 0 ||
        overlap > 40 || !Number.isFinite(gamma) || gamma < 1 || gamma > 3) throw Error();
    validateClips(x);
    return x;
  }

  const KEY = 'lumaforge.stage.v1', PREVIOUS = KEY + '.previous';
  function createProject(storage) {
    const state = example(),
      past = [],
      future = [];
    // Keep one stable state object for controllers across loads and history changes.
    // Temporary multi-selection is local to the editor. Only group membership is saved.
    let extras = [];
    function members(s) {
      return s.group ? state.surfaces.filter((v) => v.group === s.group) : [s];
    }
    function selection() {
      return [
        ...new Set([...members(surface()), ...extras.filter((v) => state.surfaces.includes(v))]),
      ];
    }
    function select(i, extend = false) {
      if (extend) {
        const item = state.surfaces[i],
          current = selection();
        const batch = members(item);
        const list = current.includes(item)
          ? current.filter((s) => !batch.includes(s))
          : [...current, ...batch];
        if (!list.length) return;
        extras = list;
        state.selected = state.surfaces.indexOf(list.includes(item) ? item : list[0]);
      } else {
        state.selected = i;
        extras = [];
      }
    }
    function group(join) {
      const list = selection();
      if (join && list.length < 2) return;
      const used = new Set(state.surfaces.filter((s) => !list.includes(s)).map((s) => s.group));
      let id = 1;
      while (used.has(id)) id++;
      for (const s of list)
        if (join) s.group = id;
        else delete s.group;
      extras = [];
    }
    function replace(next) {
      const { version, title, surfaces, scenes, selected, current, loopShow, clips, outputs } = validate(next);
      extras = [];
      Object.assign(state, { version, title, surfaces, scenes, selected, current, loopShow, clips, outputs });
    }
    // Keep the exact bytes last read separate from the normalized undo checkpoint.
    // A failed read must never make the demo overwrite an existing project.
    let disk = null, problem = '', changed = false;
    function previousSave() {
      try {
        const raw = storage?.getItem(PREVIOUS);
        return raw ? validate(JSON.parse(raw)) : null;
      } catch {
        return null;
      }
    }
    try {
      disk = storage?.getItem(KEY) ?? null;
      if (disk !== null) {
        try {
          replace(JSON.parse(disk));
        } catch {
          problem = 'damaged';
          const previous = previousSave();
          if (previous) replace(previous);
        }
      }
    } catch {
      problem = 'unavailable';
    }
    let saved = JSON.stringify(state);
    const surface = () => state.surfaces[state.selected],
      scene = () => state.scenes[state.current],
      style = () => scene().looks[state.selected];

    const needed = () => new Set(state.scenes.flatMap((s) => s.looks.map((l) => l.src)));

    // A decoded file has one playhead, even when several looks use it at once.
    const clip = (src) => state.clips.find((item) => item.src === src) || defaultClip(src);
    function setClip(src, changes) {
      const settings = { ...clip(src), ...changes };
      state.clips = state.clips.filter((item) => item.src !== src);
      if (!settings.loop || settings.rate !== 1 || settings.start || settings.end !== null)
        state.clips.push(settings);
    }
    function relink(from, to, video) {
      const keys = needed();
      if (!keys.has(from) || from === to) return;
      const previous = state.clips.find((item) => item.src === from);
      if (previous && video && !keys.has(to)) previous.src = to;
      else state.clips = state.clips.filter((item) => item.src !== from);
      for (const scene of state.scenes)
        for (const look of scene.looks) if (look.src === from) look.src = to;
    }

    function checkpoint() {
      saved = JSON.stringify(state);
    }
    function save() {
      checkpoint();
      if (!storage || ['damaged', 'conflict', 'unavailable'].includes(problem)) return false;
      try {
        if ((storage.getItem(KEY) ?? null) !== disk) {
          problem = 'conflict';
          return false;
        }
        if (saved !== disk) {
          storage.setItem(KEY, saved);
          if (changed && disk !== null) {
            try {
              storage.setItem(PREVIOUS, disk);
            } catch {
              // Under quota pressure the primary save takes priority.
            }
          }
          disk = saved;
        }
        changed = false;
        problem = '';
        return true;
      } catch {
        problem = 'write';
        return false;
      }
    }
    function resumeSaving() {
      if (problem !== 'damaged') return false;
      problem = '';
      changed = false;
      const success = save();
      if (!success && problem === 'write') problem = 'damaged';
      return success;
    }
    function record() {
      if (state.clips.length) {
        const keys = needed();
        state.clips = state.clips.filter((item) => keys.has(item.src));
      }
      if (JSON.stringify(state) === saved) return;
      changed = true;
      past.push(saved);
      if (past.length > 100) past.shift();
      future.length = 0;
    }
    function step(from, to) {
      if (!from.length) return;
      to.push(JSON.stringify(state));
      replace(JSON.parse(from.pop()));
      changed = true;
    }
    return {
      state,
      selection,
      select,
      group,
      scene,
      surface,
      style,
      needed,
      clip,
      setClip,
      relink,
      replace,
      checkpoint,
      previousSave,
      resumeSaving,
      get saveProblem() { return problem; },
      get damagedSave() { return problem === 'damaged' ? disk : null; },
      save,
      record,
      undo: () => step(past, future),
      redo: () => step(future, past),
      get canUndo() {
        return !!past.length;
      },
      get canRedo() {
        return !!future.length;
      },
    };
  }
  return {
    shape, look, example, clone, validate, createProject,
    maxReactions, signals, reactions, routes, routeLevel, mixReactions,
    outputSlice, channels, validKeys, sample, clipRates, defaultClip, maxEffects, effectTypes, newEffect, validEffects,
  };
})();
