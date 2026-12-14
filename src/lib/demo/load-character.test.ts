import { describe, expect, it } from 'vitest';
import { createSampleLayers, encodePsd } from '../psd/sample-character';
import {
  characterNameFromPath,
  fetchCharacter,
  prepareCharacter,
  summarizeReport,
} from './load-character';

const layers = createSampleLayers();
const good = encodePsd(layers);
const bad = encodePsd(layers.filter((l) => l.name !== 'face'));
const blob = (bytes: Uint8Array) => new Blob([bytes as BlobPart]);

describe('characterNameFromPath', () => {
  it('uses the folder name for characters under assets', () => {
    expect(characterNameFromPath('../assets/characters/sample/sample.psd')).toBe('sample');
  });
  it('falls back to the file name', () => {
    expect(characterNameFromPath('my-own.psd')).toBe('my-own');
  });
});

describe('prepareCharacter', () => {
  it('validates a good PSD and wraps it as a .psd File', async () => {
    const prepared = await prepareCharacter(blob(good), 'sample');
    expect(prepared.report.ok).toBe(true);
    expect(prepared.file.name).toBe('sample.psd');
    expect(prepared.file.size).toBe(good.length);
  });
  it('reports problems for a bad PSD without throwing', async () => {
    const prepared = await prepareCharacter(blob(bad), 'broken.psd');
    expect(prepared.report.ok).toBe(false);
    expect(prepared.file.name).toBe('broken.psd');
  });
  it('reports garbage as unreadable', async () => {
    const prepared = await prepareCharacter(new Blob(['not a psd']), 'junk');
    expect(prepared.report.issues[0]?.check).toBe('readable');
  });
});

describe('fetchCharacter', () => {
  it('fetches, then validates', async () => {
    const fake = (async () => new Response(blob(good))) as typeof fetch;
    expect((await fetchCharacter('/x.psd', 'x', fake)).report.ok).toBe(true);
  });
  it('throws a clear error on HTTP failure', async () => {
    const fake = (async () => new Response('no', { status: 404 })) as typeof fetch;
    await expect(fetchCharacter('/x.psd', 'x', fake)).rejects.toThrow('HTTP 404');
  });
});

describe('summarizeReport', () => {
  it('summarises valid, valid-with-warnings and invalid reports', async () => {
    const ok = (await prepareCharacter(blob(good), 'a')).report;
    expect(summarizeReport(ok)).toBe('valid, 20 layers');
    expect(summarizeReport({ ...ok, warnings: 2 })).toBe('valid with 0 errors, 2 warnings');
    const broken = (await prepareCharacter(blob(bad), 'b')).report;
    expect(summarizeReport(broken)).toMatch(/^invalid: \d+ errors?, \d+ warnings?$/);
  });
});
