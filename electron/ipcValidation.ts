// Validación en tiempo de ejecución de las cargas IPC recibidas desde el renderer.
// Funciones puras (sin dependencias de Electron) para poder probarlas con Vitest.

import { validateProfileName } from '../src/logic/profileName';
import { PARTNER_BY_ID } from '../src/shared/partners';
import { PAYOFF_MATRIX } from '../src/shared/payoffs';
import { PARTNER_STYLE_BY_ID } from '../src/shared/styles';
import type {
  BlockId,
  Choice,
  EncounterRecord,
  GuessOption,
  MatchMetrics,
  MatchRecord,
  PartnerStyle,
  RoundRecord,
  SelfReport,
  UserSettings,
} from '../src/shared/types';

export const MAX_ID_LENGTH = 64;
export const ENCOUNTERS_PER_MATCH = 6;
export const BLOCK_1_ROUNDS = 6;
export const BLOCK_2_ROUNDS = 5;
export const RANDOM_PLAN_LENGTH = 5;

/** Formato UUID estándar generado por `crypto.randomUUID()`. */
export const USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const MATCH_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const VALID_CHOICES: ReadonlySet<Choice> = new Set(['cooperate', 'protect']);
const ALLOWED_SETTINGS_KEYS: ReadonlySet<string> = new Set([
  'version',
  'highContrast',
  'textSize',
  'reduceMotion',
  'audioEnabled',
  'audioVolume',
  'hasSeenGuide',
]);

export class IpcValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IpcValidationError';
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** Identificador genérico seguro (para partidas): cadena no vacía, acotada y solo [A-Za-z0-9_-]. */
export function isValidId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_ID_LENGTH &&
    MATCH_ID_PATTERN.test(value)
  );
}

/** Identificador de perfil estricto: UUID válido generado por `crypto.randomUUID()`. */
export function isValidUserId(value: unknown): value is string {
  return typeof value === 'string' && USER_ID_PATTERN.test(value);
}

/** Valida el identificador de usuario para `select-user` y `delete-user`. */
export function validateUserId(payload: unknown): string {
  if (!isValidUserId(payload)) {
    throw new IpcValidationError('El identificador de perfil no es válido.');
  }
  return payload;
}

/** Valida y normaliza el nombre de perfil para `create-user` usando las reglas de §6. */
export function validateUserName(payload: unknown): string {
  if (typeof payload !== 'string') {
    throw new IpcValidationError('El nombre del perfil debe ser un texto válido.');
  }
  const result = validateProfileName(payload);
  if (!result.valid) {
    throw new IpcValidationError(result.error ?? 'El nombre del perfil no es válido.');
  }
  return result.normalized;
}

/**
 * Valida la carga parcial del canal `update-settings`.
 * Valida tipos y rangos (`audioVolume` en `0..1`, `textSize` en `'normal' | 'large'`, booleanos)
 * y rechaza claves desconocidas.
 */
export function validateSettingsPatch(payload: unknown): Partial<UserSettings> {
  if (!isPlainObject(payload)) {
    throw new IpcValidationError('Los ajustes deben ser un objeto válido.');
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_SETTINGS_KEYS.has(key)) {
      throw new IpcValidationError('Los ajustes contienen claves no permitidas.');
    }
  }

  const result: Partial<UserSettings> = {};

  if ('version' in payload && payload.version !== undefined) {
    if (payload.version !== 1) {
      throw new IpcValidationError('La versión de ajustes no es válida.');
    }
    result.version = 1;
  }

  const booleanKeys = ['highContrast', 'reduceMotion', 'audioEnabled', 'hasSeenGuide'] as const;

  for (const key of booleanKeys) {
    if (key in payload && payload[key] !== undefined) {
      if (typeof payload[key] !== 'boolean') {
        throw new IpcValidationError(`El ajuste ${key} debe ser booleano.`);
      }
      result[key] = payload[key];
    }
  }

  if ('textSize' in payload && payload.textSize !== undefined) {
    if (payload.textSize !== 'normal' && payload.textSize !== 'large') {
      throw new IpcValidationError("El tamaño de texto debe ser 'normal' o 'large'.");
    }
    result.textSize = payload.textSize;
  }

  if ('audioVolume' in payload && payload.audioVolume !== undefined) {
    const vol = payload.audioVolume;
    if (typeof vol !== 'number' || !Number.isFinite(vol) || vol < 0 || vol > 1) {
      throw new IpcValidationError('El volumen debe ser un número entre 0 y 1.');
    }
    result.audioVolume = vol;
  }

  return result;
}

