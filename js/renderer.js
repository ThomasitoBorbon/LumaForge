'use strict';
// One render loop serves the editor, preview and optional projector window.
LumaForge.createRenderer = function createRenderer(project, library, audio) {
  const { $, icon, tell } = LumaForge.dom;
  const { W, H, clamp, matrix } = LumaForge.geometry;
  const { frameSize, mediaRect } = LumaForge.mapping;
  const { state, scene, surface } = project;
  const { sourceOf } = library;
  const effects = LumaForge.effects.create();
  const external = new Map();
  let playing = true,
    elapsed = 0,
    position = 0,
    stamp = performance.now(),
    zoom = 1,
    ox = 0,
    oy = 0,
    black = false,
    master = 1,
    transition = null,
    dirty = true;
  function layer(parent) {
    const root = parent.ownerDocument.createElement('div');
    root.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    parent.append(root);
    return { root, planes: [] };
  }
  const editor = { root: $('art'), current: layer($('art')) };
  function target(node) {
    const root = node.ownerDocument.createElement('div');
    node.prepend(root);
    root.style.cssText =
      'position:absolute;overflow:hidden;background:#000;isolation:isolate;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none';
    return { root, current: layer(root) };
  }
  const solo = target($('solo'));
  function targets() {
    return [
      editor,
      ...external.values(),
      ...(document.body.classList.contains('preview') ? [solo] : []),
    ];
  }
  function viewSize(view) {
    const r = view.root.parentElement.getBoundingClientRect(),
      w = Math.min(r.width, (r.height * W) / H);
    view.root.style.width = w + 'px';
    view.root.style.height = (w * H) / W + 'px';
  }
  // Each window crops the same composition. Keep warping in stage coordinates,
  // then scale the assigned slice to fill the physical display.
  function sizeOutput(view, index) {
    const settings = state.outputs;
    const { count, axis, gamma } = settings;
    const style = view.root.style;
    style.display = index < count ? '' : 'none';
    if (count === 1) {
      Object.assign(style, { top: '50%', left: '50%', transform: 'translate(-50%,-50%)', maskImage: '' });
      viewSize(view);
      return;
    }
    const { start, span, fade } = LumaForge.project.outputSlice(settings, index);
    const horizontal = axis === 'horizontal';
    const { width, height } = view.root.parentElement.getBoundingClientRect();
    const sx = width / W / (horizontal ? span : 1), sy = height / H / (horizontal ? 1 : span);
    const stops = [];
    function ramp(offset, reverse) {
      for (let i = 0; i <= 16; i++) {
        const t = i / 16, alpha = Math.pow(reverse ? 1 - t : t, 1 / gamma);
        stops.push('rgba(0,0,0,' + alpha + ') ' + (offset + t * fade) * 100 + '%');
      }
    }
    if (index > 0) ramp(start, false);
    if (index < count - 1) ramp(start + span - fade, true);
    Object.assign(style, {
      width: W + 'px', height: H + 'px', transformOrigin: '0 0',
      top: (horizontal ? 0 : -start * H * sy) + 'px',
      left: (horizontal ? -start * W * sx : 0) + 'px',
      transform: 'scale(' + sx + ',' + sy + ')',
      maskImage: fade ? 'linear-gradient(to ' + (horizontal ? 'right' : 'bottom') + ',' + stops.join(',') + ')' : '',
    });
  }
  function layout() {
    let w = $('workspace'),
      a = Math.max(1, Math.min(w.clientWidth - 44, ((w.clientHeight - 42) * W) / H)) * (renderer.performing ? 1 : zoom),
      b = (a * H) / W;
    ox = clamp(ox, -a * 0.55, a * 0.55);
    oy = clamp(oy, -b * 0.55, b * 0.55);
    Object.assign($('fitbox').style, {
      width: a + 'px',
      height: b + 'px',
      left: 'calc(50% + ' + (renderer.performing ? 0 : ox) + 'px)',
      top: 'calc(50% + ' + (renderer.performing ? 0 : oy) + 'px)',
    });
    $('zoom').textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%';
    $('minus').disabled = zoom <= 0.5;
    $('plus').disabled = zoom >= 4;
    viewSize(solo);
    place();
  }
  function placeLayer(v, cue, scale) {
    while (v.planes.length > state.surfaces.length) v.planes.pop().remove();
    state.surfaces.forEach((item, i) => {
      if (!v.planes[i]) {
        let c = v.root.ownerDocument.createElement('canvas');
        c.className = 'renderPlane';
        c.style.cssText =
          'position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none';
        v.root.prepend(c);
        v.planes.push(c);
      }
      const c = v.planes[i],
        l = cue.looks[i],
        src = sourceOf(l.src)?.node;
      // Reserve the whole frame, including any transparent margins around the image.
      const [w, h] =
        l.fit === 'contain' || l.fit === 'cover'
          ? frameSize(item.p)
          : [
              src?.videoWidth || src?.naturalWidth || src?.width || 1280,
              src?.videoHeight || src?.naturalHeight || src?.height || 640,
            ];
      const [start, end] = l.fit === 'span' ? item.span : [0, 1],
        factor = Math.min(1, W / w, H / h),
        cw = Math.max(1, Math.round(w * (end - start) * factor)),
        ch = Math.max(1, Math.round(h * factor));
      if (c.width !== cw) c.width = cw;
      if (c.height !== ch) c.height = ch;
      c.style.transform = matrix(item.p, cw, ch, scale);
      c.style.opacity = l.opacity / 100;
      c.style.mixBlendMode = l.blend;
      c.style.display = item.visible ? '' : 'none';
    });
  }
  function place() {
    if (transition && !state.scenes.includes(transition.from)) cancelTransition();
    for (const [index, view] of external) sizeOutput(view, index);
    const scale = $('fitbox').getBoundingClientRect().width / W;
    for (const v of targets()) {
      const s = v === editor ? scale : v !== solo && state.outputs.count > 1
        ? 1 : v.root.getBoundingClientRect().width / W;
      v.root.style.filter = master === 1 ? '' : 'brightness(' + master + ')';
      v.root.style.visibility = v !== editor && black ? 'hidden' : '';
      if (transition) {
        if (!v.previous) {
          v.previous = v.current;
          v.current = layer(v.root);
          // Opacity and clipping isolate a scene's blend modes. Give each
          // projected scene the same black backdrop as steady playback.
          if (v !== editor && transition.type !== 'slide')
            v.previous.root.style.background = v.current.root.style.background = '#000';
        }
        placeLayer(v.previous, transition.from, s);
      }
      placeLayer(v.current, scene(), s);
    }
    const sel = surface();
    const { flatten, frame } = LumaForge.mapping;
    $('guide').innerHTML =
      '<path class="marker" d="M0 27V0H27M1893 0H1920V27M1920 1053V1080H1893M27 1080H0V1053"/>' +
      state.surfaces
        .map((a, i) =>
          !a.visible
            ? ''
            : '<polygon points="' +
              (a.outline ? flatten(a.outline).map(frame(a.p).project) : a.p).join(' ') +
              '" class="' +
              (project.selection().includes(a) ? 'sel' : '') +
              '" stroke="' +
              (project.selection().includes(a) ? (a.locked ? '#bbbbcd' : '#e7485e') : '#b4b5db52') +
              '"/>',
        )
        .join('');
    $('knobs').hidden = !sel.visible || sel.locked;
    [...$('knobs').children].forEach((b, i) => {
      b.style.left = (100 * sel.p[i][0]) / W + '%';
      b.style.top = (100 * sel.p[i][1]) / H + '%';
    });
    project.drawTools?.();
    dirty = true;
  }
  let levels = LumaForge.beat.empty();
  function beginTransition(from, type, duration) {
    cancelTransition();
    if (!playing || type === 'cut' || !(duration > 0)) return;
    transition = { from, position, type, duration, time: 0, masks: new WeakMap() };
    dirty = true;
  }
  function cancelTransition() {
    if (!transition) return;
    transition = null;
    // Preview may have closed during the transition, leaving a hidden layer.
    for (const v of [editor, solo, ...external.values()]) {
      if (!v?.previous) continue;
      v.previous.root.remove();
      v.previous = null;
      const style = v.current.root.style;
      style.opacity = style.mixBlendMode = style.clipPath = style.background = '';
    }
    syncVideo();
    dirty = true;
  }
  function composite(view, type, p) {
    const from = view.previous.root.style,
      to = view.current.root.style;
    if (type === 'crossfade') {
      // Sum the weighted scenes so an opaque image stays opaque at the midpoint.
      to.mixBlendMode = 'plus-lighter';
      from.opacity = 1 - p;
      to.opacity = p;
    } else if (type === 'black') {
      from.opacity = Math.max(0, 1 - 2 * p);
      to.opacity = Math.max(0, 2 * p - 1);
    } else if (type === 'wipe') {
      from.clipPath = 'inset(0 0 0 ' + p * 100 + '%)';
      to.clipPath = 'inset(0 ' + (1 - p) * 100 + '% 0 0)';
    }
  }
  function sources() {
    const used = new Set(scene().looks.map((l) => l.src));
    if (transition) for (const l of transition.from.looks) used.add(l.src);
    return used;
  }
  function effectCount(cue) {
    return cue.looks.reduce((sum, look, i) =>
      sum + (state.surfaces[i].visible ? LumaForge.effects.count(look) : 0), 0);
  }
  function paint() {
    for (const id of sources()) {
      const x = sourceOf(id);
      if (x?.node.tagName === 'VIDEO') checkEnd(x.node);
      if (x?.draw && id !== 'Test Grid') x.draw(elapsed, levels);
    }
    const views = targets();
    effects.begin(effectCount(scene()) + (transition ? effectCount(transition.from) : 0));
    let shift = 0;
    if (transition) {
      const { type, from, time, duration } = transition;
      const p = time / duration;
      for (const view of views) composite(view, type, p);
      paintLayer(views.map((v) => v.previous), from, type === 'slide' ? -p : 0);
      if (type === 'slide') shift = 1 - p;
    }
    paintLayer(views.map((v) => v.current), scene(), shift);
    effects.end();
    dirty = false;
  }
  function paintLayer(views, cue, shift) {
    const [primary, ...copies] = views;
    const at = transition?.from === cue ? transition.position : position;
    state.surfaces.forEach((s, i) => {
      if (!s.visible) return;
      const l = cue.looks[i],
        src = sourceOf(l.src),
        c = primary.planes[i],
        ctx = c.getContext('2d');
      const values = LumaForge.project.sample(l, at);
      for (const view of views) view.planes[i].style.opacity = values.opacity / 100;
      const { effect, band, amount } = l.reaction;
      const strength = (levels[band] * amount) / 100;
      const zoom =
        effect === 'pulse' || effect === 'zoom'
          ? 1 + (effect === 'pulse' ? 0.145 : 0.34) * strength
          : 1;
      const bright =
        values.bright * (1 + (effect === 'pulse' ? 0.32 : effect === 'glow' ? 0.75 : 0) * strength);
      const hue = values.hue + (effect === 'hue' ? 125 * strength : 0);
      const saturation = values.saturation;
      const filter =
        bright === 100 && hue === 0 && saturation === 100
          ? 'none'
          : 'brightness(' +
            Number(bright.toFixed(1)) +
            '%) hue-rotate(' +
            Number(hue.toFixed(1)) +
            'deg) saturate(' +
            Number(saturation.toFixed(1)) +
            '%)';
      for (const view of views)
        if (view.planes[i].style.filter !== filter) view.planes[i].style.filter = filter;
      // Keep the previous frame in every view while a loop seeks to its in point.
      if (src?.node.seeking && src.node.readyState < 2 && c.lastSource === l.src) return;
      c.lastSource = l.src;
      ctx.clearRect(0, 0, c.width, c.height);
      if (src && (src.node.tagName !== 'VIDEO' || src.node.readyState >= 2)) {
        const rect = mediaRect(s, l.fit, src, zoom);
        // A single surface can have different canvas sizes in the two layers.
        // Keep their cached feathered stencils separate while sharing live geometry.
        const current = editor.current.planes[i];
        if (transition && (c.width !== current.width || c.height !== current.height)) {
          const { masks } = transition;
          if (!masks.has(s)) masks.set(s, Object.create(s));
          s = masks.get(s);
        }
        LumaForge.warp.draw(ctx, s, effects.render(l, src, elapsed), rect, shift);
      }
      for (const v of copies) {
        const d = v.planes[i].getContext('2d');
        d.clearRect(0, 0, c.width, c.height);
        d.drawImage(c, 0, 0);
      }
    });
  }
  let frames = 0, meterStart = stamp;
  let raf = 0,
    host = window,
    drawTime = -100;
  function tick() {
    raf = host.requestAnimationFrame(tick);
    const now = performance.now(),
      delta = (now - stamp) / 1000;
    stamp = now;
    if (playing) {
      position = Math.min(1000, position + delta * 1000 / (scene().cue?.seconds || 10));
      elapsed += delta * Number($('speed').value);
      if (transition) {
        transition.time += delta;
        if (transition.time >= transition.duration) cancelTransition();
      }
    }
    levels = audio.sample();
    renderer.onTick?.(delta, levels, playing, audio.mode);
    renderer.onPosition?.(position);
    if (dirty || (playing && now - drawTime >= 16)) {
      drawTime = now;
      audio.onframe(levels);
      frames++;
      if (now - meterStart >= 750) {
        renderer.onFps?.(Math.round(frames * 1000 / (now - meterStart)));
        frames = 0;
        meterStart = now;
      }
      paint();
      let secs = Math.floor(elapsed),
        clock =
          String(Math.floor(secs / 60)).padStart(2, '0') + ':' + String(secs % 60).padStart(2, '0');
      if (clock !== $('clock').textContent) $('clock').textContent = clock;
    }
  }
  function transfer(to) {
    try {
      host.cancelAnimationFrame(raf);
    } catch {}
    host = to;
    raf = host.requestAnimationFrame(tick);
  }
  // Keep temporary transport state on the decoded player, outside the layout.
  const players = new WeakMap();
  function player(node) {
    if (!players.has(node)) {
      players.set(node, { active: false, held: false, finished: false });
      node.onseeked = () => { dirty = true; };
      node.ondurationchange = () => syncVideo();
      node.ontimeupdate = () => renderer.onVideoChange?.(node);
      node.onended = () => {
        checkEnd(node);
        renderer.onVideoChange?.(node);
      };
    }
    return players.get(node);
  }
  function playVideo(node) {
    node.play().catch((error) => {
      if (error.name !== 'AbortError') tell('Press Play to start video.');
    });
  }
  function checkEnd(node) {
    const p = players.get(node);
    if (!playing || !p?.active || p.held || p.finished || node.seeking || node.loop) return;
    if (!node.ended && node.currentTime < p.end) return;
    if (p.loop) {
      node.currentTime = p.start;
      if (node.paused) playVideo(node);
    } else {
      node.pause();
      p.finished = true;
      renderer.onVideoChange?.(node);
      if (node.currentTime > p.end) node.currentTime = p.end;
    }
    dirty = true;
  }
  function syncVideo() {
    const used = sources();
    for (const [id, { node }] of library.imported()) {
      if (node.tagName !== 'VIDEO') continue;
      const p = player(node), settings = project.clip(id);
      const duration = Number.isFinite(node.duration) ? node.duration : Infinity;
      const start = settings.start < duration ? settings.start : 0;
      const end = Math.min(duration, settings.end ?? Infinity);
      if (p.start !== start || p.end !== end || p.loop !== settings.loop || !p.active)
        p.finished = false;
      Object.assign(p, { start, end, loop: settings.loop, active: used.has(id) });
      node.loop = settings.loop && start === 0 && end === duration;
      node.playbackRate = Number($('speed').value) * settings.rate;
      if (p.active && playing && !p.held && !p.finished) {
        if (node.ended || node.currentTime < start || node.currentTime >= end)
          node.currentTime = start;
        if (node.paused !== false) playVideo(node);
      } else node.pause();
      renderer.onVideoChange?.(node);
    }
    dirty = true;
  }
  function resetVideo() {
    for (const [id, { node }] of library.imported()) {
      if (node.tagName !== 'VIDEO') continue;
      const p = player(node);
      p.active = p.held = p.finished = false;
      node.pause();
      const { start } = project.clip(id);
      node.currentTime = start < node.duration ? start : 0;
    }
  }
  function controlVideo(node, action, time) {
    const p = player(node);
    if (action === 'seek') node.currentTime = time;
    if (action === 'restart' || (action === 'toggle' && p.finished)) node.currentTime = p.start;
    if (action === 'toggle') p.held = !p.held && !p.finished;
    p.finished = false;
    syncVideo();
  }
  function toggle() {
    playing = !playing;
    if (playing) stamp = performance.now();
    frames = 0;
    meterStart = performance.now();
    renderer.onFps?.(null);
    audio.setPlaying(playing);
    $('play').innerHTML = icon(playing ? 'pause' : 'play');
    $('play').title = playing ? 'Pause (Space)' : 'Play (Space)';
    $('play').setAttribute('aria-label', $('play').title);
    syncVideo();
  }
  $('speed').onchange = syncVideo;
  $('play').onclick = toggle;

  function setOutput(outputWindow, index = 0) {
    if (outputWindow) {
      const view = target(outputWindow.document.body);
      view.host = outputWindow;
      external.set(index, view);
    } else external.delete(index);
    layout();
    paint();
    transfer(external.values().next().value?.host || window);
  }
  function blackout(enabled) {
    black = enabled;
    place();
  }
  function panTo(x, y) {
    ox = x;
    oy = y;
    layout();
  }
  function scaleView(factor) {
    zoom = clamp(zoom * factor, 0.5, 4);
    if (Math.abs(zoom - 1) < 0.001) zoom = 1;
    layout();
  }
  $('zoom').onclick = () => {
    zoom = 1;
    ox = oy = 0;
    layout();
  };
  $('plus').onclick = () => scaleView(1.25);
  $('minus').onclick = () => scaleView(0.8);

  function stop() {
    host.cancelAnimationFrame(raf);
  }
  const renderer = {
    effects,
    get position() { return position; },
    seek(at) {
      position = clamp(at, 0, 1000);
      dirty = true;
    },
    setMaster(value) {
      master = clamp(value, 0, 1);
      place();
    },
    get blackoutActive() { return black; },
    player,
    controlVideo,
    resetVideo,
    beginTransition,
    cancelTransition,
    get playing() {
      return playing;
    },
    invalidate: () => {
      dirty = true;
    },
    layout,
    place,
    paint,
    syncVideo,
    toggle,
    transfer,
    stop,
    setOutput,
    blackout,
    panTo,
    scaleView,
    get offset() {
      return { ox, oy };
    },
  };
  return renderer;
};
