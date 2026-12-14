import { describe, expect, it } from 'vitest';
import { REQUIRED_PARTS, SINGULAR_ROLES, Z_RULES, counterpartRole, sideOf } from './convention';

describe('sideOf', () => {
  it('reads the side token of a role', () => {
    expect(sideOf('eye_l_iris')).toBe('l');
    expect(sideOf('brow_r')).toBe('r');
    expect(sideOf('eye_l')).toBe('l');
  });
  it('gives undefined for roles with no side', () => {
    expect(sideOf('face')).toBeUndefined();
    expect(sideOf('front_hair')).toBeUndefined();
    expect(sideOf('mouth_closed')).toBeUndefined();
  });
});

describe('counterpartRole', () => {
  it('flips l and r', () => {
    expect(counterpartRole('eye_l_iris')).toBe('eye_r_iris');
    expect(counterpartRole('brow_r')).toBe('brow_l');
    expect(counterpartRole('side_hair_l')).toBe('side_hair_r');
  });
  it('gives undefined for sideless roles', () => {
    expect(counterpartRole('face')).toBeUndefined();
  });
});

describe('convention tables', () => {
  it('has unique required part ids and z rule ids', () => {
    expect(new Set(REQUIRED_PARTS.map((p) => p.id)).size).toBe(REQUIRED_PARTS.length);
    expect(new Set(Z_RULES.map((r) => r.id)).size).toBe(Z_RULES.length);
  });
  it('has every singular role as a required part role', () => {
    const required = new Set(REQUIRED_PARTS.flatMap((p) => p.roles));
    for (const role of SINGULAR_ROLES.filter((r) => r !== 'neck'))
      expect(required.has(role)).toBe(true);
  });
  it('orders back hair behind the face and front hair above the eyes', () => {
    const backHair = Z_RULES.find((r) => r.id === 'back-hair-behind-face');
    expect(backHair?.below('back_hair')).toBe(true);
    expect(backHair?.above('face')).toBe(true);
    const front = Z_RULES.find((r) => r.id === 'eyes-behind-front-hair');
    expect(front?.below('eye_l_iris')).toBe(true);
    expect(front?.above('front_hair')).toBe(true);
  });
});
