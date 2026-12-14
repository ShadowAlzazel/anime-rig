/**
 * Turns this repo's PSD extras (see src/lib/psd/extras.ts) into native LivLiv features on an imported model:
 * expression patches (layer roles "expr" / "expr_brows", FORMAT.md section 6 and appendix B) and a soft mass
 * (rig.parts kind "mass", FORMAT.md appendix E.3). LivLiv's own PSD importer skips hidden layers, so without this
 * step the extras are simply not there.
 */
import { readPsd } from 'ag-psd';
import type { Layer } from 'ag-psd';
import { parseExtra, STANDARD_EXPRESSIONS } from '../psd/extras';
// flatten.ts registers ag-psd's ImageData factory, which readPsd needs for layer pixels (Node and browser).
import '../psd/flatten';
import type { Extra, MassSettings } from '../psd/extras';

export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ExtraLayer {
  name: string;
  extra: Exclude<Extra, { kind: 'invalid' }>;
  left: number;
  top: number;
  image: RgbaImage;
}

/** The extras in a PSD, with their pixels. Invalid or empty ones are left out (the validator reports them). */
export function readExtraLayers(bytes: Uint8Array): ExtraLayer[] {
  const psd = readPsd(bytes, {
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });
  const out: ExtraLayer[] = [];
  const walk = (layers: Layer[]) => {
    for (const l of layers) {
      if (l.children) {
        walk(l.children);
        continue;
      }
      const extra = parseExtra(l.name ?? '');
      const img = l.imageData;
      if (!extra || extra.kind === 'invalid' || !img || img.width === 0 || img.height === 0)
        continue;
      out.push({
        name: (l.name ?? '').trim(),
        extra,
        left: l.left ?? 0,
        top: l.top ?? 0,
        image: { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) },
      });
    }
  };
  walk(psd.children ?? []);
  return out;
}

export interface Lobe {
  center: [number, number];
  radius: [number, number];
}

/** The one or two biggest opaque blobs of a soft_mass layer, as lobes on the canvas (their boxes' centres and half sizes). */
export function findLobes(layer: Pick<ExtraLayer, 'left' | 'top' | 'image'>, step = 2): Lobe[] {
  const { width, height, data } = layer.image;
  const gw = Math.ceil(width / step);
  const gh = Math.ceil(height / step);
  const on = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      on[y * gw + x] = (data[(y * step * width + x * step) * 4 + 3] ?? 0) > 127 ? 1 : 0;
  const seen = new Uint8Array(gw * gh);
  const blobs: { n: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || seen[i]) continue;
    const b = { n: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop() as number;
      const x = j % gw;
      const y = (j - x) / gw;
      b.n++;
      b.x0 = Math.min(b.x0, x);
      b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y);
      b.y1 = Math.max(b.y1, y);
      for (const k of [j - 1, j + 1, j - gw, j + gw]) {
        if (k < 0 || k >= on.length || seen[k] || !on[k]) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === gw - 1)) continue;
        seen[k] = 1;
        stack.push(k);
      }
    }
    blobs.push(b);
  }
  return blobs
    .sort((a, b) => b.n - a.n)
    .slice(0, 2)
    .map((b) => ({
      center: [
        Math.round(layer.left + ((b.x0 + b.x1 + 1) / 2) * step),
        Math.round(layer.top + ((b.y0 + b.y1 + 1) / 2) * step),
      ] as [number, number],
      radius: [
        Math.max(1, Math.round(((b.x1 - b.x0 + 1) * step) / 2)),
        Math.max(1, Math.round(((b.y1 - b.y0 + 1) * step) / 2)),
      ] as [number, number],
    }))
    .sort((a, b) => a.center[0] - b.center[0]);
}

export function massPart(lobes: Lobe[], s: MassSettings): Record<string, unknown> {
  const smallest = Math.min(...lobes.flatMap((l) => l.radius));
  return {
    kind: 'mass',
    id: 'soft_mass',
    lobes,
    ...s.fields,
    max: s.fields.max ?? Math.max(1, Math.round(smallest * 0.1)),
    ...(s.head ? { head: s.head } : {}),
    ...(s.top ? { cuts: [{ axis: 'y', from: s.top[0], to: s.top[1] }] } : {}),
    ...(s.pins.length ? { pins: s.pins } : {}),
  };
}

interface ModelLayer {
  id: string;
  group: string;
  role?: string;
  hide?: Record<string, number>;
  [key: string]: unknown;
}

interface ModelExpression {
  id: string;
  label?: Record<string, string>;
  hotkey?: string;
  [key: string]: unknown;
}

/** Neutral face parts that step aside while an expression patch shows (it draws its own eyes and mouth). */
const HIDDEN_UNDER_PATCH = /^(eye|lid|iris|shine)_[LR]$|^mouth$/;

