import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { formatSummary, isPass, runSteps, selectSteps } from './check-lib';
import type { Step, StepRun } from './check-lib';

const mode = process.argv.includes('--fast') ? 'fast' : 'full';
const root = process.cwd();

function runStep(step: Step): Promise<StepRun> {
  const bin = join(
    root,
    'node_modules',
    '.bin',
    step.command + (process.platform === 'win32' ? '.cmd' : ''),
  );
  if (!existsSync(bin)) {
    return Promise.resolve({ ok: false, output: 'missing ' + bin + ' - run npm install first' });
  }
  return new Promise((resolve) => {
    const child = spawn(bin, step.args, {
      cwd: root,
      env: { ...process.env, FORCE_COLOR: '0', CI: '1' },
    });
    let output = '';
    child.stdout.on('data', (d: Buffer) => (output += d.toString()));
    child.stderr.on('data', (d: Buffer) => (output += d.toString()));
    child.on('error', (e) => resolve({ ok: false, output: output + String(e) }));
    child.on('close', (code) => resolve({ ok: code === 0, output }));
  });
}

const outcomes = await runSteps(selectSteps(mode), runStep, {
  onStart: (step, i, total) =>
    console.log('[' + (i + 1) + '/' + total + '] ' + step.label + ' ...'),
});
console.log(formatSummary(outcomes, mode));
process.exit(isPass(outcomes) ? 0 : 1);
