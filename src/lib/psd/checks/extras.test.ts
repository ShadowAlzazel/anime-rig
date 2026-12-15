import { describe, expect, it } from 'vitest';
import { goodPsd, layer } from '../flat.testing';
import { layerState } from './layer-state';
import { extras, MAX_SWINGS } from './extras';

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
  it('accepts a hidden swing over a visible layer', () => {
    const psd = withExtras(hidden('swing front_hair attach=head max=20'));
    expect(extras.run(psd)).toEqual([]);
    expect(layerState.run(psd)).toEqual([]);
  });
  it('rejects swings naming no layer, a hidden layer, or one layer twice, and empty swings', () => {
    const msgs = extras
      .run(
        withExtras(
          hidden('swing cape'),
          hidden('swing brow_l'),
          hidden('swing brow_l hz=2'),
          layer('ghost', { visible: false }),
          hidden('swing ghost'),
          layer('swing body', { visible: false, hasPixels: false }),
        ),
      )
      .map((i) => i.message)
      .join(' | ');
    expect(msgs).toContain('no layer has that name');
    expect(msgs).toContain('2 swing layers for "brow_l"');
    expect(msgs).toContain('which is hidden');
    expect(msgs).toContain('needs pixels');
  });
  it('caps swings at what LivLiv plays', () => {
    const names = Array.from({ length: MAX_SWINGS + 1 }, (_, i) => 'part_' + i);
    const psd = withExtras(
      ...names.map((n) => layer(n)),
      ...names.map((n) => hidden('swing ' + n)),
    );
    expect(extras.run(psd).map((i) => i.message)).toContain(
      MAX_SWINGS + 1 + ' swing layers; LivLiv plays ' + MAX_SWINGS + ' ropes at most',
    );
  });
});
