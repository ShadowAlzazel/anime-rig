/**
 * Generates a flat-shape sample character as a layered PSD, in code: no art assets, nothing copyrighted.
 * Layer names are LivLiv role ids, so they classify exactly. Pure TS (no canvas), so it runs in Node and the browser.
 *
 * Convention used: eye_l / brow_l are on the image-LEFT side, eye_r / brow_r on the image-right side.
 */
import { writePsd } from 'ag-psd';

export type RGBA = [number, number, number, number];
/** signed distance: negative inside the shape, positive outside, in pixels */
type Sdf = (x: number, y: number) => number;

export interface SampleLayer {
  name: string;
  left: number;
  top: number;
  width: number;
  height: number;
  /** RGBA, straight alpha, width*height*4 */
  data: Uint8ClampedArray;
  hidden?: boolean;
  opacity?: number;
  blendMode?: string;
}

export const SAMPLE_WIDTH = 1024;
export const SAMPLE_HEIGHT = 1280;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const ellipse =
  (cx: number, cy: number, rx: number, ry: number): Sdf =>
  (x, y) =>
    (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);

const capsule =
  (x1: number, y1: number, x2: number, y2: number, r: number): Sdf =>
  (x, y) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) - r;
  };

const roundRect =
  (cx: number, cy: number, hw: number, hh: number, r: number): Sdf =>
  (x, y) => {
    const qx = Math.abs(x - cx) - (hw - r);
    const qy = Math.abs(y - cy) - (hh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };

const union =
  (...fs: Sdf[]): Sdf =>
  (x, y) =>
    Math.min(...fs.map((f) => f(x, y)));
const subtract =
  (a: Sdf, b: Sdf): Sdf =>
  (x, y) =>
    Math.max(a(x, y), -b(x, y));
const intersect =
  (a: Sdf, b: Sdf): Sdf =>
  (x, y) =>
    Math.max(a(x, y), b(x, y));
const outline =
  (f: Sdf, thickness: number): Sdf =>
  (x, y) =>
    Math.abs(f(x, y)) - thickness / 2;
const above =
  (y0: number): Sdf =>
  (_x, y) =>
    y - y0;
const below =
  (y0: number): Sdf =>
  (x, y) =>
    y0 - y;

type Fill = [Sdf, RGBA];

/** Rasterises fills (painter's order) on the full canvas, then crops to the opaque bounding box. */
function paint(name: string, fills: Fill[]): SampleLayer {
  const W = SAMPLE_WIDTH;
  const H = SAMPLE_HEIGHT;
  const full = new Uint8ClampedArray(W * H * 4);
  let minX = W;
  let minY = H;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (const [sdf, color] of fills) {
        const cover = clamp(0.5 - sdf(x + 0.5, y + 0.5), 0, 1) * (color[3] / 255);
        if (cover <= 0) continue;
        const outA = cover + a * (1 - cover);
        r = (color[0] * cover + r * a * (1 - cover)) / outA;
        g = (color[1] * cover + g * a * (1 - cover)) / outA;
        b = (color[2] * cover + b * a * (1 - cover)) / outA;
        a = outA;
      }
      if (a > 0.002) {
        const i = (y * W + x) * 4;
        full[i] = r;
        full[i + 1] = g;
        full[i + 2] = b;
        full[i + 3] = a * 255;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error('sample layer "' + name + '" painted nothing');
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const from = ((minY + y) * W + minX) * 4;
    data.set(full.subarray(from, from + width * 4), y * width * 4);
  }
  return { name, left: minX, top: minY, width, height, data };
}

const SKIN: RGBA = [249, 220, 203, 255];
const SKIN_SHADE: RGBA = [232, 187, 165, 255];
const HAIR: RGBA = [58, 42, 88, 255];
const HAIR_LIGHT: RGBA = [80, 60, 120, 255];
const INK: RGBA = [42, 31, 58, 255];
const WHITE: RGBA = [255, 255, 255, 255];
const TEAL: RGBA = [42, 166, 160, 255];
const NAVY: RGBA = [45, 58, 107, 255];
const RED: RGBA = [211, 63, 90, 255];

/** The sample character's layers, bottom to top, all visible and valid. Tests mutate copies of this list. */
export function createSampleLayers(): SampleLayer[] {
  const eyeY = 560;
  const eye = (cx: number) => ({
    sclera: ellipse(cx, eyeY, 72, 56),
    iris: ellipse(cx, eyeY + 5, 40, 48),
    pupil: ellipse(cx, eyeY + 5, 18, 24),
    lashes: intersect(outline(ellipse(cx, eyeY, 76, 60), 10), above(eyeY + 14)),
    shine: ellipse(cx + 12, eyeY - 12, 10, 10),
  });
  const L = eye(400);
  const R = eye(624);
  return [
    paint('back_hair', [
      [union(ellipse(512, 600, 340, 430), roundRect(512, 930, 310, 270, 90)), HAIR],
    ]),
    paint('body', [[ellipse(512, 1270, 340, 250), NAVY]]),
    paint('neck', [[roundRect(512, 850, 58, 110, 22), SKIN_SHADE]]),
    paint('ribbon', [
      [union(ellipse(452, 985, 56, 34), ellipse(572, 985, 56, 34), ellipse(512, 985, 24, 24)), RED],
    ]),
    paint('face', [[ellipse(512, 560, 230, 270), SKIN]]),
    paint('blush', [
      [union(ellipse(392, 668, 56, 28), ellipse(632, 668, 56, 28)), [255, 120, 140, 110]],
    ]),
    paint('eye_l_sclera', [[L.sclera, WHITE]]),
    paint('eye_r_sclera', [[R.sclera, WHITE]]),
    paint('eye_l_iris', [
      [L.iris, TEAL],
      [L.pupil, INK],
    ]),
    paint('eye_r_iris', [
      [R.iris, TEAL],
      [R.pupil, INK],
    ]),
    paint('eye_l_shine', [[L.shine, WHITE]]),
    paint('eye_r_shine', [[R.shine, WHITE]]),
    paint('eye_l_lashes', [[L.lashes, INK]]),
    paint('eye_r_lashes', [[R.lashes, INK]]),
    paint('brow_l', [[capsule(335, 470, 455, 455, 7), HAIR]]),
    paint('brow_r', [[capsule(569, 455, 689, 470, 7), HAIR]]),
    paint('mouth_closed', [
      [intersect(outline(ellipse(512, 700, 52, 30), 8), below(700)), [181, 72, 90, 255]],
    ]),
    paint('mouth_half', [[ellipse(512, 708, 30, 18), [142, 47, 72, 255]]]),
    paint('mouth_open', [
      [ellipse(512, 712, 40, 32), [122, 31, 56, 255]],
      [intersect(ellipse(512, 728, 24, 14), ellipse(512, 712, 40, 32)), [232, 120, 140, 255]],
    ]),
    paint('front_hair', [
      [subtract(ellipse(512, 420, 285, 205), ellipse(512, 560, 215, 175)), HAIR_LIGHT],
    ]),
  ];
}

/** Alpha-composites layers bottom to top into one RGBA image, for the PSD's merged preview and PNG previews. */
export function compositeLayers(
  layers: SampleLayer[],
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  for (const l of layers) {
    if (l.hidden) continue;
    const layerOpacity = l.opacity ?? 1;
    for (let y = 0; y < l.height; y++) {
      for (let x = 0; x < l.width; x++) {
        const px = l.left + x;
        const py = l.top + y;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const s = (y * l.width + x) * 4;
        const d = (py * width + px) * 4;
        const sa = ((l.data[s + 3] ?? 0) / 255) * layerOpacity;
        if (sa <= 0) continue;
        const da = (out[d + 3] ?? 0) / 255;
        const oa = sa + da * (1 - sa);
        for (let c = 0; c < 3; c++) {
          out[d + c] = ((l.data[s + c] ?? 0) * sa + (out[d + c] ?? 0) * da * (1 - sa)) / oa;
        }
        out[d + 3] = oa * 255;
      }
    }
  }
  return out;
}

export interface EncodeOptions {
  width?: number;
  height?: number;
}

/** Encodes layers (bottom to top) as an 8-bit RGB layered PSD. */
export function encodePsd(layers: SampleLayer[], options: EncodeOptions = {}): Uint8Array {
  const width = options.width ?? SAMPLE_WIDTH;
  const height = options.height ?? SAMPLE_HEIGHT;
  // Mouth frames are alternatives; the merged preview shows only the resting mouth.
  const resting = layers.filter((l) => !/^mouth_(half|open|round|wide)/.test(l.name));
  const merged = compositeLayers(resting, width, height);
  const buffer = writePsd(
    {
      width,
      height,
      imageData: { width, height, data: merged },
      children: layers.map((l) => ({
        name: l.name,
        left: l.left,
        top: l.top,
        right: l.left + l.width,
        bottom: l.top + l.height,
        hidden: l.hidden ?? false,
        opacity: l.opacity ?? 1,
        blendMode: (l.blendMode ?? 'normal') as 'normal',
        imageData: { width: l.width, height: l.height, data: l.data },
      })),
    },
    { generateThumbnail: false },
  );
  return new Uint8Array(buffer);
}

/** The finished, valid sample character PSD. */
export function buildSamplePsd(): Uint8Array {
  return encodePsd(createSampleLayers());
}
