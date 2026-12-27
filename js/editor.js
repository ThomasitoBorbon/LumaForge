'use strict';
LumaForge.createEditor = function createEditor(project, library, renderer) {
  const { $, btn, el, icon, tell, closeDrawer } = LumaForge.dom;
  const { W, H, moved, valid, rect } = LumaForge.geometry;
  const { shape, look, clone } = LumaForge.project;
  const { translate } = LumaForge.mapping;
  const { state, scene, surface, style, needed } = project;
  const { sourceOf, sourceName } = library;
  const { place, paint, syncVideo } = renderer;
  let clipboard = null,
    pasteOffset = 0,
    layerCloseTimer = null;
  const { drawCues, switchTo, newScene, reveal, moveScene, pauseShow } = LumaForge.createScenes(
    project,
    library,
    renderer,
    recall,
    commit,
  );
  // A completed gesture creates one undo step, regardless of the number of pointer events.
  let warned = false;
  function save() {
    const persisted = project.save();
    const problem = project.saveProblem;
    const status = $('saveStatus');
    status.classList.toggle('warn', !!problem);
    status.lastElementChild.textContent = problem ? 'Autosave paused' :
      library.status(needed()) || (persisted ? 'Saved locally' : 'Session only');
    if (problem && !warned)
      tell('Autosave paused. Open Layout recovery from the project menu.');
    warned = !!problem;
    $('undo').disabled = !project.canUndo;
    $('redo').disabled = !project.canRedo;
  }
  function commit(full = true) {
    if (full) renderer.cancelTransition();
    project.record();
    if (full) refresh();
    else {
      save();
      drawCues();
    }
  }
  function updateLayerSelection() {
    $('layers').querySelectorAll('.layer').forEach((row, i) => {
      row.classList.toggle('selected', i === state.selected);
    });
  }
  function scheduleLayerDrawerClose(event) {
    if (!$('app').matches('.drawer-left, .drawer-side')) return;
    clearTimeout(layerCloseTimer);
    if (event.pointerType === 'touch') {
      layerCloseTimer = null;
      closeDrawer();
      return;
    }
    layerCloseTimer = setTimeout(() => {
      layerCloseTimer = null;
      closeDrawer();
    }, 500);
  }
  function renameLayer(i, row, button) {
    clearTimeout(layerCloseTimer);
    layerCloseTimer = null;
    const item = state.surfaces[i];
    const input = el('input', 'layerRename');
    input.type = 'text';
    input.maxLength = 48;
    input.value = item.name;
    input.setAttribute('aria-label', 'Rename surface: ' + item.name);
    row.insertBefore(input, button);
    button.hidden = true;
    let done = false;
    function finish(save, focusButton = false) {
      if (done) return;
      done = true;
      const name = input.value.trim();
      if (save && name && name !== item.name) {
        item.name = name;
        commit();
        return;
      }
      input.remove();
      button.hidden = false;
      if (focusButton) button.focus();
    }
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish(false, true);
      }
    });
    input.addEventListener('blur', () => finish(true));
    input.focus();
    input.select();
  }
  $('undo').onclick = () => {
    project.undo();
    refresh();
  };
  $('redo').onclick = () => {
    project.redo();
    refresh();
  };
  function layers() {
    $('count').textContent = state.surfaces.length;
    $('layers').replaceChildren($('surfaceActions'));
    $('pasteSurface').disabled = !clipboard?.length || state.surfaces.length >= 16;
    state.surfaces.forEach((s, i) => {
      const r = el(
        'div',
        'layer' + (i === state.selected ? ' selected' : '') + (s.visible ? '' : ' off'),
      );
      const n = btn(
        'name',
        s.name,
        (event) => {
          selectSurface(i, event.shiftKey);
          scheduleLayerDrawerClose(event);
        },
        s.glyph,
      );
      n.title = s.name + ' · double-click to rename';
      n.ondblclick = (event) => {
        event.preventDefault();
        event.stopPropagation();
        renameLayer(i, r, n);
      };
      n.append(el('span', 'ellipsis', s.name));
      if (s.group) n.append(el('span', 'groupId', 'G' + s.group));
      r.append(
        n,
        btn(
          'icon small lock' + (s.locked ? ' locked' : ''),
          (s.locked ? 'Unlock ' : 'Lock ') + s.name,
          () => {
            s.locked = !s.locked;
            commit();
          },
          s.locked ? 'lock' : 'unlock',
        ),
        btn(
          'icon small',
          (s.visible ? 'Hide ' : 'Show ') + s.name,
          () => {
            s.visible = !s.visible;
            commit();
          },
          s.visible ? 'eye' : 'hide',
        ),
      );
      $('layers').append(r);
    });
  }
  function image(src) {
    let x = el('img');
    x.alt = '';
    x.src = src;
    x.draggable = false;
    return x;
  }
  function media() {
    const name = style().src;
    $('media').replaceChildren();
    $('source').replaceChildren();
    for (const [key, item] of library.entries()) {
      const label = sourceName(key),
        b = btn(
          'tile' + (name === key ? ' chosen' : ''),
          'Apply ' + label + ' to ' + surface().name,
          () => {
            assign(key);
            closeDrawer();
          },
        );
      let th = el('span', 'thumb');
      th.append(image(item.thumb));
      if (name === key) {
        const tag = el('span', 'check');
        tag.innerHTML = icon('check');
        th.append(tag);
      }
      b.append(th, el('span', 'ellipsis', label));
      $('media').append(b);
      $('source').add(new Option(label, key));
    }
    if (!sourceOf(name)) $('source').add(new Option('Missing · ' + sourceName(name), name));
    $('source').value = name;
    $('sourceThumb').hidden = !sourceOf(name);
    if (sourceOf(name)) $('sourceThumb').src = sourceOf(name).thumb;
  }
  function assign(key) {
    const current = style();
    if (current.src !== key) {
      current.src = key;
      current.fit = sourceOf(key)?.defaultFit ?? 'fill';
    }
    surface().visible = true;
    commit();
  }

  const pinNames = ['Top left', 'Top right', 'Bottom right', 'Bottom left'],
    pinFields = [];
  $('pinBox').append(el('span'), el('span', 'axis', 'X'), el('span', 'axis', 'Y'));
  pinNames.forEach((name, i) => {
    let knob = btn('knob', name + ' corner', null);
    knob.dataset.id = i;
    $('knobs').append(knob);
    let label = el('label');
    label.innerHTML = icon(['tl', 'tr', 'br', 'bl'][i]);
    label.append(name);
    $('pinBox').append(label);
    let pair = [0, 1].map((j) => {
      let box = el('input');
      box.type = 'number';
      box.min = '0';
      box.max = j ? H : W;
      box.setAttribute('aria-label', name + (j ? ' Y' : ' X'));
      box.onchange = () => {
        let p = clone(surface().p);
        p[i][j] = Math.round(box.valueAsNumber);
        if (valid(p) && !surface().locked) {
          surface().p = p;
          place();
          commit(false);
        } else tell('Keep all four corners inside the frame without crossing.');
        pins();
      };
      $('pinBox').append(box);
      return box;
    });
    pinFields.push(pair);
  });
  function pins() {
    let s = surface();
    pinFields.forEach((pair, i) =>
      pair.forEach((b, j) => {
        b.value = Math.round(s.p[i][j]);
        b.disabled = s.locked;
      }),
    );
    $('fitScreen').disabled = $('reset').disabled = s.locked;
    $('hint').textContent = s.locked
      ? 'Unlock this surface to adjust its corners'
      : s.visible
        ? 'Drag corners to warp · Shift-drag to scale · Drag inside to move'
        : 'This surface is hidden';
  }
  function ranges() {
    for (let [k, v] of [
      ['opacity', 'opaVal'],
      ['bright', 'briVal'],
      ['hue', 'hueVal'],
      ['saturation', 'satVal'],
    ]) {
      let inp = $(k);
      inp.value = style()[k];
      inp.style.setProperty('--fill', (100 * (+inp.value - inp.min)) / (inp.max - inp.min) + '%');
      $(v).textContent = inp.value + (k === 'hue' ? '°' : '%');
    }
  }
  function inspector() {
    $('shapeIcon').innerHTML = icon(surface().glyph);
    $('name').value = surface().name;
    $('blend').value = style().blend;
    $('fit').value = style().fit;
    $('fit').options[0].disabled = surface().span[1] - surface().span[0] === 1;
    $('delete').disabled = state.surfaces.length === 1 || surface().locked;
    $('duplicate').disabled = $('add').disabled = state.surfaces.length >= 16;
    pins();
    ranges();
    media();
    editor.onSelection?.();
  }
  // Recalling a scene only changes its looks. Keep the thumbnails, focus,
  // and layer rows intact, even when the show advances every second.
  function recall(running) {
    inspector();
    place();
    syncVideo();
    // Keep undo aligned with the current cue without writing to local storage on every loop.
    if (running) project.checkpoint();
    else save();
  }
  function refresh() {
    $('title').textContent = state.title;
    layers();
    inspector();
    place();
    paint();
    drawCues();
    syncVideo();
    save();
  }
  function selectSurface(i, extend = false) {
    project.select(i, extend);
    updateLayerSelection();
    inspector();
    place();
    save();
  }
  function add(copy = false, polygon = null) {
    if (state.surfaces.length >= 16) return;
    let s = copy
      ? clone(surface())
      : shape('Surface ' + (state.surfaces.length + 1), [
          [590, 290],
          [1330, 290],
          [1330, 790],
          [590, 790],
        ]);
    if (polygon) {
      s.p = polygon.p;
      s.home = clone(s.p);
      s.outline = polygon.outline;
      s.name = 'Polygon ' + (state.surfaces.length + 1);
    }
    if (copy) {
      delete s.group;
      s.name = s.name.slice(0, 42) + ' copy';
      s.visible = true;
      s.locked = false;
      s.p = moved(s.p, 44, 44);
      s.home = clone(s.p);
    }
    state.scenes.forEach((sc) =>
      sc.looks.unshift(copy ? clone(sc.looks[state.selected]) : look('Test Grid')),
    );
    state.surfaces.unshift(s);
    project.select(0);
    commit();
    closeDrawer();
    $('layers').scrollTop = 0;
  }
  function copySelection() {
    const selected = project.selection();
    clipboard = selected.map((item) => {
      const index = state.surfaces.indexOf(item);
      const surfaceCopy = clone(item);
      delete surfaceCopy.group;
      return {
        surface: surfaceCopy,
        looks: new Map(state.scenes.map((sc) => [sc, clone(sc.looks[index])])),
        fallback: clone(scene().looks[index]),
      };
    });
    pasteOffset = 0;
    $('pasteSurface').disabled = !clipboard.length || state.surfaces.length >= 16;
    tell('Copied ' + clipboard.length + (clipboard.length === 1 ? ' surface.' : ' surfaces.'));
  }
  function pasteSelection() {
    if (!clipboard?.length) return;
    const room = 16 - state.surfaces.length;
    if (room < 1) {
      tell('A project can contain up to 16 surfaces.');
      return;
    }
    const batch = clipboard.slice(0, room);
    const translated = translate(
      batch.map((item) => item.surface.p),
      pasteOffset + 36,
      pasteOffset + 36,
    );
    const occupied = new Set(state.surfaces.map((item) => item.name));
    function uniqueName(source) {
      let index = 1,
        suffix = ' copy',
        name = source.slice(0, 48 - suffix.length) + suffix;
      while (occupied.has(name)) {
        suffix = ' copy ' + ++index;
        name = source.slice(0, 48 - suffix.length) + suffix;
      }
      occupied.add(name);
      return name;
    }
    const copies = batch.map((item, index) => {
      const surfaceCopy = clone(item.surface);
      surfaceCopy.p = translated[index];
      surfaceCopy.home = clone(surfaceCopy.p);
      surfaceCopy.name = uniqueName(surfaceCopy.name);
      surfaceCopy.visible = true;
      surfaceCopy.locked = false;
      return surfaceCopy;
    });
    const insertAt = Math.max(...project.selection().map((item) => state.surfaces.indexOf(item))) + 1;
    state.surfaces.splice(insertAt, 0, ...copies);
    // Follow scenes across reorders. Restoring history recreates scene
    // objects, so fall back to their original positions after undo.
    state.scenes.forEach((sc, i) =>
      sc.looks.splice(insertAt, 0, ...batch.map(({ looks, fallback }) =>
        clone(looks.get(sc) || [...looks.values()][i] || fallback),
      )),
    );
    project.select(insertAt);
    for (let index = 1; index < copies.length; index++) project.select(insertAt + index, true);
    pasteOffset += 36;
    const skipped = batch.length < clipboard.length;
    commit();
    closeDrawer();
    tell(
      'Pasted ' +
        copies.length +
        (copies.length === 1 ? ' surface' : ' surfaces') +
        (skipped ? '. The project is full.' : '.'),
    );
  }
  function transformSelection(edit, action) {
    const selected = project.selection();
    if (selected.some((item) => item.locked)) {
      tell('Unlock every selected surface before ' + action + '.');
      return;
    }
    const next = selected.map((item) => edit(item.p, item));
    if (next.some((frame) => !valid(frame))) {
      tell('Keep the selection inside the output frame while transforming it.');
      return;
    }
    selected.forEach((item, index) => (item.p = next[index]));
    commit();
  }
  function rotateSelection(degrees) {
    const box = LumaForge.geometry.selectionBox(project.selection().map((s) => s.p));
    transformSelection((p) => LumaForge.geometry.transformFrame(p, box, 1, 1, degrees), 'rotating');
  }
  function resizeSelection(field, value, linked = true) {
    if (!Number.isFinite(value) || (field !== 'rotation' && value <= 0)) {
      tell('Enter a valid positive size or a finite rotation.');
      return;
    }
    const box = LumaForge.geometry.selectionBox(project.selection().map((s) => s.p));
    let x = 1, y = 1, angle = 0;
    if (field === 'rotation') angle = value - box.angle;
    else if (field === 'scale') x = y = value / 100;
    else if (field === 'width') { x = value / box.width; y = linked ? x : 1; }
    else if (field === 'height') { y = value / box.height; x = linked ? y : 1; }
    else return;
    transformSelection((p) => LumaForge.geometry.transformFrame(p, box, x, y, angle), 'resizing');
  }
  function alignSelection(axis, edge) {
    const selected = project.selection();
    if (selected.length < 2) {
      tell('Select at least two surfaces to align them.');
      return;
    }
    const bounds = selected.map((item) => {
      const xs = item.p.map((point) => point[0]),
        ys = item.p.map((point) => point[1]);
      return {
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
        centerX: (Math.min(...xs) + Math.max(...xs)) / 2,
        centerY: (Math.min(...ys) + Math.max(...ys)) / 2,
      };
    });
    const start = axis === 'x' ? 0 : 1;
    const first = axis === 'x' ? 'left' : 'top';
    const last = axis === 'x' ? 'right' : 'bottom';
    const center = axis === 'x' ? 'centerX' : 'centerY';
    const target =
      edge === 'start'
        ? Math.min(...bounds.map((box) => box[first]))
        : edge === 'end'
          ? Math.max(...bounds.map((box) => box[last]))
          : (Math.min(...bounds.map((box) => box[first])) +
              Math.max(...bounds.map((box) => box[last]))) /
            2;
    transformSelection(
      (frame, item) => {
        const index = selected.indexOf(item);
        const value = edge === 'start' ? bounds[index][first] : edge === 'end' ? bounds[index][last] : bounds[index][center];
        const delta = target - value;
        return frame.map((point) => {
          const next = point.slice();
          next[start] = Math.round((next[start] + delta) * 100) / 100;
          return next;
        });
      },
      'aligning',
    );
  }
  $('copySurface').onclick = copySelection;
  $('pasteSurface').onclick = pasteSelection;
  $('add').onclick = () => add();
  $('duplicate').onclick = () => add(true);
  $('delete').onclick = () => {
    if (!$('delete').disabled) {
      const group = surface().group;
      state.surfaces.splice(state.selected, 1);
      if (group) {
        const remaining = state.surfaces.filter((s) => s.group === group);
        if (remaining.length === 1) delete remaining[0].group;
      }
      for (let sc of state.scenes) sc.looks.splice(state.selected, 1);
      project.select(0);
      commit();
      tell('Surface removed from all scenes. Undo to restore.');
    }
  };
  $('name').onchange = (e) => {
    surface().name = e.target.value.trim() || surface().name;
    commit();
  };
  $('source').onchange = (e) => assign(e.target.value);
  for (let k of ['fit', 'blend'])
    $(k).onchange = (e) => {
      style()[k] = e.target.value;
      commit();
    };
  for (let k of ['opacity', 'bright', 'hue', 'saturation']) {
    $(k).oninput = (e) => {
      style()[k] = Number(e.target.value);
      ranges();
      place();
    };
    $(k).onchange = () => commit(false);
  }
  $('resetLook').onclick = () => {
    const { src, fit, effects, bypass, keys } = style();
    Object.assign(style(), look(src, fit), { effects, bypass, keys });
    commit();
  };
  $('reset').onclick = () => {
    surface().p = clone(surface().home);
    commit();
    closeDrawer();
  };
  $('fitScreen').onclick = () => {
    surface().p = clone(rect);
    if (style().fit === 'span') style().fit = 'fill';
    commit();
    closeDrawer();
  };

  const editor = {
    add,
    commit,
    refresh,
    pins,
    assign,
    media,
    selectSurface,
    switchTo,
    newScene,
    reveal,
    moveScene,
    pauseShow,
    copySelection,
    pasteSelection,
    rotateSelection,
    alignSelection,
    resizeSelection,
  };
  return editor;
};
