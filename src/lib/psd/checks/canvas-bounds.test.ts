import { describe, expect, it } from 'vitest';
import { goodPsd } from '../flat.testing';
import { canvasBounds } from './canvas-bounds';

const edit = (patch: Record<string, unknown>) => {
  const psd = goodPsd();
  Object.assign(psd.layers[0] ?? {}, patch);
  return psd;
};

describe('canvas-bounds', () => {
  it('accepts layers inside the canvas', () => {
    expect(canvasBounds.run(goodPsd())).toEqual([]);
  });
  it('warns when a layer hangs over the edge', () => {
    expect(canvasBounds.run(edit({ left: -20 }))[0]).toMatchObject({ severity: 'warn' });
  });
  it('errors when a layer is entirely outside', () => {
    expect(canvasBounds.run(edit({ left: 5000 }))[0]).toMatchObject({ severity: 'error' });
  });
  it('leaves empty layers to the layer-state check', () => {
    expect(canvasBounds.run(edit({ left: 5000, hasPixels: false }))).toEqual([]);
  });
});
