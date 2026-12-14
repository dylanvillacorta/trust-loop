import { describe, expect, it } from 'vitest';
import {
  applyRound,
  completeMatch,
  createMatch,
  formatBetrayalResponse,
  formatOrDash,
  formatPercent,
  formatSelfReportChange,
  getResumeState,
  getStartDestination,
  recordGuess,
  selectFeedback,
} from '../../src/logic';
import { FEEDBACK_TEXTS } from '../../src/shared/feedbackTexts';
import { PARTNER_BY_ID, type PartnerInfo } from '../../src/shared/partners';
import type { Choice, MatchRecord } from '../../src/shared/types';

const FORBIDDEN_WORDS = [
  'egoísta',
  'egoista',
  'ingenuo',
  'ingenua',
  'tramposo',
  'tramposa',
  'perdedor',
  'perdedora',
  'tonto',
  'tonta',
  'culpable',
  'ganador',
  'ganadora',
];

function playAllWithStrategy(
  seed: number,
  choose: (style: string, round: number) => Choice,
): MatchRecord {
  let match = createMatch(seed, { mood: 3, stress: 3 }, '2026-04-01T10:00:00.000Z');
  for (const enc of match.encounters) {
    for (let r = 1; r <= enc.roundsTotal; r += 1) {
      match = applyRound(match, enc.index, choose(enc.style, r));
    }
    match = recordGuess(match, enc.index, enc.style);
  }
  return completeMatch(match, { mood: 4, stress: 2 }, '2026-04-01T10:15:00.000Z');
}

describe('selectFeedback and FEEDBACK_TEXTS', () => {
  it('contains no forbidden judgmental words in the entire catalog', () => {
    const allTemplates = [
      ...Object.values(FEEDBACK_TEXTS.cooperation),
      ...Object.values(FEEDBACK_TEXTS.trustWithCooperators),
      ...Object.values(FEEDBACK_TEXTS.betrayalResponse),
      ...Object.values(FEEDBACK_TEXTS.switcherAdjustment),
    ];

    for (const template of allTemplates) {
      const lower = template.toLocaleLowerCase('es');
      for (const word of FORBIDDEN_WORDS) {
        expect(lower).not.toContain(word);
      }
    }
  });

  it('selects high cooperation, high trust, mostlyProtected betrayal, and adapted switcher', () => {
    // Cooperate everywhere except protect in switcher rounds 4-5 and after opportunist betrayals
    const match = playAllWithStrategy(5, (style, round) => {
      if (style === 'switcher' && round >= 4) return 'protect';
      if (style === 'opportunist' && (round === 3 || round === 5)) return 'protect';
      if (style === 'grudger' && round >= 4) return 'protect';
      return 'cooperate';
    });

    const fb = selectFeedback(match);
    expect(fb.cooperation).toBe(FEEDBACK_TEXTS.cooperation.high);

    const cooperatorNames = match.encounters
      .filter((e) => e.style === 'always_cooperate' || e.style === 'reciprocal')
      .map((e) => PARTNER_BY_ID[e.partnerId as PartnerInfo['id']].name);
    expect(fb.trustWithCooperators).toContain(cooperatorNames[0]);
    expect(fb.trustWithCooperators).toContain(cooperatorNames[1]);
    expect(fb.trustWithCooperators).toContain('la sostuviste casi siempre');

    expect(fb.betrayalResponse).toContain('te protegiste las demás');

    const switcher = match.encounters.find((e) => e.style === 'switcher')!;
    const switcherName = PARTNER_BY_ID[switcher.partnerId as PartnerInfo['id']].name;
    expect(fb.switcherAdjustment).toContain(switcherName);
    expect(fb.switcherAdjustment).toContain('notaste que cambió a mitad del encuentro');
  });

  it('selects low cooperation, low trust, no betrayals with response, and notAdapted switcher', () => {
    const match = playAllWithStrategy(5, () => 'protect');
    const fb = selectFeedback(match);

    expect(fb.cooperation).toBe(FEEDBACK_TEXTS.cooperation.low);
    expect(fb.trustWithCooperators).toContain('te protegiste en varias rondas');
    expect(fb.betrayalResponse).toBe(FEEDBACK_TEXTS.betrayalResponse.none);
    expect(fb.switcherAdjustment).toContain('mantuviste o aumentaste tu cooperación');
  });

  it('selects medium cooperation, mostlyCooperated betrayal, and tied betrayal branches', () => {
    // Medium cooperation (~50%) + mostlyCooperated after betrayal
    const matchMostlyCoop = playAllWithStrategy(5, (style, round) => {
      if (style === 'opportunist' || style === 'switcher') return 'cooperate';
      if (style === 'always_cooperate' && round <= 3) return 'cooperate';
      return 'protect';
    });
    const fbMostlyCoop = selectFeedback(matchMostlyCoop);
    expect(fbMostlyCoop.cooperation).toBe(FEEDBACK_TEXTS.cooperation.medium);
    expect(fbMostlyCoop.betrayalResponse).toContain('volver a cooperar ayudó');

    // Tied betrayal response: 1 cooperated (opportunist r3 after r2) and 1 protected (switcher r4 after r3)
    const matchTied = playAllWithStrategy(5, (style, round) => {
      if (style === 'opportunist') return 'cooperate'; // r2 C->P (r3 C), r4 C->P (r5 C) => 2 coop
      if (style === 'switcher') {
        if (round === 3 || round === 5) return 'cooperate'; // r3 C->P (r4 P), r5 C->P (last) => 1 prot
        return 'protect';
      }
      if (style === 'grudger') {
        if (round === 1) return 'protect';
        if (round === 2) return 'cooperate'; // r2 C->P (r3 P) => 1 prot
        return 'protect';
      }
      return 'protect';
    });
    const fbTied = selectFeedback(matchTied);
    expect(matchTied.metrics.betrayalResponses).toEqual({
      cooperated: 2,
      protected: 2,
    });
    expect(fbTied.betrayalResponse).toContain('2 de 4 veces y te protegiste en la otra mitad');
  });
});

