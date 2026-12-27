'use strict';
LumaForge.bindAudioPanel = function bindAudioPanel(project, editor, library, renderer, audio) {
  const { $, btn, el, closeDrawer } = LumaForge.dom;
  const { state, scene } = project;
  const { commit } = editor;
  const mixer = LumaForge.bindAudioMixer(project, editor, renderer, audio);
  const { sync } = mixer;
  const toggle = $('audioPanelToggle');
  const canvas = $('frequencyPlot'),
    plot = canvas.getContext('2d');
  const palette = ['#fa687d', '#b198ff', '#55dcca'];
  const colors = Array.from({ length: 40 }, (_, i) => {
    // Match the detector's logarithmic 32 Hz to 16 kHz scale.
    const hz = 32 * 2 ** ((i + 0.5) * 9 / 40);
    return palette[hz < 220 ? 0 : hz < 2200 ? 1 : 2];
  });
  const labels = [...$('audioInput').querySelectorAll('[data-band]')];
  let muted = false;
  function panelChanged(open) {
    if (open) {
      sync();
      renderer.invalidate();
    }
  }
  function slider(id, out) {
    const n = $(id);
    n.style.setProperty('--fill', ((n.valueAsNumber - n.min) * 100) / (n.max - n.min) + '%');
    $(out).textContent = n.value + '%';
    return n.valueAsNumber;
  }
  $('sensitivity').oninput = () => audio.setSensitivity(slider('sensitivity', 'senseVal') / 100);
  $('audioLevel').oninput = () => {
    const volume = slider('audioLevel', 'volumeVal');
    audio.setVolume(muted ? 0 : volume / 100);
  };
  $('audioMute').onclick = () => {
    muted = !muted;
    $('audioMute').setAttribute('aria-pressed', String(muted));
    $('audioMute').classList.toggle('on', muted);
    $('audioMute').textContent = muted ? 'Unmute' : 'Mute';
    $('audioMute').title = muted ? 'Unmute speakers' : 'Mute speakers and keep analyzing audio';
    $('audioMute').setAttribute('aria-label', $('audioMute').title);
    $('audioLevel').oninput();
  };
  $('sensitivity').oninput();
  $('audioLevel').oninput();
  function monitor(data) {
    const ready = audio.mode !== 'off' && audio.mode !== 'loading';
    const bpm = data.bpm ? String(data.bpm) : '—';
    const live = ready && audio.playing;
    const mini = audio.mode === 'mic' ? 'Mic' : audio.playing ? bpm + ' BPM' : 'Paused';
    if ($('miniBpm').textContent !== mini) $('miniBpm').textContent = mini;
    mixer.monitor(data);
    if ($('audioMixer').hidden && toggle.getAttribute('aria-expanded') !== 'true') return;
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
    data.spectrum.forEach((v, i) => {
      plot.fillStyle = colors[i];
      const h = Math.max(3, v * 124);
      plot.globalAlpha = v ? 1 : 0.35;
      plot.fillRect(i * 11, 130 - h, 8, h);
    });
    labels.forEach((label) => label.style.setProperty('--level', data[label.dataset.band]));
  }
  audio.onchange = () => {
    mixer.sourceChanged();
    const mode = audio.mode,
      ready = mode !== 'off' && mode !== 'loading';
    for (const key of ['mic', 'demo', 'load']) {
      const active = mode === (key === 'load' ? 'file' : key);
      $(key + 'Audio').classList.toggle('on', active);
      $(key + 'Audio').setAttribute('aria-pressed', String(active));
    }
    $('stopAudio').disabled = mode === 'off';
    $('volumeRow').hidden = $('audioMute').hidden = mode === 'mic';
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
  return { monitor, sync, panelChanged };
};
