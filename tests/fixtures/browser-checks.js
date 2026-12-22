'use strict';
// Loaded immediately before main.js by the opt-in headless browser test.
(() => {
  const instances = {}, errors = [];
  window.addEventListener('error', (e) => errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));
  for (const [owner, key, name] of [
    [LumaForge.project, 'createProject', 'project'],
    [LumaForge, 'createEditor', 'editor'],
    [LumaForge, 'bindMapping', 'tools'],
    [LumaForge, 'createRenderer', 'renderer'],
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
    const { project, editor, tools, renderer } = instances;
    const run = async (name, fn) => { await fn(); results.push(name); };
    try {
      check(project && editor && tools, 'Application startup failed: ' + errors.join('; '));
      const baseline = schema.clone(project.state);
      const restore = () => { project.replace(schema.clone(baseline)); editor.refresh(); };
      const change = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('change', { bubbles: true })); };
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
      check(!errors.length, 'Browser errors: ' + errors.join('; '));
      document.body.insertAdjacentHTML('beforeend', '<pre id="browser-results"></pre>');
      $('browser-results').textContent = 'PASS ' + results.length + ' browser checks: ' + results.join('; ');
    } catch (e) {
      const pre = document.createElement('pre'); pre.id = 'browser-results';
      pre.textContent = 'FAIL after ' + results.join('; ') + ': ' + e.stack + '; errors: ' + errors.join('; '); document.body.append(pre);
    }
  }, 250));
})();
