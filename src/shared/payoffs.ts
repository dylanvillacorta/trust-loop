import type { Choice } from './types';

export interface RoundPayoff {
  studentPoints: 0 | 1 | 3 | 5;
  partnerPoints: 0 | 1 | 3 | 5;
}

export const PAYOFF_MATRIX: Record<Choice, Record<Choice, RoundPayoff>> = {
  cooperate: {
    cooperate: { studentPoints: 3, partnerPoints: 3 },
    protect: { studentPoints: 0, partnerPoints: 5 },
  },
  protect: {
    cooperate: { studentPoints: 5, partnerPoints: 0 },
    protect: { studentPoints: 1, partnerPoints: 1 },
  },
} as const;
