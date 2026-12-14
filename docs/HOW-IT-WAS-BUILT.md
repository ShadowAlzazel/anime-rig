# How anime-rig was built, and how the software factory helped

This is a build log for the first version of the repo (commit 44266b6, 12 December 2026). It says what was done in what
order, where the checks actually caught something, and where they did not. It is written from the build session itself,
so it only lists things that happened.

## 1. The order of the build, and why

The request was explicit: the software factory first, "to get a good workflow going", and the character playground after.
That order was followed for the code, with one exception: the research came first.

1. **Research LivLiv Player before writing anything.** The validator has to use the layer naming that LivLiv understands,
   so the LivLiv package (0.7.2 from npm) and its README and API.md were read first. That settled the facts the rest
   depended on: the package name and version, the licence, how a layered PSD is loaded, that the importer's layer-name
   classifier is exported, and which canvas and layer limits apply.
2. **Factory scaffolding.** Project setup (Svelte 5, Vite, strict TypeScript, Prettier, ESLint, Vitest), the
   `npm run check` runner with its PASS/FAIL summary, the rules engine (`scripts/rules`: one file per rule, a registry,
   an in-memory repo for rule tests), the pre-commit hook and the CI workflow file.
3. **The PSD layer validator.** The checks in `src/lib/psd`, the sample character generator, and the command-line tool.
4. **LivLiv in the page.** The Svelte demo that loads the sample PSD into LivLiv Player, with mouse follow by default and
   camera and microphone as optional extras.
5. **Documentation and the commit.** AGENTS.md, the README, then one local commit once `npm run check` passed.

Why this order helps: the checks existed before the code they guard. When the validator and the demo were written, there
was already a single command that decided whether the work was finished. The rules were also written as small
programs with their own tests, which is what let them be trusted later.

One honest note on the commit history: phases 1 and 2 were committed together in a single commit, so the history does
not show a separate "factory only" state.

## 2. How the factory helped: what actually failed during the build

Each item below is a real failure from the build, in the order it happened.

### 2.1 The validator reported every layer of the sample as empty

The first run of the validator on the generated sample PSD failed with 20 errors: every layer, "required layer is
empty (no visible pixels)". The layers were not empty. The PSD reader (ag-psd) only hands back pixel data in Node when
it is given a way to create image buffers, and it had not been. The fix was to give it a plain RGBA buffer factory in
`src/lib/psd/flatten.ts`. After that the sample passed with 0 errors and 0 warnings.

This was not a rule of the factory in the narrow sense, but it is the same idea: a machine check gave a loud, specific
answer where a person looking at the file would only have seen a normal-looking PSD.

### 2.2 Tests: two failures, one of them a bad test

The first test run had 161 tests and 2 failures.

- **Opacity rounding.** The test expected a layer opacity of exactly 0.5, and the PSD stores opacity as a byte, so the
  value read back was 0.50196. The test was wrong, not the code; it was changed to compare approximately.
- **A z-order test that set up the wrong thing.** A test meant to show that the left eye's iris is not compared with
  the right eye's white accidentally built a stack where the left iris was below the left eye white. The check
  correctly reported that. The test was rewritten so the layers were in a sensible order.

Both failures were in test code. That is still useful: a failing test that is itself wrong is cheaper to find now than
after someone "fixes" working code to satisfy it.

### 2.3 Lint and types: broken markup and a type mismatch

Running ESLint and svelte-check after writing the demo page found three problems:

- **Unclosed `<script>` in `src/App.svelte`.** A closing tag had been written with a stray backslash, so the Svelte
  parser reported the script as left open. The same cause made svelte-check say the component had no default export.
- **An unnecessary escape** in a rule test file (`no-useless-escape`).
- **A type error in `z-order.test.ts`.** The list of layer names was declared `as const`, so a filtered copy of it was
  typed as a fixed tuple and could not take an arbitrary string. The type was widened.

After those were fixed, ESLint found one more: **`svelte/no-dom-manipulating`**. The page put the camera preview video
into the DOM with `replaceChildren`, which Svelte warns can confuse its own rendering. It was replaced with a small
Svelte action that places and removes the video.

### 2.4 Format: the same stray backslash in `index.html`

The first full `npm run check` failed at step 1, format. `index.html` had the same escaped closing `<\/script>` tag, and
Prettier could not parse the file ("Unexpected character EOF"). Because the run stops at the first failure, the other
four steps were reported as skipped. The tag was corrected.

### 2.5 The stale allowlist entry that `test-colocation` caught

The next full check passed format, lint, types and tests, and failed at the last step, repo rules. The rule
`test-colocation` said:

```
src/lib/psd/convention.ts: allowlist entry is stale: the module now has a test, remove it from the allowlist
```

`convention.ts` had been put on the "no test needed" allowlist early on, and later a test file was written for it. The
entry was then a lie, and the rule noticed. This is the clearest example of a check catching something nobody was
looking for.

Fixing it caused one more failure: the edit left a stray line in `scripts/rules/allowlist.ts`, and the next check failed
at format again because the file no longer parsed. The file was rewritten cleanly, and then the full check passed.

### 2.6 The deliberate break test

After everything passed, the rules were tested by breaking the repo on purpose and running the rules check:

