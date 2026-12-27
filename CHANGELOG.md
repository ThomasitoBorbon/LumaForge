# LumaForge changelog

## Unreleased

### Media removal

- Remove imported images and videos under **Media → Manage**. Review the use count and choose a replacement for the current layout or keep missing assignments for later relinking.

### Audio mixer preview

- Open **Mixer** beside **Timeline** and try **Demo → Load preset… → Full mix**. Follow the live meters and adjust up to four reactions per surface.
- Bypass individual reactions or whole surfaces, copy a mix across the scene and undo edits.
- Drag the waveform to seek in a demo or local audio loop. Mute the speakers while keeping the visuals responsive.
- Open existing version 1 layouts with their original reactions. Keep a separate export for earlier editors, which ignore additional reactions and mixer power switches.

### 1.0 release candidate 1

- Package the offline editor for Linux using GTK 3 and WebKitGTK. Open dedicated output windows and choose where to save layouts.
- Keep a previous layout when storage permits. Try **Layout recovery**, then **Undo**.
- Pause autosave on corrupted data or a detected edit from another window. Keep an unreadable save available for download until replacement is confirmed.
- Raise the layout import limit to 16 MiB for projects with large animation tracks and masks.

### Live production previews

- **v0.10** adds **Perform** with a scene grid, live transitions, brightness, playback health, MIDI learning and **Stop all**.
- **v0.11** adds per-scene, per-surface keyframes for opacity, brightness, hue and saturation. Open **Timeline** to scrub or edit.
- **v0.12** supports one to four horizontal or vertical projector windows. Adjust overlap and blend gamma in **Projectors**.
- **v0.13** adds custom RGB expressions to effects with live draft previews, presets and WebGL 2 and Canvas rendering. The final scene of Afterglow demonstrates a shader and keyframes.
- **v0.14** adds an opt-in, single-controller phone remote. The optional container now runs a Node server with in-memory sessions. Opening the HTML directly still supports offline editing and playback.

Older version 1 layouts open with empty tracks and one output. Save a separate export before switching versions. Earlier editors may reject custom shader passes. Pairing details, MIDI bindings, live controls and window handles stay out of exports.

### Media management

- Open **Media → Manage** to add files without assigning them, pin favorites, search by scene or surface, and inspect usage.
- Restore matching filenames in batches or relink a missing source across the layout in one undoable edit.
- Use **Inspector → Video** to scrub, pause, change speed, loop a section or play once. Surfaces using the same file stay synchronized.
- Version 1 layouts save clip settings. Older layouts default to full-length looping. Media, favorites and live playback state remain local.

### Visual effects

- Stack up to six effects per surface and scene. Try **Effects → Presets → Prism wheel** and drag Bloom above Kaleidoscope to compare the order.
- Toggle, bypass, save and reuse stacks. Copy a stack across a scene in one undoable edit.
- Process the source in WebGL 2 or Canvas before mapping it to all views. Monitor frame rate and choose Draft, Balanced or High quality.
- Version 1 projects retain their existing appearance. New exports include effect settings and omit live frame history.

### Scene transitions and show automation

- Choose **Run show** in Prism Stage to play four scenes with crossfades. Pause, restart, loop or jump to any scene.
- Set a transition and a duration in seconds or beats with **Timing**. Apply the settings to one scene or all scenes. Drag thumbnails to change the order.
- Use a cut, crossfade, fade through black, slide or wipe across the editor, preview and projector. Slides respect outlines, masks and deformed meshes.
- Corrected missing perspective surfaces in scene thumbnails and SVG placement with offset viewBoxes in Firefox.

**Compatibility.** Older version 1 layouts default to cuts with automatic playback off. Timing and loop settings are saved with the project. Media files and live playback stay local.

## [v0.6.0](https://github.com/ThomasitoBorbon/LumaForge/tree/v0.6.0) — Mapping and SVG import

- Numeric width, height, proportional scale and absolute rotation for selected surfaces and groups.
- Snapping to visible surfaces and output guides, with a 20 px grid fallback and cyan alignment guides.
- SVG shape import with a preview, shape selection, preserved layout and one-step batch undo.
- Up to eight independently editable, inverted or feathered masks per surface, retaining legacy single-mask layouts.
- Fit and Cover media mapping, SVG proportion fixes and Shift-drag corner scaling.
- Regression coverage for transforms, snapping, SVG imports, multiple masks and browser controls.

**Compatibility.** Existing layouts retain their saved mapping and single masks. Before switching versions, export a backup with **Save layout and scenes**. Earlier builds may reject Fit or Cover or ignore multiple masks. Preview the layout before enabling the projector.

## [v0.5.0](https://github.com/ThomasitoBorbon/LumaForge/tree/v0.5.0) — Surface controls

Adjust saturation, align selected surfaces and rename surfaces.

## [v0.4.5](https://github.com/ThomasitoBorbon/LumaForge/tree/v0.4.5) — Interface refinements

Updated editor controls.

## v0.4.0 — Advanced mapping

Open Map or press M to draw polygons, bend edges with Bézier handles, warp a mesh, feather or invert a mask, and move grouped surfaces. The beat detector now follows decoded audio time when rendering slows down. Each surface supports one mask.

[Release notes](https://github.com/ThomasitoBorbon/LumaForge/releases/tag/v0.4.0) · [Download ZIP](https://github.com/ThomasitoBorbon/LumaForge/archive/refs/tags/v0.4.0.zip) · [View commit `16fd259`](https://github.com/ThomasitoBorbon/LumaForge/commit/16fd2590c82913ddced2a7138b12f97e63cc26fe)

## v0.3.0 — Audio-reactive visuals

Try Audio → Demo to see beat detection, a frequency spectrum and per-surface reactions. Pulse Halo and Bass Terrain also work with local tracks or an optional microphone. For irregular rhythms, use Tap tempo.

[Release notes](https://github.com/ThomasitoBorbon/LumaForge/releases/tag/v0.3.0) · [Download ZIP](https://github.com/ThomasitoBorbon/LumaForge/archive/refs/tags/v0.3.0.zip) · [View commit `5b4ef3b`](https://github.com/ThomasitoBorbon/LumaForge/commit/5b4ef3b42eb2c4708b8f3e140b1c549afbcde485)

## v0.2.0 — Modular architecture

HTML, CSS and JavaScript now live in separate files. The editor still opens offline. Keep the js and css folders beside LumaForge.html. This milestone also introduces tests for perspective and saved layouts.

[Release notes](https://github.com/ThomasitoBorbon/LumaForge/releases/tag/v0.2.0) · [Download ZIP](https://github.com/ThomasitoBorbon/LumaForge/archive/refs/tags/v0.2.0.zip) · [View commit `7f25a99`](https://github.com/ThomasitoBorbon/LumaForge/commit/7f25a9921dc6ddf74561ca0472a24d5624432116)

## v0.1.0 — Original prototype

Map still images, muted video and built-in visuals to four-corner surfaces. Switch scenes without moving the mapping and open a separate projector window. This is the first runnable snapshot. All editor code lives in LumaForge.html.

[Release notes](https://github.com/ThomasitoBorbon/LumaForge/releases/tag/v0.1.0) · [Download ZIP](https://github.com/ThomasitoBorbon/LumaForge/archive/refs/tags/v0.1.0.zip) · [View commit `7aca6c7`](https://github.com/ThomasitoBorbon/LumaForge/commit/7aca6c73a260652015aa9a7c2d17c4fb74c5754d)
