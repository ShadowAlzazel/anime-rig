# AGENTS.md

Definition of done: `npm run check` passes (it prints `RESULT: PASS`). `npm run check:fast` is only a pre-commit subset, never "done".

## Rules a machine enforces (do not re-argue these, just make the check pass)

| Rule                                                                                                 | Enforced by                              |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Code is formatted with Prettier                                                                      | `npm run check` step `format`            |
| No lint errors; `prefer-const`, `eqeqeq`, no unused vars, type-only imports                          | step `lint` (ESLint)                     |
| TypeScript is strict, including `noUncheckedIndexedAccess`; Svelte has no warnings                   | step `types` (svelte-check)              |
| Behaviour is covered by tests                                                                        | step `test` (Vitest)                     |
| Every `src/**/*.ts` module has a sibling `.test.ts`, or an allowlist entry with a reason             | `rule:test-colocation`                   |
| Every to-do marker has an issue tag like `TODO(#12)`                                                 | `rule:todo-issue-tag`                    |
| No `console.log` or `console.debug` in `src/`                                                        | `rule:no-console-log`                    |
| No `@ts-ignore` or `@ts-nocheck`; `@ts-expect-error` and `eslint-disable` carry a reason             | `rule:no-unexplained-suppression`        |
| Every PSD in `assets/characters/` passes the layer validator (`npm run validate -- file.psd`)        | `rule:psd-assets-valid`                  |
| Every character folder has a PSD and a non-empty `CREDITS.md` (provenance, no unlicensed art)        | `rule:character-credits`                 |
| Every rule file has a test and is registered                                                         | `rule:rule-hygiene`                      |
| This file names every rule, and only real rules and npm scripts                                      | `rule:agents-md-sync`                    |
| `assets/characters/sample/sample.psd` matches its generator (run `npm run sample` after changing it) | step `test` (`sample-character.test.ts`) |
| LivLiv Player still imports the sample PSD cleanly                                                   | step `test` (`livliv-compat.test.ts`)    |

## Judgment rules (no check can decide these)

- Keep modules small, with logic in `.ts` files and thin `.svelte` components.
- When you add a convention that a script could check, add the rule instead of a sentence here.
- Prefer the smallest change that makes the check pass; say what you could not verify.
- Never commit art you do not have the rights to. Record the source in `CREDITS.md`.
- Public on GitHub (ShadowAlzazel/anime-rig). Never force-push; push only when the owner asks.

## Adding a rule

Create `scripts/rules/rules/<id>.ts` and its `.test.ts`, register it in `scripts/rules/registry.ts`, name it here as `rule:<id>`. See README.
