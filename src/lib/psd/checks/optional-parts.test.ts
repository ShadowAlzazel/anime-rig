import { describe, expect, it } from 'vitest';
import { OPTIONAL_PARTS, Z_RULES } from '../convention';
import { classifyLayer } from '../flatten';
import { GOOD_ORDER, layer, psdFrom } from '../flat.testing';
import { lrPairs } from './lr-pairs';
import { roleMapping } from './role-mapping';
import { zOrder } from './z-order';

/** The good character with extra layers inserted at given positions (bottom to top). */
function withLayers(inserts: { name: string; before?: string; after?: string }[]) {
  const names: string[] = [...GOOD_ORDER];
  for (const ins of inserts) {
    if (ins.before !== undefined) names.splice(names.indexOf(ins.before), 0, ins.name);
    else if (ins.after !== undefined) names.splice(names.indexOf(ins.after) + 1, 0, ins.name);
    else names.push(ins.name);
  }
  return psdFrom(names);
}

const zIds = (psd: ReturnType<typeof psdFrom>) =>
  zOrder.run(psd).map((i) => i.message.split(':')[0]);

describe('optional layer names are classified by LivLiv as expected', () => {
  it.each([
    ['blush', 'blush'],
    ['cheek', 'blush'],
    ['cheeks', 'blush'],
    ['nose', 'nose'],
    ['shine L', 'eye_l_shine'],
    ['highlight R', 'eye_r_shine'],
    ['closed eye L', 'eye_l_closed'],
    ['closed eye R', 'eye_r_closed'],
    ['eye closed', 'eye_closed_both'],
    ['teeth', 'mouth_teeth'],
    ['tongue', 'mouth_tongue'],
    ['lips', 'mouth_lip'],
    ['mouth smile', 'mouth_smile'],
    ['cat ear L', 'ear_l'],
    ['ear R', 'ear_r'],
    ['tail', 'tail'],
    ['side hair L', 'side_hair_l'],
    ['side hair R', 'side_hair_r'],
  ])('%s -> %s', (name, role) => {
    expect(classifyLayer(name, '')).toBe(role);
  });

  it.each([
    ['fang', 'unknown'],
    ['fangs', 'unknown'],
    ['highlight', 'unknown'],
  ])('%s is not recognised by LivLiv (%s)', (name, role) => {
    expect(classifyLayer(name, '')).toBe(role);
  });

  it('lists the optional parts in the convention', () => {
    expect(OPTIONAL_PARTS.length).toBeGreaterThanOrEqual(10);
  });
});

describe('optional parts in a good position pass', () => {
  it('accepts blush and nose on the face (the sample already has blush)', () => {
    expect(zOrder.run(withLayers([{ name: 'nose', after: 'face' }]))).toEqual([]);
  });
  it('accepts eye highlights between the iris and the lashes', () => {
    expect(
      zOrder.run(
        withLayers([
          { name: 'eye_l_shine', before: 'eye_l_lashes' },
          { name: 'eye_r_shine', before: 'eye_l_lashes' },
        ]),
      ),
    ).toEqual([]);
  });
  it('accepts closed-eye layers on the face, below the front hair', () => {
    expect(
      zOrder.run(
        withLayers([
          { name: 'eye_l_closed', after: 'face' },
          { name: 'eye_r_closed', after: 'face' },
          { name: 'eye closed', after: 'face' },
        ]),
      ),
    ).toEqual([]);
  });
  it('accepts ears between the back hair and the front hair', () => {
    expect(
      zOrder.run(
        withLayers([
          { name: 'ear_l', after: 'back_hair' },
          { name: 'ear_r', after: 'back_hair' },
        ]),
      ),
    ).toEqual([]);
  });
  it('accepts a tail at the very back', () => {
    expect(zOrder.run(withLayers([{ name: 'tail', before: 'back_hair' }]))).toEqual([]);
  });
  it('accepts side hair in front of the face', () => {
    expect(
      zOrder.run(
        withLayers([
          { name: 'side_hair_l', after: 'face' },
          { name: 'side_hair_r', after: 'face' },
        ]),
      ),
    ).toEqual([]);
  });
  it('accepts teeth and tongue with the mouth', () => {
    expect(
      zOrder.run(
        withLayers([
          { name: 'teeth', after: 'mouth_open' },
          { name: 'tongue', after: 'mouth_open' },
        ]),
      ),
    ).toEqual([]);
  });
});