describe('getResumeState and getStartDestination', () => {
  it('returns null when there is no in_progress match', () => {
    const completed = playAllWithStrategy(1, () => 'cooperate');
    expect(getResumeState([])).toBeNull();
    expect(getResumeState([completed])).toBeNull();
  });

  it('resumes at intro, decide, guess, and POST accurately', () => {
    let match = createMatch(1, { mood: 3, stress: 3 }, '2026-04-01T10:00:00.000Z');

    // 0 rounds in encounter 1 -> intro
    expect(getResumeState([match])).toMatchObject({
      destination: 'GAME',
      encounterIndex: 1,
      phase: 'intro',
      roundNumber: 1,
    });

    // 2 rounds played in encounter 1 -> decide round 3
    match = applyRound(match, 1, 'cooperate');
    match = applyRound(match, 1, 'protect');
    expect(getResumeState([match])).toMatchObject({
      destination: 'GAME',
      encounterIndex: 1,
      phase: 'decide',
      roundNumber: 3,
    });

    // All 6 rounds played in encounter 1, guess is null -> guess
    for (let r = 3; r <= 6; r += 1) {
      match = applyRound(match, 1, 'cooperate');
    }
    expect(getResumeState([match])).toMatchObject({
      destination: 'GAME',
      encounterIndex: 1,
      phase: 'guess',
      roundNumber: 6,
    });

    // Guess encounter 1 -> encounter 2 intro
    match = recordGuess(match, 1, 'always_cooperate');
    expect(getResumeState([match])).toMatchObject({
      destination: 'GAME',
      encounterIndex: 2,
      phase: 'intro',
      roundNumber: 1,
    });

    // Close all remaining encounters -> POST
    for (let idx = 2; idx <= 6; idx += 1) {
      const enc = match.encounters[idx - 1];
      for (let r = 1; r <= enc.roundsTotal; r += 1) {
        match = applyRound(match, idx, 'cooperate');
      }
      match = recordGuess(match, idx, enc.style);
    }
    expect(getResumeState([match])).toMatchObject({
      destination: 'POST',
      encounterIndex: 6,
      phase: null,
      roundNumber: null,
    });
  });

  it('returns GUIDE if hasSeenGuide is false, PRE otherwise', () => {
    expect(getStartDestination({ hasSeenGuide: false })).toBe('GUIDE');
    expect(getStartDestination({ hasSeenGuide: true })).toBe('PRE');
  });
});

describe('formatters', () => {
  it('formats percentages, betrayal responses, optional values, and self-report changes', () => {
    expect(formatPercent(0.727)).toBe('73 %');
    expect(formatPercent(0.916)).toBe('92 %');
    expect(formatPercent(null)).toBe('—');

    expect(formatBetrayalResponse({ cooperated: 2, protected: 3 })).toEqual({
      value: '2 de 5',
      description: 'Tras una traición volviste a cooperar 2 de 5 veces',
    });
    expect(formatBetrayalResponse({ cooperated: 0, protected: 0 })).toEqual({
      value: '—',
      description: 'No hubo traiciones con respuesta en esta partida.',
    });

    expect(formatOrDash(null)).toBe('—');
    expect(formatOrDash(undefined)).toBe('—');
    expect(formatOrDash('')).toBe('—');
    expect(formatOrDash(42)).toBe('42');

    expect(formatSelfReportChange(3, 4)).toBe('3 → 4');
    expect(formatSelfReportChange(3, null)).toBe('—');
  });
});
