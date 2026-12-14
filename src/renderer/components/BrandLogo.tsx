import React from 'react';
import infinityLogo from '../assets/logo/infinity.svg';

export interface BrandLogoProps {
  size?: 'md' | 'lg';
}

export function BrandLogo({ size = 'lg' }: BrandLogoProps): React.ReactElement {
  return (
    <div
      className={`trustloop-logo${size === 'md' ? ' trustloop-logo--sm' : ''}`}
      aria-label="TrustLoop"
    >
      <span>TrustL</span>
      <img
        src={infinityLogo}
        alt=""
        aria-hidden="true"
        className="trustloop-logo-infinity"
      />
      <span>p</span>
    </div>
  );
}
