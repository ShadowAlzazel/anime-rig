import { META_DIR, isSourceFile, lines } from '../scan';
import type { Rule, Violation } from '../types';

const BANNED = /@ts-(ignore|nocheck)\b/;
const NO_REASON_EXPECT = /@ts-expect-error\s*(\*\/)?\s*$/;
const ESLINT_DISABLE = /eslint-disable(?:-next-line|-line)?\b/;
const ESLINT_REASON = /--\s*\S/;

/** Type and lint suppressions are allowed only with a written reason. */
export const noUnexplainedSuppression: Rule = {
  id: 'no-unexplained-suppression',
  description: 'no ts-ignore or ts-nocheck; ts-expect-error and eslint-disable need a reason',
  check(ctx) {
    const violations: Violation[] = [];
    for (const file of ctx.files) {
      if (file.startsWith(META_DIR) || !isSourceFile(file)) continue;
      if (!file.startsWith('src/') && !file.startsWith('scripts/')) continue;
      for (const [line, text] of lines(ctx.readText(file))) {
        const banned = BANNED.exec(text);
        if (banned) {
          violations.push({
            file,
            line,
            message: '@ts-' + banned[1] + ' is banned; use @ts-expect-error with a reason',
          });
        } else if (NO_REASON_EXPECT.test(text)) {
          violations.push({ file, line, message: '@ts-expect-error needs a reason after it' });
        }
        if (ESLINT_DISABLE.test(text) && !ESLINT_REASON.test(text)) {
          violations.push({
            file,
            line,
            message: 'eslint-disable needs a reason: add " -- why" after the rule name',
          });
        }
      }
    }
    return violations;
  },
};
