'use strict';
// One render loop serves the editor, preview and optional projector window.
LumaForge.createRenderer = function createRenderer(project, library, audio) {
  const { $, icon, tell } = LumaForge.dom;
  const { W, H, clamp, matrix } = LumaForge.geometry;
  const { state, scene, surface } = project;
  const { sourceOf } = library;
  let playing = true,
    elapsed = 0,
    stamp = performance.now(),
    zoom = 1,
    ox = 0,
    oy = 0,
    black = false,
    external = null,
    dirty = true;
  const editor = { root: $('art'), planes: [] };
  function target(node) {
    const root = node.ownerDocument.createElement('div');
    node.prepend(root);
    root.style.cssText =
      'position:absolute;overflow:hidden;background:#000;isolation:isolate;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none';
    return { root, planes: [] };
  }
  const solo = target($('solo'));
  function targets() {
    return [
      editor,
      ...(external ? [external] : []),
      ...(document.body.classList.contains('preview') ? [solo] : []),
    ];
  }
  function viewSize(view) {
    const r = view.root.parentElement.getBoundingClientRect(),
      w = Math.min(r.width, (r.height * W) / H);
    view.root.style.width = w + 'px';
    view.root.style.height = (w * H) / W + 'px';
  }
  function layout() {
    let w = $('workspace'),
      a = Math.max(1, Math.min(w.clientWidth - 44, ((w.clientHeight - 42) * W) / H)) * zoom,
      b = (a * H) / W;
    ox = clamp(ox, -a * 0.55, a * 0.55);
    oy = clamp(oy, -b * 0.55, b * 0.55);
    Object.assign($('fitbox').style, {
      width: a + 'px',
      height: b + 'px',
      left: 'calc(50% + ' + ox + 'px)',
      top: 'calc(50% + ' + oy + 'px)',
    });
    $('zoom').textContent = zoom === 1 ? 'Fit' : Math.round(zoom * 100) + '%';
    $('minus').disabled = zoom <= 0.5;
    $('plus').disabled = zoom >= 4;
    if (external) viewSize(external);
    viewSize(solo);
    place();
  }
  function place() {
    const scale = $('fitbox').getBoundingClientRect().width / W;
    for (const v of targets()) {
      const s = v === editor ? scale : v.root.getBoundingClientRect().width / W;
      v.root.style.visibility = v !== editor && black ? 'hidden' : '';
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
        let c = v.planes[i],
          l = scene().looks[i],
          src = sourceOf(l.src)?.node,
          w = src?.videoWidth || src?.naturalWidth || src?.width || 1280,
          h = src?.videoHeight || src?.naturalHeight || src?.height || 640;
        let [start, end] = l.fit === 'span' ? item.span : [0, 1],
          factor = Math.min(1, W / w, H / h),
          cw = Math.max(1, Math.round(w * (end - start) * factor)),
          ch = Math.max(1, Math.round(h * factor));
        if (c.width !== cw) c.width = cw;
        if (c.height !== ch) c.height = ch;
        c.style.transform = matrix(item.p, cw, ch, s);
        c.style.opacity = l.opacity / 100;
        c.style.mixBlendMode = l.blend;
        c.style.display = item.visible ? '' : 'none';
      });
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
  function paint() {
    const srcs = new Set(scene().looks.map((l) => l.src));
    for (const id of srcs) {
      const x = sourceOf(id);
      if (x?.draw && id !== 'Test Grid') x.draw(elapsed, levels);
    }
    const views = targets();
    state.surfaces.forEach((s, i) => {
      if (!s.visible) return;
      let l = scene().looks[i],
        src = sourceOf(l.src)?.node,
        c = editor.planes[i],
        ctx = c.getContext('2d');
      const { effect, band, amount } = l.reaction;
      const strength = (levels[band] * amount) / 100;
      const zoom =
        effect === 'pulse' || effect === 'zoom'
          ? 1 + (effect === 'pulse' ? 0.145 : 0.34) * strength
          : 1;
      const bright =
        l.bright * (1 + (effect === 'pulse' ? 0.32 : effect === 'glow' ? 0.75 : 0) * strength);
      const hue = l.hue + (effect === 'hue' ? 125 * strength : 0);
      const saturation = l.saturation;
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
      ctx.clearRect(0, 0, c.width, c.height);
      if (src && (!(src.tagName === 'VIDEO') || src.readyState >= 2)) {
        let w = src.videoWidth || src.naturalWidth || src.width,
          h = src.videoHeight || src.naturalHeight || src.height,
          [a, b] = l.fit === 'span' ? s.span : [0, 1];
        // Zoom in source space so matching panorama slices stay continuous.
        LumaForge.warp.draw(ctx, s, src, [
          w * (0.5 + (a - 0.5) / zoom),
          (h * (1 - 1 / zoom)) / 2,
          (w * (b - a)) / zoom,
          h / zoom,
        ]);
      }
      for (const v of views)
        if (v !== editor) {
          let d = v.planes[i].getContext('2d');
          d.clearRect(0, 0, c.width, c.height);
          d.drawImage(c, 0, 0);
        }
    });
    dirty = false;
  }
  let raf = 0,
    host = window,
    drawTime = -100;
  function tick() {
    raf = host.requestAnimationFrame(tick);
    let now = performance.now();
    if (playing) elapsed += (now - stamp) * 0.001 * Number($('speed').value);
    stamp = now;
    levels = audio.sample();
    if (dirty || (playing && now - drawTime >= 32)) {
      drawTime = now;
      audio.onframe(levels);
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
  function syncVideo() {
    const used = new Set(scene().looks.map((l) => l.src));
    for (const [id, x] of library.imported())
      if (x.node.tagName === 'VIDEO') {
        x.node.playbackRate = Number($('speed').value);
        if (playing && used.has(id)) x.node.play().catch(() => tell('Press Play to start video.'));
        else x.node.pause();
      }
  }
  function toggle() {
    playing = !playing;
    audio.setPlaying(playing);
    $('play').innerHTML = icon(playing ? 'pause' : 'play');
    $('play').title = playing ? 'Pause (Space)' : 'Play (Space)';
    $('play').setAttribute('aria-label', $('play').title);
    syncVideo();
  }
  $('speed').onchange = syncVideo;
  $('play').onclick = toggle;

  function setOutput(outputWindow) {
    external = outputWindow ? target(outputWindow.document.body) : null;
    layout();
    paint();
    transfer(outputWindow || window);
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
  return {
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
};
