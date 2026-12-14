import type { Rule, Violation } from '../types';

/**
 * AGENTS.md is prose, so it must not drift from the code. Every rule:<id> it names must exist, every registered
 * rule must be named, and every "npm run <script>" it mentions must exist in package.json.
 */
export function agentsMdSync(registeredIds: () => string[]): Rule {
  return {
    id: 'agents-md-sync',
    description: 'AGENTS.md names every rule, and only rules and npm scripts that exist',
    check(ctx) {
      const violations: Violation[] = [];
      if (!ctx.files.includes('AGENTS.md')) {
        return [{ file: 'AGENTS.md', message: 'AGENTS.md is missing' }];
      }
      const text = ctx.readText('AGENTS.md');
      const ids = new Set(registeredIds());
      const mentioned = new Set(
        [...text.matchAll(/rule:([a-z0-9-]+)/g)].map((m) => m[1] as string),
      );
      for (const id of mentioned) {
        if (!ids.has(id))
          violations.push({
            file: 'AGENTS.md',
            message: 'refers to rule:' + id + ', which is not registered',
          });
      }
      for (const id of ids) {
        if (!mentioned.has(id))
          violations.push({
            file: 'AGENTS.md',
            message: 'rule:' + id + ' is registered but AGENTS.md does not name it',
          });
      }
      let scripts: Record<string, unknown> = {};
      if (ctx.files.includes('package.json')) {
        scripts =
          (JSON.parse(ctx.readText('package.json')) as { scripts?: Record<string, unknown> })
            .scripts ?? {};
      }
      const used = new Set([...text.matchAll(/npm run ([a-z0-9:-]+)/g)].map((m) => m[1] as string));
      for (const script of used) {
        if (!(script in scripts))
          violations.push({
            file: 'AGENTS.md',
            message: 'mentions "npm run ' + script + '" but package.json has no such script',
          });
      }
      return violations;
    },
  };
}
