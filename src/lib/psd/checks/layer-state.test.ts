import { describe, expect, it } from 'vitest';
import { goodPsd } from '../flat.testing';
import { layerState } from './layer-state';

const edit = (name: string, patch: Record<string, unknown>) => {
  const psd = goodPsd();
  for (const l of psd.layers) if (l.name === name) Object.assign(l, patch);
  return psd;
};

describe('layer-state', () => {
  it('accepts a good character', () => {
    expect(layerState.run(goodPsd())).toEqual([]);
  });
  it('flags an empty required layer as an error', () => {
    const issues = layerState.run(edit('face', { hasPixels: false }));
    expect(issues[0]).toMatchObject({ severity: 'error', layer: 'face' });
    expect(issues[0]?.message).toContain('required');
  });
  it('flags a zero-size layer', () => {
    expect(layerState.run(edit('blush', { width: 0 }))[0]?.message).toContain('empty');
  });
  it('flags a hidden required layer as an error', () => {
    expect(layerState.run(edit('mouth_closed', { visible: false }))[0]).toMatchObject({
      severity: 'error',
    });
  });
  it('only warns about a hidden optional layer', () => {
    expect(layerState.run(edit('blush', { visible: false }))[0]).toMatchObject({
      severity: 'warn',
    });
  });
  it('flags a fully transparent required layer', () => {
    expect(layerState.run(edit('face', { opacity: 0 }))[0]?.message).toContain('opacity');
  });
});
