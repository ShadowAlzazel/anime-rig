/** Small thumbnails of PSD layers for the layer viewer (browser only). */
import type { Layer } from 'ag-psd';
import type { Box } from './layer-editor-model';

const SIZE = 56;

/** A PNG data URL of the layer scaled into a SIZE x SIZE square, or undefined when it has no pixels. */
export function layerThumb(layer: Layer, box: Box): string | undefined {
  const img = layer.imageData;
  if (!img || img.width === 0 || img.height === 0 || typeof document === 'undefined')
    return undefined;
  const src = document.createElement('canvas');
  src.width = img.width;
  src.height = img.height;
  const sctx = src.getContext('2d');
  if (!sctx) return undefined;
  const pixels = new Uint8ClampedArray(img.data.length);
  pixels.set(img.data as Uint8ClampedArray);
  sctx.putImageData(new ImageData(pixels, img.width, img.height), 0, 0);
  const out = document.createElement('canvas');
  out.width = SIZE;
  out.height = SIZE;
  const octx = out.getContext('2d');
  if (!octx) return undefined;
  const scale = Math.min(SIZE / box.w, SIZE / box.h, 1);
  const w = Math.max(1, box.w * scale);
  const h = Math.max(1, box.h * scale);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(src, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
  return out.toDataURL('image/png');
}

/**
 * Where a box in model px lands on the canvas, in CSS px from the canvas's top left, found by inverting
 * player.canvasToModel() at three points (it is affine for the flat view).
 */
export function modelBoxToCanvas(
  canvasToModel: (x: number, y: number) => [number, number],
  box: Box,
): Box | undefined {
  const o = canvasToModel(0, 0);
  const px = canvasToModel(100, 0);
  const py = canvasToModel(0, 100);
  const ax = (px[0] - o[0]) / 100;
  const bx = (py[0] - o[0]) / 100;
  const ay = (px[1] - o[1]) / 100;
  const by = (py[1] - o[1]) / 100;
  const det = ax * by - bx * ay;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return undefined;
  const to = (mx: number, my: number): [number, number] => {
    const dx = mx - o[0];
    const dy = my - o[1];
    return [(by * dx - bx * dy) / det, (-ay * dx + ax * dy) / det];
  };
  const a = to(box.x, box.y);
  const b = to(box.x + box.w, box.y + box.h);
  return {
    x: Math.min(a[0], b[0]),
    y: Math.min(a[1], b[1]),
    w: Math.abs(b[0] - a[0]),
    h: Math.abs(b[1] - a[1]),
  };
}
