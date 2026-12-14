import { parseExtra } from '../extras';
import type { Check, Issue } from '../types';

export const extras: Check = {
  id: 'extras',
  description:
    'expr_<id>, expr_<id>_brows and soft_mass layers are hidden, well named, and brows have their patch',
  run(psd) {
    const issues: Issue[] = [];
    const patches = new Set<string>();
    const brows: { id: string; layer: string }[] = [];
    let masses = 0;
    for (const l of psd.layers) {
      const extra = parseExtra(l.name);
      if (!extra) continue;
      const issue = (message: string) =>
        issues.push({ check: 'extras', severity: 'error', message, layer: l.name });
      if (extra.kind === 'invalid') {
        issue(extra.reason);
        continue;
      }
      if (l.visible) {
        issue(
          'extra layers must be hidden: LivLiv would draw a visible one as a plain layer, always on',
        );
      }
      if (extra.kind === 'mass') masses++;
      else if (extra.brows) brows.push({ id: extra.id, layer: l.name });
      else patches.add(extra.id);
    }
    for (const b of brows) {
      if (!patches.has(b.id)) {
        issues.push({
          check: 'extras',
          severity: 'error',
          message: 'brows for expression "' + b.id + '" but no expr_' + b.id + ' patch',
          layer: b.layer,
        });
      }
    }
    if (masses > 1) {
      issues.push({
        check: 'extras',
        severity: 'error',
        message:
          masses + ' soft_mass layers; put both lobes on one layer (LivLiv plays two at most)',
      });
    }
    return issues;
  },
};
