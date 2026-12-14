import { describe, expect, it } from 'vitest';
import { STEPS, formatSummary, isPass, runSteps, selectSteps, tail } from './check-lib';
import type { Step, StepRunner } from './check-lib';

const step = (id: string, fast = true): Step => ({
  id,
  label: id + ' label',
  command: id,
  args: [],
  fast,
});
const runner =
  (failing: string[] = []): StepRunner =>
  async (s) => ({
    ok: !failing.includes(s.id),
    output: 'output of ' + s.id,
  });
const clock = () => {
  let t = 0;
  return () => (t += 1000);
};

describe('STEPS', () => {
  it('runs format, lint, types, tests, rules in that order', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['format', 'lint', 'types', 'test', 'rules']);
  });
  it('selects the cheap steps for the pre-commit hook', () => {
    expect(selectSteps('fast').map((s) => s.id)).toEqual(['format', 'lint', 'rules']);
    expect(selectSteps('full')).toHaveLength(5);
  });
});

describe('runSteps', () => {
  it('runs everything when all pass', async () => {
    const outcomes = await runSteps([step('a'), step('b')], runner(), { now: clock() });
    expect(outcomes.map((o) => o.status)).toEqual(['pass', 'pass']);
    expect(outcomes[0]?.ms).toBe(1000);
    expect(isPass(outcomes)).toBe(true);
  });
  it('stops at the first failure and skips the rest (fail-fast)', async () => {
    const ran: string[] = [];
    const outcomes = await runSteps([step('a'), step('b'), step('c')], async (s) => {
      ran.push(s.id);
      return { ok: s.id !== 'b', output: 'boom' };
    });
    expect(ran).toEqual(['a', 'b']);
    expect(outcomes.map((o) => o.status)).toEqual(['pass', 'fail', 'skipped']);
    expect(isPass(outcomes)).toBe(false);
  });
  it('reports each start', async () => {
    const started: string[] = [];
    await runSteps([step('a'), step('b')], runner(), {
      onStart: (s, i, n) => started.push(s.id + ':' + (i + 1) + '/' + n),
    });
    expect(started).toEqual(['a:1/2', 'b:2/2']);
  });
});

describe('formatSummary', () => {
  it('prints an unmistakable PASS', async () => {
    const text = formatSummary(
      await runSteps([step('a'), step('b')], runner(), { now: clock() }),
      'full',
    );
    expect(text).toContain('PASS  a');
    expect(text).toContain('RESULT: PASS - all 2 steps passed. Definition of done is met.');
  });
  it('prints FAIL with the failing step output and says NOT DONE', async () => {
    const text = formatSummary(
      await runSteps([step('a'), step('b'), step('c')], runner(['b'])),
      'full',
    );
    expect(text).toContain('FAIL  b');
    expect(text).toContain('SKIP  c');
    expect(text).toContain('output of b');
    expect(text).toContain('RESULT: FAIL - step "b" failed. NOT DONE.');
  });
  it('says a fast pass is not done', async () => {
    const text = formatSummary(await runSteps([step('a')], runner()), 'fast');
    expect(text).toContain('FAST PASS');
    expect(text).toContain('NOT done');
  });
});

describe('tail', () => {
  it('keeps short output as is and truncates long output from the top', () => {
    expect(tail('a\nb\n')).toBe('a\nb');
    const long = Array.from({ length: 100 }, (_, i) => 'line' + i).join('\n');
    const out = tail(long, 10);
    expect(out).toContain('90 earlier lines omitted');
    expect(out).toContain('line99');
    expect(out).not.toContain('line50');
  });
});
