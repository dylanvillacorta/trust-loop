import { describe, expect, it } from 'vitest';
import {
  isSameProfileName,
  normalizeProfileName,
  profileNameKey,
  validateProfileName,
} from '../../src/logic/profileName';

describe('profileName', () => {
  it('accepts valid names with length 1..32 after trim', () => {
    expect(validateProfileName('  A  ')).toEqual({ valid: true, normalized: 'A' });
    const max32 = 'a'.repeat(32);
    expect(validateProfileName(` ${max32} `)).toEqual({ valid: true, normalized: max32 });
  });

  it('rejects empty or > 32 characters after trim', () => {
    expect(validateProfileName('').valid).toBe(false);
    expect(validateProfileName('   ').valid).toBe(false);
    expect(validateProfileName('a'.repeat(33)).valid).toBe(false);
  });

  it('accepts accented letters, ñ/Ñ, digits, spaces, hyphen and dot', () => {
    const validNames = [
      'Sofía Álvarez',
      'Iñaki-01',
      'A. Pérez Ñandú',
      'Est-2026.1',
      'María José 9',
    ];
    for (const name of validNames) {
      expect(validateProfileName(name).valid).toBe(true);
    }
  });

  it('rejects disallowed characters', () => {
    const invalidNames = [
      'ana_123',
      'user@mail',
      'hola!',
      'a/b',
      'nombre*1',
      'perfil#1',
    ];
    for (const name of invalidNames) {
      const res = validateProfileName(name);
      expect(res.valid).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });

  it('normalizes and compares names case-insensitively after trim', () => {
    expect(normalizeProfileName('  Sofía  ')).toBe('Sofía');
    expect(profileNameKey('  Sofía ÁLVAREZ  ')).toBe('sofía álvarez');
    expect(isSameProfileName('  Sofía ', 'sofía')).toBe(true);
    expect(isSameProfileName('IÑAKI-1', 'iñaki-1')).toBe(true);
    expect(isSameProfileName('Alba', 'Bruno')).toBe(false);
  });
});
