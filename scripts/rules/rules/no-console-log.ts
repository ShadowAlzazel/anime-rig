import { isCommentLine, isSourceFile, isTestFile, lines } from '../scan';
import type { Rule, Violation } from '../types';

const CALL = /\bconsole\.(log|debug)\s*\(/;

/** App code must not log with console.log/debug. console.warn and console.error are allowed. */
export const noConsoleLog: Rule = {
  id: 'no-console-log',
  description: 'no console.log or console.debug in src/ (warn and error are fine)',
  check(ctx) {
    const violations: Violation[] = [];
    for (const file of ctx.files) {
      if (!file.startsWith('src/') || !isSourceFile(file) || isTestFile(file)) continue;
      for (const [line, text] of lines(ctx.readText(file))) {
        if (isCommentLine(text)) continue;
        const m = CALL.exec(text);
        if (m)
          violations.push({
            file,
            line,
            message:
              'console.' + m[1] + ' in app code; remove it or use console.warn/console.error',
          });
      }
    }
    return violations;
  },
};
