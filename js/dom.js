'use strict';
LumaForge.dom = (() => {
  const $ = (id) => document.getElementById(id),
    q = (s) => document.querySelector(s),
    all = (s) => [...document.querySelectorAll(s)];
  const paths = {
    down: 'M6 9l6 6 6-6',
    undo: 'M9 5 4 10l5 5M4 10h10a6 6 0 016 6v2',
    redo: 'M15 5l5 5-5 5M20 10H10a6 6 0 00-6 6v2',
    help: 'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 016 0c0 3-3 2.5-3 5M12 17h.01',
    black: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0M12 3v18M12 6a6 6 0 010 12M14.5 8v8',
    screen: 'M4 4h16a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1M12 17v4m-4 0h8',
    close: 'M6 6l12 12M6 18 18 6',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    upload: 'M12 16V3m-5 5 5-5 5 5M4 15v4a1 1 0 001 1h14a1 1 0 001-1v-4',
    file: 'M13 3H5v18h14V9l-6-6v6h6M9 15h6m-3-3v6',
    layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    surfaces: 'M3 5h18v14H3zM8 9h10M8 13h10M8 17h6',
    folder: 'M3 6a2 2 0 012-2h5l2 3h7a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 10h18',
    star: 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1z',
    media: 'M4 4h16v16H4zM9 14l2-2 4 4M14 8h.01',
    audio: 'M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4',
    map: 'M5 7 18 4 20 18 5 20ZM5 13l14-2M11 6l1 13',
    spark: 'M10 3l2.5 7L19 12.5 12.5 15 10 22l-2.5-7L1 12.5 7.5 10zM19 2v6m-3-3h6',
    power: 'M12 2v10M6.5 5a9 9 0 1011 0',
    grip: 'M9 5h.2M15 5h.2M9 12h.2M15 12h.2M9 19h.2M15 19h.2',
    inspector: 'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M16 6a2 2 0 11-4 0 2 2 0 014 0M11 12a2 2 0 11-4 0 2 2 0 014 0M18 18a2 2 0 11-4 0 2 2 0 014 0',
    pins: 'M5 5h14v14H5zM5 5l14 14m0-14L5 19',
    outline: 'M4 17l2-10 7-3 7 6-3 10-8 1z',
    mask: 'M4 4h16v16H4zM7 14l3-4 3 3 2-2 3 4',
    pointer: 'M4 3 20 13l-7 1-3 7z',
    pan: 'M7 12V5a1.5 1.5 0 013 0v6-8a1.5 1.5 0 013 0v8-6a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v7a7 7 0 01-12 5l-5-7q0-3 3-2l2 2z',
    grid: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
    magnet: 'M3 4h6v9a3 3 0 006 0V4h6v9a9 9 0 01-18 0ZM3 9h6m6 0h6',
    expand: 'M3 9V4h6m6 0h6v5M3 15v5h6m6 0h6v-5',
    fit: 'M3 7V3h4m10 0h4v4M3 17v4h4m10 0h4v-4M7 8h10v8H7Z',
    settings:
      'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M16 6a2 2 0 11-4 0 2 2 0 014 0M11 12a2 2 0 11-4 0 2 2 0 014 0M18 18a2 2 0 11-4 0 2 2 0 014 0',
    more: 'M5 12h.1M12 12h.1M19 12h.1',
    prev: 'M5 5v14M19 5 8 12l11 7z',
    next: 'M19 5v14M5 5l11 7-11 7z',
    timer: 'M21 13a9 9 0 11-18 0 9 9 0 0118 0M9 2h6M12 9v4l3 2M18 6l2-2',
    loop: 'M3 11V9a4 4 0 014-4h13l-3-3m3 3-3 3M21 13v2a4 4 0 01-4 4H4l3 3m-3-3 3-3',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    play: 'M6 4l13 8-13 8z',
    copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
    paste: 'M8 5H5v16h12v-3M9 3h10v14H9zM12 7h4m-4 3h4m-4 3h3',
    rotateLeft: 'M4 9V4m0 0h5M4 4l4 4a8 8 0 11-1 11',
    rotateRight: 'M20 9V4m0 0h-5m5 0-4 4a8 8 0 10 1 11',
    alignLeft: 'M5 3v18M9 6h10M5 12h13M5 18h8',
    alignCenterX: 'M12 3v18M6 6h12M9 12h6M6 18h12',
    alignRight: 'M19 3v18M5 6h14M9 12h10M11 18h8',
    alignTop: 'M3 5h18M6 5v13m6-13v9m6-9v15',
    alignCenterY: 'M3 12h18M6 8v8m6-11v10m6-7v8',
    alignBottom: 'M3 19h18M6 6v13m6-9v9m6-14v14',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    quad: 'M3 5h18v14H3z',
    leftWing: 'M3 7l18-4v18L3 17z',
    rightWing: 'M21 7 3 3v18l18-4z',
    reset: 'M4 5v6h6M4 11a8 8 0 118 9q-4 0-6-3',
    saved: 'M6 19H5a4 4 0 01-1-8 7 7 0 0114-2 5 5 0 011 10h-1M8 15l3 3 5-6',
    eye: 'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 11-6 0 3 3 0 016 0',
    hide: 'M3 3l18 18M6 7Q4 8 2 12q5 8 13 6M10 5q7-1 12 7l-2 3M9 10q-2 5 4 5',
    lock: 'M5 10h14v11H5zM8 10V7a4 4 0 018 0v3M12 14v3',
    unlock: 'M5 10h14v11H5zM8 10V7a4 4 0 018 0M12 14v3',
    check: 'M4 12l5 5L20 6',
    download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    edit: 'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',
    tl: 'M5 19V5h14',
    tr: 'M5 5h14v14',
    br: 'M5 19h14V5',
    bl: 'M5 5v14h14',
  };
  function icon(id) {
    return (
      '<svg viewBox="0 0 24 24" aria-hidden="true" class="' +
      (id === 'down' ? 'chev' : '') +
      '"><path d="' +
      paths[id] +
      '" ' +
      (['play', 'pause', 'next', 'prev'].includes(id)
        ? 'fill="currentColor" stroke-width="1"'
        : id === 'more'
          ? 'stroke-width="3.5"'
          : '') +
      ' /></svg>'
    );
  }
  all('[data-i]').forEach((b) => {
    let m = icon(b.dataset.i);
    if (b.tagName === 'I') b.outerHTML = m;
    else b.innerHTML = m;
  });
  const modKey = /Mac|iPad|iPhone/.test(navigator.platform) ? '⌘' : 'Ctrl ';
  $('undo').title = 'Undo (' + modKey + 'Z)';
  $('redo').title = 'Redo (Shift ' + modKey + 'Z)';
  all('button[title]').forEach((b) => b.setAttribute('aria-label', b.title));
  function el(tag, cls = '', txt = '') {
    let n = document.createElement(tag);
    n.className = cls;
    n.textContent = txt;
    return n;
  }
  function btn(cls, title, action, symbol) {
    let n = el('button', cls);
    n.title = title;
    n.setAttribute('aria-label', title);
    n.onclick = action;
    if (symbol) n.innerHTML = icon(symbol);
    return n;
  }
  function canvas(w, h) {
    let c = el('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  let toastTimer;
  function tell(s) {
    $('toast').textContent = s;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ($('toast').hidden = true), 3100);
  }

  function closeDrawer() {
    $('app').classList.remove('drawer-left', 'drawer-side');
  }
  $('shade').onclick = closeDrawer;
  all('.close').forEach((n) => (n.onclick = closeDrawer));

  return { $, q, all, el, btn, icon, canvas, modKey, tell, closeDrawer };
})();
