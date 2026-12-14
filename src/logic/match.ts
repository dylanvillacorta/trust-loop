import { PARTNERS } from '../shared/partners';
import type {
  BlockId,
  Choice,
  EncounterRecord,
  GuessOption,
  MatchRecord,
  PartnerStyle,
  SelfReport,
} from '../shared/types';
import { resolveRound } from './gameRules';
import { computeMetrics } from './metrics';
import { mulberry32, shuffleWithRng } from './prng';

const BLOCK_1_STYLES: readonly PartnerStyle[] = [
  'always_cooperate',
  'reciprocal',
  'opportunist',
];

const BLOCK_2_STYLES: readonly PartnerStyle[] = [
  'grudger',
  'random',
  'switcher',
];

export const BLOCK_1_ROUNDS = 6;
export const BLOCK_2_ROUNDS = 5;

/**
 * Genera el plan de 5 decisiones para el estilo `random` con al menos
 * 2 cooperaciones y 2 protecciones en orden barajado.
 */
export function generateRandomPlan(rng: () => number): Choice[] {
  const extra: Choice = rng() < 0.5 ? 'cooperate' : 'protect';
  return shuffleWithRng<Choice>(
    ['cooperate', 'cooperate', 'protect', 'protect', extra],
    rng,
  );
}

/**
 * Crea una partida determinista a partir de `seed`, `pre` y `now`.
 * Si no se pasa `id`, genera uno determinista a partir de `seed` y `now`.
 */
export function createMatch(
  seed: number,
  pre: SelfReport,
  now: string,
  id?: string,
): MatchRecord {
  const rng = mulberry32(seed);
  const block1Order = shuffleWithRng(BLOCK_1_STYLES, rng);
  const block2Order = shuffleWithRng(BLOCK_2_STYLES, rng);
  const orderedStyles: Array<{ block: BlockId; roundsTotal: number; style: PartnerStyle }> = [
    ...block1Order.map((style) => ({
      block: 1 as const,
      roundsTotal: BLOCK_1_ROUNDS,
      style,
    })),
    ...block2Order.map((style) => ({
      block: 2 as const,
      roundsTotal: BLOCK_2_ROUNDS,
      style,
    })),
  ];

  const shuffledPartners = shuffleWithRng(PARTNERS, rng);

  const encounters: EncounterRecord[] = orderedStyles.map((entry, idx) => ({
    index: idx + 1,
    block: entry.block,
    roundsTotal: entry.roundsTotal,
    partnerId: shuffledPartners[idx].id,
    style: entry.style,
    randomPlan: entry.style === 'random' ? generateRandomPlan(rng) : null,
    guess: null,
    rounds: [],
  }));

  const normalizedSeed = seed >>> 0;
  const safeNow = now.replace(/[^A-Za-z0-9_-]/g, '');
  const matchId = id ?? `match-${normalizedSeed}-${safeNow || '0'}`.slice(0, 64);

  return {
    id: matchId,
    startedAt: now,
    completedAt: null,
    status: 'in_progress',
    seed,
    pre: { mood: pre.mood, stress: pre.stress },
    post: null,
    encounters,
    metrics: computeMetrics({ encounters }),
  };
}

/**
 * Aplica una decisión del estudiante en el encuentro indicado (1..6) de forma inmutable
 * y recalcula las métricas de la partida.
 */
export function applyRound(
  match: MatchRecord,
  encounterIndex: number,
  studentChoice: Choice,
): MatchRecord {
  const targetIdx = match.encounters.findIndex((e) => e.index === encounterIndex);
  if (targetIdx === -1) {
    throw new Error(`Encuentro no encontrado: ${encounterIndex}`);
  }

  const target = match.encounters[targetIdx];
  const roundRecord = resolveRound(target, studentChoice);

  const updatedEncounter: EncounterRecord = {
    ...target,
    rounds: [...target.rounds, roundRecord],
  };

  const encounters = match.encounters.map((enc, idx) =>
    idx === targetIdx ? updatedEncounter : enc,
  );

  return {
    ...match,
    encounters,
    metrics: computeMetrics({ encounters }),
  };
}

/**
 * Registra el estilo supuesto para un encuentro (1..6) de forma inmutable
 * y recalcula las métricas de la partida.
 */
export function recordGuess(
  match: MatchRecord,
  encounterIndex: number,
  guess: GuessOption,
): MatchRecord {
  const targetIdx = match.encounters.findIndex((e) => e.index === encounterIndex);
  if (targetIdx === -1) {
    throw new Error(`Encuentro no encontrado: ${encounterIndex}`);
  }

  const target = match.encounters[targetIdx];
  if (target.rounds.length < target.roundsTotal) {
    throw new Error(
      `No se puede registrar el estilo supuesto antes de completar las ${target.roundsTotal} rondas del encuentro ${encounterIndex}.`,
    );
  }

  const updatedEncounter: EncounterRecord = {
    ...target,
    guess,
  };

  const encounters = match.encounters.map((enc, idx) =>
    idx === targetIdx ? updatedEncounter : enc,
  );

  return {
    ...match,
    encounters,
    metrics: computeMetrics({ encounters }),
  };
}

/**
 * Registra el autorreporte final y marca la partida como `completed` de forma inmutable.
 */
export function completeMatch(
  match: MatchRecord,
  post: SelfReport,
  completedAt: string,
): MatchRecord {
  const allEncountersClosed = match.encounters.every((e) => e.guess !== null);
  if (!allEncountersClosed) {
    throw new Error(
      'No se puede completar la partida mientras queden encuentros sin estilo supuesto.',
    );
  }

  return {
    ...match,
    post: { mood: post.mood, stress: post.stress },
    status: 'completed',
    completedAt,
    metrics: computeMetrics({ encounters: match.encounters }),
  };
}
