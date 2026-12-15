import { writePsd } from 'ag-psd';
import { describe, expect, it } from 'vitest';
import { applyExtras, augmentModel, findLobes, readExtraLayers } from './extras-model';
import type { ExtraLayer, RgbaImage } from './extras-model';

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
