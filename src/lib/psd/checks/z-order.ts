import { sideOf, Z_RULES } from '../convention';
import type { Check, Issue } from '../types';

export const zOrder: Check = {
  id: 'z-order',
  description: 'stacking order is sane: ' + Z_RULES.map((r) => r.id).join(', '),
  run(psd) {
    const issues: Issue[] = [];
    for (const rule of Z_RULES) {
      for (const lower of psd.layers.filter((l) => rule.below(l.role))) {
        for (const upper of psd.layers.filter((l) => rule.above(l.role))) {
          if (rule.sameSide && sideOf(lower.role) !== sideOf(upper.role)) continue;
          if (lower.index > upper.index) {
            issues.push({
              check: 'z-order',
              severity: 'error',
              message:
                rule.id +
                ': "' +
                lower.name +
                '" (position ' +
                lower.index +
                ') must be below "' +
                upper.name +
                '" (position ' +
                upper.index +
                ') because ' +
                rule.why,
              layer: lower.name,
            });
          }
        }
      }
    }
    return issues;
  },
};
