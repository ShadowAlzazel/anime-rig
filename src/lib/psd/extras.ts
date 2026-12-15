/**
 * Extras: hidden PSD layers that LivLiv's PSD importer skips but this repo turns into native LivLiv features
 * (see src/lib/demo/extras-model.ts):
 *
 *   expr_<id>          an expression patch drawn over the face while expression <id> shows (LivLiv role "expr")
 *   expr_<id>_brows    that expression's brows, drawn over the bangs (LivLiv role "expr_brows")
 *   soft_mass [k=v ..] one or two opaque blobs marking a soft mass that sways with the body (LivLiv rig.parts kind "mass")
 *   swing <layer> [k=v ..]  a silhouette over a visible layer that makes it swing on a spring rope (LivLiv rig.chains):
 *                      hair strands, a cape, a bow. The rope runs through the silhouette from its root side to its tip
 *
 * <id> is a standard LivLiv expression id (FORMAT.md appendix A) or the model's own, starting "x_".
 */

/** LivLiv 0.7.2 standard expression ids (FORMAT.md, appendix A), with English labels. */
export const STANDARD_EXPRESSIONS: Record<string, string> = {
  smile: 'Smile',
  shy: 'Shy',
  angry: 'Angry',
  sad: 'Sad',
  surprised: 'Surprised',
  puffed: 'Puffed cheeks',
  tongue_out: 'Tongue out',
  laugh: 'Laughing',
  smirk: 'Smirk',
  starry_eyes: 'Starry eyes',
  raised_brow: 'Raised brow',
};

/** soft_mass settings: LivLiv's mass fields (FORMAT.md E.3) with their ranges, plus top / pin for the shared blocks. */
export const MASS_RANGES: Record<string, readonly [number, number]> = {
  max: [0.5, 200],
  hz: [0.5, 6],
  damp: [0.05, 1.5],
  drive: [0, 3],
  side: [0, 1.5],
  lag: [0, 0.3],
  swing: [0, 0.5],
  squash: [0, 0.5],
  breath: [0, 160],
  talk: [0, 4000],
};

export interface MassSettings {
  /** the LivLiv mass fields given, e.g. { max: 16, hz: 2.4 } */
  fields: Record<string, number>;
  /** head = turn,nod,roll in px per degree */
  head?: [number, number, number];
  /** top = from:to, a cut along y: no motion above "from", full motion below "to" */
  top?: [number, number];
  /** pin = x1,y1,x2,y2,near,far: a line kept still (something drawn in front of the mass) */
  pins: { line: [[number, number], [number, number]]; near: number; far: number }[];
}

/** Where a swinging piece hangs from: the side of its silhouette the rope's root is on. */
export type SwingRoot = 'top' | 'bottom' | 'left' | 'right';

/**
 * A swing's settings, in physical words. extras-model turns them into a LivLiv chain (FORMAT.md appendix C):
 * hz -> k, damp -> damp, weight -> drive, gravity -> hang, max -> limit.
 */
export interface SwingSettings {
  /** the visible layer it moves, by name */
  target: string;
  /** what the rope's root moves with: the head (hair) or the body (clothes) */
  attach: 'head' | 'body';
  /** natural frequency at the root and at the tip, Hz: higher is stiffer and quicker */
  hz: [number, number];
  /** damping ratio: about 0.1 swings on and on, 0.3 settles in a couple of swings, 1 does not overshoot */
  damp: number;
  /** how far the root's acceleration throws it (LivLiv drive): 0 never lags, 1 a free hanging piece */
  weight: number;
  /** how much it keeps hanging straight down as its root tilts (LivLiv hang): 0 tilts with the root, 1 plumb */
  gravity: number;
  /** the farthest any rope point may move from rest, px (LivLiv limit) */
  max: number;
  /** idle sway in still air (LivLiv wind), and its frequency in Hz */
  wind: number;
  windHz?: number;
  root: SwingRoot;
  /** rope points, root included */
  points: number;
  /** px from the rope past which the layer stops following it (default: the silhouette's own reach) */
  reach?: number;
  /** px: how fast a rope's pull falls off across the layer when one layer has several ropes (LivLiv sigma) */
  soft?: number;
}

