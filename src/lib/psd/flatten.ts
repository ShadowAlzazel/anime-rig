import { initializeCanvas, readPsd } from 'ag-psd';
import type { Layer } from 'ag-psd';
import { classifySemanticRole } from '@livliv-dev/player/import';
import { parseExtra } from './extras';
import type { FlatLayer, FlatPsd } from './types';

// ag-psd needs a way to make pixel buffers. We never draw, so a plain RGBA buffer is enough, in Node and browsers.
initializeCanvas(
  (width, height) => {
    if (typeof document === 'undefined') throw new Error('canvas is not available here');
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  },
  (width, height) =>
    ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) as unknown as ImageData,
);

/**
 * Mirrors how LivLiv Player 0.7.2's PSD importer names a layer's source group from its group path
 * (dist/import.js, parsePsd): hair / head / body from the group names, ears by name when ungrouped.
 */
export function sourceGroupOf(groupPath: string, layerName: string): string | undefined {
  if (/hair|髪|发/i.test(groupPath)) return 'hair';
  if (/face|head|顔|脸|目|口|眉/i.test(groupPath)) return 'head';
  if (/body|cloth|体|衣/i.test(groupPath)) return 'body';
  if (!groupPath && /^ear|[\s_-]ear|耳/i.test(layerName)) return 'head';
  return undefined;
}

/** The role LivLiv will give a layer, called the way the PSD importer calls it. */
export function classifyLayer(name: string, groupPath: string): string {
  const convention = /[左右]/.test(name) ? 'character' : 'image';
  return classifySemanticRole(
    name,
    groupPath + ' ' + name,
    '',
    sourceGroupOf(groupPath, name),
    convention,
  );
}

/** Role "extra" for this repo's hidden extras (expr_*, soft_mass), otherwise the role LivLiv gives the layer. */
export function roleOf(name: string, groupPath: string): string {
  return parseExtra(name) ? 'extra' : classifyLayer(name, groupPath);
}

function hasOpaquePixel(layer: Layer): boolean {
  const data = layer.imageData?.data;
  if (!data) return false;
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 0) > 0) return true;
  }
  return false;
}

function walk(layers: Layer[], path: string[], parentVisible: boolean, out: FlatLayer[]): void {
  // ag-psd lists children bottom-to-top, the same order as PSD layer records.
  for (const layer of layers) {
    const visible = parentVisible && !layer.hidden;
    if (layer.children) {
      walk(layer.children, [...path, layer.name ?? ''], visible, out);
      continue;
    }
    const name = (layer.name ?? '').trim() || 'layer_' + out.length;
    const group = path.join('/');
    const left = layer.left ?? 0;
    const top = layer.top ?? 0;
    out.push({
      index: out.length,
      name,
      group,
      role: roleOf(name, group),
      visible,
      opacity: layer.opacity ?? 1,
      blendMode: layer.blendMode ?? 'normal',
      left,
      top,
      width: Math.max(0, (layer.right ?? left) - left),
      height: Math.max(0, (layer.bottom ?? top) - top),
      hasPixels: hasOpaquePixel(layer),
    });
  }
}

/** Reads PSD bytes (no canvas needed) into a flat, z-ordered layer list. Throws if ag-psd cannot parse it. */
export function flattenPsd(bytes: Uint8Array | ArrayBuffer): FlatPsd {
  const buffer = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const psd = readPsd(buffer, {
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });
  const layers: FlatLayer[] = [];
  walk(psd.children ?? [], [], true, layers);
  return {
    width: psd.width,
    height: psd.height,
    bitsPerChannel: psd.bitsPerChannel ?? 8,
    colorMode: psd.colorMode ?? 3,
    layers,
  };
}
