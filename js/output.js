'use strict';
LumaForge.bindOutput = function bindOutput(project, renderer, editor) {
  const { $, q, tell } = LumaForge.dom;
  const { state } = project;
  const { layout, paint, transfer, toggle, setOutput } = renderer;
  const { switchTo } = editor;
  const windows = new Map(), dialog = $('outputDialog');
  let black = false;
  // The projector window and fullscreen preview contain only the clean rendered planes.
  function signal() {
    const projector = windows.size > 0;
    if (dialog.open) settings();
    $('signal').classList.toggle('live', !!projector);
    $('signal').lastElementChild.textContent = black
      ? 'Blackout'
      : projector
        ? windows.size + ' live'
        : 'Output closed';
    $('output').classList.toggle('on', !!projector);
    $('output').lastElementChild.textContent = projector ? 'Close output' : 'Open output';
    $('output').title = projector
      ? 'Close projector output'
      : 'Open projector output in a new window';
    $('output').setAttribute('aria-label', $('output').title);
    $('black').classList.toggle('warn', black);
    $('black').setAttribute('aria-pressed', black);
    q('#black span').textContent = black ? 'Restore' : 'Blackout';
    renderer.blackout(black);
  }
  $('black').onclick = () => {
    black = !black;
    signal();
    tell(black ? 'Output blacked out · B to restore' : 'Output restored');
  };
  function detached(index) {
    if (!windows.delete(index)) return;
    setOutput(null, index);
    signal();
  }
  function fullElement(d) {
    return d.fullscreenElement || d.webkitFullscreenElement;
  }
  async function fullscreen(d, node = d.documentElement) {
    try {
      if (fullElement(d)) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else await (node.requestFullscreen || node.webkitRequestFullscreen).call(node);
    } catch {
      tell('Use the browser full-screen menu.');
    }
  }
  function toggleWindow(index) {
    const existing = windows.get(index);
    if (existing) {
      existing.close();
      detached(index);
      return;
    }
    const p = window.open('', '_blank', 'popup=yes,width=1000,height=563');
    if (!p) {
      tell('Allow pop-ups to open output, or press F to preview.');
      return;
    }
    try {
      const d = p.document;
      d.title = 'LumaForge • Output ' + (index + 1) + ' — Double-click for fullscreen';
      d.documentElement.style.background = 'black';
      d.body.style.cssText =
        'background:black;margin:0;overflow:hidden;width:100vw;height:100vh;cursor:none;position:relative';
      windows.set(index, p);
      setOutput(p, index);
      d.ondblclick = () => fullscreen(d);
      d.onkeydown = (e) => {
        if (e.repeat) return;
        if (e.code === 'KeyF') fullscreen(d);
        if (e.code === 'KeyB') $('black').click();
        if (e.code === 'Space') toggle();
        if (+e.key > 0 && +e.key <= state.scenes.length && !document.querySelector('dialog[open]'))
          switchTo(+e.key - 1);
      };
      p.addEventListener('resize', layout);
      p.addEventListener('pagehide', () => {
        if (windows.get(index) === p) detached(index);
      });
      signal();
      tell('Move output to your projector and double-click for fullscreen.');
    } catch {
      p.close();
      detached(index);
      tell('This browser blocked the output window. Use fullscreen preview.');
    }
  }
  function closeAll() {
    for (const index of [...windows.keys()]) toggleWindow(index);
  }
  function settings() {
    const config = state.outputs;
    $('outputCount').value = config.count;
    for (const name of ['Axis', 'Overlap', 'Gamma']) {
      const input = $('output' + name);
      input.value = config[name.toLowerCase()];
      input.disabled = config.count === 1;
    }
    const list = $('outputList');
    list.replaceChildren();
    const pct = (value) => Math.round(value * 1000) / 10 + '%';
    for (let i = 0; i < config.count; i++) {
      const { start, span } = LumaForge.project.outputSlice(config, i);
      const row = LumaForge.dom.el('div', 'row', 'Output ' + (i + 1) + ' · ' + pct(start) + ' – ' + pct(start + span));
      const button = LumaForge.dom.el('button', 'outline right', windows.has(i) ? 'Close' : 'Open');
      button.onclick = () => toggleWindow(i);
      row.append(button);
      list.append(row);
    }
    $('closeOutputs').disabled = !windows.size;
  }
  for (const name of ['Axis', 'Count', 'Overlap', 'Gamma']) {
    const input = $('output' + name);
    input.onchange = () => {
      if (!input.value || !input.reportValidity()) return settings();
      state.outputs[name.toLowerCase()] = name === 'Axis' ? input.value : Number(input.value);
      editor.commit();
      sync();
      settings();
    };
  }
  function sync() {
    for (const index of [...windows.keys()]) if (index >= state.outputs.count) toggleWindow(index);
  }
  $('outputSetup').onclick = () => {
    settings();
    dialog.showModal();
  };
  $('outputClose').onclick = () => dialog.close();
  $('closeOutputs').onclick = closeAll;
  $('output').onclick = () => {
    if (windows.size) closeAll();
    else if (state.outputs.count === 1) toggleWindow(0);
    else $('outputSetup').click();
  };
  setInterval(() => {
    for (const [index, p] of windows) if (p.closed) detached(index);
  }, 500);

  window.addEventListener('pagehide', () => {
    closeAll();
    renderer.stop();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) transfer(window);
  });
  let hideTimer;
  function wake() {
    clearTimeout(hideTimer);
    $('solo').classList.add('awake');
    hideTimer = setTimeout(() => $('solo').classList.remove('awake'), 1500);
  }
  function preview() {
    const active = document.body.classList.toggle('preview');
    if (active) {
      wake();
      fullscreen(document, $('solo'));
      if (black) tell('Blackout active · Press B to restore');
    } else if (fullElement(document) === $('solo')) fullscreen(document);
    layout();
    paint();
  }
  $('preview').onclick = preview;
  q('#solo button').onclick = preview;
  $('solo').ondblclick = preview;
  $('solo').onpointermove = wake;
  $('solo').onpointerdown = wake;
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(event, () => {
      if (!fullElement(document)) document.body.classList.remove('preview');
      layout();
    });
  }

  return { preview, sync };
};
