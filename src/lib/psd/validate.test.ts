import { describe, expect, it } from 'vitest';
import { createSampleLayers, encodePsd } from './sample-character';
import type { SampleLayer } from './sample-character';
import { validateFlatPsd, validatePsdBytes } from './validate';
import { goodPsd } from './flat.testing';

const base = createSampleLayers();
const edit = (name: string, patch: Partial<SampleLayer>) =>
  base.map((l) => (l.name === name ? { ...l, ...patch } : l));
const drop = (...names: string[]) => base.filter((l) => !names.includes(l.name));
const rename = (from: string, to: string) => edit(from, { name: to });
const failing = (layers: SampleLayer[], options?: { width?: number; height?: number }) =>
  validatePsdBytes(encodePsd(layers, options));
const has = (
  report: ReturnType<typeof failing>,
  check: string,
  severity: 'error' | 'warn' = 'error',
) => report.issues.some((i) => i.check === check && i.severity === severity);

describe('good fixture', () => {
  it('passes with no issues', () => {
    const report = failing(base);
    expect(report.issues).toEqual([]);
    expect(report).toMatchObject({ ok: true, errors: 0, warnings: 0, layerCount: 20 });
    expect(report.canvas).toEqual({ width: 1024, height: 1280 });
  });
  it('reports how LivLiv classifies every layer', () => {
    const report = failing(base);
    expect(report.roles).toContainEqual({ layer: 'eye_l_iris', role: 'eye_l_iris' });
    expect(report.roles.some((r) => r.role === 'unknown')).toBe(false);
  });
});

describe('bad fixtures', () => {
  it('missing eye (right iris)', () => {
    const report = failing(drop('eye_r_iris'));
    expect(report.ok).toBe(false);
    expect(has(report, 'required-parts')).toBe(true);
    expect(has(report, 'lr-pairs')).toBe(true);
  });
  it('renamed layer LivLiv does not understand', () => {
    const report = failing(rename('face', 'Layer 4'));
    expect(has(report, 'required-parts')).toBe(true);
    expect(has(report, 'role-mapping', 'warn')).toBe(true);
  });
  it('front hair at the bottom of the stack', () => {
    const hair = base.find((l) => l.name === 'front_hair') as SampleLayer;
    const report = failing([hair, ...base.filter((l) => l !== hair)]);
    expect(has(report, 'z-order')).toBe(true);
  });
  it('back hair above the face', () => {
    const hair = base.find((l) => l.name === 'back_hair') as SampleLayer;
    const report = failing([...base.filter((l) => l !== hair), hair]);
    expect(report.issues.some((i) => i.message.startsWith('back-hair-behind-face'))).toBe(true);
  });
  it('hidden required layer', () => {
    const report = failing(edit('mouth_closed', { hidden: true }));
    expect(report.issues.find((i) => i.check === 'layer-state')).toMatchObject({
      severity: 'error',
      layer: 'mouth_closed',
    });
  });
  it('empty required layer', () => {
    const report = failing(
      edit('face', {
        data: new Uint8ClampedArray(base.find((l) => l.name === 'face')?.data.length ?? 0),
      }),
    );
    expect(report.issues.find((i) => i.check === 'layer-state')).toMatchObject({
      severity: 'error',
      layer: 'face',
    });
  });
  it('canvas too large', () => {
    const report = failing(base, { width: 4200, height: 1280 });
    expect(has(report, 'canvas-size')).toBe(true);
  });
  it('unsupported blend mode only warns', () => {
    const report = failing(edit('blush', { blendMode: 'overlay' }));
    expect(report.ok).toBe(true);
    expect(has(report, 'blend-mode', 'warn')).toBe(true);
  });
  it('not a PSD at all', () => {
    const report = validatePsdBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
    expect(report).toMatchObject({ ok: false, errors: 1 });
    expect(report.issues[0]?.check).toBe('readable');
  });
});

describe('validateFlatPsd', () => {
  it('counts errors and warnings separately and accepts custom checks', () => {
    const report = validateFlatPsd(goodPsd(), [
      { id: 'a', description: 'x', run: () => [{ check: 'a', severity: 'error', message: 'bad' }] },
      { id: 'b', description: 'y', run: () => [{ check: 'b', severity: 'warn', message: 'meh' }] },
    ]);
    expect(report).toMatchObject({ ok: false, errors: 1, warnings: 1 });
  });
});
