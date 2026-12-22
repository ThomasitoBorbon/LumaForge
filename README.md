# LumaForge

LumaForge is a browser-based projection mapping editor. Fit images, video, or generated visuals to four-corner frames and custom outlines and switch scenes without moving the mapping. The editor and projector output run on the same computer.

## Open on a Mac

1. On GitHub, choose **Code → Download ZIP**.
2. Extract the ZIP in Finder. Keep the extracted folder together. The HTML file loads its styles and scripts from the adjacent `css` and `js` folders.
3. Double-click `LumaForge.html`. If it opens in an editor, use **Open With** and choose Safari, Chrome, or Firefox.

The app runs offline with JavaScript enabled. No installation, Terminal commands, or internet connection are required after downloading. The same folder works in a desktop browser on Windows or Linux.

## Arrange the workspace

**Surfaces**, **Media** and **Audio** share the left side. **Map** and **Inspector** share the right. Each panel scrolls independently.

- Click a panel title to collapse or expand it. The other panels share the space. For example, collapse **Media** to give **Surfaces** and **Audio** more room.
- Drag a horizontal divider to resize the two open panels it separates. You can also focus it with Tab and press ↑ or ↓. Hold Shift for larger steps.
- Use the buttons at either end of the canvas toolbar to hide or restore a whole side. On narrow screens, these buttons open drawers.

The browser remembers panel sizes and visibility when local storage is available. These preferences stay separate from project files and undo history.

## Map a surface

1. Select **Center stage** in the sample project. Double-click a surface name in **Surfaces** to rename it. Drag a corner to adjust perspective or drag inside to move the surface. Hold **Shift** and drag any corner outward or inward to scale the whole surface around its center while keeping its proportions. Use the arrow keys for fine adjustments or Shift with the arrow keys for ten-pixel steps.
2. Pick a visual under **Media**, or choose **Import** for a local image or video. Video playback is muted and depends on browser codec support.
3. Use **New scene** to copy a scene, then change the media. Geometry, visibility, and locks are shared across scenes. Media and appearance are saved per scene.
4. For a single flat screen, choose **New blank project** from the project menu. It opens with a calibration grid.

Choose **Inspector → Mapping** to control how the source fits the selected surface in this scene.

- **Fit** centers the whole image and leaves any unused space transparent. New SVGs use Fit by default.
- **Cover** keeps the same proportions and crops the edges to fill the frame.
- **Stretch** fills the frame by scaling each axis independently. This was previously called **Fill surface** and remains the default for other media.
- **Panorama** shows the surface's assigned slice of a wider image, as on the sample stage.

Fit and Cover apply before perspective pins, mesh edits, and masks. **Fit to output** changes the surface to the full 16:9 output and keeps Fit or Cover selected. Existing projects keep their saved mapping. To correct a stretched SVG in a saved scene, select its surface and choose **Fit**.

Select one or more surfaces and use the **Copy** and **Paste** buttons in the **Surfaces** panel, or press **Ctrl+C** and **Ctrl+V**. On macOS, use **⌘C** and **⌘V**. Pasted surfaces keep their scene-specific media and appearance and are offset slightly so they are easy to find.

## Shape a projection

Use the **Map** panel to edit the selected surface across all scenes. Press **M** to collapse or expand it. Keep **Inspector** open alongside it to adjust the surface's appearance, including saturation. Under **Transform selection**, enter width, height, a scale percentage, or an absolute rotation angle. **Keep proportions** links width and height. Dimensions follow the first selected surface's top edge, so they remain stable when rotated. Group transforms share a center; a locked member or a transform outside the output prevents the whole edit. You can also rotate in 15° steps or align multiple selected surfaces by their left, center or right edges and top, middle or bottom edges. Alignment targets the bounds of the selection.

