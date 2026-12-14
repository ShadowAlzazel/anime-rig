import { checks as defaultChecks } from './checks';
import { flattenPsd } from './flatten';
import type { Check, FlatPsd, Issue, ValidationReport } from './types';

export function validateFlatPsd(psd: FlatPsd, checks: Check[] = defaultChecks): ValidationReport {
  const issues: Issue[] = checks.flatMap((c) => c.run(psd));
  const errors = issues.filter((i) => i.severity === 'error').length;
  return {
    ok: errors === 0,
    errors,
    warnings: issues.length - errors,
    canvas: { width: psd.width, height: psd.height },
    layerCount: psd.layers.length,
    issues,
    roles: psd.layers.map((l) => ({ layer: l.name, role: l.role })),
  };
}

/** Parses and validates PSD bytes. A file that cannot be parsed gives a failing report, not an exception. */
export function validatePsdBytes(bytes: Uint8Array | ArrayBuffer): ValidationReport {
  let psd: FlatPsd;
  try {
    psd = flattenPsd(bytes);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errors: 1,
      warnings: 0,
      canvas: { width: 0, height: 0 },
      layerCount: 0,
      issues: [{ check: 'readable', severity: 'error', message: 'not a readable PSD: ' + message }],
      roles: [],
    };
  }
  return validateFlatPsd(psd);
}
