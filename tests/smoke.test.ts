import { describe, expect, it } from 'vitest';
import { IPC_CHANNELS } from '../src/shared/ipcChannels';
import { PARTNERS } from '../src/shared/partners';
import { PAYOFF_MATRIX } from '../src/shared/payoffs';
import { PARTNER_STYLES, UNSURE_LABEL } from '../src/shared/styles';

describe('Scaffold smoke tests', () => {
  it('defines the 6 partners with expected ids and names', () => {
    expect(PARTNERS).toHaveLength(6);
    expect(PARTNERS.map((p) => p.id)).toEqual([
      'alba',
      'bruno',
      'clara',
      'dario',
      'eva',
      'fabian',
    ]);
    expect(PARTNERS.map((p) => p.name)).toEqual([
      'Alba',
      'Bruno',
      'Clara',
      'Darío',
      'Eva',
      'Fabián',
    ]);
  });

  it('defines the 6 partner styles and unsure label', () => {
    expect(PARTNER_STYLES).toHaveLength(6);
    expect(UNSURE_LABEL).toBe('No estoy seguro');
  });

  it('defines the prisoner dilemma payoff matrix', () => {
    expect(PAYOFF_MATRIX.cooperate.cooperate).toEqual({ studentPoints: 3, partnerPoints: 3 });
    expect(PAYOFF_MATRIX.cooperate.protect).toEqual({ studentPoints: 0, partnerPoints: 5 });
    expect(PAYOFF_MATRIX.protect.cooperate).toEqual({ studentPoints: 5, partnerPoints: 0 });
    expect(PAYOFF_MATRIX.protect.protect).toEqual({ studentPoints: 1, partnerPoints: 1 });
  });

  it('defines all 11 IPC channel constants', () => {
    expect(Object.keys(IPC_CHANNELS)).toHaveLength(11);
  });
});
