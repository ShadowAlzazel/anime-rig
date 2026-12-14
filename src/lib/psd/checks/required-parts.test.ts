import { describe, expect, it } from 'vitest';
import { REQUIRED_PARTS } from '../convention';
import { goodPsd, psdFrom, without } from '../flat.testing';
import { requiredParts } from './required-parts';

describe('required-parts', () => {
  it('accepts a complete character', () => {
    expect(requiredParts.run(goodPsd())).toEqual([]);
  });
  it.each(REQUIRED_PARTS.filter((p) => p.id !== 'mouth').map((p) => p.id))(
    'flags a missing %s',
    (id) => {
      const issues = requiredParts.run(without(id));
      expect(issues.some((i) => i.severity === 'error' && i.message.includes('"' + id + '"'))).toBe(
        true,
      );
    },
  );
  it('flags a missing mouth', () => {
    const issues = requiredParts.run(without('mouth_closed', 'mouth_open'));
    expect(issues.some((i) => i.message.includes('"mouth"'))).toBe(true);
  });
  it('only warns when there is a single mouth frame', () => {
    const issues = requiredParts.run(without('mouth_open'));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe('warn');
  });
  it('accepts a differently named layer when LivLiv understands it', () => {
    const names = [
      'back hair',
      'body',
      'face',
      'eyewhite L',
      'eyewhite R',
      'irides L',
      'irides R',
      'eyelash L',
      'eyelash R',
      'eyebrow L',
      'eyebrow R',
      'mouth',
      'front hair',
    ];
    expect(requiredParts.run(psdFrom(names)).filter((i) => i.severity === 'error')).toEqual([]);
  });
});
