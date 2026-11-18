import { describe, expect, it } from 'vitest';
import { applyKey, KEYBOARD_ROWS } from '../../src/ui/keyboard';

describe('on-screen keyboard', () => {
  it('has the spanish letters, digits, space and delete', () => {
    const all = KEYBOARD_ROWS.flat();
    for (const ch of 'abcdefghijklmnñopqrstuvwxyz0123456789') expect(all).toContain(ch);
    expect(all).toContain('espacio');
    expect(all).toContain('borrar');
    expect(KEYBOARD_ROWS.every((r) => r.length <= 7)).toBe(true);
  });

  it('appends letters', () => {
    expect(applyKey('har', 'r')).toBe('harr');
  });

  it('space is not doubled nor leading', () => {
    expect(applyKey('harry', 'espacio')).toBe('harry ');
    expect(applyKey('harry ', 'espacio')).toBe('harry ');
    expect(applyKey('', 'espacio')).toBe('');
  });

  it('borrar removes the last character', () => {
    expect(applyKey('harr', 'borrar')).toBe('har');
    expect(applyKey('', 'borrar')).toBe('');
  });

  it('caps the query length', () => {
    expect(applyKey('x'.repeat(40), 'a')).toBe('x'.repeat(40));
  });
});
