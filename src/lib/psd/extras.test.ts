import { describe, expect, it } from 'vitest';
import { parseExtra } from './extras';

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
});
