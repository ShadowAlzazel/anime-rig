import { describe, expect, it } from 'vitest';
import { goodPsd } from '../flat.testing';
import { colorFormat } from './color-format';

describe('color-format', () => {
  it('accepts RGB at 8 and 16 bits', () => {
    expect(colorFormat.run(goodPsd())).toEqual([]);
    expect(colorFormat.run(goodPsd({ bitsPerChannel: 16 }))).toEqual([]);
  });
  it('rejects a non-RGB colour mode', () => {
    const issues = colorFormat.run(goodPsd({ colorMode: 4 }));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.message).toContain('not RGB');
  });
  it('rejects 32-bit channels', () => {
    expect(colorFormat.run(goodPsd({ bitsPerChannel: 32 }))[0]?.message).toContain('32 bits');
  });
});
