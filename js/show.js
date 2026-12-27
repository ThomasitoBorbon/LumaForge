'use strict';

// Playback lives outside the project so opening a layout never starts a show.
LumaForge.createShow = function createShow(project, go) {
  const { state, scene } = project;
  const length = ({ cue }) => cue.beats || cue.seconds;
  let running = false,
    ended = false,
    elapsed = 0,
    source = null,
    count = 0;

  function resetCue() {
    elapsed = 0;
    ended = false;
  }
  function pause() {
    running = false;
  }
  function stop() {
    pause();
    resetCue();
  }
  function restart() {
    resetCue();
    running = true;
    go(0);
  }
  function play() {
    if (ended) restart();
    else running = true;
  }

  function tick(deltaSeconds, levels, playing) {
    // Audio reuses a single levels object per source. Baseline new sources and keep
    // sampling during pauses so a resume cannot consume beats heard while paused.
    const next = levels.beatCount;
    const beats = source === levels ? Math.max(0, next - count) : 0;
    source = levels;
    count = next;
    if (!running || !playing) return;

    const byBeat = !!scene().cue.beats;
    elapsed += byBeat ? beats : deltaSeconds;
    if (elapsed + 1e-9 < length(scene())) return;

    // Preserve fractional overrun across cues on the same clock. After a late
    // frame, render only the destination and skip whole cycles in one step.
    const { scenes, current, loopShow } = state;
    let index = current,
      overrun = elapsed,
      cycle = 0;
    do {
      const span = length(scenes[index]);
      overrun = Math.max(0, overrun - span);
      cycle += span;
      if (!loopShow && index === scenes.length - 1) {
        if (index !== current) go(index);
        running = false;
        ended = true;
        elapsed = span;
        return;
      }
      index = (index + 1) % scenes.length;
      if (!!scenes[index].cue.beats !== byBeat) {
        overrun = 0;
        break;
      }
      if (index === current) overrun %= cycle;
    } while (overrun + 1e-9 >= length(scenes[index]));
    go(index);
    elapsed = overrun;
  }

  return {
    play,
    pause,
    stop,
    restart,
    resetCue,
    tick,
    get running() {
      return running;
    },
    get remaining() {
      return Math.max(0, length(scene()) - elapsed);
    },
    get ended() {
      return ended;
    },
  };
};
