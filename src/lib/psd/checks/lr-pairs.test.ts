import { describe, expect, it } from 'vitest';
import { GOOD_ORDER, goodPsd, psdFrom, without } from '../flat.testing';
import { lrPairs } from './lr-pairs';

describe('lr-pairs', () => {
  it('accepts matched pairs', () => {
    expect(lrPairs.run(goodPsd())).toEqual([]);
  });
  it('flags a left part with no right partner', () => {
    const issues = lrPairs.run(without('eye_r_iris'));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ severity: 'error', layer: 'eye_l_iris' });
  });
  it('flags a right part with no left partner', () => {
    const issues = lrPairs.run(without('brow_l'));
    expect(issues[0]?.message).toContain('brow_l');
  });
  it('flags both sides sitting at the same horizontal position', () => {
    const psd = goodPsd();
    for (const l of psd.layers) if (l.name === 'brow_r') l.left = 300;
    expect(lrPairs.run(psd).some((i) => i.message.includes('same horizontal position'))).toBe(true);
  });
  it('warns when a pair differs a lot in size', () => {
    const psd = goodPsd();
    for (const l of psd.layers) if (l.name === 'eye_r_sclera') l.width = 700;
    const issues = lrPairs.run(psd);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe('warn');
  });
  it('ignores sideless parts', () => {
    expect(
      lrPairs.run(psdFrom(GOOD_ORDER.filter((n) => !n.includes('_l') && !n.includes('_r')))),
    ).toEqual([]);
  });
});
