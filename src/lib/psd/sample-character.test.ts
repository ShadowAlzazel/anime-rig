import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SAMPLE_HEIGHT,
  SAMPLE_WIDTH,
  buildSamplePsd,
  compositeLayers,
  createSampleLayers,
  encodePsd,
} from './sample-character';
import type { SampleLayer } from './sample-character';
import { validatePsdBytes } from './validate';

const layers = createSampleLayers();

describe('createSampleLayers', () => {
  it('has unique names, all inside the canvas, all painted', () => {
    expect(new Set(layers.map((l) => l.name)).size).toBe(layers.length);
    for (const l of layers) {
      expect(l.left).toBeGreaterThanOrEqual(0);
      expect(l.top).toBeGreaterThanOrEqual(0);
      expect(l.left + l.width).toBeLessThanOrEqual(SAMPLE_WIDTH);
      expect(l.top + l.height).toBeLessThanOrEqual(SAMPLE_HEIGHT);
      expect(l.data.length).toBe(l.width * l.height * 4);
      expect(l.data.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
    }
  });
});

describe('compositeLayers', () => {
  const solid = (name: string, rgba: number[], over: Partial<SampleLayer> = {}): SampleLayer => ({
    name,
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    data: new Uint8ClampedArray(rgba),
    ...over,
  });
  it('draws later layers over earlier ones', () => {
    const out = compositeLayers([solid('a', [255, 0, 0, 255]), solid('b', [0, 0, 255, 255])], 1, 1);
    expect([...out]).toEqual([0, 0, 255, 255]);
  });
  it('blends half-transparent layers', () => {
    const out = compositeLayers([solid('a', [255, 0, 0, 255]), solid('b', [0, 0, 255, 128])], 1, 1);
    expect(out[3]).toBe(255);
    expect(out[0]).toBeGreaterThan(100);
    expect(out[2]).toBeGreaterThan(100);
  });
  it('skips hidden layers', () => {
    const out = compositeLayers(
      [solid('a', [255, 0, 0, 255]), solid('b', [0, 0, 255, 255], { hidden: true })],
      1,
      1,
    );
    expect([...out]).toEqual([255, 0, 0, 255]);
  });
});

describe('the sample PSD', () => {
  const bytes = buildSamplePsd();
  it('is a real PSD and passes the validator with no errors and no warnings', () => {
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('8BPS');
    const report = validatePsdBytes(bytes);
    expect(report.issues).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.layerCount).toBe(layers.length);
  });
  it('matches the committed assets/characters/sample/sample.psd (run npm run sample after changing the generator)', () => {
    const committed = new Uint8Array(readFileSync('assets/characters/sample/sample.psd'));
    expect(committed.length).toBe(bytes.length);
    expect(Buffer.from(committed).equals(Buffer.from(bytes))).toBe(true);
  });
  it('encodePsd honours a custom canvas size', () => {
    const small: SampleLayer = {
      name: 'face',
      left: 0,
      top: 0,
      width: 1,
      height: 1,
      data: new Uint8ClampedArray([1, 2, 3, 255]),
    };
    expect(validatePsdBytes(encodePsd([small], { width: 300, height: 300 })).canvas).toEqual({
      width: 300,
      height: 300,
    });
  });
});
