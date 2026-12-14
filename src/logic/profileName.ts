export const PROFILE_NAME_MIN_LENGTH = 1;
export const PROFILE_NAME_MAX_LENGTH = 32;

const ALLOWED_PROFILE_NAME_REGEX = /^[\p{L}0-9 .-]+$/u;

export interface ProfileNameValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export function normalizeProfileName(name: string): string {
  return name.trim();
}

export function profileNameKey(name: string): string {
  return normalizeProfileName(name).toLocaleLowerCase('es');
}

export function isSameProfileName(a: string, b: string): boolean {
  return profileNameKey(a) === profileNameKey(b);
}

export function validateProfileName(name: string): ProfileNameValidationResult {
  const normalized = normalizeProfileName(name);

  if (normalized.length < PROFILE_NAME_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: 'Escribe un nombre o código de estudiante.',
    };
  }

  if (normalized.length > PROFILE_NAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: 'El nombre debe tener como máximo 32 caracteres.',
    };
  }

  if (!ALLOWED_PROFILE_NAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Solo se permiten letras (incluidas tildes y ñ), dígitos, espacios, guion (-) y punto (.).',
    };
  }

  return { valid: true, normalized };
}
