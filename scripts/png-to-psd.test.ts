import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { flattenPsd } from '../src/lib/psd/flatten';
import { createSampleLayers } from '../src/lib/psd/sample-character';
import { validatePsdBytes } from '../src/lib/psd/validate';
import {
  assemblePsd,
  chooseLayerFiles,
  composite,
  decodePng,
  layerNameFromFile,
  parseOrderFile,
} from './png-to-psd-lib';
import type { PngLayer } from './png-to-psd-lib';
import { main } from './png-to-psd';

function solid(
  name: string,
  width: number,
  height: number,
  rgba: [number, number, number, number],
): PngLayer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(rgba, i * 4);
  return { file: name + '.png', name, width, height, data };
}

function pngBytes(layer: PngLayer): Buffer {
  const png = new PNG({ width: layer.width, height: layer.height });
  png.data = Buffer.from(layer.data.buffer, layer.data.byteOffset, layer.data.length);
  return PNG.sync.write(png);
}

describe('layerNameFromFile', () => {
  it('drops .png and a numeric order prefix', () => {
    expect(layerNameFromFile('01_back_hair.png')).toBe('back_hair');
    expect(layerNameFromFile('12-eye_l_iris.PNG')).toBe('eye_l_iris');
    expect(layerNameFromFile('front_hair.png')).toBe('front_hair');
  });
});

describe('parseOrderFile and chooseLayerFiles', () => {
  it('reads order.txt bottom to top, ignoring comments and blank lines', () => {
    expect(parseOrderFile('# bottom first\n01_back_hair.png\n\n02_body.png # torso\n')).toEqual([
      '01_back_hair.png',
      '02_body.png',
    ]);
  });
  it('sorts by name with numeric prefixes when there is no order file', () => {
    expect(chooseLayerFiles(['10_front_hair.png', '2_body.png', '01_back_hair.png'])).toEqual([
      '01_back_hair.png',
      '2_body.png',
      '10_front_hair.png',
    ]);
  });
  it('follows the order file and rejects missing, repeated or no files', () => {
    expect(chooseLayerFiles(['a.png', 'b.png'], ['b.png', 'a.png'])).toEqual(['b.png', 'a.png']);
    expect(() => chooseLayerFiles(['a.png'], ['a.png', 'c.png'])).toThrow(/missing files: c\.png/);
    expect(() => chooseLayerFiles(['a.png'], ['a.png', 'a.png'])).toThrow(/twice/);
    expect(() => chooseLayerFiles(['a.png'], [])).toThrow(/no files/);
    expect(() => chooseLayerFiles([])).toThrow(/no \.png files/);
  });
});

describe('composite', () => {
  it('puts the top layer over the bottom one', () => {
    const bottom = solid('a', 1, 1, [255, 0, 0, 255]);
    const top = solid('b', 1, 1, [0, 0, 255, 255]);
    expect([...composite([bottom, top], 1, 1)]).toEqual([0, 0, 255, 255]);
    const clear = solid('c', 1, 1, [0, 0, 0, 0]);
    expect([...composite([bottom, clear], 1, 1)]).toEqual([255, 0, 0, 255]);
  });
});

