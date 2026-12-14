import { validatePsdBytes } from '../src/lib/psd/validate';
import type { ValidationReport } from '../src/lib/psd/types';

export interface CliIo {
  log(line: string): void;
  error(line: string): void;
  readFile(path: string): Uint8Array;
}

const USAGE = 'usage: npm run validate -- <file.psd> [more.psd ...] [--strict] [--json]';

/** Returns the process exit code: 0 all valid, 1 some invalid, 2 usage or unreadable file. */
export function runValidateCli(argv: string[], io: CliIo): number {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const files = argv.filter((a) => !a.startsWith('--'));
  if (files.length === 0) {
    io.error(USAGE);
    return 2;
  }
  const strict = flags.has('--strict');
  const reports: { file: string; report: ValidationReport; pass: boolean }[] = [];
  for (const file of files) {
    let bytes: Uint8Array;
    try {
      bytes = io.readFile(file);
    } catch {
      io.error('cannot read ' + file);
      return 2;
    }
    const report = validatePsdBytes(bytes);
    reports.push({ file, report, pass: report.ok && (!strict || report.warnings === 0) });
  }
  if (flags.has('--json')) {
    io.log(
      JSON.stringify(
        reports.map((r) => ({ file: r.file, pass: r.pass, ...r.report })),
        null,
        2,
      ),
    );
  } else {
    for (const { file, report, pass } of reports) {
      io.log(
        (pass ? 'PASS' : 'FAIL') +
          '  ' +
          file +
          '  ' +
          report.canvas.width +
          'x' +
          report.canvas.height +
          ', ' +
          report.layerCount +
          ' layers, ' +
          report.errors +
          ' errors, ' +
          report.warnings +
          ' warnings',
      );
      for (const issue of report.issues) {
        io.log(
          '  ' +
            issue.severity.padEnd(5) +
            ' [' +
            issue.check +
            '] ' +
            issue.message +
            (issue.layer ? ' (layer "' + issue.layer + '")' : ''),
        );
      }
    }
  }
  return reports.every((r) => r.pass) ? 0 : 1;
}
