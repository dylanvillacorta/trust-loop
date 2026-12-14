import type { EncounterRecord, MatchMetrics, MatchRecord } from '../shared/types';

export interface EncounterMetrics {
  roundsPlayed: number;
  roundsTotal: number;
  studentCooperations: number;
  cooperationRate: number;
  studentPoints: number;
  partnerPoints: number;
  guessMatches: boolean | null;
}

/**
 * Calcula las métricas de un encuentro individual para las tablas de resumen.
 */
export function computeEncounterMetrics(encounter: EncounterRecord): EncounterMetrics {
  const roundsPlayed = encounter.rounds.length;
  let studentCooperations = 0;
  let studentPoints = 0;
  let partnerPoints = 0;

  for (const round of encounter.rounds) {
    if (round.studentChoice === 'cooperate') {
      studentCooperations += 1;
    }
    studentPoints += round.studentPoints;
    partnerPoints += round.partnerPoints;
  }

  return {
    roundsPlayed,
    roundsTotal: encounter.roundsTotal,
    studentCooperations,
    cooperationRate: roundsPlayed > 0 ? studentCooperations / roundsPlayed : 0,
    studentPoints,
    partnerPoints,
    guessMatches:
      encounter.guess === null ? null : encounter.guess === encounter.style,
  };
}

/**
 * Recalcula todas las métricas globales de una partida (§5.5).
 */
export function computeMetrics(match: Pick<MatchRecord, 'encounters'>): MatchMetrics {
  let individualScore = 0;
  let groupScore = 0;
  let totalRoundsPlayed = 0;
  let totalStudentCooperations = 0;

  let cooperatorRoundsPlayed = 0;
  let cooperatorStudentCooperations = 0;

  let betrayalsReceived = 0;
  let betrayalCooperated = 0;
  let betrayalProtected = 0;

  let stylesIdentified = 0;

  for (const encounter of match.encounters) {
    const isCooperator =
      encounter.style === 'always_cooperate' || encounter.style === 'reciprocal';

    if (encounter.guess !== null && encounter.guess === encounter.style) {
      stylesIdentified += 1;
    }

    const rounds = encounter.rounds;
    for (let i = 0; i < rounds.length; i += 1) {
      const round = rounds[i];
      totalRoundsPlayed += 1;
      individualScore += round.studentPoints;
      groupScore += round.studentPoints + round.partnerPoints;

      if (round.studentChoice === 'cooperate') {
        totalStudentCooperations += 1;
      }

      if (isCooperator) {
        cooperatorRoundsPlayed += 1;
        if (round.studentChoice === 'cooperate') {
          cooperatorStudentCooperations += 1;
        }
      }

      if (round.betrayal) {
        betrayalsReceived += 1;
        if (i + 1 < rounds.length) {
          const nextRound = rounds[i + 1];
          if (nextRound.studentChoice === 'cooperate') {
            betrayalCooperated += 1;
          } else {
            betrayalProtected += 1;
          }
        }
      }
    }
  }

  return {
    individualScore,
    groupScore,
    groupScoreMax: totalRoundsPlayed * 6,
    cooperationRate:
      totalRoundsPlayed > 0 ? totalStudentCooperations / totalRoundsPlayed : 0,
    trustWithCooperators:
      cooperatorRoundsPlayed > 0
        ? cooperatorStudentCooperations / cooperatorRoundsPlayed
        : null,
    betrayalsReceived,
    betrayalResponses: {
      cooperated: betrayalCooperated,
      protected: betrayalProtected,
    },
    stylesIdentified,
  };
}
