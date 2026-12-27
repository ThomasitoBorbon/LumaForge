# Contributing to LumaForge

Open `LumaForge.html` in a desktop browser to try a change. Keep the editor usable offline. See the [user guide](docs/USER_GUIDE.md) for the mapping and audio controls.

## Source layout

- `LumaForge.html` defines the editor markup and lists its local dependencies.
- `css/` contains shared styles, the editor layout, and responsive rules.
- `js/main.js` creates the project, media library, renderer and interface, then restores local media.
- `js/panels.js` handles the side panels, resizable dividers, workspace controls and local preferences.
- `js/geometry.js` implements perspective transforms and surface bounds. `js/project.js` owns layout validation, storage and undo history.
- `js/visuals.js` generates the built-in sources. `js/media.js` loads and caches imported files. `js/media-panel.js` handles the library, relinking and video controls.
- `js/audio.js` manages Web Audio inputs. `js/beat.js` analyzes levels and timing. `js/audio-panel.js` connects input controls and meters. `js/audio-mixer.js` manages the waveform, presets and surface reactions. The module `js/reactive.js` draws the spectrum-based visuals.
- `js/mapping.js` handles coordinates and validation. `js/map-tools.js` handles drawing and point edits. `js/warp.js` renders mesh cells, outlines and masks.
- `js/snapping.js` finds alignment guides. `js/svg-import.js` converts SVG geometry into outlines, and `js/svg-surfaces.js` manages the preview and adds selected shapes to the project.
- `js/show.js` advances timed and beat-driven scenes. `js/show-controls.js` manages the show transport and timing dialog. `js/scenes.js` handles scene selection, thumbnails and reordering.
- `js/effects.js` prepares the passes and owns transient frame history. `js/effects-gl.js` and `js/effects-canvas.js` process the source before mapping. `js/effects-panel.js` binds the controls and local presets to the effect definitions in `js/project.js`.
- `js/performance.js` handles live controls and MIDI. `js/timeline.js` edits keyframes sampled by `js/project.js`.
- `js/shader.js` parses channel expressions for the two effects renderers. Keep layout inputs separate from executable code.
- `js/remote.js` handles pairing and controller views. `server.cjs` is the optional Node host and in-memory relay. Use the same origin for the editor and phone. Keep session data out of logs and files.
- `js/renderer.js` draws the shared frame and transitions and synchronizes clip playback. `js/output.js` manages preview and the projector window.
- `js/dom.js`, `js/editor.js`, `js/input.js` and `js/files.js` handle controls, editing, shortcuts and file operations.

Deferred scripts run in document order and register their interfaces on `LumaForge`. Keep `main.js` last. This lets the editor open directly from disk without a module server or build step.

## Checks

With Node.js 20 or later, run `node --test` from the repository root.

The tests cover asset references, SVG imports, media proportions, numeric transforms, snapping, perspective mapping, layout validation, storage, undo history, masks, meshes, grouping, tempo estimation, audio cleanup, scene timing, transitions across all views, effect pixels, stack persistence, clip timing, media relinking and legacy projects.

Browser integration checks run when the test runner detects a compatible browser. To specify one, set `LUMAFORGE_BROWSER` to the path of the Chrome or Edge executable. They cover the actual controls, SVG picker, mask pixels, show controls, scene ordering, effects, presets, trail isolation, media search, favorites, missing references and undo. Results and a screenshot are saved under `.local/`.

For a browser check, open the extracted folder's HTML file, move a corner and switch scenes. The corner should stay in place. Try undo and redo, then open the output window and verify that blackout affects only the output.

## Linux desktop checks

The GTK host in `desktop/lumaforge.py` uses the same HTML, CSS and JavaScript as the browser. It requires Python 3, python3-gi, gir1.2-gtk-3.0 and gir1.2-webkit2-4.1. Build with dpkg-deb and check the menu entry with desktop-file-utils.

```sh
desktop-file-validate desktop/io.lumaforge.Studio.desktop
python3 desktop/build-deb.py
dpkg-deb -x outputs/lumaforge_1.0.0~rc1_all.deb .local/rc1
/usr/bin/python3 tests/desktop-smoke.py .local/rc1/usr/share/lumaforge
```

Run the last command in a graphical session. It launches the extracted app twice with isolated storage to check export, a second window, blackout, restart, recovery and undo. The test selects its own export file. Check real file dialogs, audio input, video codecs, MIDI and physical projectors on the target machine before a show.
