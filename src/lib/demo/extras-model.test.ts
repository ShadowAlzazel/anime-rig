import { writePsd } from 'ag-psd';
import { describe, expect, it } from 'vitest';
import { applyExtras, augmentModel, findLobes, readExtraLayers } from './extras-model';
import type { ExtraLayer, RgbaImage } from './extras-model';
import { SWING_DEFAULTS } from '../psd/extras';
import { swingsOf } from './physics-model';

const img = (w: number, h: number, paint: (x: number, y: number) => boolean): RgbaImage => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (paint(x, y)) data.set([200, 100, 100, 255], (y * w + x) * 4);
  return { width: w, height: h, data };
};
const square = img(4, 4, () => true);
const twoBlobs = img(100, 40, (x, y) => (x < 30 || x >= 60) && y >= 10 && y < 30);

const model = () => ({
  layers: [
    { id: 'face', group: 'head' },
    { id: 'eye_L', group: 'head', role: 'eye_L' },
    { id: 'mouth', group: 'head', role: 'mouth', hide: { smile: 1 } },
    { id: 'psd_9', group: 'hair_front' },
    { id: 'brows', group: 'head' },
  ],
  expressions: [{ id: 'smile', hotkey: '1' }],
  rig: { parts: [{ kind: 'cheek', id: 'cheek_L' }] },
});
const extra = (name: string, e: ExtraLayer['extra'], image = square): ExtraLayer => ({
  name,
  extra: e,
  left: 10,
  top: 20,
  image,
});

describe('findLobes', () => {
  it('finds the two blobs left to right, on the canvas', () => {
    expect(findLobes({ left: 100, top: 200, image: twoBlobs })).toEqual([
      { center: [115, 220], radius: [15, 10] },
      { center: [180, 220], radius: [20, 10] },
    ]);
  });
});

describe('augmentModel', () => {
  const extras = [
    extra('expr_angry', { kind: 'expr', id: 'angry', brows: false }),
    extra('expr_angry_brows', { kind: 'expr', id: 'angry', brows: true }),
    extra('expr_x_snarl', { kind: 'expr', id: 'x_snarl', brows: false }),
    extra('expr_sad_brows', { kind: 'expr', id: 'sad', brows: true }),
    extra(
      'soft_mass',
      { kind: 'mass', settings: { fields: { hz: 2 }, top: [5, 9], pins: [] } },
      twoBlobs,
    ),
  ];
  const input = model();
  const { model: out, textures, summary } = augmentModel(input, extras);
  const layers = out.layers as { id: string; role?: string; hide?: Record<string, number> }[];

  it('puts patches under the front hair and brows on top', () => {
    expect(layers.map((l) => l.id)).toEqual([
      'face',
      'eye_L',
      'mouth',
      'expr_angry',
      'expr_x_snarl',
      'psd_9',
      'brows',
      'expr_angry_brows',
    ]);
    expect(layers[3]).toMatchObject({
      role: 'expr',
      expression: 'angry',
      brows: 'redrawn',
      x: 10,
      y: 20,
      w: 4,
    });
    expect(layers[4]).not.toHaveProperty('brows');
    expect(layers[7]).toMatchObject({ role: 'expr_brows', expression: 'angry' });
    expect(textures.map((t) => t.path)).toEqual([
      'textures/expr_angry.png',
      'textures/expr_x_snarl.png',
      'textures/expr_angry_brows.png',
    ]);
  });
  it('hides the neutral eyes and mouth under a patch, keeping their own hides', () => {
    expect(layers[1]?.hide).toEqual({ angry: 1, x_snarl: 1 });
    expect(layers[2]?.hide).toEqual({ smile: 1, angry: 1, x_snarl: 1 });
    expect(layers[0]?.hide).toBeUndefined();
  });
  it('adds the expressions with free hotkeys, and ignores brows without a patch', () => {
    expect(out.expressions).toEqual([
      { id: 'smile', hotkey: '1' },
      { id: 'angry', label: { en: 'Angry' }, hotkey: '2' },
      { id: 'x_snarl', label: { en: 'snarl' }, hotkey: '3' },
    ]);
  });
  it('adds one soft mass next to the existing parts', () => {
    const parts = (out.rig as { parts: Record<string, unknown>[] }).parts;
    expect(parts[0]).toEqual({ kind: 'cheek', id: 'cheek_L' });
    expect(parts[1]).toMatchObject({
      kind: 'mass',
      id: 'soft_mass',
      hz: 2,
      max: 1,
      cuts: [{ axis: 'y', from: 5, to: 9 }],
    });
    expect((parts[1] as { lobes: unknown[] }).lobes).toHaveLength(2);
    expect(summary).toEqual(['2 expressions (angry, x_snarl)', 'soft mass (2 lobes)']);
  });
  it('does not change its input', () => {
    expect(input).toEqual(model());
  });
});

