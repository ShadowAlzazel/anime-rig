import { describe, expect, it } from 'vitest';
import { GOOD_ORDER, goodPsd, psdFrom } from '../flat.testing';
import { roleMapping } from './role-mapping';

describe('role-mapping', () => {
  it('accepts a good character', () => {
    expect(roleMapping.run(goodPsd())).toEqual([]);
  });
  it('warns about layers LivLiv cannot name', () => {
    const issues = roleMapping.run(psdFrom([...GOOD_ORDER, 'Layer 7']));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ severity: 'warn', layer: 'Layer 7' });
  });
  it('warns about duplicated one-of-a-kind parts', () => {
    const issues = roleMapping.run(psdFrom([...GOOD_ORDER, 'face']));
    expect(issues.some((i) => i.message.includes('"face"'))).toBe(true);
  });
});
