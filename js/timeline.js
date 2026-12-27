'use strict';
LumaForge.bindTimeline = function bindTimeline(project, editor, renderer) {
  const { $, el, btn, tell } = LumaForge.dom;
  const { channels, sample } = LumaForge.project;
  const { scene, surface, style } = project;
  const panel = $('timeline'), toggle = $('timelineToggle'), rail = $('playhead');
  const fields = {}, labels = ['Opacity', 'Brightness', 'Hue', 'Saturation'];
  let last = -1;
  const keyAt = (at) => style().keys.find((key) => key.at === at);
  function pause() {
    editor.pauseShow();
    renderer.cancelTransition();
    if (renderer.playing) renderer.toggle();
  }
  function position(time) {
    const at = Math.round(time);
    if (panel.hidden || last === at) return;
    last = at;
    rail.value = at;
    rail.style.setProperty('--fill', at / 10 + '%');
    const cue = scene().cue, key = keyAt(at);
    $('trackTime').textContent = (at * cue.seconds / 1000).toFixed(2) + 's / ' + cue.seconds +
      's' + (cue.beats ? ' · ' + cue.beats + ' beats' : '');
    const value = sample(style(), at);
    for (const [prop, input] of Object.entries(fields)) input.value = Math.round(value[prop]);
    $('easing').value = key?.ease || 'linear';
    $('setKey').textContent = key ? 'Update key' : 'Add key';
    $('deleteKey').disabled = !key;
    for (const marker of $('markers').children) marker.classList.toggle('on', +marker.value === at);
  }
  function seek(at) {
    pause();
    renderer.seek(at);
    position(at);
  }
  function sync() {
    if (panel.hidden) return;
    $('trackName').textContent = scene().name + ' / ' + surface().name;
    $('markers').replaceChildren();
    for (const { at } of style().keys) {
      const marker = btn('keyMark', 'Go to key at ' + at / 10 + '%', () => seek(at));
      marker.textContent = '◆';
      marker.style.left = at / 10 + '%';
      marker.value = at;
      $('markers').append(marker);
    }
    last = -1;
    position(renderer.position);
  }
  for (const [prop, [min, max]] of Object.entries(channels)) {
    const label = el('label', '', labels.shift());
    const field = fields[prop] = el('input');
    Object.assign(field, { type: 'number', min, max, step: 1, required: true });
    label.append(field);
    $('keyValues').append(label);
  }
  panel.onfocusin = pause;
  panel.onkeydown = (e) => {
    if (e.key.startsWith('Arrow')) e.stopPropagation();
  };
  rail.oninput = () => seek(rail.valueAsNumber);
  $('trackRestart').onclick = () => seek(0);
  $('setKey').onclick = () => {
    pause();
    const keys = style().keys, at = +rail.value, existing = keyAt(at);
    if (!existing && keys.length >= 32) return tell('Each surface supports 32 keys per scene.');
    const key = { at, ease: $('easing').value };
    for (const [prop, input] of Object.entries(fields)) {
      if (!input.value || !input.reportValidity()) return;
      key[prop] = input.valueAsNumber;
    }
    if (existing) Object.assign(existing, key);
    else keys.push(key);
    keys.sort((a, b) => a.at - b.at);
    editor.commit();
  };
  $('deleteKey').onclick = () => {
    style().keys = style().keys.filter((key) => key.at !== +rail.value);
    editor.commit();
  };
  toggle.onclick = () => {
    if (!$('audioMixer').hidden) $('mixerClose').click();
    panel.hidden = !panel.hidden;
    $('sceneList').hidden = !panel.hidden;
    toggle.classList.toggle('on', !panel.hidden);
    toggle.setAttribute('aria-expanded', !panel.hidden);
    if (!panel.hidden) pause();
    sync();
  };
  $('trackClose').onclick = () => { if (!panel.hidden) toggle.click(); };
  renderer.onPosition = position;
  return { sync };
};
