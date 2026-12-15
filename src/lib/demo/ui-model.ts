/** Small pure helpers for the playground UI (kept out of App.svelte so they can be tested). */

export interface HotkeyExpression {
  id: string;
  label: string;
  hotkey?: string;
}

/**
 * What a key press means for expressions: an expression id to show, null for neutral (0 or Escape),
 * or undefined when the key is not an expression key.
 */
export function expressionForKey(
  key: string,
  expressions: readonly HotkeyExpression[],
): string | null | undefined {
  if (key === '0' || key === 'Escape') return null;
  return expressions.find((e) => e.hotkey === key)?.id;
}

/** The first .psd file in a drop or file list, if any. */
export function firstPsd<T extends { name: string }>(files: ArrayLike<T> | null | undefined) {
  if (!files) return undefined;
  return Array.from(files).find((f) => /\.psd$/i.test(f.name));
}

export type Theme = 'light' | 'dark';

/** Sususura's rule: the saved pick wins, otherwise follow the system. */
export function initialTheme(saved: string | null, prefersDark: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved;
  return prefersDark ? 'dark' : 'light';
}

/** Which expression the player is showing, read from its pose weights (null: neutral). */
export function activeExpression(expr: Record<string, number> | undefined): string | null {
  if (!expr) return null;
  let best: string | null = null;
  let weight = 0.5;
  for (const [id, w] of Object.entries(expr)) {
    if (w > weight) {
      best = id;
      weight = w;
    }
  }
  return best;
}
