'use strict';
(async function start() {
  const { tell } = LumaForge.dom;
  if (new URLSearchParams(location.search).has('remote')) return LumaForge.remote.phone();
  let storage;
  try {
    storage = window.localStorage;
  } catch {
    /* Local files may use session-only storage. */
  }
  const project = LumaForge.project.createProject(storage);
  const library = LumaForge.createLibrary(LumaForge.createVisuals());
  const audio = LumaForge.createAudio();
  const renderer = LumaForge.createRenderer(project, library, audio);
  const editor = LumaForge.createEditor(project, library, renderer);
  const deck = LumaForge.bindAudioPanel(project, editor, library, renderer, audio);
  const effects = LumaForge.bindEffects(project, library, editor, renderer, storage);
  const tools = LumaForge.bindMapping(project, renderer, editor);
  LumaForge.bindSvgSurfaces(project, editor);
  const media = LumaForge.bindMediaPanel(project, library, editor, renderer, storage);
  const timeline = LumaForge.bindTimeline(project, editor, renderer);
  editor.onSelection = () => {
    output.sync();
    timeline.sync();
    media.sync();
    deck.sync();
    effects.sync();
    tools.sync();
  };
  audio.onframe = deck.monitor;
  const files = LumaForge.bindFiles(project, library, editor, renderer);
  const output = LumaForge.bindOutput(project, renderer, editor);
  const live = LumaForge.bindPerformance(project, library, renderer, editor, storage);
  LumaForge.remote.bind(project, renderer, live);
  LumaForge.bindInput(project, renderer, editor, files, output, tools);
  LumaForge.bindPanels(storage, { mapPanel: tools.panelChanged, audioPanel: deck.panelChanged });
  renderer.layout();
  editor.refresh();
  renderer.transfer(window);
  await library.recover();
  editor.refresh();
  if (project.saveProblem === 'damaged' && !document.querySelector('dialog[open]'))
    files.recovery();
  else if (library.status(project.needed()) === 'Missing media')
    tell('Open Media → Manage to relink missing files.');
})();
