import { describe, expect, it } from 'vitest';
import { createSampleLayers, encodePsd } from '../../../src/lib/psd/sample-character';
import { createMemoryContext } from '../context';
import { psdAssetsValid } from './psd-assets-valid';

const layers = createSampleLayers();
const good = encodePsd(layers);
const bad = encodePsd(layers.filter((l) => l.name !== 'eye_r_iris'));
const run = (files: Record<string, string | Uint8Array>) =>
  psdAssetsValid.check(createMemoryContext(files)) as { file?: string; message: string }[];

describe('psd-assets-valid', () => {
  it('passes a valid character PSD', () => {
    expect(run({ 'assets/characters/a/a.psd': good })).toEqual([]);
  });
  it('fails an invalid PSD with the failing check and file', () => {
    const v = run({ 'assets/characters/a/a.psd': bad });
    expect(v.length).toBeGreaterThan(0);
    expect(v[0]?.file).toBe('assets/characters/a/a.psd');
    expect(v.some((x) => x.message.includes('[required-parts]'))).toBe(true);
  });
  it('fails a file that is not a PSD', () => {
    expect(run({ 'assets/characters/a/a.psd': 'nope' })[0]?.message).toContain('[readable]');
  });
  it('ignores PSDs outside assets/characters', () => {
    expect(run({ 'other/a.psd': bad })).toEqual([]);
  });
});
