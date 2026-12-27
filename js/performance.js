'use strict';
LumaForge.midiMessage = function midiMessage(data) {
  const [status, number, value] = data;
  const type = status & 240;
  if (data.length !== 3 || ![128, 144, 176].includes(type) || number > 127 || value > 127) return;
  const cc = type === 176;
  return {
    key: (cc ? 'CC' : 'Note') + ' ' + number + ' · Ch ' + ((status & 15) + 1),
    cc, value: type === 128 ? 0 : value,
  };
};

LumaForge.bindPerformance = function bindPerformance(project, library, renderer, editor, storage) {
  const { $, el, btn, closeDrawer, tell } = LumaForge.dom;
  const { state, scene } = project;
  const transition = $('liveTransition'), duration = $('liveDuration'), master = $('master');
  function override() {
    duration.disabled = !transition.value || transition.value === 'cut';
    renderer.liveCue = renderer.performing && transition.value
      ? { transition: transition.value, duration: Math.min(10, Math.max(0, +duration.value)) }
      : null;
  }
  transition.onchange = duration.oninput = override;
  duration.onchange = () => {
    override();
    duration.value = renderer.liveCue?.duration ?? 1;
  };
  master.oninput = () => {
    renderer.setMaster(+master.value / 100);
    $('liveLevel').textContent = master.value + '%';
    master.style.setProperty('--fill', master.value + '%');
  };
  function health() {
    if (!renderer.performing) return;
    const effects = scene().looks.reduce((n, l, i) =>
      n + (state.surfaces[i].visible ? LumaForge.effects.count(l) : 0), 0);
    const status = library.status(new Set(scene().looks.map((l) => l.src)));
    const label = (state.current + 1) + ' / ' + state.scenes.length + '   ' + scene().name;
    const message = [status, $('fxFps').textContent, effects + ' FX', renderer.effects.backend].filter(Boolean).join(' · ');
    if ($('liveName').textContent !== label) $('liveName').textContent = label;
    if ($('liveHealth').textContent !== message) $('liveHealth').textContent = message;
  }
  $('perform').onclick = () => {
    closeDrawer();
    if (!$('audioMixer').hidden) $('mixerClose').click();
    if (!$('timeline').hidden) $('trackClose').click();
    const active = renderer.performing = document.body.classList.toggle('performing');
    if (!active) renderer.endRemote?.();
    $('perform').textContent = active ? 'Edit' : 'Perform';
    $('perform').setAttribute('aria-pressed', active);
    $('workspace').inert = active;
    if (active) $('perform').blur();
    $('hint').hidden = active;
    override();
    renderer.layout();
    editor.reveal();
    health();
    if (!active && +master.value !== 100) tell('Master level remains at ' + master.value + '% in Perform.');
  };
  setInterval(health, 300);

  function dispatch(action, value) {
    if (!renderer.performing || document.querySelector('dialog[open]')) return;
    if (action === 'panic') {
      if (!renderer.blackoutActive) $('black').click();
      editor.pauseShow();
      if (renderer.playing) renderer.toggle();
      $('stopAudio').click();
      renderer.cancelTransition();
    } else if (action.startsWith('scene-')) {
      const index = Number(action.slice(6));
      if (state.scenes[index]) editor.switchTo(index);
    } else if (action === 'master') {
      master.value = Math.round(100 * value / 127);
      master.oninput();
    } else if (action === 'speed') {
      const speed = $('speed');
      speed.selectedIndex = Math.round((speed.length - 1) * value / 127);
      speed.onchange();
    } else if (['black', 'play', 'next', 'previous', 'runShow'].includes(action)) $(action).click();
  }
  $('panic').onclick = () => dispatch('panic');

  const key = 'lumaforge.midi.v1', dialog = $('midiDialog'), info = $('midiInfo');
  const actions = new Map([
    ['master', 'Master brightness'], ['speed', 'Playback speed'], ['play', 'Play / pause'],
    ['black', 'Blackout'], ['runShow', 'Run / pause show'], ['next', 'Next scene'],
    ['previous', 'Previous scene'], ['panic', 'Stop all'],
  ]);
  for (let i = 0; i < 24; i++) actions.set('scene-' + i, 'Scene ' + (i + 1));
  for (const [id, name] of actions) $('midiAction').add(new Option(name, id));
  const bindings = new Map(), pressed = new Set();
  let access, learning = false;
  try {
    for (const [id, action] of JSON.parse(storage?.getItem(key) || '[]'))
      if (typeof id === 'string' && actions.has(action)) bindings.set(id, action);
  } catch { /* Invalid preferences can be remapped. */ }
  function list(save = false) {
    $('midiList').replaceChildren();
    for (const [id, action] of bindings) {
      const row = el('div', 'row', actions.get(action) + ' · ' + id);
      row.append(btn('icon right', 'Remove ' + id, () => {
        bindings.delete(id);
        list(true);
      }, 'trash'));
      $('midiList').append(row);
    }
    if (save) try {
      storage.setItem(key, JSON.stringify([...bindings]));
    } catch { info.textContent = 'Mappings are available this session only.'; }
  }
  function receive({ data }) {
    const event = LumaForge.midiMessage(data);
    if (!event) return;
    const { key, cc, value } = event;
    const down = pressed.has(key);
    if (value) pressed.add(key);
    else pressed.delete(key);
    const action = learning ? $('midiAction').value : bindings.get(key);
    const continuous = action === 'master' || action === 'speed';
    if (!action || (!continuous && !value)) return;
    if (learning) {
      if (continuous && !cc) {
        info.textContent = 'Move a CC knob or fader for this action.';
        return;
      }
      learning = false;
      bindings.set(key, action);
      info.textContent = 'Mapped ' + key + '. Close MIDI to use it.';
      list(true);
    } else if (continuous || !down) dispatch(action, value);
  }
  function connectInputs() {
    pressed.clear();
    for (const input of access.inputs.values()) input.onmidimessage = receive;
    info.textContent = access.inputs.size + ' MIDI inputs connected.';
    $('midiLearn').disabled = !access.inputs.size;
  }
  $('midiConnect').onclick = async () => {
    if (access) {
      access.onstatechange = null;
      for (const input of access.inputs.values()) {
        input.onmidimessage = null;
        input.close();
      }
      access = null;
      learning = false;
      $('midiConnect').textContent = 'Connect MIDI';
      $('midiLearn').disabled = true;
      info.textContent = 'Disconnected.';
      return;
    }
    try {
      $('midiConnect').disabled = true;
      access = await navigator.requestMIDIAccess({ sysex: false });
      $('midiConnect').textContent = 'Disconnect';
      access.onstatechange = connectInputs;
      connectInputs();
    } catch {
      info.textContent = 'MIDI unavailable. Use a Web MIDI browser with permission on HTTPS or localhost.';
    } finally { $('midiConnect').disabled = false; }
  };
  $('midiSetup').onclick = () => { list(); dialog.showModal(); };
  $('midiClose').onclick = () => dialog.close();
  dialog.onclose = () => { learning = false; };
  $('midiLearn').onclick = () => {
    learning = true;
    info.textContent = 'Listening for a note or control change…';
  };
  return { dispatch };
};
