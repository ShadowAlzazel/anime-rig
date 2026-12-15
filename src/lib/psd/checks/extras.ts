import { parseExtra } from '../extras';
import type { Check, Issue } from '../types';

/** LivLiv reads at most 64 ropes (rig.chains). */
export const MAX_SWINGS = 64;

export const extras: Check = {
  id: 'extras',
  description:
    'expr_<id>, expr_<id>_brows, soft_mass and swing layers are hidden and well named, brows have their patch, and each swing names one visible layer',
  run(psd) {
    const issues: Issue[] = [];
    const patches = new Set<string>();
    const brows: { id: string; layer: string }[] = [];
    const swings = new Map<string, string[]>();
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
      else if (extra.kind === 'swing') {
        const t = extra.settings.target;
        swings.set(t, [...(swings.get(t) ?? []), l.name]);
        if (!l.hasPixels)
          issue('a swing layer needs pixels: paint the silhouette of the piece it moves');
      } else if (extra.brows) brows.push({ id: extra.id, layer: l.name });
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
    const plain = psd.layers.filter((l) => !parseExtra(l.name));
    for (const [target, layers] of swings) {
      const found = plain.filter((l) => l.name === target);
      const issue = (message: string) =>
        issues.push({ check: 'extras', severity: 'error', message, layer: layers[0] });
      if (layers.length > 1)
        issue(layers.length + ' swing layers for "' + target + '"; one rope per layer');
      if (!found.length) issue('swing names "' + target + '", but no layer has that name');
      else if (found.length > 1)
        issue('swing names "' + target + '", but ' + found.length + ' layers have that name');
      else if (!found[0]?.visible) issue('swing names "' + target + '", which is hidden');
    }
    if (swings.size > MAX_SWINGS) {
      issues.push({
        check: 'extras',
        severity: 'error',
        message: swings.size + ' swing layers; LivLiv plays ' + MAX_SWINGS + ' ropes at most',
      });
    }
    return issues;
  },
};
