'use strict';
// The mixer and sidebar share one input strip and the same audio clock.
LumaForge.bindAudioMixer = function bindAudioMixer(project, editor, renderer, audio) {
  const { $, btn, el, icon, tell, closeDrawer } = LumaForge.dom;
  const { signals, reactions, maxReactions, routes, routeLevel, mixReactions, clone } = LumaForge.project;
  const { state, scene, style } = project;
  const dock = $('audioMixer');
  const switches = [$('mixerToggle'), $('openMixer')];
  const tabs = dock.querySelectorAll('.mixTabs button');
  const presets = {
    kick: [['bass', 'zoom', 50], ['beat', 'glow', 35]],
    wash: [['mid', 'hue', 45], ['level', 'glow', 30]],
    full: [['bass', 'zoom', 55], ['mid', 'glow', 65], ['high', 'hue', 40]],
  };
  let routeMeters = [], surfaceMeters = [], opener;
  function page(name) {
    dock.dataset.page = name;
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.page === name));
  }
  for (const tab of tabs) tab.onclick = () => page(tab.dataset.page);
  function show(open, button) {
    if (open && !$('timeline').hidden) $('trackClose').click();
    const restoreFocus = dock.contains(document.activeElement);
    closeDrawer();
    dock.hidden = !open;
    $('app').classList.toggle('mixing', open);
    for (const toggle of switches) {
      toggle.classList.toggle('on', open);
      toggle.setAttribute('aria-expanded', String(open));
    }
    if (open) {
      opener = button;
      page(audio.mode === 'off' && button !== $('editReactions') ? 'input' : 'routes');
      $('mixerInput').append($('audioInput'));
      $('mixerClose').focus({ preventScroll: true });
    } else {
      $('audioPanel').prepend($('audioInput'));
      if (restoreFocus)
        (opener?.getClientRects().length ? opener : $('mixerToggle')).focus({ preventScroll: true });
    }
    sync();
    renderer.invalidate();
  }
  for (const toggle of switches) toggle.onclick = () => show(dock.hidden, toggle);
  $('editReactions').onclick = () => show(true, $('editReactions'));
  $('mixerClose').onclick = () => show(false);
  $('mixerScene').onchange = (e) => editor.switchTo(+e.target.value);
  $('audioTarget').onchange = (e) => editor.selectSurface(+e.target.value);

  function setRoutes(list) {
    const look = style();
    look.reaction = list[0];
    look.extraReactions = list.slice(1);
  }
  function edit() {
    // Reaction edits do not affect geometry, thumbnails or media playback.
    editor.commit(false);
    renderer.invalidate();
    sync();
  }
  $('reactionPreset').onchange = (e) => {
    const preset = presets[e.target.value];
    if (!preset) return;
    setRoutes(preset.map(([band, effect, amount]) => ({ band, effect, amount })));
    style().reactionBypass = false;
    e.target.value = '';
    edit();
  };
  $('addReaction').onclick = () => {
    const list = routes(style());
    if (list.length >= maxReactions) return;
    const next = [...presets.full, ['beat', 'pulse', 45]]
      .find(([band]) => !list.some((r) => r.band === band));
    const [band, effect, amount] = next;
    style().extraReactions.push({ band, effect, amount });
    edit();
    $('reactionList').lastElementChild.querySelector('select').focus({ preventScroll: true });
  };
  $('copyReaction').onclick = () => {
    const source = style();
    for (const look of scene().looks) {
      if (look === source) continue;
      look.reaction = clone(source.reaction);
      look.extraReactions = clone(source.extraReactions);
      look.reactionBypass = source.reactionBypass;
    }
    edit();
    tell('Copied reactions to all surfaces in ' + scene().name + '.');
  };

  function meter(parent) {
    const track = el('span', 'signalMeter'), fill = el('span');
    track.setAttribute('aria-hidden', 'true');
    track.append(fill);
    parent.append(track);
    return (value) => { fill.style.transform = 'scaleX(' + value + ')'; };
  }
  function choice(names, value, label, change) {
    const select = el('select');
    select.setAttribute('aria-label', label);
    for (const [key, text] of Object.entries(names)) select.add(new Option(text, key));
    select.value = value;
    select.onchange = () => change(select.value);
    return select;
  }
  function row(route, i) {
    const n = i + 1;
    const line = el('div', 'reactionRow');
    const power = btn('icon small', 'Enable reaction ' + n, () => {
      route.enabled = route.enabled === false;
      edit();
    }, 'power');
    power.setAttribute('aria-pressed', String(route.enabled !== false));
    const band = choice(signals, route.band, 'Signal ' + n, (v) => { route.band = v; edit(); });
    const effect = choice(reactions, route.effect, 'Effect ' + n, (v) => { route.effect = v; edit(); });
    const range = el('input');
    Object.assign(range, { type: 'range', min: 0, max: 100, value: route.amount });
    range.setAttribute('aria-label', 'Amount ' + n);
    const value = el('span', 'routeValue');
    const amount = el('div', 'routeAmount row');
    amount.append(range, value);
    function update() {
      range.style.setProperty('--fill', range.value + '%');
      value.textContent = range.value + '%';
      range.setAttribute('aria-valuetext', value.textContent);
    }
    update();
    range.oninput = () => {
      route.amount = range.valueAsNumber;
      update();
      renderer.invalidate();
    };
    range.onchange = () => editor.commit(false);
    const remove = btn('icon small danger', 'Remove reaction ' + n, () => {
      if (!style().extraReactions.length) return;
      setRoutes(routes(style()).filter((r) => r !== route));
      edit();
    }, 'trash');
    // Keep the last row available as a signal picker, even with its effect off.
    remove.disabled = !style().extraReactions.length;
    line.append(power, band, el('span', 'routeArrow', '→'), effect, amount, remove);
    const draw = meter(line);
    routeMeters.push((levels) => draw(!project.surface().visible || style().reactionBypass ? 0 : routeLevel(route, levels)));
    line.dataset.band = route.band;
    line.classList.toggle('routeOff', route.enabled === false || route.effect === 'off');
    return line;
  }
  function surfaceRow(surface, i) {
    const look = scene().looks[i];
    const item = el('div', 'surfaceMix row');
    const select = btn('mixSelect', 'Edit ' + surface.name, () => {
      editor.selectSurface(i);
      page('routes');
    });
    select.setAttribute('aria-pressed', String(i === state.selected));
    select.innerHTML = icon(surface.glyph);
    select.append(el('span', 'ellipsis', surface.name));
    const draw = meter(select);
    surfaceMeters.push((levels) => draw(surface.visible ? mixReactions(look, levels).peak : 0));
    const power = btn('icon small', 'Enable reactions for ' + surface.name, () => {
      look.reactionBypass = !look.reactionBypass;
      edit();
    }, 'power');
    power.setAttribute('aria-pressed', String(!look.reactionBypass));
    if (!surface.visible) select.append(el('small', 'muted', 'Hidden'));
    item.classList.toggle('bypassed', look.reactionBypass);
    item.append(select, power);
    return item;
  }
  function sync() {
    const look = style(), list = routes(look);
    $('quickTarget').textContent = project.surface().name;
    $('quickRoutes').replaceChildren(...list.map((r) =>
      el('div', '', signals[r.band] + ' → ' + (look.reactionBypass || r.enabled === false ? 'Bypassed' : reactions[r.effect]))));
    routeMeters = [];
    surfaceMeters = [];
    if (dock.hidden) return;
    const focused = document.activeElement;
    const rowBefore = focused.closest('.reactionRow, .surfaceMix');
    const index = rowBefore && [...rowBefore.parentElement.children].indexOf(rowBefore);
    const update = (id, items, selected) => {
      $(id).replaceChildren(...items.map((item, i) => new Option(item.name, i)));
      $(id).value = selected;
    };
    update('mixerScene', state.scenes, state.current);
    update('audioTarget', state.surfaces, state.selected);
    $('addReaction').disabled = list.length >= maxReactions;
    $('copyReaction').disabled = state.surfaces.length === 1;
    $('reactionList').classList.toggle('bypassed', look.reactionBypass);
    $('reactionList').replaceChildren(...list.map(row));
    $('mixCount').textContent = state.surfaces.length + (state.surfaces.length === 1 ? ' surface' : ' surfaces');
    $('mixList').replaceChildren(...state.surfaces.map(surfaceRow));
    if (rowBefore) {
      const container = rowBefore.matches('.reactionRow') ? $('reactionList') : $('mixList');
      const controls = 'button, select, input';
      const col = [...rowBefore.querySelectorAll(controls)].indexOf(focused);
      const next = container.children[index] || container.lastElementChild;
      next.querySelectorAll(controls)[col]?.focus({ preventScroll: true });
    }
    renderer.invalidate();
  }
  const seek = $('mixSeek');
  const wave = $('mixWave');
  let lastBuffer, scrubbing = false;
  function clock(t) {
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  }
  function trackPosition(at) {
    const time = clock(at) + ' / ' + clock(audio.buffer.duration);
    if ($('mixTime').textContent !== time) {
      $('mixTime').textContent = time;
      seek.setAttribute('aria-valuetext', time);
    }
    $('waveRail').style.setProperty('--played', at / audio.buffer.duration * 100 + '%');
  }
  function drawWave(buffer) {
    const ctx = wave.getContext('2d');
    ctx.clearRect(0, 0, wave.width, wave.height);
    const channels = [buffer.getChannelData(0)];
    if (buffer.numberOfChannels > 1) channels.push(buffer.getChannelData(1));
    const step = channels[0].length / (wave.width / 4);
    ctx.fillStyle = '#bec3d2';
    for (let x = 0; x < wave.width / 4; x++) {
      let peak = 0;
      // Bound the work for long files. The strip is an overview, not an analysis input.
      for (const pcm of channels) {
        for (let j = Math.floor(x * step); j < (x + 1) * step; j += Math.ceil(step / 512))
          peak = Math.max(peak, Math.abs(pcm[j]));
      }
      const h = Math.max(2, Math.min(32, peak * 32));
      ctx.fillRect(x * 4, 32 - h, 3, h * 2);
    }
  }
  function sourceChanged() {
    const buffer = audio.buffer;
    if (lastBuffer !== buffer) {
      lastBuffer = buffer;
      scrubbing = false;
      $('mixTrack').hidden = !buffer;
      if (buffer) {
        drawWave(buffer);
        seek.max = buffer.duration;
      } else {
        wave.getContext('2d').clearRect(0, 0, wave.width, wave.height);
      }
    }
    const play = $('mixPlay');
    play.innerHTML = icon(audio.playing ? 'pause' : 'play');
    play.title = (audio.playing ? 'Pause' : 'Resume') + ' visuals and audio';
    play.setAttribute('aria-label', play.title);
  }
  $('mixPlay').onclick = renderer.toggle;
  seek.oninput = () => {
    if (!audio.buffer) return;
    scrubbing = true;
    trackPosition(seek.valueAsNumber);
  };
  seek.onchange = () => {
    scrubbing = false;
    audio.seek(seek.valueAsNumber);
    renderer.invalidate();
  };
  seek.onpointercancel = seek.onblur = () => { scrubbing = false; };
  function monitor(levels) {
    if (dock.hidden) return;
    if (audio.buffer && !scrubbing) {
      seek.value = audio.position;
      trackPosition(seek.valueAsNumber);
    }
    for (const draw of routeMeters) draw(levels);
    for (const draw of surfaceMeters) draw(levels);
    const tip = !project.surface().visible ? 'This surface is hidden' :
      style().reactionBypass ? 'Reactions bypassed · Enable in Scene mix' :
      audio.mode === 'off' ? 'Choose Demo, File or Mic to begin' :
      !audio.playing ? 'Paused · Press Play to resume' : audio.label;
    if ($('mixHint').textContent !== tip) $('mixHint').textContent = tip;
  }
  return { sync, monitor, sourceChanged };
};
