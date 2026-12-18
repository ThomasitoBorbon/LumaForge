'use strict';
LumaForge.bindAudioPanel = function bindAudioPanel(project, editor, library, renderer, audio) {
  const { $, btn, el, tell, closeDrawer } = LumaForge.dom;
  const { state, scene, style } = project;
  const { commit, selectSurface } = editor;
  const panel = $('audioPanel'),
    toggle = $('audioToggle');
  const canvas = $('frequencyPlot'),
    plot = canvas.getContext('2d');
  const colors = plot.createLinearGradient(0, 0, canvas.width, 0);
  colors.addColorStop(0, '#60efd8');
  colors.addColorStop(0.5, '#62adff');
  colors.addColorStop(1, '#df84ff');
  function show(open) {
    panel.hidden = !open;
    $('left').classList.toggle('audio-mode', open);
    toggle.classList.toggle('on', open);
    toggle.setAttribute('aria-expanded', String(open));
    $('left').scrollTop = 0;
    if (open && matchMedia('(max-width: 950px)').matches) $('app').classList.add('drawer-left');
    if (open) {
      sync();
      renderer.invalidate();
    }
  }
  toggle.onclick = () => show(panel.hidden || !$('left').getClientRects().length);
  $('hideAudio').onclick = () => {
    show(false);
    closeDrawer();
  };
  $('openLeft').addEventListener('click', () => show(false));
  function slider(id, out) {
    const n = $(id);
    n.style.setProperty('--fill', ((n.valueAsNumber - n.min) * 100) / (n.max - n.min) + '%');
    $(out).textContent = n.value + '%';
    return n.valueAsNumber;
  }
  $('sensitivity').oninput = () => audio.setSensitivity(slider('sensitivity', 'senseVal') / 100);
  $('audioLevel').oninput = () => audio.setVolume(slider('audioLevel', 'volumeVal') / 100);
  $('sensitivity').oninput();
  $('audioLevel').oninput();
  function monitor(data) {
    const ready = audio.mode !== 'off' && audio.mode !== 'loading';
    const bpm = data.bpm ? String(data.bpm) : '—';
    const live = ready && audio.playing;
    const mini = audio.mode === 'mic' ? 'Mic' : audio.playing ? bpm + ' BPM' : 'Paused';
    if ($('miniBpm').textContent !== mini) $('miniBpm').textContent = mini;
    if (panel.hidden) return;
    $('beatLamp').style.opacity = 0.16 + 0.84 * data.beat;
    const info = !ready
      ? 'Idle'
      : !live
        ? 'Paused'
        : data.manual
          ? 'Tapped'
          : data.bpm
            ? data.confidence + '% fit'
            : 'Listening';
    if ($('bpmReadout').textContent !== bpm) $('bpmReadout').textContent = bpm;
    if ($('confidence').textContent !== info) $('confidence').textContent = info;
    $('autoTempo').classList.toggle('on', !data.manual);
    plot.clearRect(0, 0, canvas.width, canvas.height);
    plot.fillStyle = colors;
    data.spectrum.forEach((v, i) => {
      const h = 3 + v * 124;
      plot.fillRect(i * 11, 130 - h, 8, h);
    });
  }
  audio.onchange = () => {
    const mode = audio.mode,
      ready = mode !== 'off' && mode !== 'loading';
    for (const key of ['mic', 'demo', 'load'])
      $(key + 'Audio').classList.toggle('on', mode === (key === 'load' ? 'file' : key));
    $('stopAudio').disabled = mode === 'off';
    $('volumeRow').hidden = mode === 'mic';
    $('audioName').textContent = audio.label || 'Choose an input';
    $('audioName').title = audio.label;
    $('tapTempo').disabled = !ready || !audio.playing;
    $('autoTempo').disabled = !ready;
    $('miniBpm').hidden = !ready;
    toggle.classList.toggle('active', ready);
    toggle.classList.toggle('recording', mode === 'mic');
    renderer.invalidate();
  };
  $('stopAudio').onclick = () => audio.stop();
  $('demoAudio').onclick = () => audio.start('demo');
  $('micAudio').onclick = () => audio.start('mic');
  $('loadAudio').onclick = () => $('audioFile').click();
  $('audioFile').onchange = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) audio.start('file', file);
  };
  $('tapTempo').onclick = audio.tap;
  $('autoTempo').onclick = audio.auto;
  function sync() {
    $('audioTarget').replaceChildren(...state.surfaces.map((s, i) => new Option(s.name, i)));
    $('audioTarget').value = String(state.selected);
    const route = style().reaction;
    $('audioBand').value = route.band;
    $('audioEffect').value = route.effect;
    $('audioAmount').value = route.amount;
    slider('audioAmount', 'amountVal');
  }
  $('audioTarget').onchange = (e) => selectSurface(Number(e.target.value));
  for (const [control, key] of [
    ['audioBand', 'band'],
    ['audioEffect', 'effect'],
  ]) {
    $(control).onchange = (e) => {
      style().reaction[key] = e.target.value;
      commit();
    };
  }
  $('audioAmount').oninput = () => {
    style().reaction.amount = slider('audioAmount', 'amountVal');
    renderer.invalidate();
  };
  $('audioAmount').onchange = () => commit();
  $('copyReaction').onclick = () => {
    for (const l of scene().looks) l.reaction = { ...style().reaction };
    commit();
    tell('Reaction copied to all surfaces in this scene.');
  };
  for (const name of ['Pulse Halo', 'Bass Terrain']) {
    const b = btn('', 'Span ' + name + ' across this scene', () => {
      scene().looks.forEach((l, i) => {
        l.src = name;
        const [from, to] = state.surfaces[i].span;
        l.fit = to - from === 1 ? 'fill' : 'span';
      });
      commit();
      closeDrawer();
    });
    const img = el('img');
    img.src = library.sourceOf(name).thumb;
    img.alt = '';
    b.append(img, el('span', '', name));
    $('audioPresets').append(b);
  }
  audio.onchange();
  return { monitor, sync };
};
