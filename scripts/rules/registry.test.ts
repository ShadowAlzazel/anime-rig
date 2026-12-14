import { describe, expect, it } from 'vitest';
import { rules } from './registry';

describe('rule registry', () => {
  it('has unique kebab-case ids', () => {
    const ids = rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/);
  });
  it('registers the documented rules', () => {
    expect(rules.map((r) => r.id)).toEqual([
      'test-colocation',
      'todo-issue-tag',
      'no-console-log',
      'no-unexplained-suppression',
      'psd-assets-valid',
      'character-credits',
      'rule-hygiene',
      'agents-md-sync',
    ]);
  });
});
