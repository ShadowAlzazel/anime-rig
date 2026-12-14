import { describe, expect, it } from 'vitest';
import { Z_RULES } from '../convention';
import { GOOD_ORDER, goodPsd, psdFrom } from '../flat.testing';
import { zOrder } from './z-order';

const move = (name: string, to: number) => {
  const names = GOOD_ORDER.filter((n) => n !== name);
  names.splice(to, 0, name);
  return psdFrom(names);
};

describe('z-order', () => {
  it('accepts the good order', () => {
    expect(zOrder.run(goodPsd())).toEqual([]);
  });
  it('flags back hair in front of the face', () => {
    const issues = zOrder.run(move('back_hair', GOOD_ORDER.length - 1));
    expect(issues.some((i) => i.message.startsWith('back-hair-behind-face'))).toBe(true);
  });
  it('flags front hair below the eyes', () => {
    const issues = zOrder.run(move('front_hair', 0));
    expect(issues.some((i) => i.message.startsWith('eyes-behind-front-hair'))).toBe(true);
  });
  it('flags an iris under its eye white, per side', () => {
    const names = [...GOOD_ORDER];
    const a = names.indexOf('eye_l_iris');
    const b = names.indexOf('eye_l_sclera');
    [names[a], names[b]] = [names[b] as string, names[a] as string];
    const issues = zOrder.run(psdFrom(names));
    expect(
      issues.some((i) => i.message.startsWith('sclera-behind-iris') && i.layer === 'eye_l_sclera'),
    ).toBe(true);
  });
  it('does not compare one iris with the other eye white', () => {
    const psd = psdFrom([
      'back_hair',
      'body',
      'face',
      'eye_r_sclera',
      'eye_r_iris',
      'eye_l_sclera',
      'eye_l_iris',
    ]);
    expect(zOrder.run(psd).filter((i) => i.message.startsWith('sclera-behind-iris'))).toEqual([]);
  });
  it('detects any random shuffle that violates a rule (seeded property test)', () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let trial = 0; trial < 200; trial++) {
      const names = [...GOOD_ORDER];
      for (let i = names.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [names[i], names[j]] = [names[j] as string, names[i] as string];
      }
      const psd = psdFrom(names);
      const violates = Z_RULES.some((rule) =>
        psd.layers.some((lo) =>
          psd.layers.some(
            (up) =>
              rule.below(lo.role) &&
              rule.above(up.role) &&
              lo.index > up.index &&
              (!rule.sameSide || lo.role.includes('_l') === up.role.includes('_l')),
          ),
        ),
      );
      expect(zOrder.run(psd).length > 0).toBe(violates);
    }
  });
});
