'use strict';
// One render loop serves the editor, preview and optional projector window.
LumaForge.createRenderer = function createRenderer(project, library) {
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
        c.style.filter =
          l.hue || l.bright !== 100
            ? 'brightness(' + l.bright + '%) hue-rotate(' + l.hue + 'deg)'
            : 'none';
        c.style.mixBlendMode = l.blend;
        c.style.display = item.visible ? '' : 'none';
      });
    }
    const sel = surface();
    $('guide').innerHTML =
      '<path class="marker" d="M0 27V0H27M1893 0H1920V27M1920 1053V1080H1893M27 1080H0V1053"/>' +
      state.surfaces
        .map((a, i) =>
          !a.visible
            ? ''
            : '<polygon points="' +
              a.p.join(' ') +
              '" class="' +
              (state.selected === i ? 'sel' : '') +
              '" stroke="' +
              (state.selected === i ? (a.locked ? '#bbbbcd' : '#60efd8') : '#b4b5db52') +
              '"/>',
        )
        .join('');
    $('knobs').hidden = !sel.visible || sel.locked;
    [...$('knobs').children].forEach((b, i) => {
      b.style.left = (100 * sel.p[i][0]) / W + '%';
      b.style.top = (100 * sel.p[i][1]) / H + '%';
    });
    dirty = true;
  }
  function paint() {
    const srcs = new Set(scene().looks.map((l) => l.src));
    for (const id of srcs) {
      const x = sourceOf(id);
      if (x?.draw && id !== 'Test Grid') x.draw(elapsed);
    }
    const views = targets();
    state.surfaces.forEach((s, i) => {
      if (!s.visible) return;
      let l = scene().looks[i],
        src = sourceOf(l.src)?.node,
        c = editor.planes[i],
        ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      if (src && (!(src.tagName === 'VIDEO') || src.readyState >= 2)) {
        let w = src.videoWidth || src.naturalWidth || src.width,
          h = src.videoHeight || src.naturalHeight || src.height,
          [a, b] = l.fit === 'span' ? s.span : [0, 1];
        ctx.drawImage(src, w * a, 0, w * (b - a), h, 0, 0, c.width, c.height);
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
    if (dirty || (playing && now - drawTime >= 32)) {
      drawTime = now;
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
