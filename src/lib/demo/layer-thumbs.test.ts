import { describe, expect, it } from 'vitest';
import { modelBoxToCanvas } from './layer-thumbs';

describe('modelBoxToCanvas', () => {
  it('inverts a scaled, shifted canvas-to-model mapping', () => {
    // canvas px -> model px: model = canvas * 2 + (10, 20)
    const c2m = (x: number, y: number): [number, number] => [x * 2 + 10, y * 2 + 20];
    expect(modelBoxToCanvas(c2m, { x: 30, y: 60, w: 40, h: 20 })).toEqual({
      x: 10,
      y: 20,
      w: 20,
      h: 10,
    });
  });
  it('gives undefined when the mapping is degenerate', () => {
    expect(modelBoxToCanvas(() => [0, 0], { x: 0, y: 0, w: 1, h: 1 })).toBeUndefined();
  });
});
