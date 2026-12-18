'use strict';
(async function start() {
  const { tell } = LumaForge.dom;
  let storage;
  try {
    storage = window.localStorage;
  } catch {
    /* Local files may use session-only storage. */
  }
  const project = LumaForge.project.createProject(storage);
  const library = LumaForge.createLibrary(LumaForge.createVisuals());
  const renderer = LumaForge.createRenderer(project, library);
  const editor = LumaForge.createEditor(project, library, renderer);
  const files = LumaForge.bindFiles(project, library, editor);
  const output = LumaForge.bindOutput(project, renderer, editor.switchTo);
  LumaForge.bindInput(project, renderer, editor, files, output);
  renderer.layout();
  editor.refresh();
  renderer.transfer(window);
  await library.recover();
  editor.refresh();
  if (library.status(project.needed()) === 'Missing media')
    tell('Reimport missing media with the original filenames.');
})();
