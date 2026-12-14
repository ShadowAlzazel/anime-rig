import type { Rule, RuleContext, RuleResult } from './types';

export async function runRules(ctx: RuleContext, rules: Rule[]): Promise<RuleResult[]> {
  const results: RuleResult[] = [];
  for (const rule of rules) {
    results.push({ rule, violations: await rule.check(ctx) });
  }
  return results;
}

export function formatRuleReport(results: RuleResult[]): string {
  const lines: string[] = [];
  for (const { rule, violations } of results) {
    lines.push(
      (violations.length === 0 ? 'PASS' : 'FAIL') + '  ' + rule.id + ' - ' + rule.description,
    );
    for (const v of violations) {
      const where = v.file ? v.file + (v.line ? ':' + v.line : '') + ': ' : '';
      lines.push('      ' + where + v.message);
    }
  }
  const failed = results.filter((r) => r.violations.length > 0);
  const count = failed.reduce((n, r) => n + r.violations.length, 0);
  lines.push(
    failed.length === 0
      ? 'RULES: PASS (' + results.length + ' rules)'
      : 'RULES: FAIL (' +
          count +
          ' violations in ' +
          failed.length +
          ' of ' +
          results.length +
          ' rules)',
  );
  return lines.join('\n');
}
