# LumaForge user guide

[Quick start](../README.md#quick-start) · [Workspace](#arrange-the-workspace) · [Effects](#stack-visual-effects) · [Shows](#run-a-show) · [Media library](#manage-media) · [Media mapping](#fit-media-to-a-surface) · [Shape tools](#shape-a-projection) · [Audio](#make-a-scene-react-to-music) · [Keyboard controls](../README.md#keyboard-controls)

## Desktop and local recovery

The Linux app opens in an editor window. Choose **Open output** for a separate projector window. Use the project menu to export a layout, then select a location in the native Save dialog. Imported files stay separate. To move an existing browser layout into the desktop app, open its JSON and use **Media → Manage** to reconnect the originals. See [desktop setup](../README.md#linux-desktop--10-rc1).

Choose **Layout recovery** from the project menu to restore the previous saved edit. If the save indicator reads **Autosave paused**, open it for recovery options. Export any work you want to keep before closing. See [recovery details](../README.md#recover-a-layout).

## Prepare a live set

1. Save a backup of your current layout. Open [Afterglow](Afterglow.json), select the last scene and click **Timeline**. Select the center diamond to inspect the animation. Change a value and choose **Update key**. Press the return-to-start button and use Play to review the change.
2. In **Effects**, expand **Shader** and choose **Edit shader**. Try **Negative** in the draft. Close to discard the experiment or apply it and save the whole stack as a preset. See [formula syntax](../README.md#custom-shaders).
3. Use **Projectors and edge blending** next to Open output to set the display count. Start with blackout on. Place the output windows on separate screens. Check the ordering, overlap, content proportions and brightness with a test grid before your set. See [multiple projectors](../README.md#multiple-projectors).
4. Select **Perform**. Pick a transition or leave **Scene timing** selected. Use the grid or number keys to launch scenes. Choose **Run show** for automatic playback. Master brightness affects the preview and all projectors. A live transition override leaves saved cue timings intact.
5. Optionally connect a [MIDI controller](../README.md#live-performance) or [pair a phone](../README.md#phone-remote). MIDI scene assignments follow positions in the grid. Test mappings again after reordering.
6. **B** toggles projector blackout while playback continues. **Stop all** also pauses the show and media, cancels the transition and releases the audio source. Restore output and playback separately and reselect audio if needed. Click **Edit** to return to the workspace.

## Arrange the workspace

**Effects**, **Media** and **Audio** share the left side. **Map**, **Surfaces** and **Inspector** share the right. Each panel scrolls independently.

- Click a panel title to collapse or expand it. The other panels share the space. For example, collapse **Media** to give **Effects** and **Audio** more room.
- Drag a horizontal divider to resize the two open panels it separates. You can also focus it with Tab and press ↑ or ↓. Hold Shift for larger steps.
- Use the buttons at either end of the canvas toolbar to hide or restore a whole side. On narrow screens, these buttons open drawers.

The browser remembers panel sizes and visibility when local storage is available. These preferences stay separate from project files and undo history.

## Manage media

Choose **Media → Manage**. Opening the library pauses automatic scene changes. Use **Add files** or drop files inside the library to load images and videos without switching the selected surface. Select **Apply** to assign a source. If the browser cannot cache a file, the library marks it **Session only**. Keep the originals.

- Search by filename, scene or surface. Filter by type, favorites, use in the layout or missing files. Expand a use count to see the scene and surface for each assignment.
- Select a star to pin a source at the top of **Media**. Favorites are local to this browser and app location when storage is available.
- Use distinct filenames. The library skips existing names. The main **Import** button and drops onto the editor replace matching files, which affects every project using that name in the same browser storage.

### Remove an import

In **Media → Manage**, click the trash icon beside an imported image or video. The confirmation shows how often the current layout uses it. **Unused imports** filters out files assigned in this layout. Other layouts may still rely on those files.

If the file is in use, choose **Keep assignments as missing** to leave the affected surfaces blank until you reconnect it, or select a replacement for every use in this layout. Click **Remove** to clear the shared browser copy and its favorite star. Built-in visuals and files on disk are unaffected.

**Undo** restores replacement assignments only. To restore the media itself, use **Add files** with the original filename. This also reconnects missing assignments in other layouts that share the library.

### Recover missing files

Open **Manage** and look for **Missing**. **Add files** accepts multiple originals, including files used only in later scenes. Exact filenames reconnect automatically. If a file has been renamed, add it first, then choose it in the missing row and select **Relink**. You can also substitute a built-in visual.

Relinking changes all uses together and preserves surface alignment, mapping, effects and timing. **Undo** restores the previous references. Imported files stay in the library. A renamed video keeps its clip settings. If you choose a video already used in the layout, its existing settings take precedence.

### Control a video

Select a surface with a video and scroll to **Inspector → Video**. The same file shares a muted player across all surfaces, scenes and output views. Use separately named copies for independent playback.

1. Pause the clip and scrub to the first frame you want. Select **Set in**.
2. Scrub forward and select **Set out**. Use the return button to jump to the in point, then play.
3. Leave **Loop** enabled to repeat that range, or disable it to hold at the out point. Press the clip play button to replay. The reset button clears both points. The original file stays unchanged.

Clip speed multiplies the main speed setting. The global pause freezes all clips, including any you paused independently. Resume the main transport before playing a clip. Scrubbing requires a duration supplied by the browser. Loop timing depends on decoding and frame rate.

Version 1 layouts save the non-default settings for each referenced video in `clips`. Removing the last use removes those settings. Playheads, temporary pauses and favorites stay out of the layout. Older files start with full-length looping at 1×.

## Fit media to a surface

1. Select **Center stage** in the sample project. Double-click a surface name in **Surfaces** to rename it. Drag a corner to adjust perspective or drag inside to move the surface. Hold **Shift** and drag any corner outward or inward to scale the whole surface around its center while keeping its proportions. Use the arrow keys for fine adjustments or Shift with the arrow keys for ten-pixel steps.
2. Pick a visual under **Media**, or choose **Import** for a local image or video. Video playback is muted and depends on browser codec support.
3. Use **New scene** to copy a scene, then change the media. Geometry, visibility, and locks are shared across scenes. Media and appearance are saved per scene.
4. For a single flat screen, choose **New blank project** from the project menu. It opens with a calibration grid.

Choose **Inspector → Mapping** to control how the source fits the selected surface in this scene.

- **Fit** centers the whole image and leaves any unused space transparent. New SVGs use Fit by default.
- **Cover** keeps the same proportions and crops the edges to fill the frame.
- **Stretch** fills the frame by scaling each axis independently. This is the default for images other than SVGs and for video.
- **Panorama** shows the surface's assigned slice of a wider image, as on the sample stage.

Fit and Cover apply before perspective pins, mesh edits, and masks. **Fit to output** changes the surface to the full 16:9 output and keeps Fit or Cover selected. To correct a stretched SVG in a saved scene, select its surface and choose **Fit**.

Select one or more surfaces and use the **Copy** and **Paste** buttons in the **Surfaces** panel. Pasted surfaces keep their scene-specific media and appearance and are offset slightly so they are easy to find.

## Shape a projection

Use the **Map** panel to edit the selected surface across all scenes. Press **M** to collapse or expand it. Keep **Inspector** open alongside it to adjust the surface's appearance, including saturation.

### Resize, rotate and align

Under **Transform selection**, enter width, height, a scale percentage, or an absolute rotation angle. **Keep proportions** links width and height. Dimensions follow the first selected surface's top edge, so they remain stable when rotated. Group transforms share a center. The editor rejects the entire change if a member is locked or any corner would leave the output. You can also rotate in 15° steps or align multiple selected surfaces by their left, center or right edges and top, middle or bottom edges. Alignment targets the bounds of the selection.

### Create and import surfaces

- **Draw polygon** creates a new surface. Click at least three points, then click the first point again or press **Enter**. Use Backspace to remove the last point or Esc to cancel. The new surface starts with a test grid. Choose a source under Media.
- **Import SVG** previews closed shapes as editable surfaces. Choose the shapes to add, then select **Add surfaces**. The importer preserves their relative placement, fits the SVG viewBox within the output, and adds the batch in one undo step. Rectangles, circles, ellipses, polygons and single closed paths are supported. Curves become sampled outline points. Open or compound paths, clipping, nested SVG viewports, text and images are skipped. Convert text to paths and simplify unsupported geometry first. Imports are limited to 2 MB, 256 candidate shapes, and the project's remaining slots (16 surfaces total).

### Adjust the frame and outline

- **Snap (S)** aligns dragged corners and selections to visible surfaces and output edges or center lines within eight screen pixels. Cyan guides show the alignment. Away from those guides, snapping uses the 20 px grid. Hidden surfaces and the moving selection are excluded.
- **Pins** adjusts perspective. Each surface keeps a four-corner frame. The outline, mask and mesh move with the frame. **Outline** lets you move individual vertices inside it. Pull a handle on an edge to create a quadratic Bézier curve. Select a vertex to add a point along the next edge, straighten that edge or delete the vertex. Each path supports up to 256 vertices.
- **Mesh** divides the frame into 2 × 2, 3 × 3, 4 × 4 or 6 × 6 cells. Move interior points to warp the image. Boundary points slide along the frame. Use Pins to move the corners. The editor rejects folds. Changing the grid size resets the mesh. Undo restores the previous grid.

### Combine masks

**Mask → Draw mask** cuts a hole in the surface. **Add mask** adds another, up to eight per surface. Choose the active mask to edit, redraw or remove it. **Invert mask** keeps its inside and hides the outside. Multiple inverted masks keep their shared area. **Feather** softens only that mask's edge. Masks stay in place while the image warps underneath.

### Move and group surfaces

Shift-click surfaces or check their names under **Move together**. Drag inside the selection or use the arrow keys to move everything by the same amount. A locked member prevents the move. **Group** saves the selection as a group in the layout. **Ungroup** separates the members. Pins, appearance and media still target one surface at a time.

## Stack visual effects

Select a surface and a scene, then click a thumbnail in **Effects**. Use **+** to add another effect. The stack runs from top to bottom, before panorama cropping, warping, outlines and masks. A maximum of six effects per stack keeps the processing cost bounded. Disabled effects still occupy a slot.

| Effect | What to try |
| --- | --- |
| Kaleidoscope | Set the number of segments and rotation, then use a negative spin to reverse direction. |
| Mirror | Choose an axis and move the fold away from the center for an asymmetric reflection. |
| RGB glitch | Set intensity for color separation and band displacement. Set the rate to zero to hold the pattern. |
| Wave | Change the amplitude and wave count. Negative speed reverses the motion. |
| Bloom | Increase the strength and radius to spread bright colors into neighboring pixels. |
| Trails | Increase persistence to hold highlights longer. Use drift to move echoes inward or outward. |

Click an effect name to expand its controls. Drag its dotted handle or focus the handle and use ↑ or ↓ to reorder. The eye toggles one effect, the power button bypasses the entire stack and the trash button removes a single entry. Use **Undo** to reverse an edit. Changing a stack leaves the other scenes and surfaces alone. Opening controls to edit effects pauses show automation. Use **Resume** or **Run show** to continue.

**Presets** offers Prism wheel, Liquid glass and Signal drift. Applying a preset replaces the selected stack and restores processing. Save your own stack by entering a unique name and choosing **Save preset**. Custom presets stay in this browser, or just in the tab if local storage is unavailable. **Copy stack to all surfaces in this scene** copies the order, settings and bypass state in one undo step. Each surface remains independently editable.

**Quality and playback.** Scroll to the bottom of Effects for the renderer, frame rate and quality menu. **Balanced** is the starting point. **Draft** reduces processing resolution and **High** permits more detail. These settings affect effect processing only. The output frame stays at 1920 × 1080. Busy shows can reduce processing resolution automatically. Canvas uses a lower resolution and may look softer or differ slightly from WebGL 2. Test on the playback computer, especially during transitions.

Saved version 1 layouts include the effects on each surface for each scene. Older files open with empty stacks. Quality, frame history and the preset library stay out of the export. **Space** freezes animation and trail decay. Scene thumbnails are static previews and omit the trail history.

## Run a show

The scene strip is the running order. Drag a thumbnail to the insertion line or use **Scene options → Move scene earlier** or **Move scene later**. On a touch screen, drag the scene number. The selected scene stays on screen as you reorder. Each scene keeps its media, appearance, reactions and timing.

1. Select a scene and open **Timing** (the stopwatch). **Transition in** controls how that scene appears when recalled, including manual changes. Choose **Cut**, **Crossfade**, **Fade through black**, **Slide** or **Wipe**. Set a duration from 0 to 10 seconds. Zero switches instantly. Slide moves the images inside the mapped surfaces. Wipe reveals the stage from left to right.
2. Under **Advance by**, choose **Time** for 1 to 3,600 seconds, or **Beats** for 4, 8, 16 or 32 beats. The count starts on entry and includes the transition. A timed scene shortens a longer transition to fit. Beat changes can interrupt a transition.
3. Choose **Apply**. To give every scene the same timing and transition, check **Apply to all scenes** first. Undo reverses the entire change in one step.
4. Choose **Run show** to start from the selected scene, or **Restart show** to play from scene 1. The countdown shows the time or beats left. Enable **Loop show** to wrap to scene 1. With looping off, the show holds the last scene until you choose **Replay**.

For beat cues, start **Audio → Demo**, **File** or **Mic**. Without an input, the show waits on that scene. If the detector misses beats, use **Tap tempo** with an active input. Each cue counts new beats. The speed menu changes video and visual speed independently of the show clock.

### Take manual control

- Click a thumbnail, use the previous or next buttons or press **1–9** in the editor or projector window. The new scene gets its full count, and a running show continues from there.
- **Pause show** holds the scene count while visuals, audio and any transition continue. **Resume** continues the count. **Space** pauses media, audio, transitions and the clock together. Recalling a scene while media is paused switches instantly.
- Opening scene options or timing, reordering scenes or starting an edit pauses automation. Use **Resume** or **Run show** when ready. **B** keeps the output black while the show continues in the editor.
- **Save layout and scenes** keeps the order, timing and loop setting. Loading a layout or using undo or redo stops automation. Older layouts open with cuts, ten-second timings and looping off. Keep imported media with the project as described in [Save or transfer](../README.md#save-or-transfer-a-project).

## Make a scene react to music

1. Choose **New scene** to keep a copy of the current look. Open **Mixer** beside **Timeline** or in the **Audio** panel. It replaces the scene thumbnails while open. Use the scene menu in the mixer header to switch scenes. On narrow screens, switch between **Input**, **Reactions** and **Surfaces**.
2. Press **Demo** to start the 120 BPM studio loop. Watch the pink bass, violet mids and mint highs meters. Try **Mute** to silence the speakers while the meters and visuals keep moving.
3. Select **Center stage** under **Reactions**, then choose **Load preset… → Full mix**. Bass controls zoom, mids control glow and highs shift the hue. Move each slider to change how strongly the surface responds. Zoom stays inside the mapped corners.
4. Try **Kick** for bass zoom and beat glow, or **Wash** for a hue shift driven by mids and a glow driven by overall level. Loading a preset replaces the selected surface's reactions and enables them. Use **Undo** to restore the previous mix.
5. Click **Add** to build a mix of up to four reactions. Choose a signal and an effect for each row. Toggle a row's power button to compare the result. You can also set the effect to **Off** on the last remaining row.
6. Under **Scene mix**, select another surface or use its power button to bypass all its reactions. **Apply to all surfaces** copies the selected mix, including power settings, to every surface in the current scene.

For a built-in animation, choose **Pulse Halo** or **Bass Terrain** under **Reactive visuals** to span the scene. To change one surface, select it and choose its visual in **Media**. Both animations follow the spectrum even when their mixer reactions are bypassed.

### Play and review a loop

Choose **File** to loop a local track. Drag the demo or file waveform and release to jump to that point, even while paused. Seeking restarts tempo detection and clears manual tap tempo. It leaves video positions and the show clock alone. **Volume** and **Mute** affect speaker playback only.

Use the mixer play button or **Space** on the stage to pause and resume audio and visuals together. Pausing suspends analysis and keeps a microphone connected. Closing the mixer leaves the source active. Choose **Stop** to release it.

### Choose a signal and set the tempo

**Beat** follows detected attacks. **Bass**, **Mids**, **Highs** and **Level** continuously follow the sound. **Sensitivity** changes the response independently of playback volume. The transport speed control affects visuals and video only.

Automatic tempo estimation works best with a steady pulse around 60–190 BPM. The fit percentage describes how consistently recent hits match the estimated spacing. Syncopation, background noise or slow rendering can produce missed beats or a half- or double-time reading. Tap **Tap tempo** in time at least twice to set the beat pulse manually. Choose **Auto** to return to detection.

### Audio files and microphone access

Choose **Mic** to request access to the default microphone. Audio stays in the browser. The app never plays microphone input through the speakers or saves recordings. Audio files are decoded in memory, so start with a short WAV or MP3. File support depends on the browser. If a local file or plain HTTP page cannot request microphone access, open the app on localhost or over HTTPS and check browser permissions. Demo and File work without a microphone.

Layouts save each surface's reactions and power settings per scene. Existing version 1 layouts open with their original reaction. Keep a separate export for earlier editors, which ignore extra reactions and power settings. The live input, soundtrack, volume and tap tempo are session-only. Reopen the soundtrack after loading a project on another computer.

[Connect a projector](../README.md#connect-a-projector) · [Save or transfer a project](../README.md#save-or-transfer-a-project)
