import { createFsContext } from './context';
import { rules } from './registry';
import { formatRuleReport, runRules } from './run';

const results = await runRules(createFsContext(process.cwd()), rules);
console.log(formatRuleReport(results));
process.exit(results.every((r) => r.violations.length === 0) ? 0 : 1);
