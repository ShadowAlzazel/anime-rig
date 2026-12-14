import { readFileSync } from 'node:fs';
import { runValidateCli } from './validate-cli';

process.exit(
  runValidateCli(process.argv.slice(2), {
    log: (line) => console.log(line),
    error: (line) => console.error(line),
    readFile: (path) => new Uint8Array(readFileSync(path)),
  }),
);
