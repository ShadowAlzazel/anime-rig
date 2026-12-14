import { SUPPORTED_BLEND_MODES } from '../convention';
import type { Check, Issue } from '../types';

export const blendMode: Check = {
  id: 'blend-mode',
  description: 'blend modes are ones LivLiv keeps (' + SUPPORTED_BLEND_MODES.join(', ') + ')',
  run(psd) {
    const issues: Issue[] = [];
    for (const l of psd.layers) {
      if (!(SUPPORTED_BLEND_MODES as readonly string[]).includes(l.blendMode)) {
        issues.push({
          check: 'blend-mode',
          severity: 'warn',
          message:
            'blend mode "' +
            l.blendMode +
            '" is not kept by LivLiv\'s PSD importer; it will draw as normal',
          layer: l.name,
        });
      }
    }
    return issues;
  },
};
