'use strict';
LumaForge.bindOutput = function bindOutput(project, renderer, switchTo) {
  const { $, q, tell } = LumaForge.dom;
  const { state } = project;
  const { layout, paint, transfer, toggle, setOutput } = renderer;
  let projector = null,
    black = false;
  // The projector window and fullscreen preview contain only the clean rendered planes.
  function signal() {
    $('signal').classList.toggle('live', !!projector);
    $('signal').lastElementChild.textContent = black
      ? 'Blackout'
      : projector
        ? 'Output live'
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
  function detached() {
    if (!projector) return;
    projector = null;
    setOutput(null);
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
  $('output').onclick = () => {
    if (projector && !projector.closed) {
      projector.close();
      detached();
      return;
    }
    const p = window.open('', '_blank', 'popup=yes,width=1000,height=563');
    if (!p) {
      tell('Allow pop-ups to open output, or press F to preview.');
      return;
    }
    try {
      const d = p.document;
      d.title = 'LumaForge • Output — Double-click for fullscreen';
      d.documentElement.style.background = 'black';
      d.body.style.cssText =
        'background:black;margin:0;overflow:hidden;width:100vw;height:100vh;cursor:none;position:relative';
      projector = p;
      setOutput(p);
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
        if (projector === p) detached();
      });
      signal();
      tell('Move output to your projector and double-click for fullscreen.');
    } catch {
      p.close();
      detached();
      tell('This browser blocked the output window. Use fullscreen preview.');
    }
  };
  setInterval(() => {
    if (projector?.closed) detached();
  }, 500);

  window.addEventListener('pagehide', () => {
    if (projector && !projector.closed) projector.close();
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

  return { preview };
};