- **Draw polygon** creates a new surface. Click at least three points, then click the first point again or press **Enter**. Use Backspace to remove the last point or Esc to cancel. The new surface starts with a test grid. Choose a source under Media.
- **Import SVG** previews closed shapes as editable surfaces. Choose the shapes to add, then select **Add surfaces**. The importer preserves their relative placement, fits the SVG viewBox within the output, and adds the batch in one undo step. Rectangles, circles, ellipses, polygons and single closed paths are supported; curves become sampled outline points. Open or compound paths, clipping, nested SVG viewports, text and images are skipped. Convert text to paths and simplify unsupported geometry first. Imports are limited to 2 MB, 256 candidate shapes, and the project's remaining slots (16 surfaces total).
- **Snap (S)** aligns dragged corners and selections to visible surfaces and output edges or center lines within eight screen pixels. Cyan guides show the alignment. Away from those guides, snapping uses the 20 px grid. Hidden surfaces and the moving selection are excluded.
- **Pins** adjusts perspective. Each surface keeps a four-corner frame. The outline, mask and mesh move with the frame. **Outline** lets you move individual vertices inside it. Pull a handle on an edge to create a quadratic Bézier curve. Select a vertex to add a point along the next edge, straighten that edge or delete the vertex. Each path supports up to 256 vertices.
- **Mesh** divides the frame into 2 × 2, 3 × 3, 4 × 4 or 6 × 6 cells. Move interior points to warp the image. Boundary points slide along the frame. Use Pins to move the corners. The editor rejects folds. Changing the grid size resets the mesh. Undo restores the previous grid.
- **Mask → Draw mask** cuts a hole in the surface. **Add mask** adds another, up to eight per surface. Choose the active mask to edit, redraw or remove it. **Invert mask** keeps its inside and hides the outside; multiple inverted masks keep their shared area. **Feather** softens only that mask's edge. Masks stay in place while the image warps underneath. Existing single-mask layouts remain supported.
- Shift-click surfaces or check their names under **Move together**. Drag inside the selection or use the arrow keys to move everything by the same amount. A locked member prevents the move. **Group** saves the selection as a group in the layout. **Ungroup** separates the members. Pins, appearance and media still target one surface at a time.

Use **Save layout and scenes** before opening projects in another version. Older layouts work without conversion. Earlier builds may reject Fit or Cover or ignore multiple masks. Preview the layout before enabling the projector.

## Make a scene react to music

1. Choose **New scene** to keep a copy of the current look. Press **Demo** in the **Audio** panel. The studio loop plays at 120 BPM. The pulse indicator follows individual hits, and a tempo estimate appears after several consistent hits.
2. Choose **Pulse Halo** or **Bass Terrain** under **Reactive visuals** to span the current scene. To change just one surface, select the surface and choose its visual in **Media**.
3. Under **Surface reaction**, select a surface, a signal and an effect. Try **Bass → Zoom** on Center stage and **Highs → Hue** on the wings. **Amount** scales the effect. **Apply to all surfaces** copies these settings within the current scene. Zoom crops inside the existing corners.
4. Choose **File** for a local audio loop, or **Mic** to request the browser's default audio input. Use **Stop** to release the input. Closing the panel keeps it active. Space pauses playback and analysis but keeps the microphone connected.

**Beat** follows detected attacks. **Bass**, **Mids**, **Highs** and **Level** continuously follow the sound. **Sensitivity** changes the response independently of playback volume. The two reactive visuals also use the spectrum internally, even with the extra surface effect set to **Off**. The transport speed control affects visuals and video only.

Automatic tempo estimation works best with a steady pulse around 60–190 BPM. The fit percentage describes how consistently recent hits match the estimated spacing. Syncopation, background noise or slow rendering can produce missed beats or a half- or double-time reading. Tap **Tap tempo** in time at least twice to set the beat pulse manually. Choose **Auto** to return to detection.

Audio stays in the browser. The app never plays microphone input through the speakers or saves recordings. Audio files are decoded in memory, so start with a short WAV or MP3. File support depends on the browser. If a local file or plain HTTP page cannot request microphone access, open the app on localhost or over HTTPS and check browser permissions. Demo and File work without a microphone.

Layouts save each surface's reaction per scene. The live input, soundtrack, volume and tap tempo are session-only. Reopen the soundtrack after loading a project on another computer.

## Connect a projector

