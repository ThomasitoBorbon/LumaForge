'use strict';
LumaForge.bindInput = function bindInput(project, renderer, editor, files, output, tools) {
  const { $, q, tell, closeDrawer } = LumaForge.dom;
  const { W, H, valid, clamp, scaleFromCorner, hit: surfaceAt } = LumaForge.geometry;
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
    if (on) tools.exit();
    pan = on;
    $('workspace').classList.toggle('hand', on);
    $('pointer').classList.toggle('on', !on);
    $('pan').classList.toggle('on', on);
  }
  $('pointer').onclick = () => {
    tools.exit();
    tool(false);
  };
  tools.pointer = () => tool(false);
  $('pan').onclick = () => tool(true);
  $('snap').onclick = () => {
    snap = !snap;
    $('snap').classList.toggle('on', snap);
    $('snap').setAttribute('aria-pressed', String(snap));
    clearGuides();
    tell(snap ? 'Snapping to surfaces, output guides and grid' : 'Snapping off');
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
  const lines = [null, null];
  const clearGuides = () => { lines.fill(null); $('snapGuides').innerHTML = ''; };
  const targets = () => LumaForge.snapping.guides(state.surfaces, drag?.selected || project.selection());
  const tolerance = () => 8 * W / Math.max(1, $('fitbox').getBoundingClientRect().width);
  const quant = (n, axis = 0) => {
    if (!snap) return Math.round(n);
    const result = LumaForge.snapping.coordinate(n, axis, targets(), tolerance());
    lines[axis] = result.guide;
    return result.value;
  };
  function drawGuides() {
    $('snapGuides').innerHTML = lines.map((n, axis) => n === null ? '' : axis === 0
      ? '<line x1="' + n + '" x2="' + n + '" y1="0" y2="' + H + '"/>'
      : '<line y1="' + n + '" y2="' + n + '" x1="0" x2="' + W + '"/>').join('');
  }
  area.onpointerdown = (e) => {
    if (e.target.closest('#drawBar')) return;
    if (drag || e.button === 2) return;
    e.preventDefault();
    let point = pos(e),
      id = e.target.dataset.id;
    if (pan || e.button === 1) {
      drag = { pan: true, x: e.clientX, y: e.clientY, ...renderer.offset };
      area.classList.add('grabbing');
    } else if (tools.down(e, point, quant)) { drawGuides(); return; }
    else {
      const i = id != null ? state.selected : hit(point);
      if (i < 0) return;
      if (e.shiftKey && id == null) {
        selectSurface(i, true);
        return;
      }
      if (i !== state.selected && !project.selection().includes(state.surfaces[i]))
        selectSurface(i);
      const selected = id == null ? project.selection() : [surface()];
      if (selected.some((s) => s.locked)) {
        tell('Unlock the selection before moving it.');
        return;
      }
      drag = {
        point,
        selected,
        frames: selected.map((s) => s.p),
        p: clone(surface().p),
        at: id == null ? -1 : +id,
      };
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
      clearGuides();
      if (tools.move(e, pos(e), quant)) { drawGuides(); return; }
      area.style.cursor = pan ? 'grab' : hit(pos(e)) >= 0 ? 'move' : '';
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (drag.pan) {
      renderer.panTo(drag.ox + e.clientX - drag.x, drag.oy + e.clientY - drag.y);
      return;
    }
    const [x, y] = pos(e),
      d = drag;
    const dx = x - d.point[0],
      dy = y - d.point[1];
    lines.fill(null);
    let next, factor;
    if (d.at === -1) {
      const match = snap ? LumaForge.snapping.translation(d.frames, dx, dy, targets(), tolerance()) : { delta: [Math.round(dx), Math.round(dy)], lines: [null, null] };
      const shifted = LumaForge.mapping.translate(d.frames, ...match.delta);
      // Boundary clamping takes precedence over alignment.
      if (shifted[0].every((p, i) => p.every((n, axis) => Math.abs(n - d.frames[0][i][axis] - match.delta[axis]) < 1e-7)))
        lines.splice(0, 2, ...match.lines);
      d.selected.forEach((s, i) => (s.p = shifted[i]));
      next = surface().p;
    } else if (e.shiftKey) {
      ({ points: next, factor } = scaleFromCorner(d.p, d.at, dx, dy, snap ? quant : null));
    } else {
      next = clone(d.p);
      next[d.at] = [clamp(quant(d.p[d.at][0] + dx), 0, W), clamp(quant(d.p[d.at][1] + dy, 1), 0, H)];
    }
    if (!valid(next)) { clearGuides(); return; }
    if (factor !== undefined)
      lines.forEach((line, axis) => { if (line !== null && Math.abs(next[d.at][axis] - line) > 1e-6) lines[axis] = null; });
    drawGuides();
    surface().p = next;
    place();
    pins();
    const pt = next[Math.max(d.at, 0)];
    $('position').hidden = false;
    $('position').textContent =
      factor === undefined
        ? 'X ' + Math.round(pt[0]) + '   Y ' + Math.round(pt[1])
        : 'Scale ' + Math.round(factor * 100) + '%';
  };
  function finishDrag(e) {
    if (tools.up(e)) { clearGuides(); return; }
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    clearGuides();
    area.classList.remove('grabbing');
    $('position').hidden = true;
    q('.knob.dragging')?.classList.remove('dragging');
    if (!d.pan) {
      if (e.type === 'pointercancel') {
        d.selected.forEach((s, i) => (s.p = d.frames[i]));
        place();
        pins();
      }
      commit(false);
      tools.sync?.();
    }
  }
  area.onpointerup = area.onpointercancel = area.onlostpointercapture = finishDrag;
  new ResizeObserver(layout).observe(area);

  window.onkeydown = (e) => {
    if (drag || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if ((k === ' ' || k === 'enter') && e.target.matches('button[aria-controls], .close')) return;
    if (k === 'escape' && (!$('menu').hidden || $('app').matches('.drawer-left, .drawer-side'))) {
      closeDrawer();
      $('menu').hidden = true;
      return;
    }
    if (
      e.target.matches(
        'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]),select,textarea,[contenteditable="true"]',
      )
    )
      return;
    if (e.target.matches('#audioMixer *, #audioPanel *')) {
      if (k.startsWith('arrow') || k === 'delete' || (k === ' ' && e.target.matches('button'))) return;
    }
    if (renderer.performing) {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'escape') {
        if (document.body.classList.contains('preview')) preview();
        else $('perform').click();
      } else if (k === 'b') $('black').click();
      else if (k === 'f') preview();
      else if (k === ' ' && !e.target.matches('button')) {
        e.preventDefault();
        toggle();
      } else if (+k > 0 && +k <= state.scenes.length) switchTo(+k - 1);
      return;
    }
    if (
      k === 'delete' &&
      !e.repeat &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !document.body.classList.contains('preview')
    ) {
      e.preventDefault();
      $('delete').click();
      return;
    }
    if (tools.key(e, k)) return;
    if (e.ctrlKey || e.metaKey) {
      if (k === 'c' || k === 'v') {
        e.preventDefault();
        if (!e.repeat) {
          if (k === 'c') editor.copySelection();
          else editor.pasteSelection();
        }
        return;
      }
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
      else if (!$('audioMixer').hidden) $('mixerClose').click();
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
      } else {
        const selected = project.selection();
        if (selected.some((s) => s.locked)) return;
        const shifted = LumaForge.mapping.translate(
          selected.map((s) => s.p),
          dx,
          dy,
        );
        selected.forEach((s, i) => (s.p = shifted[i]));
        p = surface().p;
      }
      if (valid(p)) {
        surface().p = p;
        place();
        pins();
        commit(false);
        tools.sync?.();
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
    }
  };
};
