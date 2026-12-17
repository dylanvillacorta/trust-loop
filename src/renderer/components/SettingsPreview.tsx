import React from 'react';
import type { TextSize } from '../../shared/types';
import { PartnerAvatar } from './PartnerAvatar';
import './SettingsPreview.css';

export interface SettingsPreviewProps {
  highContrast: boolean;
  textSize: TextSize;
}

/**
 * Vista previa en vivo de la fase de decisión del juego dentro de Configuración.
 * Refleja al instante alto contraste y tamaño de texto mediante los tokens CSS
 * de la aplicación, sin controles interactivos ni enfocables.
 */
export function SettingsPreview({
  highContrast,
  textSize,
}: SettingsPreviewProps): React.ReactElement {
  return (
    <section
      className="settings-preview-card"
      aria-label="Vista previa"
      data-high-contrast={highContrast ? 'true' : 'false'}
      data-text-size={textSize}
    >
      <div className="settings-preview-top">
        <PartnerAvatar partnerId="bruno" size="lg" decorative />

        <div className="settings-preview-decision">
          <p className="settings-preview-question">¿Qué decides en esta ronda?</p>
          <div className="settings-preview-actions" aria-hidden="true">
            <button
              type="button"
              className="settings-preview-btn settings-preview-btn--cooperate"
              disabled
              tabIndex={-1}
            >
              Cooperar
            </button>
            <button
              type="button"
              className="settings-preview-btn settings-preview-btn--protect"
              disabled
              tabIndex={-1}
            >
              Protegerme
            </button>
          </div>
        </div>
      </div>

      <p className="settings-preview-outcome">
        Ambos cooperan: tú 3 · el otro 3
      </p>
    </section>
  );
}
