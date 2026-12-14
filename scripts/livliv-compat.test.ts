/**
 * Runs the REAL LivLiv Player 0.7.2 PSD importer (importModel from @livliv-dev/player/import) in Node on the sample
 * character. This is the ground truth the layer validator is modelled on: if LivLiv stops understanding our PSD
 * (or we change the convention), this fails. Only the pixel codec is ours (pngjs), which importModel lets us inject.
 */
import { readFileSync } from 'node:fs';
import { importModel } from '@livliv-dev/player/import';
import type { DecodedImage, ImageOps } from '@livliv-dev/player/import';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { REQUIRED_PARTS } from '../src/lib/psd/convention';
import { validatePsdBytes } from '../src/lib/psd/validate';

const ops: ImageOps = {
  async decode(blob: Blob): Promise<DecodedImage> {
    const p = PNG.sync.read(Buffer.from(await blob.arrayBuffer()));
    return { width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) };
  },
  async encodePng(img: DecodedImage): Promise<Blob> {
    const p = new PNG({ width: img.width, height: img.height });
    p.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
    return new Blob([new Uint8Array(PNG.sync.write(p))], { type: 'image/png' });
  },
};

const path = 'assets/characters/sample/sample.psd';
const bytes = new Uint8Array(readFileSync(path));

describe('LivLiv Player imports the sample PSD', () => {
  it('detects a PSD, maps every layer, and scores it high', async () => {
    const imported = await importModel(new File([bytes], 'sample.psd'), { imageOps: ops });
    const { report } = imported;
    expect(imported.format).toBe('psd');
    expect(report.canvas).toEqual([1024, 1280]);
    expect(report.inputLayers).toBe(20);
    expect(report.unmappedLayers).toEqual([]);
    expect(report.diagnostics.filter((d) => d.level !== 'info')).toEqual([]);
    expect(report.score).toBeGreaterThanOrEqual(90);
  }, 60_000);

  it('agrees with the validator about which parts exist', async () => {
    const imported = await importModel(new File([bytes], 'sample.psd'), { imageOps: ops });
    const mapped = Object.values(imported.report.mappedRoles).join(' ');
    // the importer folds roles into groups ("eye_L (sclera/mask)", "iris_L", "brows", "mouth", "hair_back:back_hair" ...)
    for (const needle of [
      'back_hair',
      'front_hair',
      'face',
      'body',
      'sclera',
      'iris',
      'lashes',
      'brows',
      'mouth',
    ]) {
      expect(mapped, needle).toContain(needle);
    }
    expect(validatePsdBytes(bytes).ok).toBe(true);
    expect(REQUIRED_PARTS.length).toBeGreaterThan(10);
  }, 60_000);

  it('makes the closed eyes itself, as its README promises when there is no closed-eye layer', async () => {
    const imported = await importModel(new File([bytes], 'sample.psd'), { imageOps: ops });
    expect(imported.report.fixesApplied.join(' ')).toContain('closed eye');
  }, 60_000);
});
