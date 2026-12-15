/**
 * Extras: hidden PSD layers that LivLiv's PSD importer skips but this repo turns into native LivLiv features
 * (see src/lib/demo/extras-model.ts):
 *
 *   expr_<id>          an expression patch drawn over the face while expression <id> shows (LivLiv role "expr")
 *   expr_<id>_brows    that expression's brows, drawn over the bangs (LivLiv role "expr_brows")
 *   soft_mass [k=v ..] one or two opaque blobs marking a soft mass that sways with the body (LivLiv rig.parts kind "mass")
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

export type Extra =
  | { kind: 'expr'; id: string; brows: boolean }
  | { kind: 'mass'; settings: MassSettings }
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

/** What a layer name means as an extra, or undefined when it is an ordinary layer. */
export function parseExtra(name: string): Extra | undefined {
  const trimmed = name.trim();
  const mass = /^soft_mass(?:\s+(.*))?$/.exec(trimmed);
  if (mass) return massExtra(mass[1] ?? '');
  if (!trimmed.startsWith('expr_')) return undefined;
  const brows = trimmed.endsWith('_brows');
  const m = EXPR.exec(brows ? trimmed.slice(0, -'_brows'.length) : trimmed);
  if (!m)
    return { kind: 'invalid', reason: 'name an expression layer expr_<id> or expr_<id>_brows' };
  return exprExtra(m[1] as string, brows);
}
