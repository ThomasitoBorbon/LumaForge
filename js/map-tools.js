'use strict';
LumaForge.bindMapping = function bindMapping(project, renderer, editor) {
  const { $, el, tell, closeDrawer } = LumaForge.dom;
  const { W, H } = LumaForge.geometry;
  const { unit, frame, inside, bound, middle, flatten, polygon, grid, validPath, validMesh } =
    LumaForge.mapping;
  const { state, surface, selection } = project;
  const { commit, selectSurface, rotateSelection, alignSelection } = editor;
  const panel = $('mapPanel'),
    area = $('workspace'),
    guide = $('mapGuide');
  let mode = 'frame',
    draft = null,
    hover = null,
    drag = null,
    index = 0,
    control = false,
    current = null;
  const enabled = () => !panel.hidden && surface().visible && !surface().locked;
  const path = () => (mode === 'outline' ? surface().outline || unit() : surface().mask?.points);
  const mesh = () => surface().mesh || { n: 3, points: grid(3) };
  function setPath(points) {
    if (!validPath(points)) {
      tell('Keep at least three distinct points around an area.');
      return false;
    }
    if (mode === 'mask') surface().mask.points = points;
    else surface().outline = points;
    return true;
  }
  function sync() {
    const s = surface();
    if (current !== s || (!enabled() && draft?.mask)) {
      draft = drag = null;
      index = 0;
      control = false;
      current = s;
    }
    $('drawBar').hidden = !draft;
    if (panel.hidden) return;
    $('mapTarget').replaceChildren(...state.surfaces.map((v, i) => new Option(v.name, i)));
    $('mapTarget').value = state.selected;
    $('newPolygon').disabled = state.surfaces.length >= 16;
    for (const name of ['frame', 'mesh', 'mask', 'outline']) {
      const button = $(name + 'Tool');
      button.classList.toggle('on', name === mode);
      button.setAttribute('aria-pressed', String(name === mode));
      button.disabled = !enabled();
    }
    const pts = path();
    if (mode !== 'mesh' && (!pts || index >= pts.length)) index = 0;
    const tips = {
      frame: 'Drag the four pins for perspective. Drag inside to move the selection.',
      outline: 'Drag a vertex to reshape. Pull a handle to bend its edge.',
      mesh: 'Drag a grid point to warp the image. Changing grid size resets the mesh.',
      mask: s.mask
        ? 'Handles bend the edges. Invert keeps only the area inside.'
        : 'Draw a closed shape to block part of this surface.',
    };
    $('mapHint').textContent = draft
      ? 'Click around the shape. Close on the first point or press Enter.'
      : !enabled()
        ? 'Show and unlock this surface to edit it.'
        : tips[mode];
    $('meshControls').hidden = !enabled() || mode !== 'mesh';
    $('meshSize').value = mesh().n;
    $('resetMesh').disabled = !s.mesh;
    $('maskControls').hidden = !enabled() || mode !== 'mask';
    $('maskSettings').hidden = !s.mask;
    $('drawMask').textContent = s.mask ? 'Redraw mask' : 'Draw mask';
    $('invertMask').checked = !!s.mask?.invert;
    $('feather').value = s.mask?.feather || 0;
    featherLabel();
    $('pathControls').hidden = !enabled() || !(mode === 'outline' || (mode === 'mask' && pts));
    $('clearOutline').hidden = mode !== 'outline';
    $('clearOutline').disabled = !s.outline;
    $('straighten').disabled = pts?.[index]?.length !== 4;
    $('dropPoint').disabled = !pts || pts.length <= 3;
    $('splitEdge').disabled = !pts || pts.length >= 256;
    const list = selection();
    $('selectedCount').textContent = list.length;
    $('transformCount').textContent = list.length;
    const locked = list.some((item) => item.locked);
    $('rotateLeft').disabled = $('rotateRight').disabled = locked;
    for (const id of [
      'alignLeft',
      'alignCenterX',
      'alignRight',
      'alignTop',
      'alignCenterY',
      'alignBottom',
    ])
      $(id).disabled = locked || list.length < 2;
    $('makeGroup').disabled =
      list.length < 2 || (!!s.group && list.every((v) => v.group === s.group));
    $('breakGroup').disabled = !list.some((v) => v.group);
    $('groupList').replaceChildren(
      ...state.surfaces.map((v, i) => {
        const row = el('label', 'row'),
          box = el('input');
        box.type = 'checkbox';
        box.checked = list.includes(v);
        box.onchange = () => selectSurface(i, true);
        row.append(box, el('span', 'ellipsis', v.name));
        if (v.group) row.append(el('span', 'groupId', 'G' + v.group));
        return row;
      }),
    );
  }
  function draw() {
    guide.replaceChildren();
    if (panel.hidden) return;
    const s = surface(),
      { project: toStage } = frame(s.p);
    if (mode !== 'frame' || draft) $('knobs').hidden = true;

    const scale = W / Math.max(1, $('fitbox').getBoundingClientRect().width);
    let svg = '';
    const line = (pts, cls = '', closed = false) => {
      if (!pts.length) return;
      const tag = closed ? 'polygon' : 'polyline';
      svg += '<' + tag + ' class="' + cls + '" points="' + pts.join(' ') + '"/>';
    };
    const point = ([x, y], id, cls = '', r = 5) => {
      svg +=
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        r * scale +
        '" class="' +
        cls +
        '" data-grip="' +
        id +
        '"/>';
    };
    if (draft) {
      $('drawCount').textContent = draft.points.length + ' pts';
      $('finishDraw').disabled = draft.points.length < 3;
      $('backPoint').disabled = !draft.points.length;
      const points = draft.points.map((p) => (draft.mask ? toStage(p) : p));
      if (draft.mask) line(s.p, 'helper', true);
      line(hover ? [...points, hover] : points, 'draft', true);
      points.forEach((p, i) => point(p, i, i ? '' : 'active', i ? 4 : 6));
    } else if (enabled() && mode !== 'frame') {
      line(s.p, 'helper', true);
      if (mode === 'mesh') {
        const { n, points } = mesh(),
          p = points.map(toStage),
          ref = grid(n);
        for (let i = 0; i <= n; i++) {
          line(p.slice(i * (n + 1), (i + 1) * (n + 1)), 'lattice');
          line(
            p.filter((_, j) => j % (n + 1) === i),
            'lattice',
          );
        }
        p.forEach((v, i) => {
          const [x, y] = ref[i];
          if ((x === 0 || x === 1) && (y === 0 || y === 1)) return;
          point(v, 'v' + i, index === i ? 'active' : '');
        });
      } else if (path()) {
        const pts = path();
        line(flatten(pts).map(toStage), mode === 'mask' ? 'cut' : '', true);
        pts.forEach((v, i) => {
          const next = pts[(i + 1) % pts.length],
            c = v.length === 4 ? v.slice(2) : middle(v, next);
          if (v.length === 4) line([toStage(v), toStage(c), toStage(next)], 'helper');
          point(toStage(c), 'c' + i, 'control' + (i === index && control ? ' active' : ''), 4.2);
        });
        pts.forEach((v, i) => point(toStage(v), 'v' + i, i === index && !control ? 'active' : ''));
      }
    }
    guide.innerHTML = svg;
  }
  project.drawTools = draw;
  function panelChanged(open) {
    draft = null;
    mode = 'frame';
    if (open) api.pointer();
    sync();
    renderer.place();
  }
  function choose(next) {
    mode = next;
    index = 0;
    control = false;
    draft = null;
    sync();
    renderer.place();
    if (next === 'frame' || next === 'outline') closeDrawer();
  }
  function exit() {
    if (!panel.hidden) choose('frame');
  }
  function start(mask) {
    api.pointer();
    draft = { mask, points: [] };
    hover = null;
    closeDrawer();
    sync();
    renderer.place();
    area.focus({ preventScroll: true });
  }
  function finish() {
    if (!draft || draft.points.length < 3) return;
    const { points, mask } = draft;
    if (mask) {
      if (!validPath(points)) {
        tell('Draw a mask with an area.');
        return;
      }
      surface().mask = {
        points,
        invert: surface().mask?.invert || false,
        feather: surface().mask?.feather || 0,
      };
      draft = null;
      index = 0;
      mode = 'mask';
      commit();
    } else {
      const shape = polygon(points);
      if (!shape) {
        tell('Draw a larger polygon with an area.');
        return;
      }
      draft = null;
      mode = 'outline';
      editor.add(false, shape);
    }
  }
  function down(e, p, quant) {
    if (drag) return true;
    const id = e.target.dataset.grip;
    if (draft) {
      if (id === '0' && draft.points.length >= 3) {
        finish();
        return true;
      }
      if (draft.points.length >= 256) {
        tell('Finish the shape before adding more points.');
        return true;
      }
      let next = p.map(quant);
      if (draft.mask) {
        next = frame(surface().p).local(next);
        if (!inside(next)) {
          tell('Place mask points inside the four pins.');
          return true;
        }
      } else if (next[0] < 0 || next[1] < 0 || next[0] > W || next[1] > H) return true;
      const prev = draft.points.at(-1);
      if (!prev || prev[0] !== next[0] || prev[1] !== next[1]) draft.points.push(next);
      hover = null;
      draw();
      return true;
    }
    if (!enabled() || mode === 'frame' || !id) return false;
    index = Number(id.slice(1));
    control = id[0] === 'c';
    const s = surface(),
      field = mode === 'mesh' ? 'mesh' : mode === 'mask' ? 'mask' : 'outline';
    const original = s[field];
    drag = { id: e.pointerId, field, original: original && LumaForge.project.clone(original), s };
    area.focus({ preventScroll: true });
    area.setPointerCapture(e.pointerId);
    draw();
    return true;
  }
  function move(e, p, quant) {
    if (draft) {
      hover = p;
      draw();
      area.style.cursor = 'crosshair';
      return true;
    }
    if (!drag) return false;
    if (drag.id !== e.pointerId) return true;
    const uv = bound(frame(surface().p).local(p.map(quant)));
    if (!inside(uv)) return true;
    if (mode === 'mesh') {
      const { n, points } = mesh(),
        ref = grid(n)[index],
        next = points.slice();
      next[index] = uv.map((x, k) => (ref[k] === 0 || ref[k] === 1 ? ref[k] : x));
      if (!validMesh({ n, points: next })) return true;
      surface().mesh = { n, points: next };
    } else {
      const pts = path().slice();
      pts[index] = control ? [...pts[index].slice(0, 2), ...uv] : [...uv, ...pts[index].slice(2)];
      if (!setPath(pts)) return true;
    }
    renderer.place();
    return true;
  }
  function up(e) {
    if (!drag || drag.id !== e.pointerId) return false;
    const { s, original, field } = drag;
    drag = null;
    if (e.type === 'pointercancel') {
      if (original) s[field] = original;
      else delete s[field];
    }
    commit();
    return true;
  }
  function key(e, k) {
    if (drag) {
      e.preventDefault();
      return true;
    }
    if (document.body.classList.contains('preview')) return false;
    if (draft) {
      if (k === 'escape') $('cancelDraw').click();
      if (k === 'enter' && !e.repeat) $('finishDraw').click();
      if (k === 'backspace' || (k === 'z' && (e.ctrlKey || e.metaKey)))
        $('backPoint').click();
      if (k === 'b' && !e.repeat) $('black').click();
      e.preventDefault();
      return true;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === 'm' && !e.repeat) {
      $('mapPanelToggle').click();
      return true;
    }
    if (
      !panel.hidden &&
      mode !== 'frame' &&
      k === 'backspace' &&
      !$('pathControls').hidden
    ) {
      if (!e.repeat) $('dropPoint').click();
      e.preventDefault();
      return true;
    }
    if (!panel.hidden && k === 'escape' && panel.getClientRects().length) {
      $('mapPanelToggle').click();
      return true;
    }
    if (k === 'escape' && mode !== 'frame') {
      exit();
      return true;
    }
    return false;
  }
  $('mapTarget').onchange = (e) => selectSurface(Number(e.target.value));
  $('rotateLeft').onclick = () => rotateSelection(-15);
  $('rotateRight').onclick = () => rotateSelection(15);
  for (const [id, axis, edge] of [
    ['alignLeft', 'x', 'start'],
    ['alignCenterX', 'x', 'center'],
    ['alignRight', 'x', 'end'],
    ['alignTop', 'y', 'start'],
    ['alignCenterY', 'y', 'center'],
    ['alignBottom', 'y', 'end'],
  ])
    $(id).onclick = () => alignSelection(axis, edge);
  for (const name of ['frame', 'outline', 'mesh', 'mask'])
    $(name + 'Tool').onclick = () => {
      api.pointer();
      choose(name);
    };
  $('newPolygon').onclick = () => start(false);
  $('drawMask').onclick = () => start(true);
  $('cancelDraw').onclick = () => {
    draft = null;
    sync();
    renderer.place();
  };
  $('backPoint').onclick = () => {
    draft.points.pop();
    draw();
  };
  $('finishDraw').onclick = finish;
  $('meshSize').onchange = (e) => {
    const n = Number(e.target.value);
    surface().mesh = { n, points: grid(n) };
    commit();
  };
  $('resetMesh').onclick = () => {
    delete surface().mesh;
    mode = 'frame';
    commit();
  };
  $('invertMask').onchange = (e) => {
    surface().mask.invert = e.target.checked;
    commit();
  };
  function featherLabel() {
    $('featherVal').textContent = $('feather').value + '%';
    $('feather').style.setProperty('--fill', $('feather').value + '%');
  }
  $('feather').oninput = (e) => {
    surface().mask.feather = e.target.valueAsNumber;
    featherLabel();
    renderer.invalidate();
  };
  $('feather').onchange = () => commit();
  $('clearMask').onclick = () => {
    delete surface().mask;
    commit();
  };
  $('clearOutline').onclick = () => {
    delete surface().outline;
    index = 0;
    commit();
  };
  function change(edit) {
    const points = LumaForge.project.clone(path());
    edit(points);
    control = false;
    if (setPath(points)) commit();
  }
  $('dropPoint').onclick = () => change((p) => p.splice(index, 1));
  $('straighten').onclick = () => change((p) => p[index].splice(2));
  $('splitEdge').onclick = () =>
    change((p) => {
      const a = p[index],
        b = p[(index + 1) % p.length];
      let added = middle(a, b);
      if (a.length === 4) {
        const c = a.slice(2),
          left = middle(a, c),
          right = middle(c, b);
        added = [...middle(left, right), ...right];
        a.splice(2, 2, ...left);
      }
      p.splice(++index, 0, added);
    });
  $('makeGroup').onclick = () => {
    project.group(true);
    mode = 'frame';
    commit();
  };
  $('breakGroup').onclick = () => {
    project.group(false);
    commit();
  };
  const api = { sync, down, move, up, key, exit, panelChanged };
  return api;
};
