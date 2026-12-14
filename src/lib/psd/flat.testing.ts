// Test support: builds FlatPsd values without touching a PSD file. Exempt from the test-colocation rule.
import { classifyLayer } from './flatten';
import type { FlatLayer, FlatPsd } from './types';

export function layer(name: string, overrides: Partial<FlatLayer> = {}): FlatLayer {
  const group = overrides.group ?? '';
  return {
    index: 0,
    name,
    group,
    role: classifyLayer(name, group),
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    left: 100,
    top: 100,
    width: 50,
    height: 50,
    hasPixels: true,
    ...overrides,
  };
}

/** Layer names bottom to top, a complete valid character. Left parts sit left of x=512, right parts right of it. */
export const GOOD_ORDER: readonly string[] = [
  'back_hair',
  'body',
  'neck',
  'face',
  'blush',
  'eye_l_sclera',
  'eye_r_sclera',
  'eye_l_iris',
  'eye_r_iris',
  'eye_l_lashes',
  'eye_r_lashes',
  'brow_l',
  'brow_r',
  'mouth_closed',
  'mouth_open',
  'front_hair',
];

export function psdFrom(names: readonly string[], overrides: Partial<FlatPsd> = {}): FlatPsd {
  const layers = names.map((name, index) =>
    layer(name, {
      index,
      left: /_l(_|$)/.test(name) ? 300 : /_r(_|$)/.test(name) ? 584 : 400,
      top: 400,
      width: 140,
      height: 100,
    }),
  );
  return { width: 1024, height: 1280, bitsPerChannel: 8, colorMode: 3, layers, ...overrides };
}

export function goodPsd(overrides: Partial<FlatPsd> = {}): FlatPsd {
  return psdFrom(GOOD_ORDER, overrides);
}

/** A copy of the good PSD with named layers removed. */
export function without(...names: string[]): FlatPsd {
  return psdFrom(GOOD_ORDER.filter((n) => !names.includes(n)));
}
