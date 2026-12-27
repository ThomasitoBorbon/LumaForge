'use strict';
// Loaded immediately before main.js by the opt-in headless browser test.
(() => {
  const instances = {}, errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  for (const [owner, key, name] of [
    [LumaForge.project, 'createProject', 'project'],
    [LumaForge, 'createEditor', 'editor'],
    [LumaForge, 'createLibrary', 'library'],
    [LumaForge, 'bindMapping', 'tools'],
    [LumaForge, 'createRenderer', 'renderer'],
    [LumaForge, 'createShow', 'show'],
  ]) {
    const original = owner[key];
    owner[key] = (...args) => (instances[name] = original(...args));
  }
  window.addEventListener('load', () => setTimeout(async () => {
    const results = [];
    const check = (condition, message) => { if (!condition) throw Error(message); };
    const near = (a, b) => Math.abs(a - b) < 0.01;
    const { $, canvas } = LumaForge.dom;
    const { geometry, mapping, project: schema } = LumaForge;
    const { project, editor, tools, renderer, show } = instances;
    const run = async (name, fn) => { await fn(); results.push(name); };
    try {
      check(project && editor && tools, 'Application startup failed: ' + errors.join('; '));
      const baseline = schema.clone(project.state);
      const restore = () => { project.replace(schema.clone(baseline)); editor.refresh(); };
      const change = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
      await run('keyframe authoring, scrub, history and live controls', () => {
        $('timelineToggle').click();
        const head = $('playhead');
        head.value = 500;
        head.dispatchEvent(new Event('input'));
        $('keyValues').querySelector('input').value = 30;
        $('setKey').click();
        check(project.style().keys[0].opacity === 30, 'Keyframe not recorded');
        check(near(+$('art').querySelector('canvas:last-child').style.opacity, 0.3), 'Keyframe not applied');
        $('undo').click();
        check(!project.style().keys.length, 'Keyframe undo failed');
        $('redo').click();
        $('deleteKey').click();
        check(!project.style().keys.length, 'Key deletion failed');
        $('perform').click();
        check($('timeline').hidden && renderer.performing, 'Timeline remained in Perform');
        change('liveTransition', 'wipe');
        check(renderer.liveCue.transition === 'wipe', 'Live transition failed');
        $('panic').click();
        check(renderer.blackoutActive && !renderer.playing, 'Stop all failed');
        $('black').click();
        $('perform').click();
        $('play').click();
        restore();
      });
      await run('audio mixer routing, copy, bypass, undo and workspace switching', () => {
        $('mixerToggle').click();
        check(!$('audioMixer').hidden && $('mixerInput').contains($('audioInput')), 'Input strip missing');
        change('reactionPreset', 'full');
        check(project.style().extraReactions.length === 2, 'Preset not applied');
        $('addReaction').click();
        check($('addReaction').disabled && $('reactionList').children.length === 4, 'Reaction limit');
        $('copyReaction').click();
        change('audioTarget', 1);
        $('reactionList').querySelector('button').click();
        check(project.style().reaction.enabled === false && project.scene().looks[0].reaction.enabled !== false,
          'Reaction switches were linked across copies');
        $('mixList').children[1].querySelector('button.icon').click();
        check(project.style().reactionBypass, 'Surface bypass failed');
        $('undo').click();
        check(!project.style().reactionBypass, 'Bypass undo failed');
        change('mixerScene', 1);
        check($('reactionList').children.length === 1, 'Reactions leaked between scenes');
        $('timelineToggle').click();
        check($('audioMixer').hidden && $('audioPanel').contains($('audioInput')), 'Timeline conflict');
        $('mixerToggle').click();
        check($('timeline').hidden, 'Mixer conflict');
        $('perform').click();
        check($('audioMixer').hidden && !$('sceneList').hidden, 'Mixer remained in Perform');
        $('perform').click();
        if (!renderer.playing) $('play').click();
        restore();
      });
      await run('MIDI learning, CC master and single-trigger pads', async () => {
        const input = { close() {} };
        const original = Object.getOwnPropertyDescriptor(navigator, 'requestMIDIAccess');
        Object.defineProperty(navigator, 'requestMIDIAccess', {
          configurable: true, value: async () => ({ inputs: new Map([['test', input]]) }),
        });
        const send = (...data) => input.onmidimessage({ data });
        try {
          $('perform').click();
          $('midiSetup').click();
          await $('midiConnect').onclick();
          $('midiAction').value = 'master';
          $('midiLearn').click();
          send(176, 2, 64);
          $('midiAction').value = 'next';
          $('midiLearn').click();
          send(144, 60, 127);
          send(128, 60, 0);
          $('midiClose').click();
          send(176, 2, 0);
          check(+$('master').value === 0, 'MIDI master ignored zero');
          send(176, 2, 127);
          send(144, 60, 127);
          send(144, 60, 127);
          check(project.state.current === 1, 'Held note launched twice');
          $('midiSetup').click();
          await $('midiConnect').onclick();
          $('midiClose').click();
          $('perform').click();
          restore();
        } finally {
          if (original) Object.defineProperty(navigator, 'requestMIDIAccess', original);
          else delete navigator.requestMIDIAccess;
        }
      });
      await run('workspace panel order, collapse and resizing', () => {
        for (const [side, ids] of [
          ['left', ['effectsPanel', 'library', 'audioPanel']],
          ['side', ['mapPanel', 'layers', 'inspectorPanel']],
        ]) {
          const stack = $(side);
          const bodies = [...stack.querySelectorAll('.panelBody')];
          check(bodies.map((body) => body.id).join() === ids.join(), 'Incorrect panel order on ' + side);
          const [top, middle, bottom] = bodies;
          const divider = top.nextElementSibling;
          const toggle = stack.querySelector('h2 button[aria-controls="' + middle.id + '"]');
          toggle.click();
          check(middle.hidden && middle.nextElementSibling.hidden, 'Collapsed panel kept its divider');
          const resize = (key) => divider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
          const before = bottom.clientHeight;
          resize('ArrowDown');
          check(bottom.clientHeight < before, 'Resize skipped the wrong neighbor');
          resize('ArrowUp');
          toggle.click();
          check(!middle.hidden && !middle.nextElementSibling.hidden, 'Panel did not reopen');
        }
      });
      await run('numeric transforms, lock, undo and redo', () => {
        const before = JSON.stringify(project.surface().p);
        change('transformWidth', 455);
        check(near(geometry.selectionBox([project.surface().p]).width, 455), 'Width control is not connected');
        check(near(geometry.selectionBox([project.surface().p]).height, 389), 'Linked height did not follow');
        $('undo').click(); check(JSON.stringify(project.surface().p) === before, 'Resize undo failed');
        $('redo').click();
        $('linkDimensions').checked = false; change('transformHeight', 300);
        check(near(geometry.selectionBox([project.surface().p]).width, 455), 'Unlinked width changed');
        change('transformRotation', 25);
        check(near(geometry.selectionBox([project.surface().p]).angle, 25), 'Absolute rotation failed');
        change('transformScale', 50);
        check(near(geometry.selectionBox([project.surface().p]).width, 227.5), 'Scale control failed');
        const small = JSON.stringify(project.surface().p);
        project.surface().locked = true; editor.refresh();
        check($('transformWidth').disabled, 'Locked transform is enabled');
        editor.resizeSelection('width', 100);
        check(JSON.stringify(project.surface().p) === small, 'Locked transform mutated geometry');
        project.surface().locked = false;
        editor.resizeSelection('width', 10000);
        check(JSON.stringify(project.surface().p) === small, 'Out-of-bounds transform was accepted');
        restore();
      });
      await run('multiple masks, redraw, cancel and legacy migration', () => {
        $('mapPanel').hidden = false; tools.sync(); $('maskTool').click();
        const draw = (id, points) => {
          $(id).click();
          for (const p of points) tools.down({ target: { dataset: {} } }, mapping.frame(project.surface().p).project(p), (n) => n);
          $('finishDraw').click();
        };
        const a = [[0.1, 0.1], [0.3, 0.1], [0.3, 0.8], [0.1, 0.8]];
        draw('drawMask', a); draw('addMask', a.map(([x, y]) => [x + 0.5, y]));
        check(project.surface().masks.length === 2, 'Adding another mask replaced the first');
        change('maskSelect', 0); draw('drawMask', a);
        check(project.surface().masks.length === 2, 'Redraw appended a mask');
        $('invertMask').checked = true; $('invertMask').dispatchEvent(new Event('change'));
        check(project.surface().masks[0].invert, 'Invert did not edit the active mask');
        const initial = JSON.stringify(project.surface().masks);
        const pin = { target: { dataset: { grip: 'v0' } }, pointerId: 7 };
        // Call pointer capture only for real browser pointers; this synthetic edit uses a no-op.
        const capture = $('workspace').setPointerCapture;
        $('workspace').setPointerCapture = () => {};
        tools.down(pin, [0, 0], (n) => n);
        tools.move(pin, mapping.frame(project.surface().p).project([0.15, 0.15]), (n) => n);
        tools.up({ pointerId: 7, type: 'pointercancel' });
        $('workspace').setPointerCapture = capture;
        check(JSON.stringify(project.surface().masks) === initial, 'Cancelled mask edit did not restore all masks');
        $('clearMask').click(); check(project.surface().masks.length === 1, 'Remove deleted all masks');
        $('undo').click(); check(project.surface().masks.length === 2, 'Mask removal undo failed');
        restore();
        project.surface().mask = { points: a, invert: false, feather: 5 }; editor.commit();
        $('maskTool').click(); draw('addMask', a);
        check(!project.surface().mask && project.surface().masks.length === 2, 'Legacy mask was not retained');
        restore(); tools.exit();
      });
      await run('mask rendering composes independent cutouts and inverted regions', () => {
        const image = canvas(100, 100), ctx = image.getContext('2d');
        const src = canvas(100, 100); src.getContext('2d').fillRect(0, 0, 100, 100);
        const mask = (x, right, invert = false, feather = 0) => ({ points: [[x, 0], [right, 0], [right, 1], [x, 1]], invert, feather });
        const s = { masks: [mask(0.1, 0.3), mask(0.7, 0.9)] };
        const alpha = (x, y = 50) => ctx.getImageData(x, y, 1, 1).data[3];
        LumaForge.warp.draw(ctx, s, src);
        check(alpha(20) === 0 && alpha(80) === 0 && alpha(50) === 255, 'Cutouts were not combined');
        s.masks = [mask(0.1, 0.9, true), mask(0.4, 0.6)]; ctx.clearRect(0, 0, 100, 100);
        LumaForge.warp.draw(ctx, s, src);
        check(alpha(0) === 0 && alpha(20) === 255 && alpha(50) === 0, 'Inverted masks did not intersect');
        s.masks = [mask(0.1, 0.3, false, 80), mask(0.7, 0.9)]; ctx.clearRect(0, 0, 100, 100);
        LumaForge.warp.draw(ctx, s, src);
        check(alpha(10) > 0 && alpha(10) < 255 && alpha(80) === 0, 'Feather affected the wrong mask');
      });
      await run('SVG geometry import preserves viewBox and group transforms', () => {
        const parsed = LumaForge.svgImport.parse('<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 200 100"><g transform="translate(10 0)"><rect id="panel" x="20" y="30" width="40" height="30"/></g><circle cx="120" cy="60" r="10"/><path d="M20 30L40 30L30 40Z"/><path d="M0 0L10 10"/><path d="M0 0L10 0L10 10Z M2 2L3 2L3 3Z"/><script>window.svgExecuted=true</script></svg>');
        check(parsed.shapes.length === 3 && parsed.skipped === 3, 'SVG supported/unsupported shape classification failed');
        check(near(parsed.shapes[0].p[0][0], 192) && near(parsed.shapes[0].p[0][1], 156), 'SVG transform or viewBox placement failed');
        check(!window.svgExecuted, 'SVG script executed');
        check(parsed.shapes.every(mapping.validate), 'Imported outlines are invalid');
        for (const text of ['not svg', '<svg/>', '<svg viewBox="0 0 0 0"/>']) {
          let rejected = false; try { LumaForge.svgImport.parse(text); } catch { rejected = true; }
          check(rejected, 'Invalid SVG was accepted');
        }
      });
      await run('SVG picker adds all scene looks in one undoable operation', async () => {
        const original = project.state.surfaces.length;
        const transfer = new DataTransfer();
        transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect id="one" x="10" y="10" width="20" height="20"/><rect id="two" x="50" y="50" width="20" height="20"/></svg>'], 'panels.svg', { type: 'image/svg+xml' }));
        $('svgFile').files = transfer.files; await $('svgFile').onchange();
        check($('svgDialog').open && !$('svgAdd').disabled, 'SVG picker did not open');
        $('svgForm').dispatchEvent(new Event('submit', { cancelable: true }));
        check(project.state.surfaces.length === original + 2, 'SVG batch not added');
        check(project.state.scenes.every((s) => s.looks.length === original + 2), 'SVG looks missing from scenes');
        check(project.selection().length === 2, 'Imported surfaces not selected');
        schema.validate(schema.clone(project.state));
        $('undo').click(); check(project.state.surfaces.length === original, 'SVG import was not a single undo operation');
        $('redo').click(); check(project.state.surfaces.length === original + 2, 'SVG redo failed');
        restore();
      });
      await run('snapping alignment, accessibility and guide cleanup', () => {
        $('snap').click(); check($('snap').getAttribute('aria-pressed') === 'true', 'Snap state not exposed');
        const area = $('workspace'), capture = area.setPointerCapture; area.setPointerCapture = () => {};
        const p = project.surface().p[0], r = $('fitbox').getBoundingClientRect();
        const pointer = (type, at, pin) => ({ type, pointerId: 9, button: 0, preventDefault() {}, target: pin || area,
          clientX: r.left + at[0] * r.width / 1920, clientY: r.top + at[1] * r.height / 1080 });
        area.onpointerdown(pointer('pointerdown', p, $('knobs').children[0]));
        area.onpointermove(pointer('pointermove', [960 + 2, 2]));
        check(near(project.surface().p[0][0], 960) && near(project.surface().p[0][1], 0), 'Corner did not align to output guides');
        check($('snapGuides').children.length === 2, 'Snap guides are missing');
        area.onpointercancel(pointer('pointercancel', p));
        check(!$('snapGuides').children.length, 'Snap guides persisted after cancel');
        area.setPointerCapture = capture; $('snap').click(); restore();
      });
      await run('scene timing, manual override, loop, pause and undo', () => {
        const jump = (i) => $('sceneList').children[i].click();
        const levels = LumaForge.beat.empty();
        const tick = (dt) => renderer.onTick(dt, levels, renderer.playing, 'off');
        const { state } = project;
        $('cueSettings').click();
        change('cueTransition', 'wipe');
        change('cueDuration', 11);
        check(!$('cueForm').checkValidity(), 'Invalid transition duration accepted');
        change('cueDuration', 0.5);
        change('cueSeconds', 2);
        $('applyAllCues').click();
        $('cueForm').requestSubmit();
        check(state.scenes.every((sc) => sc.cue.transition === 'wipe' && sc.cue.seconds === 2),
          'Timing was not applied to every scene');
        $('undo').click();
        check(project.scene().cue.seconds === 10, 'Bulk timing was not one undo step');
        $('redo').click();
        $('runShow').click();
        tick(2.25);
        check(state.current === 1 && near(show.remaining, 1.75), 'Timer did not advance');
        renderer.paint();
        check($('art').children.length === 2, 'Transition did not show both scenes');
        $('loopShow').click();
        check($('art').children.length === 2, 'Loop control cut an active transition');
        jump(3);
        check(show.running && show.remaining === 2, 'Manual recall did not restart the timer');
        $('runShow').click();
        tick(5);
        check(!show.running && state.current === 3, 'Show pause did not hold the current scene');
        $('runShow').click();
        $('play').click();
        tick(5);
        check(state.current === 3 && show.remaining === 2, 'Space transport did not pause the show');
        $('play').click();
        tick(2);
        check(state.current === 0 && show.running, 'Show did not loop');
        $('opacity').dispatchEvent(new Event('input', { bubbles: true }));
        tick(3);
        check(!show.running && state.current === 0, 'Show advanced during an edit');
        $('restartShow').click();
        $('undo').click();
        check(!show.running && !state.loopShow && $('art').children.length === 1, 'Undo left the show running');
        restore();
      });
      await run('beat timing, scene reordering and copied surface looks', () => {
        const { state } = project;
        const original = project.scene();
        $('cueSettings').click();
        change('cueMode', 'beats');
        change('cueBeats', 8);
        $('cueForm').requestSubmit();
        check(original.cue.beats === 8 && state.scenes[1].cue.beats === 0, 'Other scenes changed');
        editor.copySelection();
        editor.moveScene(0, 2);
        check(project.scene() === original && state.current === 2, 'Reorder changed the active scene');
        editor.pasteSelection();
        check(state.scenes.every((sc) => sc.looks[state.selected].src === sc.looks[0].src),
          'Pasted source did not follow the reordered scene');
        $('undo').click();
        $('undo').click();
        check(state.current === 0 && project.scene().cue.beats === 8, 'Undo lost the beat cue');
        $('redo').click();
        check(state.current === 2 && project.scene().cue.beats === 8, 'Redo lost the beat cue');
        $('runShow').click();
        const levels = LumaForge.beat.empty();
        renderer.onTick(15, levels, true, 'off');
        check(show.remaining === 8 && $('showStatus').textContent === 'No audio', 'Silent cue did not wait');
        levels.beatCount = 8;
        renderer.onTick(4, levels, true, 'demo');
        check(state.current === 3 && show.running, 'Beat count did not advance the show');
        restore();
        check(!show.running, 'Reopening a layout started automation');
      });
      await run('effects panel ordering, history, presets and per-scene isolation', () => {
        const { style, scene } = project;
        const add = (name) => {
          if ($('fxPalette').hidden) $('fxAdd').click();
          $('fxPalette').querySelector('[data-effect="' + name + '"]').click();
        };
        const before = JSON.stringify(project.surface().p);
        add('mirror');
        change('fx-0-axis', 2);
        add('wave');
        const slider = $('fx-1-amplitude');
        slider.value = '82';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        slider.dispatchEvent(new Event('change'));
        check(style().effects[1].amplitude === 82, 'Effect knob did not update');
        $('fxStack').children[1].querySelector('.fxGrip').dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
        );
        check(style().effects[0].type === 'wave', 'Reorder failed');
        $('undo').click();
        check(style().effects[0].axis === 2, 'Undo lost the mirror axis');
        $('redo').click();
        check(style().effects[0].amplitude === 82, 'Redo lost the wave amplitude');
        $('fxStack').querySelector('button[aria-pressed]').click();
        check(!style().effects[0].enabled && style().effects[1].enabled, 'Individual toggle failed');
        $('fxBypass').click();
        check(style().bypass && !LumaForge.effects.count(style()), 'Bypass failed');
        $('fxBypass').click();
        $('fxPresets').click();
        $('fxName').value = 'Browser test';
        $('fxSave').requestSubmit();
        $('fxCopy').click();
        check(scene().looks.every((l) => l.effects.length === 2), 'Scene copy missed a surface');
        check(scene().looks[1].effects[0] !== style().effects[0], 'Shared mutable effects');
        $('undo').click();
        check(scene().looks[1].effects.length === 0, 'Scene copy was not a single undo step');
        editor.switchTo(1);
        check(!style().effects.length, 'Effects leaked across scenes');
        $('fxPresets').click();
        $('fxChoices').lastElementChild.querySelector('.fxChoice').click();
        check(style().effects[0].amplitude === 82, 'Preset lost settings');
        $('fxStack').querySelector('.danger').click();
        check(style().effects.length === 1, 'Effect removal failed');
        check(JSON.stringify(project.surface().p) === before, 'Effects changed the mapping');
        restore();
      });
      await run('custom shader validation, preview, apply and undo', () => {
        $('shaderNew').click();
        const red = $('shaderFields').querySelector('input');
        red.value = 'sin(';
        red.dispatchEvent(new Event('input'));
        check($('shaderApply').disabled && !project.style().effects.length, 'Invalid shader applied');
        change('shaderExamples', 'Negative');
        $('shaderApply').click();
        check(project.style().effects[0].rgb[0] === '1-r', 'Shader formula lost');
        const fx = LumaForge.effects.create(), input = canvas(12, 12), ctx = input.getContext('2d');
        ctx.fillStyle = 'red';
        ctx.fillRect(0, 0, 12, 12);
        fx.begin(1);
        const result = fx.render(project.style(), { node: input, width: 12, height: 12 }, 0);
        ctx.drawImage(result, 0, 0);
        const pixel = ctx.getImageData(4, 4, 1, 1).data;
        check(pixel[0] < 5 && pixel[1] > 250 && pixel[2] > 250, 'Shader pixel mismatch');
        $('undo').click();
        check(!project.style().effects.length, 'Shader undo failed');
        restore();
      });
      await run('effect pixels, feedback isolation and fixed mask edges', () => {
        const fx = LumaForge.effects.create();
        const node = canvas(96, 48), ctx = node.getContext('2d');
        const src = { node, width: 96, height: 48 };
        const screen = canvas(96, 48).getContext('2d');
        const l = schema.look('test');
        function draw(time, surface = {}) {
          screen.clearRect(0, 0, 96, 48);
          fx.begin(l.effects.length);
          LumaForge.warp.draw(screen, surface, fx.render(l, src, time));
          fx.end();
        }
        const pixel = (x) => screen.getImageData(x, 24, 1, 1).data;
        ctx.fillStyle = 'red'; ctx.fillRect(0, 0, 48, 48);
        ctx.fillStyle = 'blue'; ctx.fillRect(48, 0, 48, 48);
        l.effects = [schema.newEffect('mirror')];
        draw(0, { masks: [{ points: [[0,0],[0.2,0],[0.2,1],[0,1]], invert:false, feather:0 }] });
        check(pixel(5)[3] === 0 && pixel(81)[0] > 245, 'Mirror or mask failed');
        l.effects = [schema.newEffect('trails')];
        draw(0);
        ctx.fillStyle = 'black'; ctx.fillRect(0, 0, 96, 48);
        draw(0.1);
        check(pixel(24)[0] > 0 && pixel(24)[0] < 255, 'Previous frame did not fade');
        l.effects = [schema.newEffect('trails')];
        draw(0.2);
        check(pixel(24)[0] === 0, 'New trail reused unrelated history');
      });
      await run('media search, favorites, usage and missing-file repair', () => {
        const missing = 'local:Lost <clip>.webm';
        project.style().src = project.state.scenes[2].looks[1].src = missing;
        editor.commit();
        check($('mediaCount').textContent === '1 missing', 'Missing count includes duplicates');
        $('manageMedia').click();
        const results = $('mediaResults');
        check(results.querySelector('summary').textContent === '2 uses', 'Missing use count');
        check(!results.querySelector('clip'), 'Filename became markup');
        change('mediaFilter', 'builtin');
        check(!results.querySelector('.mediaRemove'), 'Built-in visuals allow removal');
        const star = results.querySelector('.mediaStar');
        const key = star.dataset.key;
        star.click();
        change('mediaFilter', 'favorite');
        check(results.childElementCount === 1, 'Favorite filter failed');
        results.querySelector('.mediaStar').click();
        change('mediaFilter', 'missing');
        $('mediaSearch').value = 'tunnel';
        $('mediaSearch').dispatchEvent(new Event('input'));
        check(results.querySelector('.missing'), 'Scene search missed a reference');
        const select = results.querySelector('.repair select');
        select.value = key;
        select.dispatchEvent(new Event('change'));
        results.querySelector('.repair button').click();
        $('mediaClose').click();
        check(project.style().src === key && project.state.scenes[2].looks[1].src === key,
          'Relink missed a reference');
        $('undo').click();
        check(project.style().src === missing, 'Cannot undo relink');
        $('redo').click();
        check(project.style().src === key, 'Cannot redo relink');
        restore();
      });
      await run('batch recovery skips duplicates and leaves the current surface unchanged', async () => {
        const selected = project.style().src;
        project.state.scenes[1].looks[2].src = 'local:Badge.svg';
        project.state.scenes[3].looks[1].src = 'local:Mark.svg';
        editor.commit();
        $('manageMedia').click();
        const files = new DataTransfer();
        const svg = (name, w) => new File([
          '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="20"><rect width="8" height="8"/></svg>',
        ], name, { type: 'image/svg+xml' });
        files.items.add(svg('Badge.svg', 50));
        files.items.add(svg('Mark.svg', 40));
        files.items.add(svg('Badge.svg', 30));
        files.items.add(new File(['invalid'], 'bad.txt', { type: 'text/plain' }));
        $('libraryFiles').files = files.files;
        await $('libraryFiles').onchange({ target: $('libraryFiles') });
        check(project.style().src === selected, 'Library import reassigned active surface');
        check(instances.library.sourceOf('local:Badge.svg')?.width === 50, 'Duplicate overwrote the original');
        check(instances.library.sourceOf('local:Mark.svg')?.width === 40, 'Second missing file not recovered');
        check(!$('mediaResults').querySelector('.missing'), 'Missing references after matching imports');
        check($('mediaNote').textContent.includes('1 could not open'), 'Invalid file was not reported');
        $('mediaClose').click();
        restore();
      });
      await run('remove imports, reconnect missing uses and replace across scenes', async () => {
        const { library } = instances;
        const file = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"/>'],
          'Remove me.svg', { type: 'image/svg+xml' });
        const key = 'local:' + file.name;
        await library.loadAsset(file, key);
        project.style().src = project.state.scenes[1].looks[1].src = key;
        editor.commit();
        $('manageMedia').click();
        const results = $('mediaResults');
        $('mediaSearch').value = file.name;
        $('mediaSearch').dispatchEvent(new Event('input'));
        const ask = () => results.querySelector('.mediaRemove').click();
        const remove = () => $('removeMediaConfirm').onclick();
        results.querySelector('.mediaStar').click();
        ask();
        check($('removeMediaInfo').textContent.includes('2 uses'), 'Missing removal impact');
        $('removeMediaCancel').click();
        check(library.sourceOf(key) && library.favorites.has(key), 'Cancel removed the file');
        ask();
        await remove();
        check(!library.sourceOf(key) && !library.favorites.has(key), 'Removed source still in library');
        check(results.querySelector('.missing') && project.style().src === key, 'Assignment lost');
        await library.recover();
        check(!library.sourceOf(key), 'Removed file came back from storage');
        await library.loadAsset(file, key);
        editor.refresh();
        check(!results.querySelector('.missing'), 'Reimport did not restore assignments');
        ask();
        change('removeMediaReplacement', 'Test Grid');
        await remove();
        check(project.style().src === 'Test Grid' && project.state.scenes[1].looks[1].src === 'Test Grid',
          'Replacement missed an assignment');
        $('mediaClose').click();
        $('undo').click();
        check(project.style().src === key && !library.sourceOf(key), 'Undo should only restore assignments');
        $('redo').click();
        check(project.style().src === 'Test Grid', 'Redo replacement failed');
        restore();
      });
      check(!errors.length, 'Browser errors: ' + errors.join('; '));
      document.body.insertAdjacentHTML('beforeend', '<pre id="browser-results"></pre>');
      $('browser-results').textContent = 'PASS ' + results.length + ' browser checks: ' + results.join('; ');
    } catch (e) {
      const pre = document.createElement('pre'); pre.id = 'browser-results';
      pre.textContent = 'FAIL after ' + results.join('; ') + ': ' + e.stack + '; errors: ' + errors.join('; '); document.body.append(pre);
    }
  }, 250));
})();
