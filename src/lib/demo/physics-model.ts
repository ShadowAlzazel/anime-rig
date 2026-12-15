/**
 * The physics this repo adds to an imported model, in one typed place a UI can read and adjust:
 *
 * - swings: pieces that hang on a spring rope (LivLiv rig.chains, FORMAT.md appendix C), from `swing <layer>` extras
 * - the soft mass (LivLiv rig.parts kind "mass", appendix E.3), from the `soft_mass` extra
 *
 * extras-model.ts builds them at import and records each swing under model["x-anime-rig"].swings (rope and settings),
 * so an editor can change a setting with retuneSwings() / retuneMass() and load the result again with
 * `player.load(files, { continueMotion: true })`: the motion carries on from where it was.
 */
import { MASS_RANGES, SWING_RANGES } from '../psd/extras';
import type { SwingRoot, SwingSettings } from '../psd/extras';

export type Point = [number, number];

/** A LivLiv rope (FORMAT.md appendix C, schema $defs/chain), as this repo writes it. */
export interface LivLivChain {
  id: string;
  attach: 'head' | 'body';
  depth: number;
  points: Point[];
  /** pull back to rest at the root and at the tip (the player's spring constant, 1/s^2) */
  k: [number, number];
  /** velocity lost per second */
  damp: number;
  drive: number;
  hang: number;
  wind: number;
  freq: number;
  limit: number;
  sigma: number;
  reach: number;
}

/** A rope through a silhouette, and how far the silhouette reaches from it (px). */
export interface Rope {
  points: Point[];
  reach: number;
}

export interface Silhouette {
  left: number;
  top: number;
  image: { width: number; height: number; data: Uint8ClampedArray };
}

/**
 * The rope through a silhouette (pixels with alpha above 127), from its root side to the far side: `n` points at even
 * steps along the root's axis, the first on the root edge, each in the middle of the silhouette's slice there.
 * Undefined when the silhouette is under 8 px long.
 */
export function ropeFromSilhouette(
  layer: Silhouette,
  root: SwingRoot,
  n: number,
  step = 2,
): Rope | undefined {
  const { width, height, data } = layer.image;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step)
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 127) {
        xs.push(layer.left + x);
        ys.push(layer.top + y);
      }
  if (!xs.length) return undefined;
  const vertical = root === 'top' || root === 'bottom';
  const sign = root === 'top' || root === 'left' ? 1 : -1;
  const along = (i: number) => sign * ((vertical ? ys[i] : xs[i]) as number);
  const across = (i: number) => (vertical ? xs[i] : ys[i]) as number;
  let a0 = Infinity;
  let a1 = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    a0 = Math.min(a0, along(i));
    a1 = Math.max(a1, along(i));
  }
  if (a1 - a0 < 8) return undefined;
  const count = Math.max(2, Math.round(n));
  const half = (a1 - a0) / (2 * (count - 1));
  const sums = Array.from({ length: count }, () => ({ s: 0, n: 0 }));
  for (let i = 0; i < xs.length; i++) {
    const j = Math.min(count - 1, Math.max(0, Math.round((along(i) - a0) / (2 * half))));
    const slot = sums[j] as { s: number; n: number };
    slot.s += across(i);
    slot.n++;
  }
  const mids = sums.map((v) => (v.n ? v.s / v.n : NaN));
  // a slice with no pixels (a gap in the silhouette) takes its neighbours' middle
  for (let j = 0; j < count; j++) {
    if (!Number.isNaN(mids[j])) continue;
    let lo = j - 1;
    while (lo >= 0 && Number.isNaN(mids[lo])) lo--;
    let hi = j + 1;
    while (hi < count && Number.isNaN(mids[hi])) hi++;
    const a = lo >= 0 ? (mids[lo] as number) : (mids[hi] as number);
    const b = hi < count ? (mids[hi] as number) : a;
    mids[j] = lo >= 0 && hi < count ? a + ((b - a) * (j - lo)) / (hi - lo) : a;
  }
  const points: Point[] = mids.map((m, j) => {
    const a = sign * (a0 + (a1 - a0) * (j / (count - 1)));
    return (vertical ? [Math.round(m), Math.round(a)] : [Math.round(a), Math.round(m)]) as Point;
  });
  let reach = 0;
  for (let i = 0; i < xs.length; i++)
    reach = Math.max(reach, distanceToRope(points, xs[i] as number, ys[i] as number));
  return { points, reach: Math.round(reach * 1.1 + 6) };
}

/** Distance from (x, y) to the polyline. */
export function distanceToRope(points: Point[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i] as Point;
    const [x2, y2] = points[i + 1] as Point;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (x1 + dx * t), y - (y1 + dy * t)));
  }
  return best;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** A small, stable number from a string: gives each rope its own idle-wind tempo. */