export interface Augmented {
  model: Record<string, unknown>;
  textures: { path: string; image: RgbaImage }[];
  /** what was added, for the UI */
  summary: string[];
}

/** Adds the extras to an imported model.json (a copy; the input is not changed). */
export function augmentModel(modelJson: Record<string, unknown>, extras: ExtraLayer[]): Augmented {
  const model = structuredClone(modelJson);
  const layers = (model.layers as ModelLayer[] | undefined) ?? [];
  const expressions = (model.expressions as ModelExpression[] | undefined) ?? [];
  const textures: Augmented['textures'] = [];
  const summary: string[] = [];
  const ids = new Set(layers.map((l) => l.id));
  const unique = (base: string) => {
    let id = base;
    for (let n = 2; ids.has(id); n++) id = base + '_' + n;
    ids.add(id);
    return id;
  };
  const layerFor = (x: ExtraLayer, role: 'expr' | 'expr_brows', id: string, depth: number) => {
    const lid = unique(x.name.replace(/[^A-Za-z0-9_]/g, '_'));
    const path = 'textures/' + lid + '.png';
    textures.push({ path, image: x.image });
    return {
      id: lid,
      texture: path,
      x: x.left,
      y: x.top,
      w: x.image.width,
      h: x.image.height,
      group: 'head',
      depth,
      role,
      expression: id,
    };
  };
  const patches = extras.filter((x) => x.extra.kind === 'expr' && !x.extra.brows);
  const browIds = new Set(
    extras.flatMap((x) => (x.extra.kind === 'expr' && x.extra.brows ? [x.extra.id] : [])),
  );
  const added: string[] = [];
  const front = layers.findIndex((l) => l.group === 'hair_front' || l.group === 'hair_side');
  const patchLayers = patches.map((x) => {
    const id = (x.extra as { id: string }).id;
    added.push(id);
    return { ...layerFor(x, 'expr', id, 0.1), ...(browIds.has(id) ? { brows: 'redrawn' } : {}) };
  });
  layers.splice(front < 0 ? layers.length : front, 0, ...patchLayers);
  for (const x of extras) {
    if (x.extra.kind === 'expr' && x.extra.brows && added.includes(x.extra.id)) {
      layers.push(layerFor(x, 'expr_brows', x.extra.id, 0.16));
    }
  }
  if (added.length) {
    for (const l of layers) {
      if (l.role && HIDDEN_UNDER_PATCH.test(l.role)) {
        l.hide = { ...(l.hide ?? {}), ...Object.fromEntries(added.map((id) => [id, 1])) };
      }
    }
    const used = new Set(expressions.map((e) => e.hotkey));
    for (const id of added) {
      if (expressions.some((e) => e.id === id)) continue;
      const hotkey = '123456789'.split('').find((k) => !used.has(k));
      if (hotkey) used.add(hotkey);
      const en = STANDARD_EXPRESSIONS[id] ?? id.slice(2).replace(/_/g, ' ');
      expressions.push({ id, label: { en }, ...(hotkey ? { hotkey } : {}) });
    }
    model.expressions = expressions;
    summary.push(
      added.length +
        ' expression' +
        (added.length === 1 ? '' : 's') +
        ' (' +
        added.join(', ') +
        ')',
    );
  }
  const mass = extras.find((x) => x.extra.kind === 'mass');
  if (mass && mass.extra.kind === 'mass') {
    const lobes = findLobes(mass);
    if (lobes.length) {
      const rig = (model.rig as Record<string, unknown> | undefined) ?? {};
      const parts = ((rig.parts as Record<string, unknown>[] | undefined) ?? []).filter(
        (p) => p.kind !== 'mass',
      );
      parts.push(massPart(lobes, mass.extra.settings));
      model.rig = { ...rig, parts };
      summary.push('soft mass (' + lobes.length + ' lobe' + (lobes.length === 1 ? '' : 's') + ')');
    }
  }
  model.layers = layers;
  return { model, textures, summary };
}

/** The imported package's files with the extras added, ready for player.load(). */
export async function applyExtras(
  imported: { modelJson: Record<string, unknown>; files: Map<string, Blob> },
  extras: ExtraLayer[],
  encodePng: (image: RgbaImage) => Promise<Blob>,
): Promise<{ files: Map<string, Blob>; summary: string[] }> {
  const { model, textures, summary } = augmentModel(imported.modelJson, extras);
  const files = new Map(imported.files);
  for (const t of textures) files.set(t.path, await encodePng(t.image));
  files.set('model.json', new Blob([JSON.stringify(model)], { type: 'application/json' }));
  return { files, summary };
}

/** PNG encoding in the browser (OffscreenCanvas). */
export async function encodePngInBrowser(image: RgbaImage): Promise<Blob> {
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2D canvas');
  const pixels = new Uint8ClampedArray(image.data.length);
  pixels.set(image.data);
  ctx.putImageData(new ImageData(pixels, image.width, image.height), 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
