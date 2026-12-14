import React, { useId } from 'react';
import type { UserSettings } from '../../shared/types';
import {
  BackButton,
  Button,
  ScreenLayout,
  ToggleSwitch,
  VolumeSlider,
} from '../components';
import { SettingsPreview } from '../components/SettingsPreview';

export interface SettingsScreenProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  onOpenGuide: () => void;
  onBack: () => void;
}

export function SettingsScreen({
  settings,
  onUpdateSettings,
  onOpenGuide,
  onBack,
}: SettingsScreenProps): React.ReactElement {
  const soundLabelId = useId();
  const contrastLabelId = useId();
  const motionLabelId = useId();

  return (
    <ScreenLayout
      title="CONFIGURACIÓN"
      headerRight="Se guarda al instante · por perfil"
      footerRight={<BackButton onClick={onBack} />}
    >
      <div className="settings-grid">
        <section className="panel-card" aria-label="Opciones de accesibilidad y sonido">
          <div className="settings-row">
            <span id={soundLabelId} className="settings-label">
              Sonido
            </span>
            <ToggleSwitch
              checked={settings.audioEnabled}
              labelledBy={soundLabelId}
              onChange={(checked) => void onUpdateSettings({ audioEnabled: checked })}
            />
          </div>

          <div className="settings-row">
            <span className="settings-label">Volumen</span>
            <VolumeSlider
              value={settings.audioVolume}
              disabled={!settings.audioEnabled}
              ariaLabel="Volumen"
              onChange={(audioVolume) => void onUpdateSettings({ audioVolume })}
            />
          </div>

          <div className="settings-row">
            <span id={contrastLabelId} className="settings-label">
              Alto contraste
            </span>
            <ToggleSwitch
              checked={settings.highContrast}
              labelledBy={contrastLabelId}
              onChange={(checked) => void onUpdateSettings({ highContrast: checked })}
            />
          </div>

          <div className="settings-row">
            <span className="settings-label">Tamaño de texto</span>
            <div className="segmented-control" role="group" aria-label="Tamaño de texto">
              <Button
                variant={settings.textSize === 'normal' ? 'primary' : 'secondary'}
                compact
                aria-pressed={settings.textSize === 'normal'}
                onClick={() => void onUpdateSettings({ textSize: 'normal' })}
              >
                Normal
              </Button>
              <Button
                variant={settings.textSize === 'large' ? 'primary' : 'secondary'}
                compact
                aria-pressed={settings.textSize === 'large'}
                onClick={() => void onUpdateSettings({ textSize: 'large' })}
              >
                Grande
              </Button>
            </div>
          </div>

          <div className="settings-row">
            <span id={motionLabelId} className="settings-label">
              Reducir movimiento
            </span>
            <ToggleSwitch
              checked={settings.reduceMotion}
              labelledBy={motionLabelId}
              onChange={(checked) => void onUpdateSettings({ reduceMotion: checked })}
            />
          </div>

          <div className="settings-row">
            <span className="settings-label">Instrucciones</span>
            <Button variant="secondary" compact onClick={onOpenGuide}>
              Ver instrucciones
            </Button>
          </div>
        </section>

        <SettingsPreview
          highContrast={settings.highContrast}
          textSize={settings.textSize}
        />
      </div>
    </ScreenLayout>
  );
}
