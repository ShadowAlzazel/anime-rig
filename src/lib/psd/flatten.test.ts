import { writePsd } from 'ag-psd';
import { describe, expect, it } from 'vitest';
import { classifyLayer, flattenPsd, sourceGroupOf } from './flatten';

const px = (w: number, h: number, alpha = 255) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data[i + 3] = alpha;
  return { width: w, height: h, data };
};
const part = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  left: 10,
  top: 10,
  right: 14,
  bottom: 14,
  imageData: px(4, 4),
  ...extra,
});
const encode = (children: unknown[]) =>
  new Uint8Array(
    writePsd({ width: 64, height: 64, imageData: px(64, 64), children } as never, {
      generateThumbnail: false,
    }),
  );

describe('classifyLayer (mirrors LivLiv 0.7.2)', () => {
  it.each([
    ['back_hair', 'back_hair'],
    ['front hair', 'front_hair'],
    ['eyewhite L', 'eye_l_sclera'],
    ['irides R', 'eye_r_iris'],
    ['eyelash L', 'eye_l_lashes'],
    ['eyebrow R', 'brow_r'],
    ['mouth open', 'mouth_open'],
    ['Layer 1', 'unknown'],
  ])('%s -> %s', (name, role) => {
    expect(classifyLayer(name, '')).toBe(role);
  });
});

describe('sourceGroupOf', () => {
  it('follows the importer group heuristics', () => {
    expect(sourceGroupOf('Hair', 'x')).toBe('hair');
    expect(sourceGroupOf('Face/Eyes', 'x')).toBe('head');
    expect(sourceGroupOf('Body', 'x')).toBe('body');
    expect(sourceGroupOf('', 'ear_l')).toBe('head');
    expect(sourceGroupOf('', 'face')).toBeUndefined();
  });
});

describe('flattenPsd', () => {
  it('reads layers bottom to top with pixels and roles', () => {
    const psd = flattenPsd(encode([part('back_hair'), part('face'), part('front_hair')]));
    expect(psd).toMatchObject({ width: 64, height: 64, bitsPerChannel: 8, colorMode: 3 });
    expect(psd.layers.map((l) => [l.index, l.name, l.role])).toEqual([
      [0, 'back_hair', 'back_hair'],
      [1, 'face', 'face'],
      [2, 'front_hair', 'front_hair'],
    ]);
    expect(psd.layers[0]).toMatchObject({
      visible: true,
      opacity: 1,
      width: 4,
      height: 4,
      hasPixels: true,
      blendMode: 'normal',
    });
  });
  it('flattens groups in stacking order and records the group path', () => {
    const psd = flattenPsd(
      encode([
        part('body'),
        {
          name: 'Head',
          opened: true,
          children: [part('face'), { name: 'Hair', children: [part('front_hair')] }],
        },
      ]),
    );
    expect(psd.layers.map((l) => l.name)).toEqual(['body', 'face', 'front_hair']);
    expect(psd.layers.map((l) => l.group)).toEqual(['', 'Head', 'Head/Hair']);
  });
  it('treats layers in a hidden group as hidden', () => {
    const psd = flattenPsd(
      encode([{ name: 'Head', hidden: true, children: [part('face')] }, part('body')]),
    );
    expect(psd.layers.map((l) => [l.name, l.visible])).toEqual([
      ['face', false],
      ['body', true],
    ]);
  });
  it('reports a fully transparent layer as having no pixels', () => {
    const psd = flattenPsd(encode([part('face', { imageData: px(4, 4, 0) })]));
    expect(psd.layers[0]?.hasPixels).toBe(false);
  });
  it('reads opacity and blend mode', () => {
    const psd = flattenPsd(encode([part('blush', { opacity: 0.5, blendMode: 'multiply' })]));
    expect(psd.layers[0]?.opacity).toBeCloseTo(0.5, 1);
    expect(psd.layers[0]?.blendMode).toBe('multiply');
  });
  it('throws on bytes that are not a PSD', () => {
    expect(() => flattenPsd(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});
