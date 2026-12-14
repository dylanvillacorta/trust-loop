import {
  FEEDBACK_TEXTS,
  interpolateFeedbackTemplate,
} from '../shared/feedbackTexts';
import { PARTNER_BY_ID, type PartnerInfo } from '../shared/partners';
import type { EncounterRecord, MatchRecord } from '../shared/types';

export interface FeedbackMessages {
  cooperation: string;
  trustWithCooperators: string;
  betrayalResponse: string;
  switcherAdjustment: string;
}

function getPartnerName(partnerId: string): string {
  const info = PARTNER_BY_ID[partnerId as PartnerInfo['id']];
  return info ? info.name : partnerId;
}

function formatPartnerPair(encounters: readonly EncounterRecord[]): string {
  const names = encounters.map((e) => getPartnerName(e.partnerId));
  if (names.length === 0) {
    return 'tus compañeros';
  }
  if (names.length === 1) {
    return names[0];
  }
  if (names.length === 2) {
    return `${names[0]} y ${names[1]}`;
  }
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/**
 * Selecciona los cuatro mensajes formativos de la sección 5.6 de forma determinista.
 */
export function selectFeedback(match: MatchRecord): FeedbackMessages {
  const { metrics, encounters } = match;

  // 1. Cooperación global (umbrales 67 % y 33 %)
  const coopPct = Math.round(metrics.cooperationRate * 100);
  const cooperation =
    coopPct >= 67
      ? FEEDBACK_TEXTS.cooperation.high
      : coopPct <= 33
        ? FEEDBACK_TEXTS.cooperation.low
        : FEEDBACK_TEXTS.cooperation.medium;

  // 2. Confianza con quien coopera (always_cooperate y reciprocal)
  const cooperatorEncounters = encounters.filter(
    (e) => e.style === 'always_cooperate' || e.style === 'reciprocal',
  );
  const cooperatorNames = formatPartnerPair(cooperatorEncounters);
  const trustPct =
    metrics.trustWithCooperators === null
      ? 0
      : Math.round(metrics.trustWithCooperators * 100);
  const trustTemplate =
    trustPct >= 67
      ? FEEDBACK_TEXTS.trustWithCooperators.high
      : FEEDBACK_TEXTS.trustWithCooperators.low;
  const trustWithCooperators = interpolateFeedbackTemplate(trustTemplate, {
    names: cooperatorNames,
  });

  // 3. Respuesta ante una traición
  const { cooperated, protected: protectedCount } = metrics.betrayalResponses;
  const totalResponses = cooperated + protectedCount;
  let betrayalResponse: string;
  if (totalResponses === 0) {
    betrayalResponse = FEEDBACK_TEXTS.betrayalResponse.none;
  } else if (cooperated > protectedCount) {
    betrayalResponse = interpolateFeedbackTemplate(
      FEEDBACK_TEXTS.betrayalResponse.mostlyCooperated,
      { cooperated, total: totalResponses },
    );
  } else if (protectedCount > cooperated) {
    betrayalResponse = interpolateFeedbackTemplate(
      FEEDBACK_TEXTS.betrayalResponse.mostlyProtected,
      { cooperated, total: totalResponses },
    );
  } else {
    betrayalResponse = interpolateFeedbackTemplate(
      FEEDBACK_TEXTS.betrayalResponse.tied,
      { cooperated, total: totalResponses },
    );
  }

  // 4. Ajuste al cambio (switcher: rondas 1-2 frente a rondas 4-5)
  const switcherEncounter = encounters.find((e) => e.style === 'switcher');
  const switcherName = switcherEncounter
    ? getPartnerName(switcherEncounter.partnerId)
    : 'tu compañero';
  let earlyCoop = 0;
  let lateCoop = 0;
  if (switcherEncounter) {
    for (const round of switcherEncounter.rounds) {
      if (
        (round.round === 1 || round.round === 2) &&
        round.studentChoice === 'cooperate'
      ) {
        earlyCoop += 1;
      }
      if (
        (round.round === 4 || round.round === 5) &&
        round.studentChoice === 'cooperate'
      ) {
        lateCoop += 1;
      }
    }
  }
  const switcherTemplate =
    lateCoop < earlyCoop
      ? FEEDBACK_TEXTS.switcherAdjustment.adapted
      : FEEDBACK_TEXTS.switcherAdjustment.notAdapted;
  const switcherAdjustment = interpolateFeedbackTemplate(switcherTemplate, {
    name: switcherName,
  });

  return {
    cooperation,
    trustWithCooperators,
    betrayalResponse,
    switcherAdjustment,
  };
}
