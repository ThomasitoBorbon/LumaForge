'use strict';
LumaForge.createScenes = function createScenes(project, library, refresh, commit) {
  const { $, q, canvas, btn, el, tell, icon } = LumaForge.dom;
  const { W, H } = LumaForge.geometry;
  const { clone } = LumaForge.project;
  const { state, scene } = project;
  const { sourceOf } = library;
  function cueThumb(sc) {
    const c = canvas(320, 160),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#08090d';
    ctx.fillRect(0, 0, 320, 160);
    ctx.scale(320 / W, 160 / H);
    for (let i = state.surfaces.length - 1; i >= 0; i--) {
      let s = state.surfaces[i],
        l = sc.looks[i],
        src = sourceOf(l.src);
      if (!src || !s.visible) continue;
      let p = s.p,
        x = p.map((a) => a[0]),
        y = p.map((a) => a[1]),
        xmin = Math.min(...x),
        ymin = Math.min(...y),
        [a, b] = l.fit === 'span' ? s.span : [0, 1];
      let n = src.still || src.node,
        w = n.naturalWidth || n.width,
        h = n.naturalHeight || n.height;
      ctx.save();
      ctx.beginPath();
      p.forEach((v) => ctx.lineTo(...v));
      ctx.clip();
      ctx.globalAlpha = l.opacity / 100;
      if (l.hue || l.bright !== 100 || l.saturation !== 100)
        ctx.filter =
          'brightness(' +
          l.bright +
          '%) hue-rotate(' +
          l.hue +
          'deg) saturate(' +
          l.saturation +
          '%)';
      if (s.outline || s.mesh || s.mask) {
        const thumb = canvas(160, 90);
        LumaForge.warp.draw(thumb.getContext('2d'), s, n, [a * w, 0, (b - a) * w, h]);
        n = thumb;
        w = 160;
        h = 90;
        a = 0;
        b = 1;
      }
      ctx.drawImage(
        n,
        a * w,
        0,
        (b - a) * w,
        h,
        xmin,
        ymin,
        Math.max(...x) - xmin,
        Math.max(...y) - ymin,
      );
      ctx.restore();
    }
    return c;
  }
  function drawCues() {
    const box = $('sceneList'),
      scroll = box.scrollLeft;
    box.replaceChildren();
    state.scenes.forEach((sc, i) => {
      let b = btn('tile cue' + (state.current === i ? ' chosen' : ''), 'Switch to ' + sc.name, () =>
          switchTo(i),
        ),
        t = el('span', 'thumb'),
        row = el('span', 'row');
      t.append(cueThumb(sc));
      row.append(el('span', 'num', String(i + 1)), el('span', 'ellipsis', sc.name));
      b.append(t, row);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        switchTo(i);
        $('sceneMenu').click();
      };
      box.append(b);
    });
    const plus = btn('tile newCue', 'Create a scene from the current look', newScene);
    let th = el('span', 'thumb');
    th.innerHTML = icon('plus');
    plus.append(th, el('span', 'ellipsis', 'New scene'));
    box.append(plus);
    box.scrollLeft = scroll;
  }
  function reveal() {
    q('.cue.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function switchTo(i) {
    state.current = (i + state.scenes.length) % state.scenes.length;
    refresh();
    reveal();
  }
  $('previous').onclick = () => switchTo(state.current - 1);
  $('next').onclick = () => switchTo(state.current + 1);
  function newScene() {
    if (state.scenes.length >= 24) return tell('This demo supports 24 scenes.');
    let next = clone(scene());
    next.name = 'Scene ' + (state.scenes.length + 1);
    state.current = state.scenes.push(next) - 1;
    commit();
    reveal();
    tell('Scene copied. Pick media to change its look.');
  }

  return { drawCues, switchTo, newScene, reveal };
};
