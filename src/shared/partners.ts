export interface PartnerInfo {
  id: 'alba' | 'bruno' | 'clara' | 'dario' | 'eva' | 'fabian';
  name: string;
}

export const PARTNERS: readonly PartnerInfo[] = [
  { id: 'alba', name: 'Alba' },
  { id: 'bruno', name: 'Bruno' },
  { id: 'clara', name: 'Clara' },
  { id: 'dario', name: 'Darío' },
  { id: 'eva', name: 'Eva' },
  { id: 'fabian', name: 'Fabián' },
] as const;

export const PARTNER_BY_ID: Record<PartnerInfo['id'], PartnerInfo> = {
  alba: PARTNERS[0],
  bruno: PARTNERS[1],
  clara: PARTNERS[2],
  dario: PARTNERS[3],
  eva: PARTNERS[4],
  fabian: PARTNERS[5],
};
