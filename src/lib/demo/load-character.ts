import { validatePsdBytes } from '../psd/validate';
import type { ValidationReport } from '../psd/types';

export interface PreparedCharacter {
  name: string;
  /** the PSD bytes as a File, ready for LivLiv's loadAny() */
  file: File;
  /** validator result, computed in the browser before the player ever sees the file (runtime verification) */
  report: ValidationReport;
}

/** assets/characters/sample/sample.psd -> sample */
export function characterNameFromPath(path: string): string {
  const m = /([^/\\]+)\/[^/\\]+\.psd$/i.exec(path);
  if (m) return m[1] as string;
  return (path.split(/[/\\]/).pop() ?? path).replace(/\.psd$/i, '');
}

/** Reads a PSD blob and validates it. Never throws for a bad PSD; the report says what is wrong. */
export async function prepareCharacter(source: Blob, name: string): Promise<PreparedCharacter> {
  const bytes = new Uint8Array(await source.arrayBuffer());
  const report = validatePsdBytes(bytes);
  const fileName = /\.psd$/i.test(name) ? name : name + '.psd';
  return { name, file: new File([bytes], fileName, { type: 'image/vnd.adobe.photoshop' }), report };
}

export async function fetchCharacter(
  url: string,
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<PreparedCharacter> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error('could not fetch ' + name + ' (HTTP ' + response.status + ')');
  return prepareCharacter(await response.blob(), name);
}

/** One line for the UI: "valid, 20 layers" or "3 errors, 1 warning". */
export function summarizeReport(report: ValidationReport): string {
  const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
  if (report.ok && report.warnings === 0) return 'valid, ' + plural(report.layerCount, 'layer');
  const parts = [plural(report.errors, 'error'), plural(report.warnings, 'warning')];
  return (report.ok ? 'valid with ' : 'invalid: ') + parts.join(', ');
}
