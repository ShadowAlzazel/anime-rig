import { describe, expect, it } from 'vitest';
import { goodPsd } from '../flat.testing';
import { blendMode } from './blend-mode';

describe('blend-mode', () => {
  it('accepts the modes LivLiv keeps', () => {
    for (const mode of ['normal', 'multiply', 'screen', 'linear dodge']) {
      const psd = goodPsd();
      if (psd.layers[0]) psd.layers[0].blendMode = mode;
      expect(blendMode.run(psd)).toEqual([]);
    }
  });
  it('warns about overlay, which LivLiv draws as normal', () => {
    const psd = goodPsd();
    if (psd.layers[0]) psd.layers[0].blendMode = 'overlay';
    expect(blendMode.run(psd)[0]).toMatchObject({ severity: 'warn' });
  });
});
