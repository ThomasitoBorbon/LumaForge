'use strict';
LumaForge.bindFiles = function bindFiles(project, library, editor, renderer) {
  const { $, el, btn, tell, modKey, closeDrawer } = LumaForge.dom;
  const { shape, example, clone, look } = LumaForge.project;
  const { rect, clamp } = LumaForge.geometry;
  const { state, scene, style, needed } = project;
  const { newScene, assign, commit, refresh, reveal } = editor;
  const { loadAsset, sourceOf } = library;
  const area = $('workspace');
  function promptBox(title, body, ok, action, initial) {
    $('question').textContent = title;
    $('message').replaceChildren();
    if (body) $('message').append(el('p', '', body));
    $('answer').hidden = initial === undefined;
    $('answer').value = initial || '';
    $('ok').textContent = ok;
    $('cancel').hidden = !action;
    $('cancel').onclick = () => $('modal').close();
    $('form').onsubmit = (e) => {
      e.preventDefault();
      $('modal').close();
      action?.($('answer').value.trim());
    };
    $('modal').showModal();
    if (initial !== undefined) $('answer').select();
  }
  function help() {
    promptBox(
      'LumaForge 1.0 RC1',
      'Drag corners to align a surface. Shift-click to select several. Drag scene thumbnails to set the order. Choose Timing to set a transition and duration, then Run show.',
      'Got it',
    );
    for (const [a, b] of [
      ['Switch scenes', '1 – 9'],
      ['Pause or resume media and show clock', 'Space'],
      ['Edit or pan', 'V / H'],
      ['Copy or paste surfaces', modKey + 'C / ' + modKey + 'V'],
      ['Delete selected surface', 'Delete'],
      ['Mapping tools', 'M'],
      ['Scale from center', 'Shift + drag a corner'],
      ['Select multiple surfaces', 'Shift + click'],
      ['Finish or cancel drawing', 'Enter / Esc'],
      ['Nudge by 1 or 10 px', 'Arrows / Shift'],
      ['Grid and snapping', 'G / S'],
      ['Blackout output', 'B'],
      ['Preview or exit', 'F / Esc'],
      ['Undo / redo', modKey + 'Z / Shift ' + modKey + 'Z'],
      ['Save / open layout', modKey + 'S / ' + modKey + 'O'],
    ]) {
      let r = el('div', 'shortcut', a);
      r.append(el('kbd', '', b));
      $('message').append(r);
    }
    $('message').append(
      el(
        'p',
        '',
        'Open output, move the new window to the projector and double-click for fullscreen. Select a surface and choose Fit to output for a single flat screen. Video plays muted. Imported files stay in this browser.',
      ),
    );
  }
  $('help').onclick = help;
  function menu(anchor, list) {
    let box = $('menu');
    if (!box.hidden && box.anchor === anchor) {
      box.hidden = true;
      return;
    }
    box.anchor = anchor;
    box.replaceChildren();
    for (const x of list) {
      if (!x) {
        box.append(el('hr'));
        continue;
      }
      let [symbol, name, run] = x,
        b = btn(
          '',
          name,
          () => {
            box.hidden = true;
            run();
          },
          symbol,
        );
      b.append(name);
      box.append(b);
    }
    let r = anchor.getBoundingClientRect();
    box.hidden = false;
    box.style.left = clamp(r.left, 6, innerWidth - box.offsetWidth - 6) + 'px';
    box.style.top =
      (innerHeight - r.bottom > box.offsetHeight + 10
        ? r.bottom + 4
        : Math.max(4, r.top - box.offsetHeight - 6)) + 'px';
  }
  document.addEventListener('pointerdown', (e) => {
    let b = $('menu');
    if (!b.contains(e.target) && !b.anchor?.contains(e.target)) b.hidden = true;
  });
  function sceneMenu() {
    editor.pauseShow();
    let opts = [
      [
        'edit',
        'Rename scene',
        () =>
          promptBox(
            'Rename scene',
            '',
            'Rename',
            (v) => {
              if (v) {
                scene().name = v;
                commit();
              }
            },
            scene().name,
          ),
      ],
      ['timer', 'Timing and transition', () => $('cueSettings').click()],
      ['copy', 'Duplicate scene', newScene],
      [
        'layers',
        'Span source across stage',
        () => {
          let src = style().src;
          scene().looks.forEach((l) => {
            l.src = src;
            l.fit = 'span';
          });
          commit();
          tell('Source applied across this scene.');
        },
      ],
    ];
    if (state.current > 0)
      opts.push(['prev', 'Move scene earlier', () => editor.moveScene(state.current, state.current - 1)]);
    if (state.current < state.scenes.length - 1)
      opts.push(['next', 'Move scene later', () => editor.moveScene(state.current, state.current + 1)]);
    if (state.scenes.length > 1)
      opts.push(null, [
        'trash',
        'Delete scene',
        () => {
          state.scenes.splice(state.current, 1);
          state.current = Math.min(state.current, state.scenes.length - 1);
          commit();
          reveal();
        },
      ]);
    menu($('sceneMenu'), opts);
  }
  $('sceneMenu').onclick = sceneMenu;
  const maxBytes = 16 * 1024 * 1024;
  function downloadJSON(raw, name) {
    const a = el('a');
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function download() {
    const raw = JSON.stringify(state, null, 2);
    const name = state.title.replace(/[^\w-]/g, '_').slice(0, 120) + '.lumaforge.json';
    downloadJSON(new Blob([raw]).size > maxBytes ? JSON.stringify(state) : raw, name);
    tell('Layout export requested. Keep imported media files separately.');
  }
  function recovery() {
    editor.pauseShow();
    const previous = project.previousSave();
    const issue = project.saveProblem;
    if (issue === 'damaged') {
      promptBox(
        'Local save could not be opened',
        (previous ? 'The previous save was available at startup. ' : 'The demo opened at startup. ') +
        'Autosave is paused. Download the unreadable copy before replacing it with your current layout.',
        'Replace and resume',
        () => {
          const saved = project.resumeSaving();
          refresh();
          tell(saved ? 'Autosave resumed.' : 'Could not resume. Export your layout before closing.');
        },
      );
      const raw = project.damagedSave;
      const copy = btn('outline', 'Download unreadable copy', () =>
        downloadJSON(raw, 'LumaForge-unreadable.json'));
      copy.type = 'button';
      copy.textContent = 'Download unreadable copy';
      $('message').append(copy);
    } else if (issue) {
      const reason = issue === 'conflict' ?
        'Another window changed this project. Export your edits, then reload to see the latest save.' :
        'Storage is unavailable or full. Export your edits before closing this window.';
      promptBox('Autosave paused', reason, 'Export current layout', download);
    } else if (previous) {
      promptBox('Restore previous save?', 'Open “' + previous.title +
        '” from before the last saved edit. You can undo this change.', 'Restore', () => replace(previous));
    } else {
      promptBox('Layout recovery', 'No earlier local save is available. Export your layout to keep a separate backup.', 'Export layout', download);
    }
  }
  $('saveStatus').onclick = recovery;
  function replace(next) {
    project.replace(next);
    renderer.seek(0);
    renderer.resetVideo();
    commit();
    $('zoom').click();
    reveal();
    if ([...needed()].some((k) => !sourceOf(k)))
      tell('Open Media → Manage to relink missing files.');
  }
  $('project').onclick = () =>
    menu($('project'), [
      [
        'edit',
        'Rename project',
        () =>
          promptBox(
            'Rename project',
            '',
            'Rename',
            (v) => {
              if (v) {
                state.title = v;
                commit();
              }
            },
            state.title,
          ),
      ],
      [
        'plus',
        'New blank project',
        () =>
          promptBox(
            'Start a new project?',
            'This replaces the current layout. You can undo the change.',
            'Create',
            () => {
              const s = shape('Surface 1', clone(rect));
              replace({
                version: 1,
                title: 'Untitled project',
                surfaces: [s],
                scenes: [{ name: 'Scene 1', looks: [look('Test Grid')] }],
                selected: 0,
                current: 0,
              });
            },
          ),
      ],
      [
        'reset',
        'Restore demo stage',
        () =>
          promptBox(
            'Restore demo stage?',
            'Replace the current layout with the original three panels and four scenes.',
            'Restore',
            () => replace(example()),
          ),
      ],
      null,
      ['download', 'Save layout and scenes', download],
      ['upload', 'Open layout file', () => $('mapFile').click()],
      ['reset', 'Layout recovery', recovery],
      null,
      ['help', 'Help and shortcuts', help],
    ]);
  $('mapFile').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > maxBytes) return tell('Choose a layout up to 16 MiB.');
      replace(JSON.parse(await file.text()));
    } catch {
      tell('Choose a valid LumaForge layout file.');
    }
  };

  async function addFiles(files) {
    if (!files.length) return;
    editor.pauseShow();
    const target = style();
    let first;
    for (let f of files) {
      const key = 'local:' + f.name;
      try {
        let relink = needed().has(key);
        await loadAsset(f, key);
        if (!first && !relink) first = key;
      } catch {
        tell('Could not open ' + f.name + '. Try a browser-compatible image or video.');
      }
    }
    if (first && target === style()) assign(first);
    else refresh();
    closeDrawer();
  }
  $('import').onclick = $('importBox').onclick = () => {
    editor.pauseShow();
    $('mediaFile').click();
  };
  $('mediaFile').onchange = (e) => {
    addFiles([...e.target.files]);
    e.target.value = '';
  };
  document.ondragover = (e) => {
    e.preventDefault();
    area.classList.add('drop');
  };
  document.ondragleave = (e) => {
    if (!e.relatedTarget) area.classList.remove('drop');
  };
  document.ondrop = (e) => {
    e.preventDefault();
    area.classList.remove('drop');
    if (renderer.performing) return;
    addFiles([...e.dataTransfer.files]);
  };

  return { help, download, recovery };
};
