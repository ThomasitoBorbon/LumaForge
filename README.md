# LumaForge

LumaForge is a browser-based projection mapping editor. Fit images, video, or generated visuals to four-corner surfaces and switch scenes without moving the mapping. The editor and projector output run on the same computer.

## Open on a Mac

1. On GitHub, choose **Code → Download ZIP**.
2. Extract the ZIP in Finder. Keep the extracted folder together. The HTML file loads its styles and scripts from the adjacent `css` and `js` folders.
3. Double-click `LumaForge.html`. If it opens in an editor, use **Open With** and choose Safari, Chrome, or Firefox.

The app runs offline with JavaScript enabled. No installation, Terminal commands, or internet connection are required after downloading. The same folder works in a desktop browser on Windows or Linux.

## Map a surface

1. Select **Center stage** in the sample project. Drag its corners to align the image, or drag inside to move it. Use the arrow keys for fine adjustments. Hold Shift for ten-pixel steps.
2. Pick a visual under **Media**, or choose **Import** for a local image or video. Video playback is muted and depends on browser codec support.
3. Use **New scene** to copy a scene, then change the media. Geometry, visibility, and locks are shared across scenes. Media and appearance are saved per scene.
4. For a single flat screen, choose **New blank project** from the project menu. It opens with a calibration grid.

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
- `js/geometry.js` implements perspective transforms and surface bounds. `js/project.js` owns layout validation, storage and undo history.
- `js/visuals.js` generates the built-in sources. `js/media.js` loads and caches imported files.
- `js/renderer.js` draws the shared frame. `js/output.js` manages preview and the projector window.
- `js/dom.js`, `js/scenes.js`, `js/editor.js`, `js/input.js` and `js/files.js` handle controls, scene cues, editing, shortcuts and file operations.

Deferred scripts run in document order and register their interfaces on `LumaForge`. Keep `main.js` last. This lets the editor open directly from disk without a module server or build step.

### Checks

With Node.js 20 or later, run `node --test tests/core.test.cjs` from the repository root. The tests cover asset references, perspective mapping, layout validation, storage and undo history. Node.js is only needed for the tests.

For a browser check, open the extracted folder's HTML file, move a corner and switch scenes. The corner should stay in place. Try undo and redo, then open the output window and verify that blackout affects only the output.
