# anime-rig

A small **software factory** (every machine-checkable rule lives in a check, not in prose) wrapped around a
**layered-PSD anime character playground** built on [LivLiv Player](https://github.com/livliv-dev/player).

Svelte 5, Vite, strict TypeScript. MIT licensed.

Build log: [docs/HOW-IT-WAS-BUILT.md](docs/HOW-IT-WAS-BUILT.md), how it was built and where the factory helped.

Layer splitting: [docs/LAYER-SPLITTING.md](docs/LAYER-SPLITTING.md), Nano Banana 3 prompts and a by-hand Krita guide for turning one illustration into rig layers.

## Quick start

Needs **Node.js 22 or newer** and **npm**. Check with `node --version`.

```sh
git clone https://github.com/ShadowAlzazel/anime-rig.git
cd anime-rig
npm ci                 # install exactly the locked versions; also points git at .githooks (pre-commit)
npm run dev            # the playground at http://localhost:5173
```

Other commands:

```sh
npm run check          # the whole factory: format, lint, types, tests, repo rules
npm run build          # production build into dist/ (npm run preview to serve it)
npm run validate -- assets/characters/sample/sample.psd   # check a layered PSD on its own
npm run png-to-psd -- layers out.psd   # assemble same-size PNG layers (bottom-to-top order) into a PSD
npm run sample         # regenerate the sample character PSD
```

`npm run check` ends with `RESULT: PASS` when the definition of done is met. The pre-commit hook runs the
quicker `npm run check:fast`.

**Use your own character:** export a layered RGB PSD with LivLiv-style layer names (see
[Adding a character](#adding-a-character)), drop it onto the playground page, or add it under
`assets/characters/<name>/` with a `CREDITS.md`. A PSD that fails the validator is not loaded, and the page lists why.

**Camera privacy:** the camera and microphone are optional; mouse follow works without them. If you turn the camera
on, LivLiv's face tracking downloads about 8 MB of MediaPipe files from jsDelivr and a face model from Google, and
MediaPipe sends usage statistics to Google. Camera frames themselves are not uploaded. See
[Camera caveat](#the-character-playground).

How it was built, and where the factory caught mistakes: [docs/HOW-IT-WAS-BUILT.md](docs/HOW-IT-WAS-BUILT.md).

## License

Code: [MIT](LICENSE), Copyright (c) 2026 ShadowAlzazel. The sample character art is CC0 1.0
(see [assets/characters/sample/CREDITS.md](assets/characters/sample/CREDITS.md)).
[LivLiv Player](https://github.com/livliv-dev/player) is a dependency under Apache-2.0 and keeps its own license.

## The factory

The idea (Lauren / @poteto's framing): agents write most of the code, and **verification decides what lands**.
Move every rule a machine can enforce out of prose and into a check, so the prose that is left is only real
judgment. Layers run from the most automatic to the least:

| Layer                | In this repo                                                                                                               | Status      |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------- |
| Codebase shape       | `scripts/rules/` (test next to every module, no stray TODOs, asset credits, AGENTS.md in sync)                             | done        |
| Static analysis      | Prettier, ESLint, strict TypeScript, svelte-check                                                                          | done        |
| Tests                | Vitest: unit tests, a seeded property test, and a real LivLiv importer integration test                                    | done        |
| Formal methods       | none yet. Candidate: model the layer-order constraints as a partial order and prove the validator's z-order check complete | not started |
| Runtime verification | the PSD validator runs in the browser before a character reaches the player; LivLiv's own import report is shown           | partial     |
| Feedback loop        | `npm run check` prints one PASS/FAIL; pre-commit hook; CI workflow                                                         | done        |
| Agent judgment       | the short "Judgment rules" section of `AGENTS.md`, last on purpose                                                         | done        |

`npm run check` runs, in order, and stops at the first failure:

1. `format` (`prettier --check .`)
2. `lint` (`eslint .`)
3. `types` (`svelte-check --tsconfig ./tsconfig.json --fail-on-warnings`)
4. `test` (`vitest run`)
5. `rules` (`tsx scripts/rules/cli.ts`)

It ends with `RESULT: PASS` or `RESULT: FAIL - step "x" failed. NOT DONE`, plus the output of the failing step.
`npm run check:fast` (format, lint, rules) is what the pre-commit hook runs.

### Adding a rule (worked example)

Goal: "no file in `src/` may import from `scripts/`" (app code must not depend on build tooling).

1. Create `scripts/rules/rules/no-src-imports-scripts.ts`:

   ```ts
   import type { Rule, Violation } from '../types';

   export const noSrcImportsScripts: Rule = {
     id: 'no-src-imports-scripts',
     description: 'files in src/ do not import from scripts/',
     check(ctx) {
       const violations: Violation[] = [];
       for (const file of ctx.files.filter((f) => f.startsWith('src/') && f.endsWith('.ts'))) {
         ctx
           .readText(file)
           .split('\n')
           .forEach((text, i) => {
             if (/from\s+['"][./]*\/scripts\//.test(text)) {
               violations.push({
                 file,
                 line: i + 1,
                 message: 'src/ must not import from scripts/',
               });
             }
           });
       }
       return violations;
     },
   };
   ```

2. Test it, with an in-memory repo (`scripts/rules/rules/no-src-imports-scripts.test.ts`):

   ```ts
   import { expect, it } from 'vitest';
   import { createMemoryContext } from '../context';
   import { noSrcImportsScripts } from './no-src-imports-scripts';

   it('flags an import from scripts', () => {
     const ctx = createMemoryContext({ 'src/a.ts': "import x from '../scripts/y';" });
     expect(noSrcImportsScripts.check(ctx)).toHaveLength(1);
   });
   it('passes clean code', () => {
     expect(noSrcImportsScripts.check(createMemoryContext({ 'src/a.ts': 'export {};' }))).toEqual(
       [],
     );
   });
   ```

3. Register it in `scripts/rules/registry.ts` (import it, add it to the `rules.push(...)` list).
4. Name it in `AGENTS.md` as `rule:no-src-imports-scripts` with the sentence it enforces.
5. Run `npm run check`. Until steps 2 to 4 are done, `rule-hygiene` and `agents-md-sync` fail. That is the point: a rule
   cannot exist half-finished.

Rules see the repo only through `RuleContext` (`files`, `readText`, `readBytes`), so they are easy to test and never
touch the disk themselves.

## The character playground

`npm run dev` opens a page that loads every PSD in `assets/characters/*/` (plus any PSD you pick or drop
anywhere onto the page) into LivLiv Player. The page uses a frosted "apple glass" look borrowed from the doctor
page of [Sususura](https://github.com/ShadowAlzazel/sususura) (`kitten/doctor.html`): pastel gradient backdrop,
translucent blurred panels, pill buttons and a light/dark switch (the moon/sun button; it follows the system until
you pick one).
The PSD is validated in the browser first; a failing PSD is not loaded and the issues are listed.

- **Mouse follow** works with no camera or microphone (the player's own `followPointer`: `page`, `canvas` or off).
- **Camera** (optional) uses LivLiv's face tracking; if the camera is refused it plays LivLiv's built-in demo motion.
- **Microphone** (optional) uses LivLiv's lip sync.
- **Smoke-test handle** (dev server only): `window.__animeRig.player` is the live `Player`, so a headless browser
  (Playwright) can load a PSD through the file input, then set `player.idle = false` and drive `player.params`
  (`eyeLOpen`, `eyeROpen`, `mouthOpen`, `angleX`, ...) to screenshot a blink, an open mouth or a head turn. It is not
  set in `npm run build`.

Camera caveat, from LivLiv's API.md: face tracking downloads about 8 MB of MediaPipe wasm from jsDelivr and the face
model from Google, and MediaPipe itself sends usage statistics to Google (`odml.pa.googleapis.com`). Nothing leaves
your device as camera frames. To avoid third-party requests, self-host the files and pass `wasmUrl` / `modelUrl` to
`startFaceTracking`, and add a `connect-src 'self'` content security policy (see LivLiv's "With no third party").

### How LivLiv is integrated

- Dependency: `@livliv-dev/player` **0.7.2** from npm (Apache-2.0), pinned exactly, plus `@mediapipe/tasks-vision`
  **1.1.1** (its pinned peer for face tracking). Its optional peers `three` and `@pixiv/three-vrm` are only for VRM
  characters and are not installed.
- Player: `new Player(canvas, { followPointer })` from `@livliv-dev/player`.
- PSD import: `loadAny(player, file)` from `@livliv-dev/player/import`. It reads a layered PSD (RGB, 8 or 16 bits) in the
  browser and needs no rigging. The import entry is marked **experimental** upstream ("how files are read may still
  change in 0.7.x"), which is why `scripts/livliv-compat.test.ts` runs the real importer in CI.
- Camera: `startFaceTracking(player)` from `@livliv-dev/player/tracking`. Microphone: `startLipSync(player)` from
  `@livliv-dev/player/voice`.

### The layer validator

`src/lib/psd/`, CLI: `npm run validate -- path.psd [--strict] [--json]` (exit 0 valid, 1 invalid, 2 usage).
Layer names are LivLiv role ids (`back_hair`, `eye_l_iris`, ...); the validator classifies names with LivLiv's own
`classifySemanticRole`, called the way its PSD importer calls it, so "`eyewhite L`" and "`eye_l_sclera`" are the same
thing. Checks (ids as printed in reports):

| Check            | Fails when                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `color-format`   | not RGB, or not 8 or 16 bits per channel                                                                                                                                      |
| `canvas-size`    | a side is under 256 px, over this repo's 4096 px, or over LivLiv's hard 8192 px                                                                                               |
| `layer-budget`   | more than 512 layers, or more than 64 Mi texels of layer pixels (LivLiv limits)                                                                                               |
| `required-parts` | back hair, body, face, both eye whites, irises and lashes, both brows, a mouth, or front hair is missing (warns when there is a single mouth frame)                           |
| `role-mapping`   | warns on layers LivLiv cannot name ("unknown") and on duplicated one-of-a-kind parts                                                                                          |
| `lr-pairs`       | an `_l` part has no `_r` partner (or the reverse); a pair sits at the same x; warns if sizes differ over 2x                                                                   |
| `z-order`        | back hair is not behind face and body; face not behind eyes, brows, mouth and front hair; eye white not behind iris behind lashes; front hair not above eyes, brows and mouth |
| `layer-state`    | a layer is empty (no opaque pixels), or a required layer is hidden or has zero opacity (warns for hidden optional layers)                                                     |
| `canvas-bounds`  | a layer is entirely outside the canvas (warns if it overhangs the edge)                                                                                                       |
| `blend-mode`     | warns on modes LivLiv's PSD importer does not keep (it keeps normal, multiply, screen, linear dodge)                                                                          |
| `extras`         | an `expr_*` or `soft_mass` layer is visible, badly named or out of range, brows have no patch, or there are two soft masses                                                   |

#### Layer names

Required parts are listed under `required-parts` above. These optional parts are also understood; each was checked by
calling LivLiv 0.7.2's `classifySemanticRole`. They are never required, but when present they must follow the z-order
and L/R pair rules.

| Optional part                    | Example layer names            | Placement rules                                                  |
| -------------------------------- | ------------------------------ | ---------------------------------------------------------------- |
| `blush` (cheeks)                 | `blush`, `cheek`, `cheeks`     | above the face; LivLiv has no left/right blush                   |
| `nose`                           | `nose`                         | above the face                                                   |
| `eye_l_shine` / `eye_r_shine`    | `eye_l_shine`, `shine L`       | above the iris, below the lashes, below the front hair; L/R pair |
| `eye_l_closed` / `eye_r_closed`  | `eye_l_closed`, `closed eye L` | above the face, below the front hair; L/R pair                   |
| `eye_closed_both`                | `eye closed`, `eye_closed`     | above the face, below the front hair                             |
| `mouth_teeth`, `mouth_tongue`    | `teeth`, `tongue`              | below the front hair                                             |
| `mouth_lip`                      | `lip`, `lips`                  | treated as a mouth                                               |
| `mouth_smile`, `mouth_pout`, ... | `mouth smile`, `mouth open`    | mouth frames; treated as a mouth                                 |
| `ear_l` / `ear_r`                | `ear_l`, `ear L`, `cat ear L`  | above the back hair, below the front hair; L/R pair              |
| `tail`                           | `tail`, `tails`                | below the back hair and the body                                 |
| `side_hair_l` / `side_hair_r`    | `side_hair_l`, `side hair L`   | above the face; L/R pair                                         |

Not recognised by LivLiv 0.7.2, so not part of the convention: `fang` and `fangs` (role `unknown`; `mouth_fang` is read
as `mouth_closed`), and a bare `highlight` (role `unknown`; `highlight L` is read as `eye_l_shine`). A fang drawn on a
mouth layer simply rides along with that mouth. Other names LivLiv knows but this convention does not check yet include
`glasses`, `headwear`, `ribbon`, `accessory`, `clothes`, `ahoge` and `twintail_l` / `twintail_r`.

Convention note: `_l` means the image-left side (the sample's `eye_l` is on the left of the picture).

### Expressions and a soft mass (extras)

LivLiv's PSD importer makes only the expressions it can infer (smile and shy from a blush, puffed from `mouth_pout`, ...).
The playground adds two native LivLiv features from **hidden** layers that the importer skips
(`src/lib/psd/extras.ts`, `src/lib/demo/extras-model.ts`):

- `expr_<id>`: an expression patch over the face (eyes, mouth, blush), shown with `setExpression(id)`. It becomes a layer
  with LivLiv role `expr`; the neutral eyes and mouth hide while it shows. `<id>` is a standard id (`angry`, `shy`, `puffed`,
  `surprised`, `sad`, ...) or the character's own, starting `x_` (`expr_x_snarl`).
- `expr_<id>_brows`: that expression's brows, drawn over the bangs (role `expr_brows`); the neutral brows fade out.
- `soft_mass [setting=value ...]`: one or two opaque blobs marking a soft mass (LivLiv `rig.parts` kind `mass`). It sways with
  the body and head, lifts with breathing and settles on a spring; everything drawn there moves together, so no layer has
  to be cut out and nothing underneath is uncovered. Settings are LivLiv's: `max` (px), `hz`, `damp`, `drive`, `side`,
  `swing`, `squash`, `lag`, `breath`, `talk`, `head=turn,nod,roll`, plus `top=from:to` (no motion above `from`) and
  `pin=x1,y1,x2,y2,near,far` (a line kept still). Example: `soft_mass max=14 hz=2.3 damp=0.2 top=640:720`.

`npm run png-to-psd` writes these layers hidden by name, and the validator's `extras` check keeps them well formed. In the
playground, number keys show the expression with that hotkey and `0` or Escape goes back to neutral; a slider scales the
soft mass when the character has one. The **Expressions** panel shows one tile per face with its key; click a tile or
press its key, and the face that is showing is highlighted (the highlight follows the player's own expression weights).

### Layer viewer and physics editor

Below the stage, two glass panels show and tune the loaded character (`src/lib/LayerEditor.svelte`, logic in
`src/lib/demo/layer-editor-model.ts`). They only adjust what is already there: no layer can be created, deleted or
re-parented, and the PSD itself is never changed.

**Layers.** The PSD's own layer tree, top layer first, with groups, a thumbnail of each layer, and the role LivLiv gave
it. Hidden extras (`expr_*`, `soft_mass`) are listed in italics with a dashed "hidden extra" tag. Hovering or picking a
layer outlines its box on the stage. The eye button switches a layer (or a whole group) off and on in the player only;
layers LivLiv merged into one (the mouth frames, the two brows, an eye white with its eye) switch together. This uses
LivLiv's toggle slots: on load, every layer without a toggle of its own gets a viewer slot (`lv_<layer id>`), and the eye
calls `player.setToggles()`, so switching is instant and keeps the pose.

**Physics editor.** Pick a layer to see the physics tied to it, or choose any part from the **Edit** list. What shows up
is discovered from the model LivLiv built, so new chains or soft parts appear on their own:

| Target                                             | Sliders                                                                                                                                       | Applied by                                                                                 |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Motion feel (whole character)                      | hair swing (all, bangs, back hair), long hair sway, hair stuck to body (`hairRest`), hair wave, soft parts (all, mass, cheek, ear), breathing | `player.setTuning()`, instantly                                                            |
| Swinging pieces (`rig.chains`)                     | stickiness at the root and tip (`k`), damping, drive, gravity/hang, max swing (`limit`), idle wind, idle frequency                            | rewritten into `model.json`, then the model is reloaded (the pose and expression are kept) |
| Soft mass (`rig.parts` kind `mass`)                | max swing, spring speed (`hz`), damping, drive, sideways share, lag, lower-part swing, squash, breath lift, talk push                         | reload, as above                                                                           |
| Ears, cheeks (`rig.parts`)                         | spring speed, damping, drive, max angle, hang, bend (ears)                                                                                    | reload                                                                                     |
| Hair springs (`rig.hair`, when the model has them) | root/tip stiffness and damping, gain                                                                                                          | reload                                                                                     |
| A part kind this page does not know                | each of its plain number fields                                                                                                               | reload                                                                                     |

Each part shows what it is attached to (a chain's `attach` or the group of the layer it bends; the body for the soft
mass) and which layers it bends. **reset** restores one part, **reset everything** restores all parts and shows all
layers again.

**Saving.** Changes are remembered in the browser per PSD file name (`localStorage`, key
`anime-rig-layer-editor:<file name>`). **export JSON** downloads them (`<name>.physics.json`), **import JSON** reads that
file back; entries for parts the loaded model does not have are skipped. For the soft mass, the editor also shows the
`soft_mass ...` layer name that reproduces the tuned values (other settings such as `top`, `pin` and `head` are kept),
ready to paste back into the PSD.

### Look and theme tokens

All colours, the blur, radii, shadows, font and motion live as CSS custom properties in **`src/theme.css`**;
`src/app.css` only lays out components and reads those tokens. To retheme, edit `src/theme.css`:

- Sususura's tokens, copied as they are, for light (`:root`) and dark (`:root[data-theme='dark']`): `--ink`, `--soft`,
  `--glass`, `--edge`, `--shine`, `--chip`, `--up`, `--down`, `--off`, the backdrop colours `--bg1`..`--bg3`, the
  system font stack `--font`, `--glass-blur` (`blur(26px) saturate(170%)`), `--radius-glass` (26px) and the glass
  shadows.
- Playground additions: `--accent-1` / `--accent-2` (the pink-to-lilac gradient on the active face and pressed toggles),
  `--accent-ink` (text on that gradient), `--stage-glow`, `--stage-floor` and `--sparkle` (the backdrop behind the
  character), `--warn`, `--focus` and a few radii.

Motion (hover lifts, the theme button) is turned off when the browser asks for reduced motion.

### Adding a character

1. Make a layered RGB PSD with LivLiv-style layer names, bottom to top.
2. Put it in `assets/characters/<name>/<name>.psd` with a `CREDITS.md`.
3. `npm run validate -- assets/characters/<name>/<name>.psd`, then `npm run check`.

### Where Nano Banana 3 layer splitting would slot in (not wired up)

Nano Banana 3 reportedly splits a flat anime illustration into 25 to 60 part layers. It would sit **in front of** the
validator, as a generator of PSDs: illustration, then Nano Banana 3 layer split, then a script that names the parts with
LivLiv role ids and orders them (a new `scripts/` tool), then `npm run validate`, then `assets/characters/<name>/`. The
validator is the gate that stops a bad split from reaching the player. No API key is configured and nothing calls it.
