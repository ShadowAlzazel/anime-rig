import { LIMITS } from '../convention';
import type { Check, Issue } from '../types';

export const layerBudget: Check = {
  id: 'layer-budget',
  description:
    'at most ' +
    LIMITS.livlivMaxLayers +
    ' layers and ' +
    LIMITS.livlivMaxTexels +
    ' texels of layer pixels (LivLiv limits)',
  run(psd) {
    const issues: Issue[] = [];
    if (psd.layers.length > LIMITS.livlivMaxLayers) {
      issues.push({
        check: 'layer-budget',
        severity: 'error',
        message: psd.layers.length + " layers exceeds LivLiv's limit of " + LIMITS.livlivMaxLayers,
      });
    }
    const texels = psd.layers.reduce((sum, l) => sum + l.width * l.height, 0);
    if (texels > LIMITS.livlivMaxTexels) {
      issues.push({
        check: 'layer-budget',
        severity: 'error',
        message:
          texels + " texels of layer pixels exceeds LivLiv's budget of " + LIMITS.livlivMaxTexels,
      });
    }
    return issues;
  },
};
