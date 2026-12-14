import { PAYOFF_MATRIX, type RoundPayoff } from '../shared/payoffs';
import type { Choice, EncounterRecord, PartnerStyle, RoundRecord } from '../shared/types';

/**
 * Devuelve los puntos de la ronda según la matriz oficial (§5.2).
 */
export function payoff(student: Choice, partner: Choice): RoundPayoff {
  return PAYOFF_MATRIX[student][partner];
}

/**
 * Calcula la decisión del compañero en la ronda `roundNumber` (1-based)
 * según las reglas de la sección 5.3.
 */
export function partnerDecision(
  style: PartnerStyle,
  previousRounds: readonly RoundRecord[],
  roundNumber: number,
  randomPlan?: readonly Choice[] | null,
): Choice {
  if (roundNumber < 1) {
    throw new Error(`Número de ronda inválido: ${roundNumber}`);
  }

  switch (style) {
    case 'always_cooperate':
      return 'cooperate';

    case 'reciprocal': {
      if (roundNumber === 1 || previousRounds.length === 0) {
        return 'cooperate';
      }
      const prevRound =
        previousRounds.find((r) => r.round === roundNumber - 1) ??
        previousRounds[previousRounds.length - 1];
      return prevRound.studentChoice;
    }

    case 'opportunist':
      return roundNumber === 2 || roundNumber === 4 ? 'protect' : 'cooperate';

    case 'grudger': {
      const studentEverProtected = previousRounds.some(
        (r) => r.studentChoice === 'protect',
      );
      return studentEverProtected ? 'protect' : 'cooperate';
    }

    case 'random': {
      if (!randomPlan || roundNumber - 1 >= randomPlan.length) {
        throw new Error(
          `El estilo 'random' requiere un randomPlan válido para la ronda ${roundNumber}.`,
        );
      }
      return randomPlan[roundNumber - 1];
    }

    case 'switcher':
      return roundNumber <= 2 ? 'cooperate' : 'protect';
  }
}

/**
 * Resuelve la siguiente ronda de un encuentro y devuelve el RoundRecord.
 */
export function resolveRound(
  encounter: Pick<EncounterRecord, 'style' | 'randomPlan' | 'rounds' | 'roundsTotal'>,
  studentChoice: Choice,
): RoundRecord {
  const roundNumber = encounter.rounds.length + 1;
  if (roundNumber > encounter.roundsTotal) {
    throw new Error(
      `El encuentro ya completó sus ${encounter.roundsTotal} rondas.`,
    );
  }

  const partnerChoice = partnerDecision(
    encounter.style,
    encounter.rounds,
    roundNumber,
    encounter.randomPlan,
  );
  const { studentPoints, partnerPoints } = payoff(studentChoice, partnerChoice);
  const betrayal = studentChoice === 'cooperate' && partnerChoice === 'protect';

  return {
    round: roundNumber,
    studentChoice,
    partnerChoice,
    studentPoints,
    partnerPoints,
    betrayal,
  };
}

/**
 * Genera el texto descriptivo de la fase `result` para una ronda (§5.6).
 */
export function formatRoundResultText(
  round: Pick<RoundRecord, 'studentChoice' | 'partnerChoice'>,
  partnerName: string,
): string {
  if (round.studentChoice === 'cooperate' && round.partnerChoice === 'cooperate') {
    return 'Ambos cooperaron. Cada uno suma 3 puntos en esta ronda.';
  }
  if (round.studentChoice === 'cooperate' && round.partnerChoice === 'protect') {
    return `Cooperaste y ${partnerName} se protegió. Tú sumas 0 y ${partnerName} suma 5 en esta ronda.`;
  }
  if (round.studentChoice === 'protect' && round.partnerChoice === 'cooperate') {
    return `Te protegiste y ${partnerName} cooperó. Tú sumas 5 y ${partnerName} suma 0 en esta ronda.`;
  }
  return 'Ambos se protegieron. Cada uno suma 1 punto en esta ronda.';
}
