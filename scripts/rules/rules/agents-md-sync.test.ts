import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { agentsMdSync } from './agents-md-sync';

const pkg = JSON.stringify({ scripts: { check: 'x', validate: 'y' } });
const run = (agents: string | undefined, ids = ['alpha', 'beta']) =>
  agentsMdSync(() => ids).check(
    createMemoryContext({
      'package.json': pkg,
      ...(agents === undefined ? {} : { 'AGENTS.md': agents }),
    }),
  ) as { message: string }[];

describe('agents-md-sync', () => {
  it('passes when AGENTS.md names every rule and only real scripts', () => {
    expect(run('rule:alpha rule:beta, run npm run check and npm run validate')).toEqual([]);
  });
  it('fails when AGENTS.md is missing', () => {
    expect(run(undefined)[0]?.message).toContain('missing');
  });
  it('fails for a registered rule that is not named', () => {
    expect(run('rule:alpha')[0]?.message).toContain('rule:beta');
  });
  it('fails for a rule that does not exist', () => {
    expect(
      run('rule:alpha rule:beta rule:ghost').some((v) => v.message.includes('rule:ghost')),
    ).toBe(true);
  });
  it('fails for an npm script that does not exist', () => {
    expect(
      run('rule:alpha rule:beta npm run deploy').some((v) => v.message.includes('npm run deploy')),
    ).toBe(true);
  });
});
