import { describe, expect, it } from 'vitest';
import { goodPsd, layer } from '../flat.testing';
import { layerState } from './layer-state';
import { extras } from './extras';

const withExtras = (...layers: ReturnType<typeof layer>[]) => {
  const psd = goodPsd();
  psd.layers.push(...layers);
  return psd;
};
const hidden = (name: string) => layer(name, { visible: false });

describe('extras', () => {
  it('accepts hidden expression patches, their brows and one soft mass', () => {
    const psd = withExtras(
      hidden('expr_angry'),
      hidden('expr_angry_brows'),
      hidden('soft_mass max=12'),
    );
    expect(extras.run(psd)).toEqual([]);
    expect(layerState.run(psd)).toEqual([]);
    expect(psd.layers.at(-1)?.role).toBe('extra');
  });
  it('rejects a visible extra', () => {
    expect(extras.run(withExtras(layer('expr_angry')))[0]?.message).toContain('hidden');
  });
  it('rejects brows without a patch, bad ids and two masses', () => {
    const msgs = extras
      .run(
        withExtras(
          hidden('expr_sad_brows'),
          hidden('expr_grumpy'),
          hidden('soft_mass'),
          hidden('soft_mass hz=2'),
        ),
      )
      .map((i) => i.message)
      .join(' | ');
    expect(msgs).toContain('no expr_sad patch');
    expect(msgs).toContain('x_');
    expect(msgs).toContain('2 soft_mass layers');
  });
});
