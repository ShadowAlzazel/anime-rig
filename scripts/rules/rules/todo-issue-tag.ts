import { META_DIR, isSourceFile, lines } from '../scan';
import type { Rule, Violation } from '../types';

const MARKER = /\b(TODO|FIXME|HACK|XXX)\b(?!\(#\d+\))/;

/** A to-do marker must carry an issue number, e.g. TODO(#12), so it can be tracked. */
export const todoIssueTag: Rule = {
  id: 'todo-issue-tag',
  description: 'to-do markers carry an issue tag, like TODO(#12)',
  check(ctx) {
    const violations: Violation[] = [];
    for (const file of ctx.files) {
      if (file.startsWith(META_DIR) || !isSourceFile(file)) continue;
      if (!file.startsWith('src/') && !file.startsWith('scripts/')) continue;
      for (const [line, text] of lines(ctx.readText(file))) {
        const m = MARKER.exec(text);
        if (m)
          violations.push({
            file,
            line,
            message: m[1] + ' needs an issue tag, e.g. ' + m[1] + '(#12)',
          });
      }
    }
    return violations;
  },
};