function validateSelfReport(value: unknown, fieldName: string): SelfReport {
  if (!isPlainObject(value)) {
    throw new IpcValidationError(`El autorreporte ${fieldName} debe ser un objeto válido.`);
  }
  const { mood, stress } = value;
  if (typeof mood !== 'number' || !Number.isInteger(mood) || mood < 1 || mood > 5) {
    throw new IpcValidationError(`El ánimo (${fieldName}) debe ser un entero entre 1 y 5.`);
  }
  if (typeof stress !== 'number' || !Number.isInteger(stress) || stress < 1 || stress > 5) {
    throw new IpcValidationError(`El estrés (${fieldName}) debe ser un entero entre 1 y 5.`);
  }
  return { mood, stress };
}

function isValidChoice(value: unknown): value is Choice {
  return typeof value === 'string' && VALID_CHOICES.has(value as Choice);
}

function isValidPartnerStyle(value: unknown): value is PartnerStyle {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PARTNER_STYLE_BY_ID, value);
}

function isValidPartnerId(value: unknown): value is string {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PARTNER_BY_ID, value);
}

function isValidGuessOption(value: unknown): value is GuessOption {
  return value === 'unsure' || isValidPartnerStyle(value);
}

function validateRoundRecord(
  value: unknown,
  expectedRound: number,
  roundsTotal: number,
  encounterIndex: number
): RoundRecord {
  if (!isPlainObject(value)) {
    throw new IpcValidationError(
      `La ronda ${expectedRound} del encuentro ${encounterIndex} no es válida.`
    );
  }

  const { round, studentChoice, partnerChoice, studentPoints, partnerPoints, betrayal } = value;

  if (
    typeof round !== 'number' ||
    !Number.isInteger(round) ||
    round < 1 ||
    round > roundsTotal ||
    round !== expectedRound
  ) {
    throw new IpcValidationError(
      `El número de ronda en el encuentro ${encounterIndex} debe ser consecutivo (esperado ${expectedRound}, límite ${roundsTotal}).`
    );
  }
  if (!isValidChoice(studentChoice)) {
    throw new IpcValidationError(
      `La decisión del estudiante en la ronda ${expectedRound} del encuentro ${encounterIndex} no es válida.`
    );
  }
  if (!isValidChoice(partnerChoice)) {
    throw new IpcValidationError(
      `La decisión del compañero en la ronda ${expectedRound} del encuentro ${encounterIndex} no es válida.`
    );
  }

  const expectedPayoff = PAYOFF_MATRIX[studentChoice][partnerChoice];
  if (studentPoints !== expectedPayoff.studentPoints || partnerPoints !== expectedPayoff.partnerPoints) {
    throw new IpcValidationError(
      `Los puntos de la ronda ${expectedRound} del encuentro ${encounterIndex} no coinciden con la matriz de pagos.`
    );
  }

  const expectedBetrayal = studentChoice === 'cooperate' && partnerChoice === 'protect';
  if (typeof betrayal !== 'boolean' || betrayal !== expectedBetrayal) {
    throw new IpcValidationError(
      `El indicador de traición en la ronda ${expectedRound} del encuentro ${encounterIndex} no es coherente.`
    );
  }

  return {
    round,
    studentChoice,
    partnerChoice,
    studentPoints: expectedPayoff.studentPoints,
    partnerPoints: expectedPayoff.partnerPoints,
    betrayal,
  };
}