Set the projector up as an extended display. Choose **Open output**, allow the pop-up if prompted, and move the new window onto the projector. Double-click inside it to enter full screen. If the browser declines the request, use its full-screen menu. Keep the editor open. Press **B** to black out the output or restore it.

The app has one 16:9 output and a 1920 × 1080 coordinate system. Rendering targets about 30 frames per second. Performance depends on the device, browser, and media. Test playback on the target display before a show.

## Save or transfer a project

Use the project menu to **Save layout and scenes**. Keep the exported `.lumaforge.json` file and original media together. To move to another computer, select **Open layout file** there, then import the same media with the original filenames. Choose distinct filenames because matching names replace earlier imports.

Layouts and media use local browser storage when available. Storage can vary by browser, file location, and privacy settings. Export before moving the app or clearing browser data. Layout files contain project, surface, scene, and media names. Review them before sharing.

## Keyboard controls

| Action | Keys |
| --- | --- |
| Recall scene | 1–9 |
| Play or pause | Space |
| Edit or pan | V or H |
| Copy or paste surfaces | ⌘C or ⌘V |
| Delete selected surface | Delete |
| Mapping tools | M |
| Finish or cancel drawing | Enter or Esc |
| Toggle grid or snapping | G or S |
| Preview or exit | F or Esc |
| Blackout or restore output | B |
| Undo or redo | ⌘Z or ⇧⌘Z |
| Save or open layout | ⌘S or ⌘O |

Use Ctrl in place of ⌘ on Windows and Linux. The project menu also provides file controls when the browser reserves a shortcut.

## Optional Docker Compose server

With Docker and Compose v2, run `docker compose up --build --detach --wait` from the repository directory and open <http://127.0.0.1:8787/>. Stop the server with `docker compose down`.

The default address is loopback. To serve on a trusted network, set `LUMAFORGE_BIND_IP` to a specific address assigned to the host before starting Compose. Use `LUMAFORGE_PORT` to change the port. The server uses plain HTTP without authentication. Anyone who can reach the published port can load the application. Browsers keep separate workspaces. The server stores no project data.

## Source layout

- `LumaForge.html` defines the editor markup and lists its local dependencies.
- `css/` contains shared styles, the editor layout, and responsive rules.
- `js/main.js` creates the project, media library, renderer and interface, then restores local media.
- `js/panels.js` handles the side panels, resizable dividers, workspace controls and local preferences.
- `js/geometry.js` implements perspective transforms and surface bounds. `js/project.js` owns layout validation, storage and undo history.
- `js/visuals.js` generates the built-in sources. `js/media.js` loads and caches imported files.
- `js/audio.js` manages Web Audio inputs. `js/beat.js` analyzes levels and timing. `js/audio-panel.js` connects the controls, and `js/reactive.js` draws the spectrum-based visuals.
- `js/mapping.js` handles coordinates and validation. `js/map-tools.js` handles drawing and point edits. `js/warp.js` renders mesh cells, outlines and masks.
- `js/renderer.js` draws the shared frame. `js/output.js` manages preview and the projector window.
- `js/dom.js`, `js/scenes.js`, `js/editor.js`, `js/input.js` and `js/files.js` handle controls, scene cues, editing, shortcuts and file operations.

Deferred scripts run in document order and register their interfaces on `LumaForge`. Keep `main.js` last. This lets the editor open directly from disk without a module server or build step.

### Checks

With Node.js 20 or later, run `node --test` from the repository root. The tests cover asset references, SVG imports, media proportions, numeric transforms, snapping, perspective mapping, layout validation, storage, undo history, masks, meshes, grouping, tempo estimation, audio cleanup and legacy projects. Browser integration checks run automatically when Chrome or Edge is found in a standard Windows installation; on other systems, set `LUMAFORGE_BROWSER` to the browser executable. They cover the actual controls, SVG picker, mask pixels and undo. Results and a screenshot are saved under `.local/`. Node.js is only needed for the tests.

For a browser check, open the extracted folder's HTML file, move a corner and switch scenes. The corner should stay in place. Try undo and redo, then open the output window and verify that blackout affects only the output.
