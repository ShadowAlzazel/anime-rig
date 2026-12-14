import { describe, expect, it } from 'vitest';
import { createSampleLayers, encodePsd } from '../src/lib/psd/sample-character';
import { runValidateCli } from './validate-cli';
import type { CliIo } from './validate-cli';

const layers = createSampleLayers();
const files: Record<string, Uint8Array> = {
  'good.psd': encodePsd(layers),
  'bad.psd': encodePsd(layers.filter((l) => l.name !== 'brow_l')),
  'warn.psd': encodePsd(
    layers.map((l) => (l.name === 'blush' ? { ...l, blendMode: 'overlay' } : l)),
  ),
};

function harness() {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    log: (l) => out.push(l),
    error: (l) => err.push(l),
    readFile: (p) => {
      const f = files[p];
      if (!f) throw new Error('ENOENT');
      return f;
    },
  };
  return { io, out, err };
}

describe('runValidateCli', () => {
  it('exits 0 and prints PASS for a good file', () => {
    const { io, out } = harness();
    expect(runValidateCli(['good.psd'], io)).toBe(0);
    expect(out[0]).toMatch(/^PASS {2}good\.psd {2}1024x1280, 20 layers, 0 errors, 0 warnings/);
  });
  it('exits 1 and lists the issues for a bad file', () => {
    const { io, out } = harness();
    expect(runValidateCli(['bad.psd'], io)).toBe(1);
    expect(out[0]).toMatch(/^FAIL/);
    expect(out.some((l) => l.includes('[required-parts]') && l.includes('brow_l'))).toBe(true);
  });
  it('treats warnings as failures only with --strict', () => {
    expect(runValidateCli(['warn.psd'], harness().io)).toBe(0);
    expect(runValidateCli(['warn.psd', '--strict'], harness().io)).toBe(1);
  });
  it('validates several files and fails if any fails', () => {
    const { io, out } = harness();
    expect(runValidateCli(['good.psd', 'bad.psd'], io)).toBe(1);
    expect(out.filter((l) => /^(PASS|FAIL)/.test(l))).toHaveLength(2);
  });
  it('prints JSON with --json', () => {
    const { io, out } = harness();
    runValidateCli(['good.psd', '--json'], io);
    const parsed = JSON.parse(out.join('\n')) as { file: string; pass: boolean; errors: number }[];
    expect(parsed[0]).toMatchObject({ file: 'good.psd', pass: true, errors: 0 });
  });
  it('exits 2 with usage when given no file, and when a file is unreadable', () => {
    const a = harness();
    expect(runValidateCli([], a.io)).toBe(2);
    expect(a.err[0]).toContain('usage');
    const b = harness();
    expect(runValidateCli(['missing.psd'], b.io)).toBe(2);
    expect(b.err[0]).toContain('cannot read missing.psd');
  });
});
