'use strict';
LumaForge.createScenes = function createScenes(project, library, refresh, commit) {
  const { $, q, canvas, btn, el, tell, icon } = LumaForge.dom;
  const { W, H } = LumaForge.geometry;
  const { grid, frame, mediaRect } = LumaForge.mapping;
  const { clone } = LumaForge.project;
  const { state, scene } = project;
  const { sourceOf } = library;
  const plane = canvas(320, 180),
    planeCtx = plane.getContext('2d');
  function cueThumb(sc) {
    const c = canvas(320, 180),
      ctx = c.getContext('2d');
    ctx.fillStyle = '#08090d';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(c.width / W, c.height / H);
    for (let i = state.surfaces.length - 1; i >= 0; i--) {
      let s = state.surfaces[i],
        l = sc.looks[i],
        src = sourceOf(l.src);
      if (!src || !s.visible) continue;
      planeCtx.clearRect(0, 0, plane.width, plane.height);
      LumaForge.warp.draw(planeCtx, s, src.still || src.node, mediaRect(s, l.fit, src));
      ctx.save();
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
      const [[x, y], [r, t], [u, v], [a, b]] = s.p;
      if (Math.abs(x + u - r - a) < 0.01 && Math.abs(y + v - t - b) < 0.01) {
        // A single affine transform also handles rotated rectangular surfaces.
        ctx.transform(r - x, t - y, a - x, b - y, x, y);
        ctx.drawImage(plane, 0, 0, 1, 1);
      } else {
        // Approximate the pinned perspective at thumbnail resolution.
        const points = grid(2).map(frame(s.p).project).map(([x, y]) => [x / W, y / H]);
        ctx.beginPath();
        s.p.forEach((p) => ctx.lineTo(...p));
        ctx.clip();
        LumaForge.warp.draw(ctx, { mesh: { n: 2, points } }, plane);
      }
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
