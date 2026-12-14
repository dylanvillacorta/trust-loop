import type { BlockId, PartnerStyle } from './types';

export interface PartnerStyleInfo {
  id: PartnerStyle;
  block: BlockId;
  name: string;
  description: string;
}

export const PARTNER_STYLES: readonly PartnerStyleInfo[] = [
  {
    id: 'always_cooperate',
    block: 1,
    name: 'Siempre coopera',
    description: 'Coopera pase lo que pase.',
  },
  {
    id: 'reciprocal',
    block: 1,
    name: 'Recíproco',
    description: 'Responde como lo trataste en la ronda anterior.',
  },
  {
    id: 'opportunist',
    block: 1,
    name: 'Oportunista',
    description: 'Suele cooperar, pero a veces se protege.',
  },
  {
    id: 'grudger',
    block: 2,
    name: 'Rencoroso',
    description: 'Coopera hasta que te proteges; luego ya no.',
  },
  {
    id: 'random',
    block: 2,
    name: 'Impredecible',
    description: 'Cambia sin un patrón claro.',
  },
  {
    id: 'switcher',
    block: 2,
    name: 'Cambiante',
    description: 'Empieza de una forma y a mitad del encuentro cambia.',
  },
] as const;

export const PARTNER_STYLE_BY_ID: Record<PartnerStyle, PartnerStyleInfo> = {
  always_cooperate: PARTNER_STYLES[0],
  reciprocal: PARTNER_STYLES[1],
  opportunist: PARTNER_STYLES[2],
  grudger: PARTNER_STYLES[3],
  random: PARTNER_STYLES[4],
  switcher: PARTNER_STYLES[5],
};

export const UNSURE_LABEL = 'No estoy seguro';
