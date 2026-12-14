import { MOUTH_ROLES, REQUIRED_PARTS } from '../convention';
import type { Check, Issue } from '../types';

export const requiredParts: Check = {
  id: 'required-parts',
  description:
    'every part LivLiv needs to find the face is present (' +
    REQUIRED_PARTS.map((p) => p.id).join(', ') +
    ')',
  run(psd) {
    const issues: Issue[] = [];
    const present = new Set(psd.layers.map((l) => l.role));
    for (const part of REQUIRED_PARTS) {
      if (!part.roles.some((r) => present.has(r))) {
        issues.push({
          check: 'required-parts',
          severity: 'error',
          message:
            'missing required part "' +
            part.id +
            '" (' +
            part.why +
            '); name a layer ' +
            part.roles.slice(0, 3).join(' / '),
        });
      }
    }
    const mouths = new Set(psd.layers.map((l) => l.role).filter((r) => MOUTH_ROLES.includes(r)));
    if (mouths.size === 1) {
      issues.push({
        check: 'required-parts',
        severity: 'warn',
        message:
          'only one mouth frame (' +
          [...mouths][0] +
          '); LivLiv will synthesize the rest, add mouth_open for better lip sync',
      });
    }
    return issues;
  },
};
