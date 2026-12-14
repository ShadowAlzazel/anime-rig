import { describe, expect, it } from 'vitest';
import { goodPsd } from '../flat.testing';
import { canvasSize } from './canvas-size';

describe('canvas-size', () => {
  it('accepts a normal canvas', () => {
    expect(canvasSize.run(goodPsd())).toEqual([]);
    expect(canvasSize.run(goodPsd({ width: 4096, height: 4096 }))).toEqual([]);
  });
  it('rejects a canvas over this repo limit', () => {
    const issues = canvasSize.run(goodPsd({ width: 5000 }));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('repo');
  });
  it('rejects a canvas over the LivLiv hard limit with the stronger message', () => {
    expect(canvasSize.run(goodPsd({ height: 9000 }))[0]?.message).toContain('hard limit');
  });
  it('rejects a canvas that is too small', () => {
    expect(canvasSize.run(goodPsd({ width: 100 }))[0]?.message).toContain('below the minimum');
  });
});
