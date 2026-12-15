/**
 * Assemble separate PNG layers (for example the full-canvas PNGs Nano Banana 3 returns) into one
 * layered RGB PSD that `npm run validate` can check and LivLiv Player can import.
 *
 * Input folder layout:
 *   layers/order.txt        optional: one PNG file name per line, BOTTOM to TOP; "#" starts a comment
 *   layers/01_back_hair.png otherwise every *.png in the folder, sorted by name (use numeric prefixes)
 *   layers/02_body.png
 *
 * The PSD layer name is the file name without ".png" and without a leading order prefix ("01_", "01-").
 * Every PNG must have the same pixel size; that size becomes the canvas. Each layer is cropped to its
 * opaque bounding box, so left/right pairs get their own positions (the lr-pairs check compares them).
 */
import { readPsd, writePsd } from 'ag-psd';
import { PNG } from 'pngjs';
import { parseExtra } from '../src/lib/psd/extras';

export interface PngLayer {
  /** source file name, e.g. "01_back_hair.png" */
  file: string;
  /** PSD layer name, e.g. "back_hair" */
  name: string;
  width: number;
  height: number;
  /** RGBA, straight alpha */
  data: Uint8ClampedArray;
}

export interface AssembleResult {
  psd: Uint8Array;
  width: number;
  height: number;
  /** layer names, bottom to top */
  names: string[];
  warnings: string[];
}

const PNG_NAME = /\.png$/i;
const ORDER_PREFIX = /^\d+[_-]/;

/** "01_back_hair.png" -> "back_hair" */
export function layerNameFromFile(file: string): string {
  return file.replace(PNG_NAME, '').replace(ORDER_PREFIX, '').trim();
}

/** Parses order.txt: one file name per line, bottom to top, blank lines and "#" comments ignored. */
export function parseOrderFile(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*/, '').trim())
    .filter((line) => line.length > 0);
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/**
 * Decides which PNGs become layers, bottom to top.
 * With an order list, exactly those files are used in that order; otherwise all PNGs sorted by name.
 */
export function chooseLayerFiles(pngFiles: string[], order?: string[]): string[] {
  const present = new Set(pngFiles);
  if (order) {
    if (order.length === 0) throw new Error('order.txt lists no files');
    const missing = order.filter((f) => !present.has(f));
    if (missing.length > 0) throw new Error('order.txt names missing files: ' + missing.join(', '));
    const dup = order.filter((f, i) => order.indexOf(f) !== i);
    if (dup.length > 0) throw new Error('order.txt lists a file twice: ' + dup.join(', '));
    return [...order];
  }
  if (pngFiles.length === 0) throw new Error('no .png files found');
  return [...pngFiles].sort((a, b) => collator.compare(a, b));
}

/** Alpha-composites layers (bottom to top) onto a transparent canvas, "over" with straight alpha. */
export function composite(
  layers: { width: number; height: number; data: Uint8ClampedArray }[],
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Float64Array(width * height * 4);
  for (const l of layers) {
    for (let i = 0; i < width * height; i++) {
      const sa = (l.data[i * 4 + 3] ?? 0) / 255;
      if (sa === 0) continue;
      const da = out[i * 4 + 3] ?? 0;
      const oa = sa + da * (1 - sa);
      for (let c = 0; c < 3; c++) {
        const s = l.data[i * 4 + c] ?? 0;
        const d = out[i * 4 + c] ?? 0;
        out[i * 4 + c] = (s * sa + d * da * (1 - sa)) / oa;
      }
      out[i * 4 + 3] = oa;
    }
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i++) rgba[i] = Math.round(out[i] ?? 0);
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = Math.round((out[i] ?? 0) * 255);
  return rgba;
}

export interface CroppedLayer {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Crops a full-canvas layer to the box of pixels with alpha > 0 (the validator's "has pixels" test). */
export function cropToContent(layer: PngLayer): CroppedLayer {
  const { width, height, data } = layer;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0)
    return {
      name: layer.name,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      data: new Uint8ClampedArray(0),
    };
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = ((y + minY) * width + minX) * 4;
    out.set(data.subarray(src, src + w * 4), y * w * 4);
  }
  return { name: layer.name, left: minX, top: minY, width: w, height: h, data: out };
}

/** Builds the PSD from decoded layers given bottom to top. Throws on size mismatches or bad names. */
export function assemblePsd(layers: PngLayer[]): AssembleResult {
  if (layers.length === 0) throw new Error('no layers to assemble');
  const first = layers[0] as PngLayer;
  const { width, height } = first;
  const warnings: string[] = [];
  const names = new Set<string>();
  for (const l of layers) {
    if (l.width !== width || l.height !== height) {
      throw new Error(
        l.file +
          ' is ' +
          l.width +
          'x' +
          l.height +
          ' but ' +
          first.file +
          ' is ' +
          width +
          'x' +
          height +
          '; every layer must be the same full-canvas size (resize or re-align it first)',
      );
    }
    if (l.name.length === 0) throw new Error(l.file + ' gives an empty layer name');
    if (names.has(l.name)) throw new Error('two files give the same layer name "' + l.name + '"');
    names.add(l.name);
    let opaque = false;
    let transparent = false;
    for (let i = 3; i < l.data.length; i += 4) {
      if ((l.data[i] ?? 0) > 0) opaque = true;
      else transparent = true;
      if (opaque && transparent) break;
    }
    if (!opaque) warnings.push(l.file + ' is fully transparent');
    else if (!transparent) {
      warnings.push(
        l.file +
          ' has no transparent pixels; if it is the generated background plate, leave it out of order.txt',
      );
    }
  }
  if (width < 256 || height < 256 || width > 4096 || height > 4096) {
    warnings.push(
      'canvas ' + width + 'x' + height + ' is outside the 256 to 4096 px the validator accepts',
    );
  }

  const merged = composite(layers, width, height);
  const buffer = writePsd(
    {
      width,
      height,
      colorMode: 3,
      bitsPerChannel: 8,
      imageData: { width, height, data: merged },
      children: layers.map(cropToContent).map((l) => ({
        name: l.name,
        // extras (expr_*, soft_mass) are hidden: LivLiv skips them, the playground reads them
        ...(parseExtra(l.name) ? { hidden: true } : {}),
        left: l.left,
        top: l.top,
        right: l.left + l.width,
        bottom: l.top + l.height,
        imageData: { width: l.width, height: l.height, data: l.data },
      })),
    },
    { generateThumbnail: false },
  );
  const psd = new Uint8Array(buffer);
  // Read back so a broken write is caught here, not later.
  const back = readPsd(psd, {
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });
  if ((back.children ?? []).length !== layers.length) {
    throw new Error('the written PSD does not contain every layer');
  }
  return { psd, width, height, names: layers.map((l) => l.name), warnings };
}

/** Decodes PNG bytes into RGBA. */
export function decodePng(file: string, bytes: Uint8Array): PngLayer {
  let png: PNG;
  try {
    png = PNG.sync.read(Buffer.from(bytes));
  } catch (e) {
    throw new Error(file + ' is not a readable PNG (' + (e as Error).message + ')', { cause: e });
  }
  return {
    file,
    name: layerNameFromFile(file),
    width: png.width,
    height: png.height,
    data: new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length),
  };
}
