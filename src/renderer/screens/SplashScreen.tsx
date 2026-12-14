import React from 'react';
import { BrandLogo } from '../components';

export function SplashScreen(): React.ReactElement {
  return (
    <div className="splash-screen" role="status" aria-live="polite">
      <BrandLogo size="lg" />
      <div className="splash-bar-track" aria-hidden="true">
        <div className="splash-bar-fill" />
      </div>
      <p className="splash-caption">
        Cargando perfiles y ajustes de este equipo...
      </p>
    </div>
  );
}
