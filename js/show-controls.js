'use strict';

// Keep show automation independent from the media transport. The renderer supplies
// the same frame and audio clock whether the editor or the projector owns the loop.
LumaForge.bindShow = function bindShow(project, renderer, switchTo, commit) {
  const { $, icon, q, tell } = LumaForge.dom;
  const { state, scene } = project;
  const show = LumaForge.createShow(project, switchTo);
  const run = $('runShow'),
    loop = $('loopShow'),
    status = $('showStatus'),
    dialog = $('cueDialog');
  let scenes = state.scenes,
    selected = scene(),
    progress = null,
    lastStep = -1,
    audioMode = 'off';

  function update() {
    const { beats, seconds } = scene().cue;
    const total = beats || seconds;
    const active = show.running && renderer.playing;
    const started = show.running || show.remaining < total;
    const label = active ? 'Pause show' : show.ended ? 'Replay' : started ? 'Resume' : 'Run show';
    if (run.lastElementChild.textContent !== label) {
      run.firstElementChild.outerHTML = icon(active ? 'pause' : 'play');
      run.lastElementChild.textContent = label;
      run.classList.toggle('running', active);
    }
    const rest = Math.ceil(show.remaining);
    let message = '';
    if (show.ended) message = 'End';
    else if (started && !active) message = 'Paused';
    else if (active && beats && audioMode === 'off') message = 'No audio';
    else if (active) message = beats ? rest + (rest === 1 ? ' beat' : ' beats') : rest + 's';
    if (status.textContent !== message) status.textContent = message;
    const step = Math.floor(1000 * (1 - show.remaining / total));
    if (progress && step !== lastStep) {
      progress.style.transform = 'scaleX(' + step / 1000 + ')';
      lastStep = step;
    }
  }
  function sync() {
    // History and file loads replace the entire scenes array. Never let an old
    // transport resume on a different project or carry a fade through undo.
    if (scenes !== state.scenes || selected !== scene()) {
      renderer.cancelTransition();
      show.stop();
      scenes = state.scenes;
      selected = scene();
    }
    progress = q('.cue.chosen .cueProgress');
    lastStep = -1;
    loop.setAttribute('aria-pressed', state.loopShow);
    loop.classList.toggle('on', state.loopShow);
    update();
  }
  function entered() {
    selected = scene();
    show.resetCue();
    sync();
  }
  function pause() {
    show.pause();
    update();
  }
  // Never change the scene underneath an active slider, text edit or pin drag.
  // Audio transport and sensitivity stay available while a show runs.
  function protectEdit(event) {
    if (!show.running) return;
    if (event.target.closest(
      '#workspace, #effectsPanel, #fxHeader, #inspectorPanel, #mapPanel, #library, #layers, #audioPresets, ' +
      '#audioBand, #audioEffect, #audioAmount, #copyReaction',
    )) pause();
  }
  for (const type of ['pointerdown', 'focusin', 'input'])
    $('app').addEventListener(type, protectEdit, true);

  renderer.onTick = (delta, levels, playing, mode) => {
    audioMode = mode;
    const wasRunning = show.running;
    show.tick(delta, levels, playing);
    if (wasRunning) {
      const cue = scene().cue;
      renderer.seek(1000 * (1 - show.remaining / (cue.beats || cue.seconds)));
      update();
    }
  };
  function start(restart) {
    if (!renderer.playing) renderer.toggle();
    if (restart) show.restart();
    else show.play();
    update();
  }
  run.onclick = () => {
    if (show.running && renderer.playing) pause();
    else start(false);
  };
  $('restartShow').onclick = () => start(true);
  loop.onclick = () => {
    state.loopShow = !state.loopShow;
    commit(false);
  };

  const transition = $('cueTransition'),
    duration = $('cueDuration'),
    mode = $('cueMode'),
    seconds = $('cueSeconds'),
    beats = $('cueBeats');
  function fields() {
    const timed = mode.value === 'time';
    $('timeField').hidden = seconds.disabled = !timed;
    $('beatField').hidden = beats.disabled = timed;
    duration.disabled = transition.value === 'cut';
    $('cueNote').textContent = timed
      ? 'The timer starts when the scene appears and includes its transition.'
      : 'The show waits for beats. Choose Demo, File or Mic in Audio to start the count.';
  }
  mode.onchange = transition.onchange = fields;
  $('cueSettings').onclick = () => {
    pause();
    const { cue, name } = scene();
    $('cueIndex').textContent = 'Scene ' + (state.current + 1) + ' of ' + state.scenes.length;
    $('cueHeading').textContent = name;
    const thumb = q('.cue.chosen canvas');
    const copy = LumaForge.dom.canvas(thumb.width, thumb.height);
    copy.getContext('2d').drawImage(thumb, 0, 0);
    $('cueImage').replaceChildren(copy);
    transition.value = cue.transition;
    duration.value = cue.duration;
    seconds.value = cue.seconds;
    mode.value = cue.beats ? 'beats' : 'time';
    beats.value = cue.beats || 4;
    $('applyAllCues').checked = false;
    fields();
    dialog.showModal();
  };
  $('cueCancel').onclick = () => dialog.close();
  $('cueForm').onsubmit = (event) => {
    event.preventDefault();
    const all = $('applyAllCues').checked;
    const settings = {
      transition: transition.value,
      duration: duration.disabled ? scene().cue.duration : duration.valueAsNumber,
      seconds: seconds.disabled ? scene().cue.seconds : seconds.valueAsNumber,
      beats: beats.disabled ? 0 : Number(beats.value),
    };
    for (const item of all ? state.scenes : [scene()]) item.cue = { ...settings };
    show.resetCue();
    dialog.close();
    commit(false);
    tell(all ? 'Timing applied to all scenes.' : 'Scene timing saved.');
  };
  return {
    sync,
    entered,
    pause,
    get running() {
      return show.running;
    },
  };
};
