import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assemblePsd, chooseLayerFiles, decodePng, parseOrderFile } from './png-to-psd-lib';

const USAGE = 'usage: npm run png-to-psd -- <layers-folder> <out.psd>';

/** Assembles PNG layers into a PSD. Exit 0 written, 1 bad input, 2 usage. */
export function main(argv: string[]): number {
  const [dir, out] = argv;
  if (!dir || !out || argv.length !== 2) {
    console.error(USAGE);
    return 2;
  }
  try {
    if (!existsSync(dir)) throw new Error('folder not found: ' + dir);
    const pngs = readdirSync(dir).filter((f) => /\.png$/i.test(f));
    const orderPath = join(dir, 'order.txt');
    const order = existsSync(orderPath)
      ? parseOrderFile(readFileSync(orderPath, 'utf8'))
      : undefined;
    const files = chooseLayerFiles(pngs, order);
    const layers = files.map((f) => decodePng(f, new Uint8Array(readFileSync(join(dir, f)))));
    const result = assemblePsd(layers);
    writeFileSync(out, result.psd);
    for (const w of result.warnings) console.log('warn  ' + w);
    console.log(
      'wrote ' +
        out +
        ' (' +
        result.width +
        'x' +
        result.height +
        ', ' +
        result.names.length +
        ' layers, bottom to top: ' +
        result.names.join(', ') +
        ')',
    );
    console.log('next: npm run validate -- ' + out);
    return 0;
  } catch (e) {
    console.error('error: ' + (e as Error).message);
    return 1;
  }
}

// Only run when invoked as a script, so the test can import main().
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main(process.argv.slice(2)));
}
