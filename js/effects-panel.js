'use strict';
LumaForge.bindEffects = function bindEffects(project, library, editor, renderer, storage) {
  const { $, btn, canvas, el, icon, tell } = LumaForge.dom;
  const { newEffect, effectTypes, maxEffects, validEffects, clone } = LumaForge.project;
  const { surface, scene, style } = project;
  const panel = $('effectsPanel'), palette = $('fxPalette'), stack = $('fxStack');
  const dialog = $('fxDialog');
  let expanded = null, selected = null;

  function openPanel() {
    if (panel.hidden) $('fxToggle').click();
  }
  function showPalette(visible) {
    $('shaderNew').hidden = palette.hidden = !visible;
    $('fxAdd').setAttribute('aria-expanded', visible);
    if (visible) panel.scrollTop = 0;
  }
  function commit(focus) {
    editor.pauseShow();
    renderer.invalidate();
    editor.commit(false);
    sync();
    if (focus) {
      const node = stack.children[style().effects.indexOf(focus)];
      node?.scrollIntoView({ block: 'nearest' });
    }
  }
  function add(type) {
    if (style().effects.length >= maxEffects) return;
    expanded = newEffect(type);
    style().effects.push(expanded);
    style().bypass = false;
    commit(expanded);
  }

  // Render small samples once, independently of the active scene and its history.
  function buildPalette() {
    const samples = LumaForge.effects.create(true);
    const examples = {
      kaleidoscope: 'Silk Wave', mirror: 'Contours', glitch: 'Spectrum',
      wave: 'Portal', bloom: 'Solar Flare', trails: 'Silk Wave',
    };
    for (const [type, source] of Object.entries(examples)) {
      if (type === 'shader') continue;
      const { name } = effectTypes[type], effect = newEffect(type);
      const button = btn('fxSample', 'Add ' + name, () => add(type));
      button.dataset.effect = type;
      const image = canvas(160, 72), ctx = image.getContext('2d');
      const sample = samples.render({ effects: [effect] }, library.sourceOf(source), 0.4);
      ctx.drawImage(sample, 0, 0, image.width, image.height);
      if (type === 'trails') {
        for (let i = 1; i <= 4; i++) {
          ctx.globalAlpha = 0.55 / i;
          ctx.drawImage(sample, 0, i * -8, 160, 72);
        }
      }
      button.append(image, el('span', '', name));
      palette.append(button);
    }
  }
  function control(item, index, [key, label, min, max, , unit = '']) {
    const choice = Array.isArray(unit);
    const input = el(choice ? 'select' : 'input');
    const group = el('div', choice ? 'row fxSelect' : 'prop');
    const caption = el('label', '', label);
    caption.htmlFor = input.id = 'fx-' + index + '-' + key;
    if (choice) {
      unit.forEach((name, i) => input.add(new Option(name, i)));
      group.append(caption, input);
    } else {
      input.type = 'range';
      input.min = min;
      input.max = max;
      const row = el('div', 'row'), output = el('output');
      output.htmlFor.add(input.id);
      row.append(caption, output);
      group.append(row, input);
      function update() {
        input.style.setProperty('--fill', (100 * (item[key] - min)) / (max - min) + '%');
        output.value = item[key] + unit;
      }
      update();
      input.oninput = () => {
        item[key] = input.valueAsNumber;
        update();
        renderer.invalidate();
      };
    }
    input.value = item[key];
    input.onchange = () => {
      item[key] = Number(input.value);
      renderer.invalidate();
      editor.commit(false);
    };
    return group;
  }
  function reorder(from, to) {
    const items = style().effects;
    if (from === to || !items[to]) return;
    const [item] = items.splice(from, 1);
    items.splice(to, 0, item);
    commit(item);
    stack.children[to].querySelector('.fxGrip').focus({ preventScroll: true });
  }
  function bindGrip(grip, index) {
    let destination = index;
    grip.onkeydown = (event) => {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      reorder(index, index + (event.key === 'ArrowUp' ? -1 : 1));
    };
    grip.onpointerdown = (event) => {
      if (event.button || !event.isPrimary) return;
      grip.setPointerCapture(event.pointerId);
      destination = index;
      grip.closest('.fxCard').classList.add('moving');
    };
    grip.onpointermove = (event) => {
      if (!grip.hasPointerCapture(event.pointerId)) return;
      const rect = panel.getBoundingClientRect();
      if (event.clientY > rect.bottom - 20) panel.scrollTop += 10;
      if (event.clientY < rect.top + 20) panel.scrollTop -= 10;
      destination = index;
      [...stack.children].forEach((node, i) => {
        node.classList.remove('before', 'after');
        const r = node.getBoundingClientRect();
        const middle = r.top + r.height / 2;
        if (i < index && event.clientY < middle) destination = Math.min(destination, i);
        if (i > index && event.clientY > middle) destination = i;
      });
      if (destination !== index)
        stack.children[destination].classList.add(destination > index ? 'after' : 'before');
    };
    grip.onlostpointercapture = (event) => {
      for (const row of stack.children) row.classList.remove('moving', 'before', 'after');
      if (event.isPrimary) reorder(index, destination);
    };
    grip.onpointercancel = () => { destination = index; };
  }
  function card(item, i) {
    const { name, controls } = effectTypes[item.type];
    const node = el('div', 'fxCard'), header = el('div', 'row fxRow');
    const grip = btn('icon fxGrip', 'Reorder ' + name + ' by dragging or using ↑ and ↓', null, 'grip');
    bindGrip(grip, i);
    const title = btn('fxTitle', name + ' controls', () => {
      expanded = expanded === item ? null : item;
      sync();
      stack.children[i].querySelector('.fxTitle').focus({ preventScroll: true });
      stack.children[i].scrollIntoView({ block: 'nearest' });
    }, 'down');
    title.append(name);
    title.setAttribute('aria-expanded', expanded === item);
    const power = btn('icon small', (item.enabled ? 'Disable ' : 'Enable ') + name, () => {
      item.enabled = !item.enabled;
      commit(item);
    }, item.enabled ? 'eye' : 'hide');
    power.setAttribute('aria-pressed', item.enabled);
    const remove = btn('icon small danger', 'Remove ' + name, () => {
      style().effects.splice(i, 1);
      if (!style().effects.length) style().bypass = false;
      if (expanded === item) expanded = null;
      commit();
    }, 'trash');
    header.append(grip, title, power, remove);
    node.append(header);
    node.classList.toggle('disabled', !item.enabled);
    if (expanded === item) {
      const fields = el('div', 'fxFields');
      for (const spec of controls) fields.append(control(item, i, spec));
      if (item.type === 'shader') {
        const edit = btn('outline wide', 'Edit shader', () => openShader(item));
        edit.textContent = 'Edit shader';
        fields.append(edit);
      }
      node.append(fields);
    }
    return node;
  }
  function sync() {
    const { effects, bypass } = style();
    if (selected !== style()) {
      selected = style();
      expanded = effects[0];
    }
    $('fxCount').textContent = effects.length;
    $('fxBypass').disabled = !effects.length;
    $('fxBypass').setAttribute('aria-pressed', bypass);
    $('fxBypass').classList.toggle('on', bypass);
    $('shaderNew').disabled = $('fxAdd').disabled = effects.length >= maxEffects;
    $('fxSurface').textContent = bypass ? 'Bypassed' : surface().name;
    $('fxSurface').title = scene().name + ' · ' + surface().name;
    stack.classList.toggle('bypassed', bypass);
    stack.replaceChildren(...effects.map(card));
    showPalette(!effects.length);
    $('fxEngine').textContent = renderer.effects.backend;
  }
  $('fxBypass').onclick = () => {
    style().bypass = !style().bypass;
    commit();
  };
  $('fxAdd').onclick = () => {
    openPanel();
    showPalette(!style().effects.length || palette.hidden);
  };
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Delete' || e.key.startsWith('Arrow') || e.key === ' ') e.stopPropagation();
  });
  renderer.onFps = (fps) => {
    $('fxEngine').textContent = renderer.effects.backend;
    $('fxFps').textContent = fps ? fps + ' fps' : 'Paused';
  };
  $('fxQuality').onchange = () => {
    renderer.effects.quality = $('fxQuality').value;
    renderer.invalidate();
  };

  const presetKey = 'lumaforge.effects.v1';
  let saved = [];
  try {
    const raw = JSON.parse(storage?.getItem(presetKey) || '[]');
    if (Array.isArray(raw)) saved = raw.filter((p) =>
      typeof p?.name === 'string' && p.name.length <= 40 && validEffects(p.effects) && p.effects.length);
  } catch {
    // Presets remain available within this tab if browser storage is restricted.
  }
  function persist() {
    try {
      if (!storage) return false;
      storage.setItem(presetKey, JSON.stringify(saved));
      return true;
    } catch {
      return false;
    }
  }
  const builtIn = [
    { name: 'Prism wheel', effects: [newEffect('kaleidoscope'), newEffect('bloom')] },
    { name: 'Liquid glass', effects: [newEffect('wave'), newEffect('mirror'), newEffect('trails')] },
    { name: 'Signal drift', effects: [newEffect('glitch'), newEffect('trails')] },
  ];
  function listPresets() {
    const list = $('fxChoices');
    list.replaceChildren();
    for (const p of [...builtIn, ...saved]) {
      const row = el('div', 'row');
      const apply = btn('fxChoice', 'Apply ' + p.name, () => {
        style().effects = clone(p.effects);
        style().bypass = false;
        expanded = style().effects[0];
        dialog.close();
        commit(expanded);
      });
      apply.append(el('strong', 'ellipsis', p.name),
        el('small', 'ellipsis', p.effects.map((item) => effectTypes[item.type].name).join(' → ')));
      row.append(apply);
      if (saved.includes(p)) {
        row.append(btn('icon small danger', 'Delete preset ' + p.name, () => {
          saved.splice(saved.indexOf(p), 1);
          $('fxNote').textContent = persist() ? 'Preset removed.' : 'Removed for this session only.';
          listPresets();
        }, 'trash'));
      }
      list.append(row);
    }
  }
  $('fxPresets').onclick = () => {
    editor.pauseShow();
    $('fxExplanation').textContent = 'Choose a preset to replace the stack on ' + surface().name + '.';
    $('fxCopy').disabled = scene().looks.length < 2 || !style().effects.length;
    $('fxStore').disabled = $('fxName').disabled = !style().effects.length;
    $('fxNote').textContent = 'Saved presets stay in this browser.';
    $('fxName').value = '';
    listPresets();
    dialog.showModal();
  };
  $('fxSave').onsubmit = (e) => {
    e.preventDefault();
    const name = $('fxName').value.trim();
    if (!name || [...saved, ...builtIn].some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      $('fxNote').textContent = 'Enter a unique preset name.';
      return;
    }
    saved.push({ name, effects: clone(style().effects) });
    $('fxNote').textContent = persist() ? 'Preset saved in this browser.' : 'Saved for this session only.';
    $('fxName').value = '';
    listPresets();
  };
  $('fxClose').onclick = () => dialog.close();
  $('fxCopy').onclick = () => {
    const current = style();
    for (const look of scene().looks) {
      if (look === current) continue;
      look.effects = clone(current.effects);
      look.bypass = current.bypass;
    }
    dialog.close();
    commit();
    tell('Effects copied across this scene.');
  };
  const shaderDialog = $('shaderDialog'), shaderPreview = LumaForge.effects.create(true);
  const shaderInputs = ['Red', 'Green', 'Blue'].map((name) => {
    const label = el('label', 'row', name), input = el('input');
    input.maxLength = 100;
    input.spellcheck = false;
    input.oninput = validate;
    label.append(input);
    $('shaderFields').append(label);
    return input;
  });
  let editing, draft, timer;
  function validate() {
    const rgb = shaderInputs.map((input) => input.value);
    try {
      LumaForge.shader.compile(rgb);
      draft.rgb = rgb;
      $('shaderStatus').textContent = 'Preview ready';
      $('shaderApply').disabled = false;
    } catch (error) {
      $('shaderStatus').textContent = error.message;
      $('shaderApply').disabled = true;
    }
  }
  function preview() {
    const src = library.sourceOf(style().src) || library.sourceOf('Test Grid');
    const result = shaderPreview.render({ effects: [draft] }, src, performance.now() / 1000);
    const ctx = $('shaderPreview').getContext('2d');
    ctx.clearRect(0, 0, 320, 160);
    ctx.drawImage(result, 0, 0, 320, 160);
  }
  function fill(rgb) {
    shaderInputs.forEach((input, i) => { input.value = rgb[i]; });
    validate();
    preview();
  }
  function openShader(item) {
    editor.pauseShow();
    editing = item;
    draft = item ? { ...item, enabled: true } : newEffect('shader');
    $('shaderExamples').value = '';
    fill(draft.rgb);
    shaderDialog.showModal();
    timer = setInterval(preview, 100);
  }
  for (const name of Object.keys(LumaForge.shader.examples))
    $('shaderExamples').add(new Option(name, name));
  $('shaderExamples').onchange = (event) => {
    if (event.target.value) fill(LumaForge.shader.examples[event.target.value]);
  };
  $('shaderNew').onclick = () => openShader(null);
  $('shaderClose').onclick = () => shaderDialog.close();
  shaderDialog.onclose = () => clearInterval(timer);
  $('shaderApply').onclick = () => {
    if (editing) editing.rgb = draft.rgb;
    else {
      if (style().effects.length >= maxEffects) return;
      style().effects.push(draft);
      style().bypass = false;
    }
    expanded = editing || draft;
    shaderDialog.close();
    commit(expanded);
  };
  buildPalette();
  return { sync };
};
