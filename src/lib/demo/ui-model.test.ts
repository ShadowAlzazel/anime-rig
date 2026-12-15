import { describe, expect, it } from 'vitest';
import { activeExpression, expressionForKey, firstPsd, initialTheme } from './ui-model';

const expressions = [
  { id: 'smile', label: 'smile', hotkey: '1' },
  { id: 'shy', label: 'shy', hotkey: '2' },
  { id: 'angry', label: 'angry', hotkey: '3' },
  { id: 'plain', label: 'plain' },
];

describe('expressionForKey', () => {
  it('maps a hotkey to its expression', () => {
    expect(expressionForKey('3', expressions)).toBe('angry');
  });
  it('maps 0 and Escape to neutral', () => {
    expect(expressionForKey('0', expressions)).toBeNull();
    expect(expressionForKey('Escape', expressions)).toBeNull();
  });
  it('ignores other keys, even ones an expression without a hotkey could match', () => {
    expect(expressionForKey('a', expressions)).toBeUndefined();
    expect(expressionForKey('9', expressions)).toBeUndefined();
  });
});

describe('firstPsd', () => {
  it('picks the first .psd regardless of case', () => {
    expect(firstPsd([{ name: 'a.png' }, { name: 'B.PSD' }, { name: 'c.psd' }])?.name).toBe('B.PSD');
  });
  it('returns undefined without a psd', () => {
    expect(firstPsd([{ name: 'a.png' }])).toBeUndefined();
    expect(firstPsd(null)).toBeUndefined();
  });
});

describe('initialTheme', () => {
  it('prefers the saved pick', () => {
    expect(initialTheme('light', true)).toBe('light');
    expect(initialTheme('dark', false)).toBe('dark');
  });
  it('follows the system otherwise', () => {
    expect(initialTheme(null, true)).toBe('dark');
    expect(initialTheme('junk', false)).toBe('light');
  });
});

describe('activeExpression', () => {
  it('is null when nothing is shown strongly', () => {
    expect(activeExpression(undefined)).toBeNull();
    expect(activeExpression({ smile: 0.1 })).toBeNull();
  });
  it('returns the strongest expression above half', () => {
    expect(activeExpression({ smile: 0.2, angry: 0.9 })).toBe('angry');
  });
});
