/**
 * Modules under src/ that are allowed to have no sibling test file. Every entry needs a reason.
 * The test-colocation rule also fails when an entry points at a file that no longer exists,
 * or has since gained a test, so this list cannot rot.
 */
export const TEST_ALLOWLIST: Record<string, string> = {
  'src/main.ts': 'browser entry point; only mounts the Svelte app',
  'src/lib/psd/types.ts': 'type declarations only, no runtime code',
};
