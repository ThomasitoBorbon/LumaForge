'use strict';
LumaForge.remote = (() => {
  const { $, el, tell } = LumaForge.dom;
  const served = location.protocol === 'http:' || location.protocol === 'https:';
  async function post(op, session, data) {
    const response = await fetch('/control', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...session, op, ...data }), mode: 'same-origin',
      credentials: 'omit', keepalive: op === 'end', signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw Error('Remote session unavailable');
    return response.json();
  }

  function bind(project, renderer, live) {
    const dialog = $('remoteDialog'), status = $('remoteStatus'), setup = $('remoteSetup');
    const start = $('remoteStart');
    let session, timeout, pending = 0;
    function end() {
      pending++;
      clearTimeout(timeout);
      if (session) post('end', session).catch(() => {});
      session = null;
      $('remoteCode').textContent = '';
      start.textContent = 'Start pairing';
      start.disabled = !served;
      setup.textContent = 'Remote';
      setup.classList.remove('on');
      status.textContent = served ? 'One device per session. Leaving Perform disconnects it.' :
        'Open the editor from the LumaForge server to enable remote control.';
    }
    async function sync(active) {
      const { state } = project;
      try {
        const { paired, commands } = await post('sync', active, { state: {
          names: state.scenes.map((s) => s.name.slice(0, 80)), current: state.current,
          playing: renderer.playing, black: renderer.blackoutActive, level: +$('master').value,
          ready: renderer.performing && !document.querySelector('dialog[open]'),
        } });
        if (session !== active) return;
        if (paired && $('remoteCode').textContent) {
          $('remoteCode').textContent = '';
          status.textContent = 'Connected. Close this dialog to enable controls.';
          setup.textContent = 'Paired';
          tell('Remote connected');
        }
        for (const cmd of commands) live.dispatch(cmd.action, cmd.value * 127 / 100);
        timeout = setTimeout(() => sync(active), paired ? 220 : 600);
      } catch {
        if (session !== active) return;
        end();
        status.textContent = 'Connection lost or pairing expired. Start again.';
        tell(status.textContent);
      }
    }
    setup.onclick = () => dialog.showModal();
    $('remoteClose').onclick = () => dialog.close();
    $('remoteAddress').textContent = served ? 'On the other device open ' + location.origin + '/?remote' : '';
    start.onclick = async () => {
      if (session) return end();
      const generation = ++pending;
      start.disabled = true;
      try {
        const active = await post('create');
        if (generation !== pending) return post('end', active).catch(() => {});
        session = active;
        start.disabled = false;
        start.textContent = 'End session';
        setup.classList.add('on');
        setup.textContent = 'Pairing';
        $('remoteCode').textContent = session.code;
        status.textContent = 'Enter this single-use code within three minutes.';
        sync(session);
      } catch {
        end();
        status.textContent = 'Cannot reach the pairing service. Use the LumaForge server.';
      }
    };
    renderer.endRemote = end;
    window.addEventListener('pagehide', end);
    end();
  }

  function phone() {
    $('app').hidden = true;
    $('phone').hidden = false;
    document.title = 'LumaForge Remote';
    const form = $('pairForm'), selection = $('phoneScenes'), controls = $('phoneControls');
    const status = $('phoneStatus'), level = $('phoneLevel');
    let session, lastNames, adjusting = false;
    if (!served) {
      status.textContent = 'Open the address shown by the host in Perform → Remote.';
      form.hidden = true;
      return;
    }
    function setLevel() {
      $('phoneValue').textContent = level.value + '%';
      level.style.setProperty('--fill', level.value + '%');
    }
    function display(state) {
      controls.hidden = false;
      controls.disabled = !state.ready;
      status.textContent = state.ready ? 'Connected · ' + state.names[state.current] : 'Waiting for the host to close a dialog…';
      const names = JSON.stringify(state.names);
      if (lastNames !== names) {
        lastNames = names;
        selection.replaceChildren();
        state.names.forEach((name, i) => {
          const button = el('button', 'outline', i + 1 + '  ' + name);
          button.dataset.cmd = 'scene-' + i;
          selection.append(button);
        });
      }
      [...selection.children].forEach((b, i) => b.setAttribute('aria-pressed', state.current === i));
      $('phonePlay').textContent = state.playing ? 'Pause' : 'Play';
      $('phoneBlack').textContent = state.black ? 'Restore' : 'Blackout';
      $('phoneBlack').classList.toggle('warn', state.black);
      if (!adjusting) { level.value = state.level; setLevel(); }
    }
    async function poll() {
      try {
        const { state } = await post('status', session);
        if (state) display(state);
        setTimeout(poll, 800);
      } catch {
        controls.hidden = true;
        form.hidden = false;
        status.textContent = 'Disconnected. Ask the host to start a new session.';
      }
    }
    form.onsubmit = async (event) => {
      event.preventDefault();
      const code = $('pairCode').value;
      form.hidden = true;
      try {
        const { auth } = await post('pair', { code });
        session = { code, auth };
        form.reset();
        poll();
      } catch {
        status.textContent = 'Pairing failed. Check the code or request a new one.';
        form.hidden = false;
      }
    };
    async function send(action, value) {
      try { await post('send', session, { action, value }); }
      catch { status.textContent = 'Command unavailable. Check the host.'; }
    }
    controls.onclick = (e) => {
      const action = e.target.dataset.cmd;
      if (action) send(action);
    };
    level.oninput = () => { adjusting = true; setLevel(); };
    level.onchange = async () => {
      await send('master', +level.value);
      adjusting = false;
    };
  }
  return { bind, phone };
})();