describe('readExtraLayers and applyExtras', () => {
  it('reads hidden extras from a PSD and writes them into the package', async () => {
    const psd = writePsd({
      width: 64,
      height: 64,
      children: [
        { name: 'face', left: 0, top: 0, imageData: square },
        { name: 'expr_angry', hidden: true, left: 8, top: 9, imageData: square },
        { name: 'expr_nope', hidden: true, left: 0, top: 0, imageData: square },
      ],
    });
    const extras = readExtraLayers(new Uint8Array(psd));
    expect(extras.map((x) => [x.name, x.left, x.top, x.image.width])).toEqual([
      ['expr_angry', 8, 9, 4],
    ]);
    const files = new Map([['textures/face.png', new Blob(['f'])]]);
    const out = await applyExtras(
      { modelJson: model(), files },
      extras,
      async () => new Blob(['png']),
    );
    expect([...out.files.keys()].sort()).toEqual([
      'model.json',
      'textures/expr_angry.png',
      'textures/face.png',
    ]);
    const json = JSON.parse(await (out.files.get('model.json') as Blob).text()) as {
      expressions: { id: string }[];
    };
    expect(json.expressions.map((e) => e.id)).toEqual(['smile', 'angry']);
  });
});
describe('swings', () => {
  const strip = img(10, 60, () => true);
  const swingModel = () => ({
    layers: [
      { id: 'psd_0', group: 'body', x: 0, y: 0, w: 64, h: 64 },
      { id: 'psd_1', group: 'body', x: 10, y: 20, w: 10, h: 60, bones: ['ch_psd_1'] },
      { id: 'psd_2', group: 'hair_front', x: 30, y: 5, w: 8, h: 30, bones: ['ch_psd_2'] },
    ],
    rig: {
      chains: [
        {
          id: 'ch_psd_1',
          points: [
            [15, 20],
            [15, 80],
          ],
        },
        {
          id: 'ch_psd_2',
          points: [
            [34, 5],
            [34, 35],
          ],
        },
      ],
    },
  });
  const swing = (target: string, t?: ExtraLayer['target']): ExtraLayer => ({
    name: 'swing ' + target,
    extra: { kind: 'swing', settings: { target, ...SWING_DEFAULTS, attach: 'body', max: 25 } },
    left: 10,
    top: 20,
    image: strip,
    ...(t ? { target: t } : {}),
  });
  it('replaces the rope LivLiv gave a layer with the swing, keeps other ropes, and records the swing', () => {
    const { model: out, summary } = augmentModel(swingModel(), [
      swing('ribbon_bow', { index: 1, left: 10, top: 20, width: 10, height: 60 }),
      swing('lost'),
    ]);
    const layers = out.layers as { id: string; bones?: string[] }[];
    expect(layers[1]?.bones).toEqual(['sw_ribbon_bow']);
    const chains = (out.rig as { chains: { id: string; limit?: number; attach?: string }[] })
      .chains;
    expect(chains.map((c) => c.id)).toEqual(['ch_psd_2', 'sw_ribbon_bow']);
    expect(chains[1]).toMatchObject({ limit: 25, attach: 'body' });
    expect(swingsOf(out)).toMatchObject([
      { id: 'sw_ribbon_bow', target: 'ribbon_bow', layerId: 'psd_1' },
    ]);
    expect(summary).toEqual(['1 swinging piece', 'swing without its layer: lost']);
  });
  it('finds the layer by its box when the id differs', () => {
    const { model: out } = augmentModel(swingModel(), [
      swing('strand', { index: 7, left: 30, top: 5, width: 8, height: 30 }),
    ]);
    expect((out.layers as { bones?: string[] }[])[2]?.bones).toEqual(['sw_strand']);
  });
  it('reads which PSD layer a swing moves', () => {
    const psd = writePsd({
      width: 64,
      height: 64,
      children: [
        { name: 'body', left: 0, top: 0, imageData: square },
        { name: 'ribbon_bow', left: 10, top: 20, imageData: strip },
        { name: 'swing ribbon_bow attach=body', hidden: true, left: 10, top: 20, imageData: strip },
        { name: 'swing nothing', hidden: true, left: 10, top: 20, imageData: strip },
      ],
    });
    const extras = readExtraLayers(new Uint8Array(psd));
    expect(extras.map((x) => [x.name, x.target])).toEqual([
      ['swing ribbon_bow attach=body', { index: 1, left: 10, top: 20, width: 10, height: 60 }],
      ['swing nothing', undefined],
    ]);
  });
});
