# Working on my-3Dworlds

Read [the engine guide](docs/ENGINE.md) and the header of `engine/my-3dworlds.js`. `AGENTS.md` links to this file.

- Edit the sources. Never edit or commit `dist/` on a branch. GitHub builds it on main after a merge. Never edit `vendor/` by hand.
- Run `npm ci` once. Install Chromium with `npx playwright install --with-deps chromium`. Run `npm test` to rebuild and check both standalone games and the module. WebGL 2 and WebGPU must both run. Look at the pictures under `check-output/kit3d/` for a drawing change. Inspect the affected games as cards and as puppets.
- Keep the games playable offline. Use fixed steps, seeded game randomness, the public API and the existing language files. Document changes to the 3D engine's public API in its header. Keep new graphics compatible with both backends. No binary files.
- Change the shared 2D engine in [my-3d2dge](https://github.com/michaelcrosato/my-3d2dge). Here, pin its completed build with `node tools/vendor.mjs --engine <full-commit>`. Read the update procedure in `docs/ENGINE.md`. A local trial never goes into a commit.
- A pull request needs a green Tests run on its final commit. Squash merge, verify main's tests and the generated files, and leave the checkout clean. Ask the owner before publishing a release, changing the licence or making an irreversible decision.
