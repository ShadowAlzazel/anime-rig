import { LIMITS } from '../convention';
import type { Check, Issue } from '../types';

export const canvasSize: Check = {
  id: 'canvas-size',
  description:
    'canvas is between ' +
    LIMITS.minCanvas +
    ' and ' +
    LIMITS.maxCanvas +
    ' px a side (LivLiv hard limit ' +
    LIMITS.livlivMaxCanvas +
    ')',
  run(psd) {
    const issues: Issue[] = [];
    for (const [axis, size] of [
      ['width', psd.width],
      ['height', psd.height],
    ] as const) {
      if (size > LIMITS.livlivMaxCanvas) {
        issues.push({
          check: 'canvas-size',
          severity: 'error',
          message:
            axis + ' ' + size + " px exceeds LivLiv's hard limit of " + LIMITS.livlivMaxCanvas,
        });
      } else if (size > LIMITS.maxCanvas) {
        issues.push({
          check: 'canvas-size',
          severity: 'error',
          message:
            axis +
            ' ' +
            size +
            " px exceeds this repo's limit of " +
            LIMITS.maxCanvas +
            ' (keeps characters light)',
        });
      } else if (size < LIMITS.minCanvas) {
        issues.push({
          check: 'canvas-size',
          severity: 'error',
          message: axis + ' ' + size + ' px is below the minimum of ' + LIMITS.minCanvas,
        });
      }
    }
    return issues;
  },
};
