# LumaForge

LumaForge is a projection mapping editor for browsers and Linux desktops. Map images, videos and built-in visuals onto physical surfaces, then switch scenes without losing alignment. The editor and projector output run on the same computer.

## Features

- Draw polygons or import SVG shapes as editable surfaces.
- Align and resize groups, adjust perspective, warp meshes and combine up to eight masks per surface.
- Search and favorite media, relink missing files across scenes and loop a section of a video.
- Switch between scenes with independent media, color and blending settings.
- Stack Kaleidoscope, Mirror, RGB glitch, Wave, Bloom and Trails on each surface.
- Run a show with timed or beat-driven scene changes, transitions and looping.
- Mix up to four audio reactions per surface using a demo beat, a local file or a microphone.
- Launch scenes with a live grid, MIDI controller or paired phone.
- Animate appearance with keyframes and write custom RGB shaders.
- Send the stage to up to four projector windows with edge blending and blackout.

![LumaForge showing the Afterglow demo with Kaleidoscope and Bloom applied across three surfaces](docs/lumaforge.png)

## Quick start

1. Use the preview ZIP for unpublished changes, or download a published version from GitHub using **Code → Download ZIP**.
2. Extract the archive. Keep `LumaForge.html` alongside the `css` and `js` folders.
3. Open `LumaForge.html` in a desktop browser with JavaScript enabled. The sample project opens on first launch.

LumaForge runs offline after download. No installation or local server is required.

## Linux desktop · 1.0 RC1

On Debian or Ubuntu with a graphical session, open the supplied `lumaforge_1.0.0~rc1_all.deb` in your package manager. Launch **LumaForge** from the applications menu. To try the source checkout without installing a package, run `/usr/bin/python3 desktop/lumaforge.py` with Python GI, GTK 3 and WebKitGTK 4.1 available.

