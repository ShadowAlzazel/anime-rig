import { describe, expect, it } from 'vitest';
import { parseExtra, SWING_DEFAULTS } from './extras';

describe('parseExtra', () => {
  it('leaves ordinary layers alone', () => {
    expect(parseExtra('face')).toBeUndefined();
    expect(parseExtra('eye_l_iris')).toBeUndefined();
  });
  it('reads expression patches and their brows', () => {
    expect(parseExtra('expr_angry')).toEqual({ kind: 'expr', id: 'angry', brows: false });
    expect(parseExtra('expr_angry_brows')).toEqual({ kind: 'expr', id: 'angry', brows: true });
    expect(parseExtra('expr_x_snarl')).toEqual({ kind: 'expr', id: 'x_snarl', brows: false });
  });
  it('rejects ids that are neither standard nor x_', () => {
    const e = parseExtra('expr_grumpy');
    expect(e?.kind).toBe('invalid');
    expect(e?.kind === 'invalid' && e.reason).toContain('x_');
    expect(parseExtra('expr_Angry')?.kind).toBe('invalid');
  });
  it('reads soft_mass settings', () => {
    const e = parseExtra('soft_mass max=16 hz=2.4 head=0.5,0.3,0.2 top=640:720 pin=1,2,3,4,10,60');
    expect(e).toEqual({
      kind: 'mass',
      settings: {
        fields: { max: 16, hz: 2.4 },
        head: [0.5, 0.3, 0.2],
        top: [640, 720],
        pins: [
          {
            line: [
              [1, 2],
              [3, 4],
            ],
            near: 10,
            far: 60,
          },
        ],
      },
    });
    expect(parseExtra('soft_mass')).toEqual({ kind: 'mass', settings: { fields: {}, pins: [] } });
  });
  it('rejects soft_mass settings out of range or unknown', () => {
    expect(parseExtra('soft_mass hz=9')?.kind).toBe('invalid');
    expect(parseExtra('soft_mass wobble=1')?.kind).toBe('invalid');
    expect(parseExtra('soft_mass max=')?.kind).toBe('invalid');
    expect(parseExtra('soft_mass top=5:5')?.kind).toBe('invalid');
  });
  it('reads a swing: its layer, defaults, and settings in physical words', () => {
    expect(parseExtra('swing front_hair_c')).toEqual({
      kind: 'swing',
      settings: { target: 'front_hair_c', ...SWING_DEFAULTS },
    });
    const e = parseExtra(
      'swing cape_r attach=body hz=1.1:0.7 damp=0.4 weight=1.3 gravity=0.8 max=45 wind=0.2 wind_hz=0.4 root=top points=6 reach=300 soft=90',
    );
    expect(e).toEqual({
      kind: 'swing',
      settings: {
        target: 'cape_r',
        attach: 'body',
        hz: [1.1, 0.7],
        damp: 0.4,
        weight: 1.3,
        gravity: 0.8,
        max: 45,
        wind: 0.2,
        windHz: 0.4,
        root: 'top',
        points: 6,
        reach: 300,
        soft: 90,
      },
    });
    expect(parseExtra('swing ahoge hz=2 root=bottom')).toMatchObject({
      settings: { hz: [2, 2], root: 'bottom' },
    });
  });
  it('rejects a swing without its layer, or with settings out of range or unknown', () => {
    const reason = (name: string) => {
      const e = parseExtra(name);
      return e?.kind === 'invalid' ? e.reason : 'valid';
    };
    expect(reason('swing')).toContain('name of the layer');
    expect(reason('swing bow hz=9')).toContain('hz=');
    expect(reason('swing bow hz=1:2:3')).toContain('hz=');
    expect(reason('swing bow attach=arm')).toContain('attach=head');
    expect(reason('swing bow root=middle')).toContain('root=top');
    expect(reason('swing bow wobble=1')).toContain('not a swing setting');
    expect(reason('swing bow gravity=2')).toContain('0 to 1');
    expect(reason('swing bow loose')).toContain('key=value');
    expect(parseExtra('swinging_lamp')).toBeUndefined();
  });
});
