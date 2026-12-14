import { SINGULAR_ROLES } from '../convention';
import type { Check, Issue } from '../types';

export const roleMapping: Check = {
  id: 'role-mapping',
  description: 'layer names are understood by LivLiv, and one-of-a-kind parts are not duplicated',
  run(psd) {
    const issues: Issue[] = [];
    for (const l of psd.layers) {
      if (l.role === 'unknown') {
        issues.push({
          check: 'role-mapping',
          severity: 'warn',
          message:
            'LivLiv cannot tell what this layer is (role "unknown"); rename it or LivLiv guesses from position',
          layer: l.name,
        });
      }
    }
    for (const role of SINGULAR_ROLES) {
      const same = psd.layers.filter((l) => l.role === role);
      if (same.length > 1) {
        issues.push({
          check: 'role-mapping',
          severity: 'warn',
          message:
            same.length +
            ' layers map to "' +
            role +
            '" (' +
            same.map((l) => l.name).join(', ') +
            '); LivLiv expects one',
        });
      }
    }
    return issues;
  },
};