/** Ranges for the number settings of a swing. */
export const SWING_RANGES = {
  hz: [0.2, 6],
  damp: [0.02, 1.5],
  weight: [0, 3],
  gravity: [0, 1],
  max: [1, 400],
  wind: [0, 3],
  wind_hz: [0.05, 3],
  points: [3, 12],
  reach: [1, 2000],
  soft: [4, 1000],
} as const satisfies Record<string, readonly [number, number]>;

/** What a swing starts from when the layer name says nothing (a gentle, well-damped hanging piece). */
export const SWING_DEFAULTS: Omit<SwingSettings, 'target'> = {
  attach: 'head',
  hz: [1.4, 0.9],
  damp: 0.3,
  weight: 1,
  gravity: 0.6,
  max: 30,
  wind: 0.3,
  root: 'top',
  points: 5,
};

export type Extra =
  | { kind: 'expr'; id: string; brows: boolean }
  | { kind: 'mass'; settings: MassSettings }
  | { kind: 'swing'; settings: SwingSettings }
  | { kind: 'invalid'; reason: string };

const EXPR = /^expr_([a-z][a-z0-9_]{0,31})$/;
const ID = /^[a-z][a-z0-9_]{0,31}$/;

function exprExtra(id: string, brows: boolean): Extra {
  if (!ID.test(id)) return { kind: 'invalid', reason: '"' + id + '" is not an expression id' };
  if (!(id in STANDARD_EXPRESSIONS) && !id.startsWith('x_')) {
    return {
      kind: 'invalid',
      reason:
        '"' +
        id +
        '" is neither a standard LivLiv expression (' +
        Object.keys(STANDARD_EXPRESSIONS).join(', ') +
        ") nor the model's own (start it with x_)",
    };
  }
  return { kind: 'expr', id, brows };
}

const nums = (v: string) => v.split(/[,:]/).map(Number);

function massExtra(rest: string): Extra {
  const settings: MassSettings = { fields: {}, pins: [] };
  for (const token of rest.split(/\s+/).filter(Boolean)) {
    const eq = token.indexOf('=');
    const key = eq > 0 ? token.slice(0, eq) : token;
    const value = eq > 0 ? token.slice(eq + 1) : '';
    const list = nums(value);
    if (list.some((n) => !Number.isFinite(n)) || value === '') {
      return { kind: 'invalid', reason: 'soft_mass setting "' + token + '" needs a number value' };
    }
    const range = MASS_RANGES[key];
    if (range) {
      const n = list[0] as number;
      if (list.length !== 1 || n < range[0] || n > range[1]) {
        return {
          kind: 'invalid',
          reason: 'soft_mass ' + key + ' must be one number from ' + range[0] + ' to ' + range[1],
        };
      }
      settings.fields[key] = n;
    } else if (key === 'head' && list.length === 3 && list.every((n) => n >= 0 && n <= 80)) {
      settings.head = list as [number, number, number];
    } else if (key === 'top' && list.length === 2 && list[0] !== list[1]) {
      settings.top = list as [number, number];
    } else if (
      key === 'pin' &&
      list.length === 6 &&
      (list[4] as number) >= 0 &&
      list[5]! > list[4]!
    ) {
      const [x1, y1, x2, y2, near, far] = list as [number, number, number, number, number, number];
      settings.pins.push({
        line: [
          [x1, y1],
          [x2, y2],
        ],
        near,
        far,
      });
    } else {
      return {
        kind: 'invalid',
        reason:
          'soft_mass does not know "' +
          token +
          '" (settings: ' +
          [
            ...Object.keys(MASS_RANGES),
            'head=t,n,r',
            'top=from:to',
            'pin=x1,y1,x2,y2,near,far',
          ].join(', ') +
          ')',
      };
    }
  }
  if (settings.pins.length > 8)
    return { kind: 'invalid', reason: 'soft_mass takes at most 8 pins' };
  return { kind: 'mass', settings };
}

