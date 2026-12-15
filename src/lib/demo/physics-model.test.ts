import { describe, expect, it } from 'vitest';
import { SWING_DEFAULTS } from '../psd/extras';
import type { SwingSettings } from '../psd/extras';
import {
  clampTuning,
  distanceToRope,
  retuneMass,
  retuneSwings,
  ropeFromSilhouette,
  swingChain,
  swingsOf,
  RIG_KEY,
} from './physics-model';

const silhouette = (w: number, h: number, paint: (x: number, y: number) => boolean) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (paint(x, y)) data[(y * w + x) * 4 + 3] = 255;
  return { width: w, height: h, data };
};
const settings = (over: Partial<SwingSettings> = {}): SwingSettings => ({
  target: 'cape',
  ...SWING_DEFAULTS,
  ...over,
});

describe('ropeFromSilhouette', () => {
  // a 20 px wide strip leaning right as it goes down: x from 10..30 at the top to 50..70 at the bottom
  const strip = silhouette(80, 100, (x, y) => x >= 10 + y * 0.4 && x < 30 + y * 0.4);
  it('runs from the root edge to the tip through the middle of the silhouette', () => {
    const rope = ropeFromSilhouette({ left: 100, top: 200, image: strip }, 'top', 5);
    expect(rope?.points).toHaveLength(5);
    const pts = rope?.points ?? [];
    expect(pts[0]?.[1]).toBe(200);
    expect(pts[4]?.[1]).toBe(298);
    expect(pts[0]?.[0]).toBeGreaterThan(117);
    expect(pts[0]?.[0]).toBeLessThan(123);
    expect(pts[4]?.[0]).toBeGreaterThan(155);
    // every pixel of the strip is within its reach of the rope
    expect(rope?.reach).toBeGreaterThanOrEqual(10);
    expect(rope?.reach).toBeLessThan(25);
  });
  it('starts from the side the root is on', () => {
    const up = ropeFromSilhouette({ left: 0, top: 0, image: strip }, 'bottom', 3);
    expect(up?.points[0]?.[1]).toBe(98);
    const side = ropeFromSilhouette({ left: 0, top: 0, image: strip }, 'right', 3);
    expect(side?.points[0]?.[0]).toBeGreaterThan(side?.points[2]?.[0] ?? Infinity);
  });
  it('bridges gaps in the silhouette and refuses one too small', () => {
    const gappy = silhouette(20, 100, (x, y) => (y < 30 || y > 70) && x >= 5 && x < 15);
    expect(ropeFromSilhouette({ left: 0, top: 0, image: gappy }, 'top', 5)?.points).toHaveLength(5);
    expect(
      ropeFromSilhouette({ left: 0, top: 0, image: silhouette(5, 5, () => true) }, 'top', 5),
    ).toBeUndefined();
    expect(
      ropeFromSilhouette({ left: 0, top: 0, image: silhouette(9, 9, () => false) }, 'top', 5),
    ).toBeUndefined();
  });
});

describe('distanceToRope', () => {
  it('measures to the nearest segment', () => {
    expect(
      distanceToRope(
        [
          [0, 0],
          [0, 10],
          [10, 10],
        ],
        5,
        5,
      ),
    ).toBe(5);
    expect(
      distanceToRope(
        [
          [0, 0],
          [0, 10],
        ],
        0,
        20,
      ),
    ).toBe(10);
  });
});

describe('swingChain', () => {
  const rope = {
    points: [
      [0, 0],
      [0, 50],
      [0, 100],
    ] as [number, number][],
    reach: 40,
  };
  it("turns frequencies and the damping ratio into the player's spring and damping", () => {
    const c = swingChain(
      'sw_cape',
      rope,
      settings({ hz: [1, 0.5], damp: 0.25, attach: 'body', max: 33, weight: 1.2, gravity: 0.7 }),
    );
    expect(c.k[0]).toBeCloseTo((2 * Math.PI) ** 2, 0);
    expect(c.k[1]).toBeCloseTo(Math.PI ** 2, 0);
    expect(c.damp).toBeCloseTo(2 * 0.25 * Math.PI, 2);
    expect(c).toMatchObject({
      id: 'sw_cape',
      attach: 'body',
      limit: 33,
      drive: 1.2,
      hang: 0.7,
      reach: 40,
      sigma: 24,
    });
    expect(c.points).toEqual(rope.points);
    expect(c.points).not.toBe(rope.points);
  });
  it('keeps a given reach, softness and wind tempo', () => {
    expect(swingChain('a', rope, settings({ reach: 90, soft: 50, windHz: 0.7 }))).toMatchObject({
      reach: 90,
      sigma: 50,
      freq: 0.7,
    });
  });
});

describe('retuneSwings and retuneMass', () => {
  const rope = {
    points: [
      [0, 0],
      [0, 100],
    ] as [number, number][],
    reach: 30,
  };
  const s = settings();
  const model = () => ({
    rig: {
      chains: [swingChain('sw_cape', rope, s)],
      parts: [{ kind: 'mass', id: 'soft_mass', max: 14, hz: 2 }],
    },
    [RIG_KEY]: { swings: [{ id: 'sw_cape', target: 'cape', layerId: 'psd_3', rope, settings: s }] },
  });
  it('rebuilds the chain of a retuned swing, clamped, without touching the input', () => {
    const input = model();
    const out = retuneSwings(input, { cape: { max: 999, damp: 0.5 }, nothing: { max: 1 } });
    const chain = (out.rig as { chains: { limit: number; damp: number }[] }).chains[0];
    expect(chain?.limit).toBe(400);
    expect(swingsOf(out)[0]?.settings).toMatchObject({ max: 400, damp: 0.5 });
    expect(input).toEqual(model());
  });
  it('clamps every tunable field', () => {
    expect(
      clampTuning({ hz: [0, 99], weight: -1, gravity: 3, wind: 9, windHz: 0, reach: 0 }),
    ).toEqual({
      hz: [0.2, 6],
      weight: 0,
      gravity: 1,
      wind: 3,
      windHz: 0.05,
      reach: 1,
    });
  });
  it('retunes the soft mass within its ranges', () => {
    const out = retuneMass(model(), { max: 18, hz: 99 });
    expect((out.rig as { parts: Record<string, unknown>[] }).parts[0]).toMatchObject({
      max: 18,
      hz: 6,
    });
    expect(swingsOf({})).toEqual([]);
  });
});
