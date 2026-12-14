import { describe, expect, it } from 'vitest';
import {
  applyRound,
  BLOCK_1_ROUNDS,
  BLOCK_2_ROUNDS,
  completeMatch,
  computeEncounterMetrics,
  computeMetrics,
  createMatch,
  mulberry32,
  recordGuess,
} from '../../src/logic';
import { PARTNERS } from '../../src/shared/partners';
import type { Choice, EncounterRecord, MatchRecord } from '../../src/shared/types';

describe('createMatch', () => {
  const pre = { mood: 3, stress: 2 };
  const now = '2026-04-01T10:00:00.000Z';

  it('is completely deterministic for the same seed', () => {
    const m1 = createMatch(123456, pre, now);
    const m2 = createMatch(123456, pre, now);
    expect(m1).toEqual(m2);
  });

  it('produces Block 1 first (6 rounds) and Block 2 second (5 rounds) with all 6 distinct styles and partners', () => {
    const match = createMatch(42, pre, now);

    expect(match.status).toBe('in_progress');
    expect(match.completedAt).toBeNull();
    expect(match.encounters).toHaveLength(6);

    const block1 = match.encounters.slice(0, 3);
    const block2 = match.encounters.slice(3, 6);

    expect(block1.map((e) => e.block)).toEqual([1, 1, 1]);
    expect(block1.map((e) => e.roundsTotal)).toEqual([
      BLOCK_1_ROUNDS,
      BLOCK_1_ROUNDS,
      BLOCK_1_ROUNDS,
    ]);
    expect(new Set(block1.map((e) => e.style))).toEqual(
      new Set(['always_cooperate', 'reciprocal', 'opportunist']),
    );

    expect(block2.map((e) => e.block)).toEqual([2, 2, 2]);
    expect(block2.map((e) => e.roundsTotal)).toEqual([
      BLOCK_2_ROUNDS,
      BLOCK_2_ROUNDS,
      BLOCK_2_ROUNDS,
    ]);
    expect(new Set(block2.map((e) => e.style))).toEqual(
      new Set(['grudger', 'random', 'switcher']),
    );

    expect(match.encounters.map((e) => e.index)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(match.encounters.map((e) => e.partnerId))).toEqual(
      new Set(PARTNERS.map((p) => p.id)),
    );

    for (const enc of match.encounters) {
      expect(enc.guess).toBeNull();
      expect(enc.rounds).toEqual([]);
      if (enc.style === 'random') {
        expect(enc.randomPlan).toHaveLength(5);
      } else {
        expect(enc.randomPlan).toBeNull();
      }
    }

    expect(match.metrics).toEqual({
      individualScore: 0,
      groupScore: 0,
      groupScoreMax: 0,
      cooperationRate: 0,
      trustWithCooperators: null,
      betrayalsReceived: 0,
      betrayalResponses: { cooperated: 0, protected: 0 },
      stylesIdentified: 0,
    });
  });

  it('generates valid randomPlan (>= 2 cooperations and >= 2 protections) across 200 seeds', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const match = createMatch(seed, pre, now);
      const randomEnc = match.encounters.find((e) => e.style === 'random');
      expect(randomEnc?.randomPlan).toBeTruthy();
      const plan = randomEnc!.randomPlan!;
      expect(plan).toHaveLength(5);
      const coopCount = plan.filter((c) => c === 'cooperate').length;
      const protCount = plan.filter((c) => c === 'protect').length;
      expect(coopCount).toBeGreaterThanOrEqual(2);
      expect(protCount).toBeGreaterThanOrEqual(2);
    }
  });

  it('mulberry32 generates values in [0, 1)', () => {
    const rng = mulberry32(999);
    for (let i = 0; i < 100; i += 1) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('immutable state progression and metrics', () => {
  it('advances a full match immutably and recalculates metrics', () => {
    const initial = createMatch(77, { mood: 3, stress: 3 }, '2026-04-01T10:00:00.000Z');
    const snapshotBefore = JSON.stringify(initial);

    let current: MatchRecord = initial;
    for (const enc of initial.encounters) {
      for (let r = 1; r <= enc.roundsTotal; r += 1) {
        current = applyRound(current, enc.index, 'cooperate');
      }
      const guess = enc.index === 1 ? 'unsure' : enc.style;
      current = recordGuess(current, enc.index, guess);
    }

    // Original match was never mutated
    expect(JSON.stringify(initial)).toBe(snapshotBefore);

    const completed = completeMatch(
      current,
      { mood: 4, stress: 2 },
      '2026-04-01T10:15:00.000Z',
    );

    expect(current.status).toBe('in_progress');
    expect(completed.status).toBe('completed');
    expect(completed.post).toEqual({ mood: 4, stress: 2 });
    expect(completed.completedAt).toBe('2026-04-01T10:15:00.000Z');
    expect(completed.metrics.groupScoreMax).toBe(33 * 6);
    expect(completed.metrics.cooperationRate).toBe(1);
    expect(completed.metrics.trustWithCooperators).toBe(1);
    expect(completed.metrics.stylesIdentified).toBe(5);
  });

  it('throws if guessing before all rounds or completing before all guesses', () => {
    const match = createMatch(10, { mood: 3, stress: 3 }, '2026-04-01T10:00:00.000Z');
    expect(() => recordGuess(match, 1, 'always_cooperate')).toThrow();
    expect(() =>
      completeMatch(match, { mood: 4, stress: 2 }, '2026-04-01T10:15:00.000Z'),
    ).toThrow();
  });

  it('handles betrayals on last round vs non-last rounds and trustWithCooperators null', () => {
    const encounterNoCoop: EncounterRecord = {
      index: 1,
      block: 1,
      roundsTotal: 3,
      partnerId: 'alba',
      style: 'opportunist',
      randomPlan: null,
      guess: 'opportunist',
      rounds: [
        // r1: C vs C -> 3/3
        {
          round: 1,
          studentChoice: 'cooperate',
          partnerChoice: 'cooperate',
          studentPoints: 3,
          partnerPoints: 3,
          betrayal: false,
        },
        // r2: P vs P -> 1/1 (NOT a betrayal)
        {
          round: 2,
          studentChoice: 'protect',
          partnerChoice: 'protect',
          studentPoints: 1,
          partnerPoints: 1,
          betrayal: false,
        },
        // r3 (last round): C vs P -> 0/5 (betrayal WITHOUT observable response)
        {
          round: 3,
          studentChoice: 'cooperate',
          partnerChoice: 'protect',
          studentPoints: 0,
          partnerPoints: 5,
          betrayal: true,
        },
      ],
    };

    const encounterWithResponses: EncounterRecord = {
      index: 2,
      block: 2,
      roundsTotal: 4,
      partnerId: 'bruno',
      style: 'switcher',
      randomPlan: null,
      guess: 'unsure',
      rounds: [
        // r1: C vs P (betrayal) -> r2 is C (cooperated)
        {
          round: 1,
          studentChoice: 'cooperate',
          partnerChoice: 'protect',
          studentPoints: 0,
          partnerPoints: 5,
          betrayal: true,
        },
        // r2: C vs P (betrayal) -> r3 is P (protected)
        {
          round: 2,
          studentChoice: 'cooperate',
          partnerChoice: 'protect',
          studentPoints: 0,
          partnerPoints: 5,
          betrayal: true,
        },
        // r3: P vs P
        {
          round: 3,
          studentChoice: 'protect',
          partnerChoice: 'protect',
          studentPoints: 1,
          partnerPoints: 1,
          betrayal: false,
        },
        // r4: P vs P
        {
          round: 4,
          studentChoice: 'protect',
          partnerChoice: 'protect',
          studentPoints: 1,
          partnerPoints: 1,
          betrayal: false,
        },
      ],
    };

    const metricsNoCoop = computeMetrics({
      encounters: [encounterNoCoop, encounterWithResponses],
    });

    expect(metricsNoCoop.trustWithCooperators).toBeNull();
    expect(metricsNoCoop.betrayalsReceived).toBe(3);
    expect(metricsNoCoop.betrayalResponses).toEqual({
      cooperated: 1,
      protected: 1,
    });
    expect(metricsNoCoop.stylesIdentified).toBe(1);
    expect(metricsNoCoop.individualScore).toBe(4 + 2);
    expect(metricsNoCoop.groupScore).toBe(13 + 14);
    expect(metricsNoCoop.groupScoreMax).toBe(7 * 6);

    const encMetrics1 = computeEncounterMetrics(encounterNoCoop);
    expect(encMetrics1).toEqual({
      roundsPlayed: 3,
      roundsTotal: 3,
      studentCooperations: 2,
      cooperationRate: 2 / 3,
      studentPoints: 4,
      partnerPoints: 9,
      guessMatches: true,
    });

    const encMetrics2 = computeEncounterMetrics(encounterWithResponses);
    expect(encMetrics2.guessMatches).toBe(false);

    const openEncMetrics = computeEncounterMetrics({
      ...encounterNoCoop,
      guess: null,
    });
    expect(openEncMetrics.guessMatches).toBeNull();
  });

  it('computes trustWithCooperators accurately across always_cooperate and reciprocal', () => {
    let match = createMatch(12, { mood: 3, stress: 3 }, '2026-04-01T10:00:00.000Z');
    const coopEnc = match.encounters.find((e) => e.style === 'always_cooperate')!;
    const recEnc = match.encounters.find((e) => e.style === 'reciprocal')!;

    // Cooperate 6/6 with always_cooperate, 3/6 with reciprocal => 9/12 = 0.75
    for (let r = 1; r <= 6; r += 1) {
      match = applyRound(match, coopEnc.index, 'cooperate');
    }
    const recChoices: Choice[] = [
      'cooperate',
      'cooperate',
      'cooperate',
      'protect',
      'protect',
      'protect',
    ];
    for (const c of recChoices) {
      match = applyRound(match, recEnc.index, c);
    }

    expect(match.metrics.trustWithCooperators).toBe(0.75);
  });
});
