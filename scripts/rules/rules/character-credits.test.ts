import { describe, expect, it } from 'vitest';
import { createMemoryContext } from '../context';
import { characterCredits } from './character-credits';

const run = (files: Record<string, string>) =>
  characterCredits.check(createMemoryContext(files)) as { file?: string; message: string }[];
const CREDITS = 'Made by Kumiho-San, licence CC0 1.0';

describe('character-credits', () => {
  it('passes a folder with a PSD and credits', () => {
    expect(
      run({ 'assets/characters/a/a.psd': '', 'assets/characters/a/CREDITS.md': CREDITS }),
    ).toEqual([]);
  });
  it('fails without credits', () => {
    expect(run({ 'assets/characters/a/a.psd': '' })[0]?.message).toContain('CREDITS.md');
  });
  it('fails with credits too short to be meaningful', () => {
    expect(
      run({ 'assets/characters/a/a.psd': '', 'assets/characters/a/CREDITS.md': 'me' })[0]?.message,
    ).toContain('too short');
  });
  it('fails a folder with no PSD', () => {
    expect(run({ 'assets/characters/a/CREDITS.md': CREDITS })[0]?.message).toContain('no .psd');
  });
  it('passes when there are no characters', () => {
    expect(run({ 'src/a.ts': '' })).toEqual([]);
  });
});