function validateEncounterRecord(
  value: unknown,
  expectedIndex: number,
  seenStyles: Set<PartnerStyle>,
  seenPartners: Set<string>
): EncounterRecord {
  if (!isPlainObject(value)) {
    throw new IpcValidationError(`El encuentro ${expectedIndex} no es válido.`);
  }

  const { index, block, roundsTotal, partnerId, style, randomPlan, guess, rounds } = value;

  if (typeof index !== 'number' || !Number.isInteger(index) || index !== expectedIndex) {
    throw new IpcValidationError(
      `El índice del encuentro debe ser ${expectedIndex}.`
    );
  }

  const expectedBlock: BlockId = expectedIndex <= 3 ? 1 : 2;
  const expectedRoundsTotal = expectedBlock === 1 ? BLOCK_1_ROUNDS : BLOCK_2_ROUNDS;

  if (block !== expectedBlock) {
    throw new IpcValidationError(
      `El encuentro ${expectedIndex} debe pertenecer al bloque ${expectedBlock}.`
    );
  }
  if (roundsTotal !== expectedRoundsTotal) {
    throw new IpcValidationError(
      `El encuentro ${expectedIndex} del bloque ${expectedBlock} debe tener ${expectedRoundsTotal} rondas totales.`
    );
  }

  if (!isValidPartnerId(partnerId)) {
    throw new IpcValidationError(`El compañero del encuentro ${expectedIndex} no es válido.`);
  }
  if (seenPartners.has(partnerId)) {
    throw new IpcValidationError('Los compañeros deben ser distintos entre encuentros.');
  }
  seenPartners.add(partnerId);

  if (!isValidPartnerStyle(style)) {
    throw new IpcValidationError(`El estilo del encuentro ${expectedIndex} no es válido.`);
  }
  if (PARTNER_STYLE_BY_ID[style].block !== expectedBlock) {
    throw new IpcValidationError(
      `El estilo '${style}' no corresponde al bloque ${expectedBlock}.`
    );
  }
  if (seenStyles.has(style)) {
    throw new IpcValidationError('Los estilos de los encuentros deben ser distintos.');
  }
  seenStyles.add(style);

  let validRandomPlan: Choice[] | null = null;
  if (style === 'random') {
    if (
      !Array.isArray(randomPlan) ||
      randomPlan.length !== RANDOM_PLAN_LENGTH ||
      !randomPlan.every(isValidChoice)
    ) {
      throw new IpcValidationError(
        `El encuentro ${expectedIndex} con estilo 'random' debe incluir un randomPlan de ${RANDOM_PLAN_LENGTH} decisiones válidas.`
      );
    }
    validRandomPlan = [...randomPlan];
  } else if (randomPlan !== null) {
    throw new IpcValidationError(
      `Solo el estilo 'random' puede tener randomPlan (encuentro ${expectedIndex}).`
    );
  }

  if (guess !== null && !isValidGuessOption(guess)) {
    throw new IpcValidationError(
      `La suposición de estilo del encuentro ${expectedIndex} no es válida.`
    );
  }

  if (!Array.isArray(rounds) || rounds.length > expectedRoundsTotal) {
    throw new IpcValidationError(
      `Las rondas del encuentro ${expectedIndex} no pueden superar ${expectedRoundsTotal}.`
    );
  }

  const validRounds = rounds.map((r, rIdx) =>
    validateRoundRecord(r, rIdx + 1, expectedRoundsTotal, expectedIndex)
  );

  return {
    index,
    block: expectedBlock,
    roundsTotal: expectedRoundsTotal,
    partnerId,
    style,
    randomPlan: validRandomPlan,
    guess,
    rounds: validRounds,
  };
}

function validateMatchMetrics(value: unknown): MatchMetrics {
  if (!isPlainObject(value)) {
    throw new IpcValidationError('Las métricas de la partida deben ser un objeto válido.');
  }

  const {
    individualScore,
    groupScore,
    groupScoreMax,
    cooperationRate,
    trustWithCooperators,
    betrayalsReceived,
    betrayalResponses,
    stylesIdentified,
  } = value;

  if (!isNonNegativeInt(individualScore)) {
    throw new IpcValidationError('La puntuación individual debe ser un entero no negativo.');
  }
  if (!isNonNegativeInt(groupScore)) {
    throw new IpcValidationError('La puntuación grupal debe ser un entero no negativo.');
  }
  if (!isNonNegativeInt(groupScoreMax)) {
    throw new IpcValidationError('La puntuación grupal máxima debe ser un entero no negativo.');
  }
  if (
    typeof cooperationRate !== 'number' ||
    !Number.isFinite(cooperationRate) ||
    cooperationRate < 0 ||
    cooperationRate > 1
  ) {
    throw new IpcValidationError('La tasa de cooperación debe estar entre 0 y 1.');
  }
  if (
    trustWithCooperators !== null &&
    (typeof trustWithCooperators !== 'number' ||
      !Number.isFinite(trustWithCooperators) ||
      trustWithCooperators < 0 ||
      trustWithCooperators > 1)
  ) {
    throw new IpcValidationError('La confianza con cooperadores debe ser null o un número entre 0 y 1.');
  }
  if (!isNonNegativeInt(betrayalsReceived)) {
    throw new IpcValidationError('Las traiciones recibidas deben ser un entero no negativo.');
  }
  if (
    !isPlainObject(betrayalResponses) ||
    !isNonNegativeInt(betrayalResponses.cooperated) ||
    !isNonNegativeInt(betrayalResponses.protected)
  ) {
    throw new IpcValidationError('Las respuestas ante traición no son válidas.');
  }
  if (
    typeof stylesIdentified !== 'number' ||
    !Number.isInteger(stylesIdentified) ||
    stylesIdentified < 0 ||
    stylesIdentified > ENCOUNTERS_PER_MATCH
  ) {
    throw new IpcValidationError(
      `Los estilos identificados deben ser un entero entre 0 y ${ENCOUNTERS_PER_MATCH}.`
    );
  }

  return {
    individualScore,
    groupScore,
    groupScoreMax,
    cooperationRate,
    trustWithCooperators,
    betrayalsReceived,
    betrayalResponses: {
      cooperated: betrayalResponses.cooperated,
      protected: betrayalResponses.protected,
    },
    stylesIdentified,
  };
}

