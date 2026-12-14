import React from 'react';
import { PARTNER_BY_ID, type PartnerInfo } from '../../shared/partners';
import albaImg from '../assets/partners/alba.png';
import brunoImg from '../assets/partners/bruno.png';
import claraImg from '../assets/partners/clara.png';
import darioImg from '../assets/partners/dario.png';
import evaImg from '../assets/partners/eva.png';
import fabianImg from '../assets/partners/fabian.png';

const PARTNER_IMAGES: Record<PartnerInfo['id'], string> = {
  alba: albaImg,
  bruno: brunoImg,
  clara: claraImg,
  dario: darioImg,
  eva: evaImg,
  fabian: fabianImg,
};

export interface PartnerAvatarProps {
  partnerId: string;
  size?: 'sm' | 'md' | 'lg';
  decorative?: boolean;
}

export function PartnerAvatar({
  partnerId,
  size = 'md',
  decorative = false,
}: PartnerAvatarProps): React.ReactElement {
  const info = PARTNER_BY_ID[partnerId as PartnerInfo['id']];
  const src = info ? PARTNER_IMAGES[info.id] : albaImg;
  const alt = decorative ? '' : (info?.name ?? partnerId);

  return (
    <span className={`partner-avatar partner-avatar--${size}`}>
      <img src={src} alt={alt} aria-hidden={decorative || undefined} />
    </span>
  );
}
