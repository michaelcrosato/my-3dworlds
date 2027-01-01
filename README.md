# my-3Dworlds

Build a 3D game in the browser with a fixed-step simulation, a camera and a character rig. The renderer uses three.js with WebGPU or WebGL 2. Rapier handles the physics.

## Play

| Game | What to try |
| --- | --- |
| [Action](https://github.com/michaelcrosato/my-3dworlds/blob/main/dist/my-3dworlds-action.html) | Lock onto a knight, dash past his swing and chain sword strikes in a torchlit hall. |
| [Shooter](https://github.com/michaelcrosato/my-3dworlds/blob/main/dist/my-3dworlds-shooter.html) | Cross the badlands, take an outpost and switch between first and third person with **T**. |

Open a link, choose **Download raw file** on GitHub and double-click the saved HTML file. Each game is self-contained. It needs a browser with WebGL 2 or WebGPU. Press **?** for the manual. Try **Settings → Display → Characters** on the title screen or in Action to switch between drawn cards and 3D puppets. Shooter uses its own animated soldiers in play.

## Make a game

Give an AI model either downloaded page and describe the game you want. The page includes the 3D manual, the shared engine's API card, all the code and the library licences. To work from source, start with [the engine guide and controls](docs/ENGINE.md). The 3D module's header includes a complete example.

```sh
npm ci
npx playwright install --with-deps chromium
npm test
```

`npm run build` rebuilds `dist/` from local sources. Serve the repository root over HTTP to use `dist/my-3dworlds.js` as an ES module. Follow **Host it** in its header for the script order and import map.

## Where the code lives

- `engine/my-3dworlds.js` owns `E.World3D`. The games in `src/games/` share a shell and boot sequence.
- [my-3D2dge](https://github.com/michaelcrosato/my-3d2dge) supplies the clock, input, settings, characters and HUD through one built file. `vendor/my-3d2dge/VERSION.json` records the exact commit and checksums. This repository chooses when to update it.
- [Last shared source](https://github.com/michaelcrosato/my-3d2dge/tree/e0358c74558dfea34e95c418ab5c52a1aaa55662) contains the history before the split. This repository starts its own version history at 1.0.0.

[MIT](LICENSE) · [Shared engine licence](vendor/my-3d2dge/LICENSE) · [three.js licence](vendor/three-0.182.0/LICENSE) · [Rapier licence](vendor/rapier3d-simd-compat-0.19.3/LICENSE)
