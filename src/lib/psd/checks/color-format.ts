import { RGB_COLOR_MODE, SUPPORTED_BIT_DEPTHS } from '../convention';
import type { Check, Issue } from '../types';

export const colorFormat: Check = {
  id: 'color-format',
  description: 'PSD is RGB at 8 or 16 bits per channel (the only formats LivLiv reads)',
  run(psd) {
    const issues: Issue[] = [];
    if (psd.colorMode !== RGB_COLOR_MODE) {
      issues.push({
        check: 'color-format',
        severity: 'error',
        message: 'colour mode ' + psd.colorMode + ' is not RGB (3); LivLiv rejects it',
      });
    }
    if (!(SUPPORTED_BIT_DEPTHS as readonly number[]).includes(psd.bitsPerChannel)) {
      issues.push({
        check: 'color-format',
        severity: 'error',
        message: psd.bitsPerChannel + ' bits per channel is unsupported; use 8 or 16',
      });
    }
    return issues;
  },
};