describe('assemblePsd', () => {
  it('writes layers bottom to top with their names, readable by the validator', () => {
    const layers = [
      solid('back_hair', 300, 400, [10, 10, 10, 255]),
      solid('body', 300, 400, [200, 100, 100, 128]),
    ];
    const result = assemblePsd(layers);
    expect(result.names).toEqual(['back_hair', 'body']);
    const flat = flattenPsd(result.psd);
    expect(flat.width).toBe(300);
    expect(flat.height).toBe(400);
    expect(flat.layers.map((l) => l.name)).toEqual(['back_hair', 'body']);
    expect(flat.layers.every((l) => l.hasPixels)).toBe(true);
  });
  it('warns about opaque plates, empty layers and out-of-range canvases', () => {
    const result = assemblePsd([
      solid('plate', 100, 100, [255, 255, 255, 255]),
      solid('empty', 100, 100, [0, 0, 0, 0]),
    ]);
    expect(result.warnings.some((w) => w.includes('no transparent pixels'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('fully transparent'))).toBe(true);
    expect(result.warnings.some((w) => w.includes('outside the 256 to 4096'))).toBe(true);
  });
  it('rejects size mismatches, duplicate names and empty input', () => {
    expect(() =>
      assemblePsd([solid('a', 10, 10, [0, 0, 0, 255]), solid('b', 10, 20, [0, 0, 0, 255])]),
    ).toThrow(/same full-canvas size/);
    expect(() =>
      assemblePsd([solid('a', 10, 10, [0, 0, 0, 255]), solid('a', 10, 10, [0, 0, 0, 255])]),
    ).toThrow(/same layer name/);
    expect(() => assemblePsd([])).toThrow(/no layers/);
  });
  it('round-trips the sample character from PNG layers and passes the validator', () => {
    const sample = createSampleLayers();
    const layers = sample.map((l) => {
      const data = new Uint8ClampedArray(1024 * 1280 * 4);
      for (let y = 0; y < l.height; y++) {
        for (let x = 0; x < l.width; x++) {
          const src = (y * l.width + x) * 4;
          const dst = ((y + l.top) * 1024 + x + l.left) * 4;
          data.set(l.data.subarray(src, src + 4), dst);
        }
      }
      return { file: l.name + '.png', name: l.name, width: 1024, height: 1280, data };
    });
    const decoded = layers.map((l) => decodePng(l.file, pngBytes(l)));
    const report = validatePsdBytes(assemblePsd(decoded).psd);
    expect(report.errors).toBe(0);
    expect(report.ok).toBe(true);
    expect(flattenPsd(assemblePsd(decoded).psd).layers.map((l) => l.name)).toEqual(
      sample.map((l) => l.name),
    );
  });
});

describe('decodePng', () => {
  it('writes extras (expr_*, soft_mass) hidden and everything else visible', () => {
    const psd = assemblePsd([
      solid('face', 300, 300, [200, 150, 150, 255]),
      solid('expr_angry', 300, 300, [200, 0, 0, 255]),
      solid('soft_mass hz=2', 300, 300, [0, 0, 0, 255]),
    ]).psd;
    expect(flattenPsd(psd).layers.map((l) => [l.name, l.visible, l.role])).toEqual([
      ['face', true, 'face'],
      ['expr_angry', false, 'extra'],
      ['soft_mass hz=2', false, 'extra'],
    ]);
  });
  it('reports unreadable files', () => {
    expect(() => decodePng('x.png', new Uint8Array([1, 2, 3]))).toThrow(/not a readable PNG/);
  });
});

describe('png-to-psd CLI', () => {
  it('assembles a folder, honouring order.txt, and reports usage and errors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'png-to-psd-'));
    writeFileSync(join(dir, '02_back_hair.png'), pngBytes(solid('b', 64, 64, [0, 0, 0, 255])));
    writeFileSync(join(dir, '01_front_hair.png'), pngBytes(solid('f', 64, 64, [9, 9, 9, 200])));
    const out = join(dir, 'out.psd');
    expect(main([dir, out])).toBe(0);
    expect(flattenPsd(new Uint8Array(readFileSync(out))).layers.map((l) => l.name)).toEqual([
      'front_hair',
      'back_hair',
    ]);
    writeFileSync(join(dir, 'order.txt'), '02_back_hair.png\n01_front_hair.png\n');
    expect(main([dir, out])).toBe(0);
    expect(flattenPsd(new Uint8Array(readFileSync(out))).layers.map((l) => l.name)).toEqual([
      'back_hair',
      'front_hair',
    ]);
    expect(main([])).toBe(2);
    expect(main([join(dir, 'nope'), out])).toBe(1);
  });
});