/**
 * Valida un `MatchRecord` completo recibido por el canal `save-checkpoint`.
 */
export function validateMatchRecord(payload: unknown): MatchRecord {
  if (!isPlainObject(payload)) {
    throw new IpcValidationError('Los datos de la partida deben ser un objeto válido.');
  }

  const { id, startedAt, completedAt, status, seed, pre, post, encounters, metrics } = payload;

  if (!isValidId(id)) {
    throw new IpcValidationError('El identificador de la partida no es válido.');
  }
  if (typeof startedAt !== 'string' || startedAt.length === 0 || Number.isNaN(Date.parse(startedAt))) {
    throw new IpcValidationError('La fecha de inicio de la partida no es válida.');
  }
  if (status !== 'in_progress' && status !== 'completed') {
    throw new IpcValidationError("El estado de la partida debe ser 'in_progress' o 'completed'.");
  }

  if (status === 'in_progress') {
    if (completedAt !== null) {
      throw new IpcValidationError('Una partida en curso debe tener completedAt en null.');
    }
  } else {
    if (
      typeof completedAt !== 'string' ||
      completedAt.length === 0 ||
      Number.isNaN(Date.parse(completedAt))
    ) {
      throw new IpcValidationError('Una partida completada debe tener una fecha completedAt válida.');
    }
  }

  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    throw new IpcValidationError('La semilla de la partida debe ser un número finito.');
  }

  const validPre = validateSelfReport(pre, 'pre');

  let validPost: SelfReport | null = null;
  if (status === 'in_progress') {
    if (post !== null) {
      throw new IpcValidationError('El autorreporte post debe ser null mientras la partida está en curso.');
    }
  } else {
    if (post === null) {
      throw new IpcValidationError('El autorreporte post es obligatorio en una partida completada.');
    }
    validPost = validateSelfReport(post, 'post');
  }

  if (!Array.isArray(encounters) || encounters.length !== ENCOUNTERS_PER_MATCH) {
    throw new IpcValidationError(
      `La partida debe contener exactamente ${ENCOUNTERS_PER_MATCH} encuentros.`
    );
  }

  const seenStyles = new Set<PartnerStyle>();
  const seenPartners = new Set<string>();
  const validEncounters = encounters.map((enc, idx) =>
    validateEncounterRecord(enc, idx + 1, seenStyles, seenPartners)
  );

  const validMetrics = validateMatchMetrics(metrics);

  return {
    id,
    startedAt,
    completedAt: status === 'in_progress' ? null : (completedAt as string),
    status,
    seed,
    pre: validPre,
    post: validPost,
    encounters: validEncounters,
    metrics: validMetrics,
  };
}

/**
 * Convierte cualquier error del proceso principal en un mensaje seguro en español
 * para el renderer, evitando exponer rutas internas del sistema de archivos.
 */
export function sanitizeIpcError(error: unknown): Error {
  if (error instanceof IpcValidationError) {
    return new Error(error.message);
  }
  if (error instanceof Error && error.name === 'StoreError') {
    return new Error(error.message);
  }
  return new Error('No se pudo completar la operación en el almacenamiento local.');
}