const SWING_KEYS =
  'attach=head|body, hz=root:tip, damp, weight, gravity, max, wind, wind_hz, root=top|bottom|left|right, points, reach, soft';

/** The one-number settings, as written in a layer name -> their SwingSettings field. */
const NUMBER_FIELDS = {
  damp: 'damp',
  weight: 'weight',
  gravity: 'gravity',
  max: 'max',
  wind: 'wind',
  wind_hz: 'windHz',
  points: 'points',
  reach: 'reach',
  soft: 'soft',
} as const satisfies Record<Exclude<keyof typeof SWING_RANGES, 'hz'>, keyof SwingSettings>;

function inRange(key: keyof typeof SWING_RANGES, n: number): boolean {
  const [lo, hi] = SWING_RANGES[key];
  return Number.isFinite(n) && n >= lo && n <= hi;
}

function swingExtra(target: string, rest: string): Extra {
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(target)) {
    return {
      kind: 'invalid',
      reason: 'swing needs the name of the layer it moves first: swing <layer> [settings]',
    };
  }
  const s: SwingSettings = { target, ...SWING_DEFAULTS, hz: [...SWING_DEFAULTS.hz] };
  const bad = (token: string, why: string): Extra => ({
    kind: 'invalid',
    reason: 'swing ' + target + ': "' + token + '" ' + why,
  });
  for (const token of rest.split(/\s+/).filter(Boolean)) {
    const eq = token.indexOf('=');
    if (eq <= 0) return bad(token, 'is not key=value (settings: ' + SWING_KEYS + ')');
    const key = token.slice(0, eq);
    const value = token.slice(eq + 1);
    if (key === 'attach') {
      if (value !== 'head' && value !== 'body')
        return bad(token, 'must be attach=head or attach=body');
      s.attach = value;
      continue;
    }
    if (key === 'root') {
      if (value !== 'top' && value !== 'bottom' && value !== 'left' && value !== 'right')
        return bad(token, 'must be root=top, bottom, left or right');
      s.root = value;
      continue;
    }
    const list = value.split(':').map(Number);
    if (key === 'hz') {
      const [a, b = a] = list as [number, number?];
      if (list.length > 2 || !inRange('hz', a) || !inRange('hz', b))
        return bad(
          token,
          'must be hz=<root>:<tip> or hz=<both>, each ' + SWING_RANGES.hz.join(' to '),
        );
      s.hz = [a, b];
      continue;
    }
    if (!(key in NUMBER_FIELDS))
      return bad(token, 'is not a swing setting (settings: ' + SWING_KEYS + ')');
    const k = key as keyof typeof NUMBER_FIELDS;
    const n = list[0] as number;
    if (list.length !== 1 || !inRange(k, n))
      return bad(token, 'must be one number from ' + SWING_RANGES[k].join(' to '));
    s[NUMBER_FIELDS[k]] = k === 'points' ? Math.round(n) : n;
  }
  return { kind: 'swing', settings: s };
}

/** What a layer name means as an extra, or undefined when it is an ordinary layer. */
export function parseExtra(name: string): Extra | undefined {
  const trimmed = name.trim();
  const swing = /^swing(?:\s+(\S+))?(?:\s+(.*))?$/.exec(trimmed);
  if (swing) return swingExtra(swing[1] ?? '', swing[2] ?? '');
  const mass = /^soft_mass(?:\s+(.*))?$/.exec(trimmed);
  if (mass) return massExtra(mass[1] ?? '');
  if (!trimmed.startsWith('expr_')) return undefined;
  const brows = trimmed.endsWith('_brows');
  const m = EXPR.exec(brows ? trimmed.slice(0, -'_brows'.length) : trimmed);
  if (!m)
    return { kind: 'invalid', reason: 'name an expression layer expr_<id> or expr_<id>_brows' };
  return exprExtra(m[1] as string, brows);
}

/** The LivLiv rig.chains id a swing extra compiles to (extras-model.ts); the layer editor finds it by this id. */
export const swingChainId = (target: string): string =>
  ('sw_' + target.replace(/[^A-Za-z0-9_]/g, '_')).slice(0, 64);