| What was broken                                                                   | What the rules reported                                                                                                 |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A new `src/lib/mut.ts` with a `console.log`, an untagged to-do, and no test file  | `test-colocation` (no sibling test), `todo-issue-tag` (line 3), `no-console-log` (line 2): 3 violations in 3 rules      |
| A new character folder `assets/characters/bad/` holding a PSD but no `CREDITS.md` | `character-credits`: missing CREDITS.md                                                                                 |
| `rule:no-console-log` misspelled in AGENTS.md                                     | `agents-md-sync`: the misspelling "is not registered", and the real rule "is registered but AGENTS.md does not name it" |

All the deliberate breaks were removed afterwards, and the rules check passed again (8 rules).

One caveat about the second row: the PSD put in that folder was a copy of the valid sample, so this did not test
`psd-assets-valid` on a broken PSD. That rule is covered by its own unit tests, which feed it an invalid PSD (a missing
right iris) and a file that is not a PSD.

### 2.7 The pre-commit hook, and a clean clone

The hook ran on the real commit and printed "FAST PASS ... This is NOT done". That wording is deliberate: the fast
subset skips types and tests, so it cannot be mistaken for the definition of done.

To check that the repo works from scratch, it was cloned into a temporary folder, `npm ci` was run, and `npm run check`
and `npm run build` both passed. The clone also had the hooks path set, because `npm install` runs the `prepare` script.

### 2.8 Checks that passed but caught nothing

Two tests deserve an honest mention:

- **`livliv-compat.test.ts`** runs LivLiv's real PSD importer in Node on the sample. Before it was written as a test, the
  same import was tried by hand: it mapped all 20 layers, left none unmapped, scored 96/100 and built the closed eyes
  itself. The test has passed every time since. Its value is as a tripwire for a future LivLiv update or a change to
  the naming convention, not as something that caught a bug during the build.
- **The "committed sample matches its generator" test** also passed every time. It protects against someone editing
  the generator and forgetting to regenerate the PSD. It never fired during the build.

### 2.9 "`npm run check` passes" as the definition of done

The build ended when the command printed `RESULT: PASS`, not when the code looked finished. That mattered because the
failures above were spread across different steps, and several were only visible to one of them: the stale allowlist
was invisible to lint, types and tests, and the unclosed tags were invisible to the rules. A single ordered command
meant none of them could be skipped by accident.

## 3. Where the factory did not help, or has gaps

- **Rendering was not covered by any check.** `npm run check` never opens a browser. During the build, the dev server
  was only probed with `curl`: the page, the component, the LivLiv bundle and the PSD all returned HTTP 200. That shows
  files are served, not that anything is drawn. A later browser check on the box confirmed the demo works: the
  character renders on the WebGL canvas, her head and eyes follow the mouse in "page" mode, idle motion bobs her, and
  the validator panel showed "valid, 20 layers, 1024x1280px, LivLiv import score 96/100". That confirmation came from
  looking, not from a check in the repo.
- **The browser console showed one 404**, probably the favicon, but it was not identified. Nothing in the factory looks
  at runtime errors.
- **Harmless WebGL `ReadPixels` performance warnings** appeared in the console. They are not failures, and no check
  tracks them.
- **Camera and microphone were not tested.** They are optional features, and they need a real device and permission
  prompts.
- **Formal methods: not started.** The layer-order rules are a partial order, which would suit a small proof, but none
  exists.
- **Runtime verification: partial.** The validator does run in the browser before a PSD reaches the player, but there
  are no checks on the running page itself.
- **Bundle size.** `npm run build` warns that the main chunk is about 685 kB (because `ag-psd` is bundled for in-browser
  validation). A warning is not a failure, so nothing stops the bundle from growing.
- **Text rules are pattern matches.** The to-do, `console.log` and suppression rules look at lines of text. They skip
  the rules directory and comment lines where noted, but they are not a parser, so unusual code could fool them.

## 4. Ideas for the next rules

Roughly in order of value:

1. **Headless browser smoke test.** Start the built site, open it in a headless browser with WebGL, wait for the
   character to load, read the canvas pixels and fail if they are blank or uniform. Also fail on console errors and on
   any failed network request. This would have covered the gap in section 3 and would identify the 404.
2. **A favicon.** Add one (or an explicit empty icon link) so the likely 404 goes away, and have the smoke test assert
   there are no 404s.
3. **Bundle-size budget.** A rule that builds, or reads the build output, and fails if a chunk exceeds a set size. Today
   the warning is only printed.
4. **Canvas and asset checks for rendering artefacts.** For example, compare a rendered frame against a stored
   reference image, with a tolerance.
5. **Camera and microphone paths.** These are hard to automate without devices. LivLiv offers a recorded face trace
   (`trace: 'synth'`) that needs no camera, which could be used in the smoke test to exercise the tracking code path.
6. **A check that AGENTS.md and the README agree with the rules list** is already partly done by `agents-md-sync`; the
   same idea could extend to the validator's check list in the README.

## 5. How to work in this repo with an agent

1. Read `AGENTS.md`. It lists each rule and the check that enforces it.
2. Make the smallest change that does the job. Put logic in `.ts` files so it can be tested, and add the sibling
   `.test.ts`.
3. If you add a rule that a machine could check, add it as a rule (see "Adding a rule" in the README) instead of a
   sentence of prose.
4. Run `npm run check`. If it prints `RESULT: FAIL`, fix the named step and run it again. Do not call the work done
   until it prints `RESULT: PASS`.
5. For anything visual (rendering, animation, camera, microphone), also look at the page in a real browser, and say
   plainly what was and was not looked at.
6. Commit locally. Do not push or add remotes unless the owner says so.
