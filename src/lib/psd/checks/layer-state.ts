import { REQUIRED_PARTS } from '../convention';
import type { Check, Issue } from '../types';

const requiredRoles = new Set(REQUIRED_PARTS.flatMap((p) => p.roles));

export const layerState: Check = {
  id: 'layer-state',
  description: 'no empty layers; required layers are visible and not fully transparent',
  run(psd) {
    const issues: Issue[] = [];
    for (const l of psd.layers) {
      const required = requiredRoles.has(l.role);
      if (l.width === 0 || l.height === 0 || !l.hasPixels) {
        issues.push({
          check: 'layer-state',
          severity: 'error',
          message:
            (required ? 'required layer is empty' : 'layer is empty') +
            ' (no visible pixels); delete it or paint it',
          layer: l.name,
        });
        continue;
      }
      if (!l.visible && l.role !== 'extra') {
        issues.push({
          check: 'layer-state',
          severity: required ? 'error' : 'warn',
          message: required ? 'required layer is hidden; LivLiv would skip it' : 'layer is hidden',
          layer: l.name,
        });
      }
      if (l.opacity <= 0) {
        issues.push({
          check: 'layer-state',
          severity: required ? 'error' : 'warn',
          message: 'layer opacity is 0',
          layer: l.name,
        });
      }
    }
    return issues;
  },
};
