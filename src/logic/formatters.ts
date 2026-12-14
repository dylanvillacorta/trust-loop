export const EM_DASH = '—';

/**
 * Formatea una proporción `0..1` como porcentaje entero (ej. `73 %`) o `—` si es `null`.
 */
export function formatPercent(rate: number | null): string {
  if (rate === null) {
    return EM_DASH;
  }
  return `${Math.round(rate * 100)} %`;
}

export interface BetrayalResponseDisplay {
  value: string;
  description: string;
}

/**
 * Formatea la métrica de respuesta ante una traición para tarjetas y tablas.
 */
export function formatBetrayalResponse(responses: {
  cooperated: number;
  protected: number;
}): BetrayalResponseDisplay {
  const total = responses.cooperated + responses.protected;
  if (total === 0) {
    return {
      value: EM_DASH,
      description: 'No hubo traiciones con respuesta en esta partida.',
    };
  }

  return {
    value: `${responses.cooperated} de ${total}`,
    description: `Tras una traición volviste a cooperar ${responses.cooperated} de ${total} veces`,
  };
}

/**
 * Devuelve `—` cuando el valor es `null` o `undefined`.
 */
export function formatOrDash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return EM_DASH;
  }
  return String(value);
}

/**
 * Formatea la variación de un autorreporte (ej. `3 → 4`), o `—` si falta el valor final.
 */
export function formatSelfReportChange(
  before: number,
  after: number | null,
): string {
  if (after === null) {
    return EM_DASH;
  }
  return `${before} → ${after}`;
}