function hash(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 997;
  return h;
}

/**
 * The LivLiv chain for a swing. The player pulls each rope point back to rest with k (interpolated root to tip) and
 * loses `damp` of its velocity per second, so k = (2 pi hz)^2 and damp = 2 * ratio * 2 pi * hz at the tip.
 */
export function swingChain(id: string, rope: Rope, s: SwingSettings): LivLivChain {
  const omega = (hz: number) => 2 * Math.PI * hz;
  const reach = s.reach ?? rope.reach;
  return {
    id,
    attach: s.attach,
    depth: 0,
    points: rope.points.map((p) => [p[0], p[1]] as Point),
    k: [round(omega(s.hz[0]) ** 2, 1), round(omega(s.hz[1]) ** 2, 1)],
    damp: round(2 * s.damp * omega(s.hz[1])),
    drive: s.weight,
    hang: s.gravity,
    wind: s.wind,
    freq: s.windHz ?? round(0.32 + (hash(id) % 30) / 100),
    limit: s.max,
    sigma: s.soft ?? Math.max(24, Math.round(reach * 0.6)),
    reach,
  };
}

/** What model["x-anime-rig"].swings holds for each swing. */
export interface SwingInfo {
  /** the chain's id in rig.chains */
  id: string;
  /** the PSD layer it moves, and that layer's id in the model */
  target: string;
  layerId: string;
  rope: Rope;
  settings: SwingSettings;
}

/** The settings an editor may change on a loaded model (the rope and its silhouette stay as built). */
export type SwingTuning = Partial<
  Pick<
    SwingSettings,
    'attach' | 'hz' | 'damp' | 'weight' | 'gravity' | 'max' | 'wind' | 'windHz' | 'reach'
  >
>;

export const RIG_KEY = 'x-anime-rig';

/** The swings recorded in an augmented model (empty for any other model). */
export function swingsOf(model: Record<string, unknown>): SwingInfo[] {
  const x = model[RIG_KEY] as { swings?: SwingInfo[] } | undefined;
  return Array.isArray(x?.swings) ? x.swings : [];
}

const clamp = (n: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, n));

/** Brings tuning values into their ranges (SWING_RANGES). */
export function clampTuning(t: SwingTuning): SwingTuning {
  const out: SwingTuning = { ...t };
  if (t.hz) out.hz = [clamp(t.hz[0], SWING_RANGES.hz), clamp(t.hz[1], SWING_RANGES.hz)];
  if (t.damp !== undefined) out.damp = clamp(t.damp, SWING_RANGES.damp);
  if (t.weight !== undefined) out.weight = clamp(t.weight, SWING_RANGES.weight);
  if (t.gravity !== undefined) out.gravity = clamp(t.gravity, SWING_RANGES.gravity);
  if (t.max !== undefined) out.max = clamp(t.max, SWING_RANGES.max);
  if (t.wind !== undefined) out.wind = clamp(t.wind, SWING_RANGES.wind);
  if (t.windHz !== undefined) out.windHz = clamp(t.windHz, SWING_RANGES.wind_hz);
  if (t.reach !== undefined) out.reach = clamp(t.reach, SWING_RANGES.reach);
  return out;
}

/**
 * A copy of the model with the named swings' settings changed (keyed by target layer name) and their chains rebuilt.
 * Unknown names are ignored; values are clamped to SWING_RANGES. The input is not changed.
 */
export function retuneSwings(
  model: Record<string, unknown>,
  changes: Record<string, SwingTuning>,
): Record<string, unknown> {
  const out = structuredClone(model);
  const swings = swingsOf(out);
  const rig = (out.rig as { chains?: LivLivChain[] } | undefined) ?? {};
  const chains = rig.chains ?? [];
  for (const sw of swings) {
    const change = changes[sw.target];
    if (!change) continue;
    sw.settings = { ...sw.settings, ...clampTuning(change) };
    const i = chains.findIndex((c) => c.id === sw.id);
    if (i >= 0) chains[i] = swingChain(sw.id, sw.rope, sw.settings);
  }
  return out;
}

/** A copy of the model with its soft mass's fields changed (clamped to MASS_RANGES); unchanged without a mass. */
export function retuneMass(
  model: Record<string, unknown>,
  fields: Partial<Record<keyof typeof MASS_RANGES, number>>,
): Record<string, unknown> {
  const out = structuredClone(model);
  const parts = (
    (out.rig as { parts?: Record<string, unknown>[] } | undefined)?.parts ?? []
  ).filter((p) => p.kind === 'mass');
  for (const part of parts) {
    for (const [key, value] of Object.entries(fields)) {
      const range = MASS_RANGES[key];
      if (range && value !== undefined && Number.isFinite(value)) part[key] = clamp(value, range);
    }
  }
  return out;
}
