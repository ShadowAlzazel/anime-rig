export interface Violation {
  /** repo-relative path, when the violation is about one file */
  file?: string;
  line?: number;
  message: string;
}

/** A read-only view of the repo that rules inspect. Real (disk) or in-memory (tests). */
export interface RuleContext {
  /** repo-relative, forward-slash paths of every file, sorted */
  files: string[];
  readText(path: string): string;
  readBytes(path: string): Uint8Array;
}

export interface Rule {
  /** kebab-case id; AGENTS.md refers to it as rule:<id> */
  id: string;
  /** one line: what is enforced */
  description: string;
  check(ctx: RuleContext): Violation[] | Promise<Violation[]>;
}

export interface RuleResult {
  rule: Rule;
  violations: Violation[];
}
