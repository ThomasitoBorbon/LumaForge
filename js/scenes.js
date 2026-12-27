'use strict';
LumaForge.createScenes = function createScenes(project, library, renderer, recall, commit) {
  const { $, q, canvas, btn, el, tell, icon } = LumaForge.dom;
  const { W, H } = LumaForge.geometry;
  const { grid, frame, mediaRect } = LumaForge.mapping;
  const { clone } = LumaForge.project;
  const { state, scene } = project;
  const { sourceOf } = library;
  const show = LumaForge.bindShow(project, renderer, switchTo, commit);
  const box = $('sceneList');
  const thumbnails = LumaForge.effects.create(true);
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
      LumaForge.warp.draw(planeCtx, s, thumbnails.render(l, src, 0), mediaRect(s, l.fit, src));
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
        // The mesh helper already computes triangle clips in canvas pixels.
        ctx.resetTransform();
        LumaForge.warp.draw(ctx, { mesh: { n: 2, points } }, plane);
      }
      ctx.restore();
    }
    return c;
  }
  function drawCues() {
    const scroll = box.scrollLeft;
    box.replaceChildren();
    state.scenes.forEach((sc, i) => {
      const b = btn('tile cue' + (state.current === i ? ' chosen' : ''), 'Switch to ' + sc.name),
        t = el('span', 'thumb'),
        row = el('span', 'row');
      const { seconds, beats, transition, duration } = sc.cue;
      b.style.setProperty('--cueHue', (i * 67 + 345) % 360);
      const span = beats ? beats + ' beats' : seconds + 's';
      const effect = transition === 'black' ? 'fade through black' : transition;
      b.title += ' · ' + span + ' · ' + (transition === 'cut' || !duration ? 'cut' : duration + 's ' + effect);
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-current', i === state.current);
      bindReorder(b, i);
      t.append(cueThumb(sc), el('span', 'cueLength', span), el('span', 'cueProgress'));
      row.append(el('span', 'num', String(i + 1)), el('span', 'ellipsis', sc.name));
      b.append(t, row);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        if (renderer.performing) return;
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
    show.sync();
  }
  function reveal() {
    q('.cue.chosen')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function switchTo(i) {
    const index = (i + state.scenes.length) % state.scenes.length;
    if (index !== state.current) {
      const { beats, seconds } = state.scenes[index].cue;
      const { transition, duration } = renderer.liveCue || state.scenes[index].cue;
      const length = show.running && !beats ? Math.min(seconds, duration) : duration;
      renderer.beginTransition(scene(), transition, length);
      renderer.seek(0);
      state.current = index;
      recall(show.running);
      box.querySelectorAll('.cue').forEach((node, j) => {
        node.classList.toggle('chosen', j === index);
        node.setAttribute('aria-current', j === index);
      });
    } else {
      renderer.cancelTransition();
      renderer.seek(0);
    }
    show.entered();
    reveal();
  }
  function moveScene(from, to) {
    if (from === to || !state.scenes[from] || !state.scenes[to]) return;
    show.pause();
    const active = scene();
    const [item] = state.scenes.splice(from, 1);
    state.scenes.splice(to, 0, item);
    state.current = state.scenes.indexOf(active);
    commit(false);
    box.children[to].focus();
    tell('Moved ' + item.name + ' to position ' + (to + 1) + '.');
  }

  function insertionPoint(x) {
    for (let i = 0; i < state.scenes.length; i++) {
      const r = box.children[i].getBoundingClientRect();
      if (x < r.left + r.width / 2) return i;
    }
    return state.scenes.length;
  }
  function bindReorder(button, from) {
    let start = null, moved = false;
    button.onclick = (e) => {
      if (!moved || !e.detail) switchTo(from);
    };
    button.onpointerdown = (e) => {
      if (renderer.performing || !e.isPrimary || e.button !== 0) return;
      moved = false;
      // Leave touch swipes available for scrolling. Drag the scene number to reorder.
      if (e.pointerType === 'touch' && !e.target.closest('.num')) return;
      start = e.clientX;
      button.setPointerCapture(e.pointerId);
    };
    button.onpointermove = (e) => {
      if (start === null || !e.isPrimary) return;
      if (!moved) {
        if (Math.abs(e.clientX - start) < 6) return;
        moved = true;
        show.pause();
        button.classList.add('moving');
      }
      const r = box.getBoundingClientRect();
      if (e.clientX > r.right - 28) box.scrollLeft += 20;
      if (e.clientX < r.left + 28) box.scrollLeft -= 20;
      const at = insertionPoint(e.clientX);
      [...box.children].forEach((node, i) => node.classList.toggle('dropBefore', i === at));
    };
    function finish(e) {
      if (start === null || !e.isPrimary) return;
      start = null;
      if (!moved) return;
      button.classList.remove('moving');
      box.querySelector('.dropBefore')?.classList.remove('dropBefore');
      const r = box.getBoundingClientRect();
      if (e.type !== 'pointerup' || e.clientY < r.top || e.clientY > r.bottom) return;
      const at = insertionPoint(e.clientX);
      moveScene(from, at > from ? at - 1 : at);
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = finish;
  }
  $('previous').onclick = () => switchTo(state.current - 1);
  $('next').onclick = () => switchTo(state.current + 1);
  function newScene() {
    if (state.scenes.length >= 24) return tell('A project can contain up to 24 scenes.');
    let next = clone(scene());
    next.name = 'Scene ' + (state.scenes.length + 1);
    state.current = state.scenes.push(next) - 1;
    renderer.seek(0);
    commit();
    reveal();
    tell('Scene copied. Pick media to change its look.');
  }

  return { drawCues, switchTo, newScene, reveal, moveScene, pauseShow: show.pause };
};
