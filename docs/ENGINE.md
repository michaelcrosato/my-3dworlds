# Building with my-3Dworlds

Start with the complete game under **Quick start** in [the engine manual](../engine/my-3dworlds.js). Its **Host it** section
contains the import map and script tags. The [shared API card](https://github.com/michaelcrosato/my-3d2dge/blob/main/API.md)
covers the game loop, controls, character rigs, sound and HUD.

## Choose a starting point

| Goal | Files |
| --- | --- |
| Make an arena game | [Action](../src/games/10-action.js) has combos, dashes, target lock, five waves and a knight. |
| Make a first- or third-person game | [Shooter](../src/games/30-shooter.js) streams two kilometres of terrain and animates its own soldiers. |
| Edit a standalone game | Open `dist/my-3dworlds-action.html` or `dist/my-3dworlds-shooter.html`. Each contains both engines, its game, the manuals, the libraries and their licences. |
| Serve your own game | Serve the repository root over HTTP. Use the import map from the manual. Load `vendor/my-3d2dge/my-3d2dge.js` as a classic script, then `dist/my-3dworlds.js` and your game as modules. |

The shared API card in the initial pin predates the move. Use **Host it** in this repository for the current paths.
`tools/build.mjs` makes the local pages work from disk by embedding each library as text. The loader builds modules
from those scripts and maps imports to their blob URLs. The versions are three.js r182 in `vendor/three-0.182.0/`
and Rapier 0.19.3 in `vendor/rapier3d-simd-compat-0.19.3/`.

## Checks

Run `npm ci`, install Chromium with `npx playwright install --with-deps chromium`, then run `npm test`. This rebuilds
both pages and the module from the pins, checks the version, files, docs and public API, and runs both test programs.

- `node tools/test-pages.mjs` opens the games from disk with WebGPU disabled. It checks for external requests, reads
  the manual, runs each game proof twice and checks the three test languages. Pass `--dir <folder>` to try downloaded pages.
- `node tools/test-3d.mjs` runs the manual's quick start using its own imports. It checks both games on WebGL 2 and
  WebGPU using SwiftShader, with a stand-in WebGPU canvas in headless Chromium. A fallback fails this test.
  Both runs of `world.hash()` must agree across both graphics backends. The hero has to move without a new GPU
  pipeline compiling during play.
- These tests also cover camera lock at 60, 90, 120 and 144 Hz, the first-person weapon overlay, and how each
  core shape renders and collides. Check the pictures in `check-output/kit3d/`, including the 2D and 3D shape sheets.
  The phone tests check the touch buttons and alignment of the two canvases. The shared engine tests notices
  against five and ten touch buttons on four phones in both orientations.

For a replay, open a page with `?record=1` and save the JSON from `My3D2dge.session.save()`. Replay it with
`node tools/replay.mjs session.json --page dist/my-3dworlds-action.html` or pass the Shooter page.

## Rendering and simulation

Use `WebGPURenderer` and node materials with the vendored imports. Keep shaders compatible with WebGL 2.
Avoid compute shaders, storage buffers and GPU readback. Step the world and camera in fixed game steps so identical
inputs produce identical hashes on both backends. Warm up meshes, materials and lights behind the loading screen.

The version numbers in the notes below refer to the shared project's history before the move.

- **Startup.** three.js r182 reads `GPUShaderStage` as it loads, before it can select WebGL 2. The shared engine
  defines the missing stage numbers on browsers without WebGPU. Keep its classic script ahead of the modules.
  `compileAsync` left a light without its shadow map on the next frame, so `world.prepare()` draws a warm-up frame.
- **Platforms.** Rapier's character controller applies floor motion on some steps. `world.step` adds the platform's
  movement only if the controller has yet to apply it.
- **Lighting.** A point-light shadow costs six renders of the scene. `torchShadows` defaults to one. A sun shadow
  takes a single pass. Nested TSL `select()` calls produced a black material on WebGL 2. The pattern selector uses
  weights of one for the matching kind and zero for the others.
- **Drawing.** Keep `world.pen` and `overlay.pen` intact until rendering finishes. Clearing them at the start of
  `world.draw` erased drawings made by the game before v0.47.0.
- **Instancing.** Above 1,000 instances, three.js r182 drops `DynamicDrawUsage` updates. At or below that threshold
  each mesh gets a separate shader. Card atlas pages reserve 1,001 slots. The renderer uploads geometry before node
  updates copy the matrix ranges, leaving those ranges one frame behind. Upload through the largest batch seen,
  plus spare slots, and park unused instances a hundred kilometres away at a size of one millimetre. A zero matrix
  once put an outline at the eye on the first shot and filled the screen with ink. That was fixed in v0.48.0.
  Skip parts of zero width to avoid invalid normals.
- **Motion.** The simulation runs at 120 Hz. Showing only the last step repeated one frame in six at 144 Hz and
  alternated one and two steps at 90 Hz. Camera movement varied by 45% at 144 Hz in the original measurements.
  Since v0.51.0, `world.draw` interpolates actors and the camera with `game.alpha`. Pause and hit-stop show the
  last step. Games that set a camera pose or draw bodies in `onDraw` interpolate those themselves. See
  `keepPrev`, `between` and `drawT` in Shooter.

## Controls

| Game | Keyboard and mouse | Gamepad (PlayStation) | Touch assists (`input.assist`) |
| --- | --- | --- | --- |
| Action | WASD or arrows move. J or left click attacks. Shift or K dashes. Space jumps. E, L or right click casts a bolt toward the pointer. Q, Tab or middle click locks on. C changes the camera. Click to capture the mouse in chase or first person. | Left stick moves. Right stick turns the camera. ✕ jumps, □ or R2 attacks, ○ dashes, △ or R1 casts a bolt, L2 or L1 locks on and R3 changes the camera. | Swing at enemies in reach and aim bolts at nearby targets. |
| Shooter | WASD moves. Click to capture the mouse. Left click or J fires. Right click or K aims. R reloads, Space jumps, C crouches, Shift sprints, E uses and G throws a grenade. Q or the wheel swaps weapons. T changes view. | L2 aims, R2 fires, ✕ jumps, ○ crouches, L3 sprints, □ reloads, △ swaps, L1 throws a grenade and R1 or the touchpad changes view. Gyro aiming is supported. | Fire at enemies under the sights, draw the aim toward them and sprint at the stick's rim. |

Shooter switches between first and third person. With touch assists enabled, push the stick past nine tenths to sprint.
With assists off, use the Sprint button. Both title screens and Action show the card and puppet styles.
Shooter uses a procedural skeleton for its soldiers in play.

## Updating the shared engine

1. Make the shared change in [my-3d2dge](https://github.com/michaelcrosato/my-3d2dge) and wait for GitHub's built files
   on main. Create a branch here and run `npm test` to record both game hashes before the change.
2. Run `node tools/vendor.mjs --engine <full-commit>` with the 40-character built commit. It fetches the 2D build
   and licence and records their sizes and SHA-256 checksums in `vendor/my-3d2dge/VERSION.json`.
   `node tools/vendor.mjs --check` checks every pinned file offline.
3. Run `npm test` again. Explain any changed hash using the upstream changes. Play each game for a minute and
   inspect the pictures with both character settings. With all three Playwright browsers installed, run
   `node tools/test-pages.mjs --browsers chromium,firefox,webkit`. Linux Firefox may need `HEADED=1` and a display.
4. To try a local build, use `node tools/vendor.mjs --engine /path/to/dist/my-3d2dge.js`. Restore the branch's pin
   after testing. CI requires the upstream commit.

The shared engine owns the clock, input, Shell, figures, materials, shapes and text. Use its public API, including
`E.advise`, `E.px.reset`, `E.shapeMesh` and `E.materialTile`. When posing a figure for a frame, restore the live points in
`rig.hairPts`, its cape and trail afterward. Set `rig.eyeTurn` to zero when drawing the body yourself.
