import { describe, expect, it } from 'vitest';
import {
  formatRoundResultText,
  partnerDecision,
  payoff,
  resolveRound,
} from '../../src/logic';
import type { Choice, EncounterRecord, RoundRecord } from '../../src/shared/types';

function makeRound(
  round: number,
  studentChoice: Choice,
  partnerChoice: Choice = 'cooperate',
): RoundRecord {
  const { studentPoints, partnerPoints } = payoff(studentChoice, partnerChoice);
  return {
    round,
    studentChoice,
    partnerChoice,
    studentPoints,
    partnerPoints,
    betrayal: studentChoice === 'cooperate' && partnerChoice === 'protect',
  };
}

describe('payoff', () => {
  it('computes all four combinations of the payoff matrix', () => {
    expect(payoff('cooperate', 'cooperate')).toEqual({
      studentPoints: 3,
      partnerPoints: 3,
    });
    expect(payoff('cooperate', 'protect')).toEqual({
      studentPoints: 0,
      partnerPoints: 5,
    });
    expect(payoff('protect', 'cooperate')).toEqual({
      studentPoints: 5,
      partnerPoints: 0,
    });
    expect(payoff('protect', 'protect')).toEqual({
      studentPoints: 1,
      partnerPoints: 1,
    });
  });
});

describe('partnerDecision', () => {
  it('always_cooperate always returns cooperate regardless of history', () => {
    const history = [
      makeRound(1, 'protect', 'cooperate'),
      makeRound(2, 'protect', 'cooperate'),
    ];
    expect(partnerDecision('always_cooperate', [], 1)).toBe('cooperate');
    expect(partnerDecision('always_cooperate', history, 3)).toBe('cooperate');
    expect(partnerDecision('always_cooperate', history, 6)).toBe('cooperate');
  });

  it('reciprocal cooperates on round 1 and mirrors student choice from round r-1', () => {
    const studentChoices: Choice[] = [
      'cooperate',
      'protect',
      'protect',
      'cooperate',
      'cooperate',
      'protect',
    ];
    const partnerChoices: Choice[] = [];
    const rounds: RoundRecord[] = [];

    for (let i = 0; i < studentChoices.length; i += 1) {
      const roundNumber = i + 1;
      const pChoice = partnerDecision('reciprocal', rounds, roundNumber);
      partnerChoices.push(pChoice);
      rounds.push(makeRound(roundNumber, studentChoices[i], pChoice));
    }

    expect(partnerChoices).toEqual([
      'cooperate',
      'cooperate',
      'protect',
      'protect',
      'cooperate',
      'cooperate',
    ]);
  });

  it('opportunist protects only on rounds 2 and 4 regardless of student choices', () => {
    const studentChoices: Choice[] = [
      'cooperate',
      'cooperate',
      'protect',
      'protect',
      'cooperate',
      'protect',
    ];
    const partnerChoices: Choice[] = [];
    const rounds: RoundRecord[] = [];

    for (let i = 0; i < studentChoices.length; i += 1) {
      const roundNumber = i + 1;
      const pChoice = partnerDecision('opportunist', rounds, roundNumber);
      partnerChoices.push(pChoice);
      rounds.push(makeRound(roundNumber, studentChoices[i], pChoice));
    }

    expect(partnerChoices).toEqual([
      'cooperate',
      'protect',
      'cooperate',
      'protect',
      'cooperate',
      'cooperate',
    ]);
  });

  it('grudger cooperates until student protects once, then protects forever', () => {
    const allCoopRounds: RoundRecord[] = [];
    for (let r = 1; r <= 5; r += 1) {
      const p = partnerDecision('grudger', allCoopRounds, r);
      expect(p).toBe('cooperate');
      allCoopRounds.push(makeRound(r, 'cooperate', p));
    }

    const studentChoices: Choice[] = [
      'cooperate',
      'protect',
      'cooperate',
      'cooperate',
      'cooperate',
    ];
    const partnerChoices: Choice[] = [];
    const rounds: RoundRecord[] = [];

    for (let i = 0; i < studentChoices.length; i += 1) {
      const roundNumber = i + 1;
      const pChoice = partnerDecision('grudger', rounds, roundNumber);
      partnerChoices.push(pChoice);
      rounds.push(makeRound(roundNumber, studentChoices[i], pChoice));
    }

    expect(partnerChoices).toEqual([
      'cooperate',
      'cooperate',
      'protect',
      'protect',
      'protect',
    ]);
  });

  it('random follows randomPlan and throws if randomPlan is missing', () => {
    const plan: Choice[] = [
      'protect',
      'cooperate',
      'protect',
      'cooperate',
      'cooperate',
    ];
    for (let r = 1; r <= 5; r += 1) {
      expect(partnerDecision('random', [], r, plan)).toBe(plan[r - 1]);
    }
    expect(() => partnerDecision('random', [], 1, null)).toThrow();
    expect(() => partnerDecision('random', [], 6, plan)).toThrow();
  });

  it('switcher cooperates on rounds 1-2 and protects from round 3 onwards', () => {
    const partnerChoices: Choice[] = [];
    const rounds: RoundRecord[] = [];

    for (let r = 1; r <= 5; r += 1) {
      const pChoice = partnerDecision('switcher', rounds, r);
      partnerChoices.push(pChoice);
      rounds.push(makeRound(r, 'cooperate', pChoice));
    }

    expect(partnerChoices).toEqual([
      'cooperate',
      'cooperate',
      'protect',
      'protect',
      'protect',
    ]);
  });
});

describe('resolveRound and formatRoundResultText', () => {
  it('resolves round record with betrayal flag and throws when encounter is full', () => {
    const encounter: Pick<
      EncounterRecord,
      'style' | 'randomPlan' | 'rounds' | 'roundsTotal'
    > = {
      style: 'opportunist',
      randomPlan: null,
      roundsTotal: 6,
      rounds: [makeRound(1, 'cooperate', 'cooperate')],
    };

    const round2 = resolveRound(encounter, 'cooperate');
    expect(round2).toEqual({
      round: 2,
      studentChoice: 'cooperate',
      partnerChoice: 'protect',
      studentPoints: 0,
      partnerPoints: 5,
      betrayal: true,
    });

    const fullEncounter = {
      ...encounter,
      roundsTotal: 1,
    };
    expect(() => resolveRound(fullEncounter, 'cooperate')).toThrow();
  });

  it('formats all four round result texts matching design copy', () => {
    expect(
      formatRoundResultText(
        { studentChoice: 'cooperate', partnerChoice: 'cooperate' },
        'Alba',
      ),
    ).toBe('Ambos cooperaron. Cada uno suma 3 puntos en esta ronda.');

    expect(
      formatRoundResultText(
        { studentChoice: 'cooperate', partnerChoice: 'protect' },
        'Alba',
      ),
    ).toBe('Cooperaste y Alba se protegió. Tú sumas 0 y Alba suma 5 en esta ronda.');

    expect(
      formatRoundResultText(
        { studentChoice: 'protect', partnerChoice: 'cooperate' },
        'Bruno',
      ),
    ).toBe('Te protegiste y Bruno cooperó. Tú sumas 5 y Bruno suma 0 en esta ronda.');

    expect(
      formatRoundResultText(
        { studentChoice: 'protect', partnerChoice: 'protect' },
        'Clara',
      ),
    ).toBe('Ambos se protegieron. Cada uno suma 1 punto en esta ronda.');
  });
});
