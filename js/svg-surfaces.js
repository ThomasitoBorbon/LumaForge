'use strict';
LumaForge.bindSvgSurfaces = function bindSvgSurfaces(project, editor) {
  const { $, el, tell } = LumaForge.dom;
  const dialog = $('svgDialog'), file = $('svgFile');
  let pending = null, selected = new Set(), loading = 0;
  function draw() {
    const room = 16 - project.state.surfaces.length;
    $('svgCount').textContent = selected.size + ' selected · ' + room + ' slots available';
    $('svgAdd').disabled = !selected.size || selected.size > room;
    $('svgToggle').textContent = selected.size ? 'Clear' : 'Select all';
    $('svgPreview').replaceChildren();
    for (const [i, shape] of pending.shapes.entries()) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const toStage = LumaForge.mapping.frame(shape.p).project;
      node.setAttribute('points', shape.outline.map(toStage).map((p) => p.join(',')).join(' '));
      node.setAttribute('class', selected.has(i) ? 'chosen' : '');
      $('svgPreview').append(node);
    }
    $('svgShapes').replaceChildren(...pending.shapes.map((shape, i) => {
      const label = el('label', 'row'), input = el('input');
      input.type = 'checkbox'; input.checked = selected.has(i);
      input.onchange = () => {
        if (input.checked) selected.add(i); else selected.delete(i);
        draw();
        $('svgShapes').children[i].querySelector('input').focus();
      };
      label.append(input, el('span', 'ellipsis', shape.name));
      return label;
    }));
  }
  $('importSvg').onclick = () => {
    if (project.state.surfaces.length >= 16) { tell('A project can contain up to 16 surfaces.'); return; }
    file.click();
  };
  file.onchange = async () => {
    const source = file.files[0], ticket = ++loading;
    file.value = '';
    if (!source) return;
    try {
      if (source.size > 2_000_000) throw Error('Choose an SVG smaller than 2 MB.');
      const text = await source.text();
      if (ticket !== loading) return;
      pending = LumaForge.svgImport.parse(text);
      selected = new Set(pending.shapes.slice(0, 16 - project.state.surfaces.length).map((_, i) => i));
      $('svgName').textContent = source.name;
      $('svgNote').textContent = 'Closed paths, polygons, rectangles, circles and ellipses become editable outlines. Curves are sampled. Open paths, compound paths, clipping, text, images and unsupported elements are skipped. ' + pending.skipped + ' skipped.';
      draw(); dialog.showModal();
    } catch (error) { tell(error.message || 'Unable to read this SVG.'); }
  };
  $('svgToggle').onclick = () => {
    selected = selected.size ? new Set() : new Set(pending.shapes.map((_, i) => i)); draw();
  };
  $('svgCancel').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { pending = null; selected.clear(); $('importSvg').focus(); });
  $('svgForm').onsubmit = (event) => {
    event.preventDefault();
    if (!pending || !selected.size || selected.size > 16 - project.state.surfaces.length) return;
    const { shape, look, clone } = LumaForge.project, state = project.state;
    const names = new Set(state.surfaces.map((s) => s.name));
    const batch = [...selected].sort((a, b) => a - b).map((i) => {
      const item = pending.shapes[i];
      let name = item.name, number = 1;
      while (names.has(name)) { const suffix = ' ' + ++number; name = item.name.slice(0, 48 - suffix.length) + suffix; }
      names.add(name);
      return { ...shape(name, clone(item.p)), outline: clone(item.outline) };
    });
    state.surfaces.unshift(...batch);
    for (const scene of state.scenes) scene.looks.unshift(...batch.map(() => look('Test Grid')));
    project.select(0);
    for (let i = 1; i < batch.length; i++) project.select(i, true);
    editor.commit(); dialog.close();
    tell('Added ' + batch.length + ' editable SVG surfaces.');
  };
};
