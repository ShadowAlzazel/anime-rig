import { TEST_ALLOWLIST } from './allowlist';
import { agentsMdSync } from './rules/agents-md-sync';
import { characterCredits } from './rules/character-credits';
import { noConsoleLog } from './rules/no-console-log';
import { noUnexplainedSuppression } from './rules/no-unexplained-suppression';
import { psdAssetsValid } from './rules/psd-assets-valid';
import { ruleHygiene } from './rules/rule-hygiene';
import { testColocation } from './rules/test-colocation';
import { todoIssueTag } from './rules/todo-issue-tag';
import type { Rule } from './types';

/**
 * The registry. To add a rule: create scripts/rules/rules/<id>.ts and a .test.ts, import it here, add it to the
 * list, and name it in AGENTS.md as rule:<id>. The rule-hygiene and agents-md-sync rules fail until you do.
 */
export const rules: Rule[] = [];
rules.push(
  testColocation(TEST_ALLOWLIST),
  todoIssueTag,
  noConsoleLog,
  noUnexplainedSuppression,
  psdAssetsValid,
  characterCredits,
  ruleHygiene,
  agentsMdSync(() => rules.map((r) => r.id)),
);
