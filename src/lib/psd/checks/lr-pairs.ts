import { counterpartRole, sideOf } from '../convention';
import type { Check, FlatLayer, Issue } from '../types';

const center = (l: FlatLayer) => l.left + l.width / 2;

export const lrPairs: Check = {
  id: 'lr-pairs',
  description: 'every _l part has its _r partner (and vice versa), apart and of similar size',
  run(psd) {
    const issues: Issue[] = [];
    const byRole = new Map<string, FlatLayer>();
    for (const l of psd.layers) if (!byRole.has(l.role)) byRole.set(l.role, l);

    for (const [role, l] of byRole) {
      if (!sideOf(role)) continue;
      const other = counterpartRole(role);
      if (!other) continue;
      const partner = byRole.get(other);
      if (!partner) {
        issues.push({
          check: 'lr-pairs',
          severity: 'error',
          message: '"' + role + '" has no partner "' + other + '"',
          layer: l.name,
        });
        continue;
      }
      if (sideOf(role) !== 'l') continue; // measure each pair once, from its left half
      if (!l.hasPixels || !partner.hasPixels) continue; // layer-state reports empties
      const gap = Math.abs(center(l) - center(partner));
      if (gap < psd.width * 0.01) {
        issues.push({
          check: 'lr-pairs',
          severity: 'error',
          message:
            role +
            ' and ' +
            other +
            ' sit at the same horizontal position; one is probably a duplicate',
          layer: l.name,
        });
      }
      const a = l.width * l.height;
      const b = partner.width * partner.height;
      if (a > 0 && b > 0 && Math.max(a, b) / Math.min(a, b) > 2) {
        issues.push({
          check: 'lr-pairs',
          severity: 'warn',
          message:
            role +
            ' and ' +
            other +
            ' differ in size by more than 2x; check they are a matched pair',
          layer: l.name,
        });
      }
    }
    return issues;
  },
};
