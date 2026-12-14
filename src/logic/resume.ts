import type { GamePhase, MatchRecord, UserSettings } from '../shared/types';

export type ResumePhase = Exclude<GamePhase, 'result'>;

export type ResumeState =
  | {
      destination: 'GAME';
      match: MatchRecord;
      encounterIndex: number;
      phase: ResumePhase;
      roundNumber: number;
    }
  | {
      destination: 'POST';
      match: MatchRecord;
      encounterIndex: number;
      phase: null;
      roundNumber: null;
    };

export type StartDestination = 'GUIDE' | 'PRE';

/**
 * Busca la partida `in_progress` y determina en qué punto exacto reanudar (§10).
 * Devuelve `null` si no existe partida en curso.
 */
export function getResumeState(
  matches: readonly MatchRecord[],
): ResumeState | null {
  const activeMatch = matches.find((m) => m.status === 'in_progress');
  if (!activeMatch) {
    return null;
  }

  const openEncounter = activeMatch.encounters.find((e) => e.guess === null);
  if (!openEncounter) {
    return {
      destination: 'POST',
      match: activeMatch,
      encounterIndex: activeMatch.encounters.length,
      phase: null,
      roundNumber: null,
    };
  }

  const roundsPlayed = openEncounter.rounds.length;
  if (roundsPlayed === 0) {
    return {
      destination: 'GAME',
      match: activeMatch,
      encounterIndex: openEncounter.index,
      phase: 'intro',
      roundNumber: 1,
    };
  }

  if (roundsPlayed < openEncounter.roundsTotal) {
    return {
      destination: 'GAME',
      match: activeMatch,
      encounterIndex: openEncounter.index,
      phase: 'decide',
      roundNumber: roundsPlayed + 1,
    };
  }

  return {
    destination: 'GAME',
    match: activeMatch,
    encounterIndex: openEncounter.index,
    phase: 'guess',
    roundNumber: openEncounter.roundsTotal,
  };
}

/**
 * Determina el destino al pulsar Jugar: 'GUIDE' si aún no vio la guía, o 'PRE' (§10).
 */
export function getStartDestination(
  settings: Pick<UserSettings, 'hasSeenGuide'>,
): StartDestination {
  return settings.hasSeenGuide ? 'PRE' : 'GUIDE';
}
