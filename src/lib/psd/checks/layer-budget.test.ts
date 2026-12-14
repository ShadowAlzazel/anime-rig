import { describe, expect, it } from 'vitest';
import { goodPsd, layer } from '../flat.testing';
import { layerBudget } from './layer-budget';

describe('layer-budget', () => {
  it('accepts a normal character', () => {
    expect(layerBudget.run(goodPsd())).toEqual([]);
  });
  it('rejects more than 512 layers', () => {
    const psd = goodPsd();
    psd.layers = Array.from({ length: 513 }, (_, i) =>
      layer('part_' + i, { index: i, width: 1, height: 1 }),
    );
    expect(layerBudget.run(psd)[0]?.message).toContain('513 layers');
  });
  it('rejects a pixel budget over 64 Mi texels', () => {
    const psd = goodPsd();
    psd.layers = [
      layer('face', { width: 8192, height: 8192 }),
      layer('body', { width: 8192, height: 8192 }),
    ];
    expect(layerBudget.run(psd)[0]?.message).toContain('texels');
  });
});