describe('optional parts in a bad position fail z-order', () => {
  it.each([
    ['blush', { name: 'blush', before: 'face' }, 'face-behind-blush-nose'],
    ['nose', { name: 'nose', before: 'face' }, 'face-behind-blush-nose'],
    ['closed eyes', { name: 'eye_l_closed', before: 'face' }, 'face-behind-closed-eyes'],
    ['closed eyes above front hair', { name: 'eye_r_closed' }, 'closed-eyes-behind-front-hair'],
    ['ear behind back hair', { name: 'ear_l', before: 'back_hair' }, 'back-hair-behind-ears'],
    ['ear above front hair', { name: 'ear_r' }, 'ears-behind-front-hair'],
    ['tail in front', { name: 'tail' }, 'tail-behind-back-hair'],
    ['side hair behind the face', { name: 'side_hair_l', before: 'face' }, 'face-behind-side-hair'],
    ['teeth above front hair', { name: 'teeth' }, 'mouth-inside-behind-front-hair'],
    ['highlight above front hair', { name: 'eye_l_shine' }, 'shine-behind-front-hair'],
  ] as const)('%s', (_label, insert, rule) => {
    expect(zIds(withLayers([insert]))).toContain(rule);
  });

  it('flags a highlight drawn under its iris, per side', () => {
    const psd = withLayers([
      { name: 'eye_l_shine', before: 'eye_l_iris' },
      { name: 'eye_r_shine', before: 'eye_l_lashes' },
    ]);
    const issues = zOrder.run(psd).filter((i) => i.message.startsWith('iris-behind-shine'));
    expect(issues.map((i) => i.layer)).toEqual(['eye_l_iris']);
  });

  it('flags a highlight drawn over its lashes, per side', () => {
    const psd = withLayers([
      { name: 'eye_r_shine', after: 'eye_r_lashes' },
      { name: 'eye_l_shine', before: 'eye_l_lashes' },
    ]);
    const issues = zOrder.run(psd).filter((i) => i.message.startsWith('shine-behind-lashes'));
    expect(issues.map((i) => i.layer)).toEqual(['eye_r_shine']);
  });

  it('does not compare one eye highlight with the other eye iris', () => {
    const psd = psdFrom([
      'back_hair',
      'body',
      'face',
      'eye_l_sclera',
      'eye_l_iris',
      'eye_l_shine',
      'eye_r_sclera',
      'eye_r_iris',
      'eye_r_shine',
    ]);
    expect(zOrder.run(psd)).toEqual([]);
  });
});

describe('L/R pairs of optional parts', () => {
  const paired = (names: string[]) => {
    const psd = withLayers(names.map((name) => ({ name, after: 'face' })));
    for (const l of psd.layers) {
      if (/(_l(_|$)| L$)/.test(l.name)) l.left = 300;
      if (/(_r(_|$)| R$)/.test(l.name)) l.left = 584;
    }
    return psd;
  };
  it.each([
    ['ear_l', 'ear_r'],
    ['side_hair_l', 'side_hair_r'],
    ['eye_l_closed', 'eye_r_closed'],
    ['eye_l_shine', 'eye_r_shine'],
  ])('accepts a matched %s / %s pair', (l, r) => {
    expect(lrPairs.run(paired([l, r]))).toEqual([]);
  });
  it.each([
    ['ear_l', 'ear_r'],
    ['side_hair_l', 'side_hair_r'],
    ['eye_l_closed', 'eye_r_closed'],
  ])('flags %s without %s', (l, r) => {
    const issues = lrPairs.run(paired([l]));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ severity: 'error', layer: l });
    expect(issues[0]?.message).toContain(r);
  });
  it('does not ask for a partner for the single both-eyes closed layer or for blush', () => {
    expect(lrPairs.run(paired(['eye closed']))).toEqual([]);
    expect(lrPairs.run(paired([]))).toEqual([]);
  });
  it('flags a pair that sits at the same horizontal position', () => {
    const psd = paired(['ear_l', 'ear_r']);
    for (const l of psd.layers) if (l.name === 'ear_r') l.left = 300;
    expect(lrPairs.run(psd).some((i) => i.message.includes('same horizontal position'))).toBe(true);
  });
});

describe('unrecognised optional names', () => {
  it('warns about fang, which LivLiv does not map', () => {
    const psd = withLayers([{ name: 'fang', after: 'mouth_open' }]);
    expect(roleMapping.run(psd).some((i) => i.layer === 'fang' && i.severity === 'warn')).toBe(
      true,
    );
  });
  it('a layer LivLiv cannot name is not treated as a known optional part', () => {
    expect(layer('fang').role).toBe('unknown');
  });
});

describe('z rule ids stay unique after adding optional parts', () => {
  it('has unique ids', () => {
    expect(new Set(Z_RULES.map((r) => r.id)).size).toBe(Z_RULES.length);
  });
});
