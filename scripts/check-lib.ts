export interface Step {
  id: string;
  label: string;
  command: string;
  args: string[];
  /** also run by "npm run check:fast" (the pre-commit hook) */
  fast: boolean;
}

/** The factory, in order, most automatic first. Fail-fast: the first failing step stops the run. */
export const STEPS: Step[] = [
  {
    id: 'format',
    label: 'format (prettier)',
    command: 'prettier',
    args: ['--check', '.'],
    fast: true,
  },
  { id: 'lint', label: 'lint (eslint)', command: 'eslint', args: ['.'], fast: true },
  {
    id: 'types',
    label: 'types (svelte-check, strict)',
    command: 'svelte-check',
    args: ['--tsconfig', './tsconfig.json', '--fail-on-warnings'],
    fast: false,
  },
  { id: 'test', label: 'tests (vitest)', command: 'vitest', args: ['run'], fast: false },
  {
    id: 'rules',
    label: 'repo rules (scripts/rules)',
    command: 'tsx',
    args: ['scripts/rules/cli.ts'],
    fast: true,
  },
];

export type Status = 'pass' | 'fail' | 'skipped';

export interface Outcome {
  step: Step;
  status: Status;
  ms: number;
  output: string;
}

export interface StepRun {
  ok: boolean;
  output: string;
}

export type StepRunner = (step: Step) => Promise<StepRun>;

/** Runs steps in order and stops at the first failure; later steps are reported as skipped. */
export async function runSteps(
  steps: Step[],
  runner: StepRunner,
  options: {
    now?: () => number;
    onStart?: (step: Step, index: number, total: number) => void;
  } = {},
): Promise<Outcome[]> {
  const now = options.now ?? Date.now;
  const outcomes: Outcome[] = [];
  let failed = false;
  for (const [i, step] of steps.entries()) {
    if (failed) {
      outcomes.push({ step, status: 'skipped', ms: 0, output: '' });
      continue;
    }
    options.onStart?.(step, i, steps.length);
    const started = now();
    const run = await runner(step);
    outcomes.push({
      step,
      status: run.ok ? 'pass' : 'fail',
      ms: now() - started,
      output: run.output,
    });
    if (!run.ok) failed = true;
  }
  return outcomes;
}

const seconds = (ms: number) => (ms / 1000).toFixed(1) + 's';

/** Last lines of a failing step's output, enough to act on without flooding the log. */
export function tail(output: string, maxLines = 60): string {
  const all = output.trimEnd().split('\n');
  return all.length <= maxLines
    ? all.join('\n')
    : '... (' +
        (all.length - maxLines) +
        ' earlier lines omitted)\n' +
        all.slice(-maxLines).join('\n');
}

export function formatSummary(outcomes: Outcome[], mode: 'full' | 'fast'): string {
  const bar = '-'.repeat(64);
  const lines: string[] = [];
  const failed = outcomes.find((o) => o.status === 'fail');
  if (failed) {
    lines.push('', '=== output of failing step: ' + failed.step.id + ' ===', tail(failed.output));
  }
  lines.push('', bar, 'FACTORY CHECK' + (mode === 'fast' ? ' (fast subset)' : ''), bar);
  for (const o of outcomes) {
    const tag = o.status === 'pass' ? 'PASS' : o.status === 'fail' ? 'FAIL' : 'SKIP';
    lines.push(
      tag +
        '  ' +
        o.step.id.padEnd(8) +
        o.step.label.padEnd(34) +
        (o.status === 'skipped' ? '' : seconds(o.ms)),
    );
  }
  lines.push(bar);
  if (failed) {
    lines.push(
      'RESULT: FAIL - step "' +
        failed.step.id +
        '" failed. NOT DONE. Fix it, then re-run: npm run check',
    );
  } else if (mode === 'fast') {
    lines.push(
      'RESULT: FAST PASS - ' +
        outcomes.length +
        ' fast steps passed. This is NOT done: run npm run check before finishing.',
    );
  } else {
    lines.push(
      'RESULT: PASS - all ' + outcomes.length + ' steps passed. Definition of done is met.',
    );
  }
  return lines.join('\n');
}

export function selectSteps(mode: 'full' | 'fast'): Step[] {
  return mode === 'fast' ? STEPS.filter((s) => s.fast) : STEPS;
}

export const isPass = (outcomes: Outcome[]) => outcomes.every((o) => o.status === 'pass');
