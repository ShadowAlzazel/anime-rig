import type { Check, Issue } from '../types';

export const canvasBounds: Check = {
  id: 'canvas-bounds',
  description: 'layers overlap the canvas; layers hanging over its edge are flagged',
  run(psd) {
    const issues: Issue[] = [];
    for (const l of psd.layers) {
      if (!l.hasPixels || l.width === 0 || l.height === 0) continue; // layer-state reports empties
      const right = l.left + l.width;
      const bottom = l.top + l.height;
      if (right <= 0 || bottom <= 0 || l.left >= psd.width || l.top >= psd.height) {
        issues.push({
          check: 'canvas-bounds',
          severity: 'error',
          message: 'layer lies entirely outside the canvas',
          layer: l.name,
        });
      } else if (l.left < 0 || l.top < 0 || right > psd.width || bottom > psd.height) {
        issues.push({
          check: 'canvas-bounds',
          severity: 'warn',
          message: 'layer extends past the canvas edge and will be clipped',
          layer: l.name,
        });
      }
    }
    return issues;
  },
};
