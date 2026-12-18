'use strict';
LumaForge.bindInput = function bindInput(project, renderer, editor, files, output) {
  const { $, q, tell, closeDrawer } = LumaForge.dom;
  const { W, H, valid, moved, clamp, hit: surfaceAt } = LumaForge.geometry;
  const { clone } = LumaForge.project;
  const { state, surface } = project;
  const { layout, place, scaleView, toggle } = renderer;
  const { pins, selectSurface, switchTo, commit } = editor;
  const { help, download } = files;
  const { preview } = output;
  let pan = false,
    snap = false,
    drag = null;
  function tool(on) {
    pan = on;
    $('workspace').classList.toggle('hand', on);
    $('pointer').classList.toggle('on', !on);
    $('pan').classList.toggle('on', on);
  }
  $('pointer').onclick = () => tool(false);
  $('pan').onclick = () => tool(true);
  $('snap').onclick = () => {
    snap = !snap;
    $('snap').classList.toggle('on', snap);
    tell(snap ? 'Snapping to 20 px' : 'Snapping off');
  };
  $('grid').onclick = () => {
    $('grid').classList.toggle('on');
    $('workspace').classList.toggle('nodots');
  };

  const area = $('workspace');
  area.onwheel = (e) => {
    e.preventDefault();
    scaleView(e.deltaY < 0 ? 1.25 : 0.8);
  };
  // Pointer coordinates are relative to the same 1920 × 1080 output for every zoom.
  function pos(e) {
    let r = $('fitbox').getBoundingClientRect();
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height];
  }

  function hit(point) {
    return surfaceAt(state.surfaces, point);
  }
  area.onpointerdown = (e) => {
    if (drag || e.button === 2) return;
    e.preventDefault();
    let point = pos(e),
      id = e.target.dataset.id;
    if (pan || e.button === 1) {
      drag = { pan: true, x: e.clientX, y: e.clientY, ...renderer.offset };
      area.classList.add('grabbing');
    } else {
      const i = id != null ? state.selected : hit(point);
      if (i < 0) return;
      if (i !== state.selected) selectSurface(i);
      if (surface().locked) return;
      drag = { point, p: clone(surface().p), at: id == null ? -1 : +id };
      if (id != null) {
        e.target.classList.add('dragging');
        e.target.focus({ preventScroll: true });
      } else area.focus({ preventScroll: true });
    }
    drag.id = e.pointerId;
    area.setPointerCapture(e.pointerId);
  };
  area.onpointermove = (e) => {
    if (!drag) {
      area.style.cursor = pan ? 'grab' : hit(pos(e)) >= 0 ? 'move' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (drag.pan) {
      renderer.panTo(drag.ox + e.clientX - drag.x, drag.oy + e.clientY - drag.y);
      return;
    }
    const [x, y] = pos(e),
      d = drag,
      quant = (n) => (snap ? 20 * Math.round(n / 20) : Math.round(n));
    let dx = x - d.point[0],
      dy = y - d.point[1],
      next = clone(d.p);
    if (d.at === -1) next = moved(next, quant(dx), quant(dy));
    else
      next[d.at] = [clamp(quant(d.p[d.at][0] + dx), 0, W), clamp(quant(d.p[d.at][1] + dy), 0, H)];
    if (!valid(next)) return;
    surface().p = next;
    place();
    pins();
    const pt = next[Math.max(d.at, 0)];
    $('position').hidden = false;
    $('position').textContent = 'X ' + Math.round(pt[0]) + '   Y ' + Math.round(pt[1]);
  };
  function finishDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    area.classList.remove('grabbing');
    $('position').hidden = true;
    q('.knob.dragging')?.classList.remove('dragging');
    if (!d.pan) {
      if (e.type === 'pointercancel') {
        surface().p = d.p;
        place();
        pins();
      }
      commit(false);
    }
  }
  area.onpointerup = area.onpointercancel = area.onlostpointercapture = finishDrag;
  new ResizeObserver(layout).observe(area);

  window.onkeydown = (e) => {
    if (e.target.matches('input,select,textarea') || $('modal').open || drag) return;
    let k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z' || k === 'y') {
        e.preventDefault();
        $(e.shiftKey || k === 'y' ? 'redo' : 'undo').click();
      } else if (k === 's' || k === 'o') {
        e.preventDefault();
        if (!e.repeat) {
          if (k === 's') download();
          else $('mapFile').click();
        }
      }
      return;
    }
    if (k === 'escape') {
      if (document.body.classList.contains('preview')) preview();
      closeDrawer();
      $('menu').hidden = true;
      return;
    }
    if (k.startsWith('arrow') && !document.body.classList.contains('preview')) {
      e.preventDefault();
      if (!surface().visible || surface().locked) return;
      const step = e.shiftKey ? 10 : 1,
        dx = step * ((k === 'arrowright') - (k === 'arrowleft')),
        dy = step * ((k === 'arrowdown') - (k === 'arrowup')),
        i = e.target.dataset.id;
      let p = clone(surface().p);
      if (i != null) {
        p[i][0] += dx;
        p[i][1] += dy;
      } else p = moved(p, dx, dy);
      if (valid(p)) {
        surface().p = p;
        place();
        pins();
        commit(false);
      }
      return;
    }
    if (e.repeat) return;
    if (k === ' ') {
      e.preventDefault();
      toggle();
    } else if (+k > 0 && +k <= state.scenes.length) switchTo(+k - 1);
    else if (k === 'f') preview();
    else if (k === 'b') $('black').click();
    else if (!document.body.classList.contains('preview')) {
      if (k === 'g') $('grid').click();
      if (k === 's') $('snap').click();
      if (k === 'v' || k === 'h') tool(k === 'h');
      if (k === '?') help();
      if (k === 'delete') $('delete').click();
    }
  };
};
