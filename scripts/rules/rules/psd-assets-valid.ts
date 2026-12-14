import { validatePsdBytes } from '../../../src/lib/psd/validate';
import type { Rule, Violation } from '../types';

/** Every PSD under assets/characters/ must pass the layer validator with no errors (warnings are allowed). */
export const psdAssetsValid: Rule = {
  id: 'psd-assets-valid',
  description: 'every assets/characters/**/*.psd passes the layer validator',
  check(ctx) {
    const violations: Violation[] = [];
    for (const file of ctx.files) {
      if (!/^assets\/characters\/.+\.psd$/i.test(file)) continue;
      const report = validatePsdBytes(ctx.readBytes(file));
      for (const issue of report.issues) {
        if (issue.severity !== 'error') continue;
        violations.push({
          file,
          message:
            '[' +
            issue.check +
            '] ' +
            issue.message +
            (issue.layer ? ' (layer "' + issue.layer + '")' : ''),
        });
      }
    }
    return violations;
  },
};
