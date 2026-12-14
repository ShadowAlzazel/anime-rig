import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PNG } from 'pngjs';
import {
  SAMPLE_HEIGHT,
  SAMPLE_WIDTH,
  compositeLayers,
  createSampleLayers,
  encodePsd,
} from '../src/lib/psd/sample-character';

/** Writes the sample character PSD. Usage: npm run sample [-- out.psd] [--preview preview.png] */
const args = process.argv.slice(2);
const previewAt = args.indexOf('--preview');
const preview = previewAt >= 0 ? args[previewAt + 1] : undefined;
const out =
  args.find((a, i) => !a.startsWith('--') && i !== previewAt + 1) ??
  'assets/characters/sample/sample.psd';

const layers = createSampleLayers();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, encodePsd(layers));
console.log('wrote ' + out + ' (' + layers.length + ' layers)');

if (preview) {
  const merged = compositeLayers(
    layers.filter((l) => !/^mouth_(half|open)/.test(l.name)),
    SAMPLE_WIDTH,
    SAMPLE_HEIGHT,
  );
  const png = new PNG({ width: SAMPLE_WIDTH, height: SAMPLE_HEIGHT });
  png.data = Buffer.from(merged.buffer, merged.byteOffset, merged.byteLength);
  writeFileSync(preview, PNG.sync.write(png));
  console.log('wrote ' + preview);
}
