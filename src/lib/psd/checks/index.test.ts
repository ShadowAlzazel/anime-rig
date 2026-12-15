import { describe, expect, it } from 'vitest';
import { checks } from './index';

describe('check registry', () => {
  it('has unique kebab-case ids and descriptions', () => {
    const ids = checks.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of checks) {
      expect(c.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(c.description.length).toBeGreaterThan(10);
    }
  });
  it('contains the documented checks', () => {
    expect(checks.map((c) => c.id)).toEqual([
      'color-format',
      'canvas-size',
      'layer-budget',
      'required-parts',
      'role-mapping',
      'lr-pairs',
      'z-order',
      'layer-state',
      'canvas-bounds',
      'blend-mode',
      'extras',
    ]);
  });
});