The app opens the editor offline. Projectors use separate windows and layout downloads use a native Save dialog. Find the installed sample at `/usr/share/doc/lumaforge/Afterglow.json`. Desktop storage is separate from browser storage. Export your layout and keep original media when moving between the two. For phone control, use the [served editor](#phone-remote). MIDI, codecs and microphone support depend on the web engine and system.

## Basic usage

1. Select **Center stage** under **Surfaces** on the right in the sample project. For a single screen, choose **New blank project** from the project menu.
2. Drag inside the surface to move it. Drag corners to match the projection area, or hold **Shift** while dragging a corner to scale proportionally.
3. Choose a visual in **Media** or select **Import** to load an image or video. Use **Inspector → Mapping** to choose how it fits.
4. Choose **New scene**, then change the media. Switch between scenes to see the same surfaces with different visuals.

Click a panel title to collapse it, drag a divider to resize it, or use the toolbar buttons to hide either side. The [user guide](docs/USER_GUIDE.md) covers [mapping tools](docs/USER_GUIDE.md#shape-a-projection) and [audio reactions](docs/USER_GUIDE.md#make-a-scene-react-to-music).

## Manage media and video

Open **Media → Manage** to add files without assigning them, pin favorites to the top of Media, or see which scenes use a source. Select **Apply** to put it on the current surface.

Use the **trash icon** beside an imported image or video to remove its browser copy. For media in use, choose a replacement for the current layout or keep the assignments marked **Missing**. Removing a file affects other layouts sharing that library. Your original stays on disk.

For a video, scroll to **Inspector → Video**. Pause the clip, drag the playhead and choose **Set in** and **Set out**. Resume to loop that section or turn off **Loop** to hold the last frame. Each file plays muted with one speed and playhead shared across all its uses. See the [media guide](docs/USER_GUIDE.md#manage-media) for details.

## Try visual effects

For a 32-second loop featuring all six built-in effects, a custom shader and keyframes, open the project menu, select **Open layout file**, choose [docs/Afterglow.json](docs/Afterglow.json) and click **Run show**. The demo uses only built-in visuals. Save any work you want to keep before loading it.

In the sample project, select **Center stage**. In **Effects** on the left, choose **Presets → Prism wheel**. Open **Presets** again and choose **Copy stack to all surfaces in this scene** to span the three panels. Switch scenes to keep the original mapping and try another look.

Use **+** to add effects and drag the dotted handles to change the order. The power button bypasses the stack. LumaForge uses WebGL 2 when available and falls back to Canvas. See the [effects guide](docs/USER_GUIDE.md#stack-visual-effects) for presets, quality and performance.

## Audio mixer

Open **Mixer** beside **Timeline**, press **Demo**, then choose **Load preset… → Full mix**. Watch the selected surface zoom with the bass, glow with the mids and change color with the highs. Try muting the speakers while adjusting each reaction. Drag the waveform to replay a section of the loop.

The [audio guide](docs/USER_GUIDE.md#make-a-scene-react-to-music) covers presets, tempo and microphone access. Audio stays local. Layouts save reactions for each scene and surface. Keep a separate export for earlier editors, which only play the first reaction and ignore mixer power switches.

## Run a show

Open the sample project and click **Run show** above the scene thumbnails. The four scenes change every ten seconds with a one-second crossfade. Turn on **Loop show** to repeat.

Drag thumbnails to reorder them. Select a scene and open **Timing** to change its transition and set how many seconds or beats it lasts. For a quick beat test, start **Audio → Demo**, choose **Beats → 8**, then **Apply to all scenes** and **Apply**. At 120 BPM, each scene lasts about four seconds. See the [playback guide](docs/USER_GUIDE.md#run-a-show) for manual overrides and pause behavior.

## Connect a projector

Set the projector up as an extended display. Choose **Open output**, allow the pop-up if prompted, and move the new window onto the projector. Double-click inside it to enter full screen. If the browser declines the request, use its full-screen menu. Keep the editor open.

The app uses a 1920 × 1080 stage and defaults to a single 16:9 output. Rendering targets about 30 frames per second. Performance depends on the device, browser, and media. Test playback on the target display before a show.

## Keyboard controls

For shortcuts marked **Mod**, use your usual shortcut key (Ctrl or Command).

| Action | Keys |
| --- | --- |
| Recall scene | 1–9 |
| Play or pause media and the show clock | Space |
| Edit or pan | V or H |
| Copy or paste surfaces | Mod+C or Mod+V |
| Delete selected surface | Delete |
| Mapping tools | M |
| Finish or cancel drawing | Enter or Esc |
| Toggle grid or snapping | G or S |
| Preview or exit | F or Esc |
| Blackout or restore output | B |
| Undo or redo | Mod+Z or Mod+Shift+Z |
| Save or open layout | Mod+S or Mod+O |

The project menu also provides file controls when the browser reserves a shortcut.

## Save or transfer a project

Use the project menu to **Save layout and scenes**. Keep the exported `.lumaforge.json` file and original media together. To move to another computer, select **Open layout file** there, then use **Media → Manage → Add files**. Original filenames reconnect automatically. For a renamed file, add it, choose it in the missing row and select **Relink**. Use distinct filenames. **Add files** skips duplicates while the main **Import** button replaces a matching file.

Version 1 layouts save clip speed, loop mode and in/out points. Older layouts play full clips on repeat at 1×. Favorites, playheads, temporary pauses and media files stay out of the export.

Layouts and media use local browser storage when available. Storage can vary by browser, file location, and privacy settings. Export before moving the app or clearing browser data. Layout files contain project, surface, scene, and media names. Review them before sharing.

### Recover a layout

Click the save indicator at the bottom right or choose **Layout recovery** in the project menu. When storage permits, LumaForge keeps the save from before the last edit. Switching scenes or selecting surfaces leaves this copy intact. Restoring is undoable. The backup shares local storage with the project, so keep a separate export. Layout imports accept JSON up to 16 MiB.

If the primary save cannot be opened, the editor tries the previous copy and pauses autosave. Download the unreadable copy before choosing **Replace and resume**. If another window has saved a newer project, export your edits and reload. Use one editing window at a time. If local storage fills up, export before closing.

## Optional Docker Compose server

With Docker and Compose v2, run `docker compose up --build --detach --wait` from the repository directory and open <http://127.0.0.1:8787/>. Stop the server with `docker compose down`.

The default address is loopback. To serve on a trusted network, set `LUMAFORGE_BIND_IP` to a specific address assigned to the host before starting Compose. Use `LUMAFORGE_PORT` to change the port. The included server uses plain HTTP. Anyone who can reach it can open a separate workspace. Projects, imported files, layouts and recordings stay in each browser. Pairing shares scene names and transport status with the server and the paired controller. Keep the service on a trusted network.

## Phone remote

Use the included Compose server or run `node server.cjs` with Node.js 22. No npm packages are needed. The standalone server uses the same bind and port variables as Compose and defaults to loopback. Use a specific reachable LAN interface for a phone. Keep the editor tab open on the projection computer.

1. Open the served editor. Choose **Perform → Remote → Start pairing**.
2. Open the displayed address ending in `/?remote` on the phone and enter the eight-digit code within three minutes. Each code pairs one browser. Keep it private.
3. Close the host dialog to enable scene launch, show playback, brightness, blackout and Stop all. The host disables commands while a dialog is open. The remote shows scene names and playback status without streaming video.
4. Choose **Paired → End session** or exit Perform. A disconnected phone needs a new session. Sessions expire after 12 hours or 15 seconds without a host heartbeat. Server restarts clear them.

Anyone with the code can control that session. HTTP sends codes and commands in clear text. Use a trusted network and prefer HTTPS. Keep direct access to the host blackout control in case a phone loses connectivity.

## Documentation and contributing

- [User guide](docs/USER_GUIDE.md) for workspace controls, mapping and audio
- [Contributing](CONTRIBUTING.md) for source layout and testing
- [Changelog](CHANGELOG.md) for version history and compatibility notes

## License

LumaForge is available under the [MIT License](LICENSE).

## Live performance

Choose **Perform** to launch scenes from the grid while the preview stays aligned. **Edit** returns to mapping. Select a live transition and fade length or use **Scene timing**. The speed menu controls media playback. Master brightness affects all views and stays at the selected level until changed or reloaded. These live overrides stay out of layouts. **Stop all** pauses media and automation, releases audio and blacks out output. Restore blackout and restart playback separately.

Under **MIDI**, connect an input, select an action and choose **Learn**, then press a pad or move a controller. Use CC for brightness and speed. Bindings use channel and note or CC number across connected inputs, persist locally and act only in Perform with dialogs closed. Browser support and permission are required. Use localhost or HTTPS for MIDI.

## Timeline

In Edit, select a surface, open **Timeline** and scrub to a position. Set opacity, brightness, hue and saturation and choose **Add key**. Select diamonds to update or delete keys. The easing menu controls interpolation into the key. The Inspector supplies the initial values until the first key. Play to preview, or return to the start to replay. Scrubbing affects appearance independently of video position.

Each scene stores up to 32 keys per surface in version 1 layouts. Positions are fractions of the cue, so **Timing** stretches animation to match. Manual playback uses seconds and holds the last key. Automated beat cues step with the beat count.

## Multiple projectors

Use **Projectors and edge blending** beside **Open output**. Choose one to four displays and arrange them horizontally or vertically. Open each window individually, move it to its display and double-click to fill the screen. Multiple outputs stretch equal slices of the stage to the displays. Match the physical overlap to the percentage of one display, then adjust gamma for seam brightness. Try a Test Grid before a show.

The editor and preview show the whole stage. Blackout covers every projector together. The header closes all windows. Layouts save the arrangement and blend settings. Opening windows always requires an operator.

## Custom shaders

Choose **Effects → + → Custom shader**. Start with a sample or write a formula per RGB channel. The draft preview uses the surface source and runs independently. **Apply** inserts an editable pass with Mix and Speed. Include it in presets like any other effect.

For example, try `1-r`, `1-g` and `1-b`. Formulas accept r, g, b, x, y, elapsed seconds t, parentheses, arithmetic, sin, cos, abs and fract. Channels and coordinates range from 0 to 1. Alpha is preserved. Division near zero returns zero. Each channel allows 100 characters and 48 tokens. This bounded expression language compiles to WebGL 2 and also works in Canvas. Version 1 layouts store formulas with their effects.
