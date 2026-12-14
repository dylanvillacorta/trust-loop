import React, { useState } from 'react';
import type { ResumeState } from '../../logic/index';
import type { ScreenId, UserProfile } from '../../shared/types';
import ajustesIcon from '../assets/icons/ajustes.png';
import continuarIcon from '../assets/icons/continuar.png';
import jugarIcon from '../assets/icons/jugar.png';
import verAvanceIcon from '../assets/icons/ver-avance.png';
import { BrandLogo, Button, ConfirmDialog } from '../components';

export interface MenuScreenProps {
  activeUser: UserProfile | null;
  resumeState: ResumeState | null;
  onChangeUser: () => void;
  onContinue: () => void;
  onStartNew: () => void;
  onDiscardAndStart: () => Promise<void>;
  onNavigate: (screen: ScreenId) => void;
}

export function MenuScreen({
  activeUser,
  resumeState,
  onChangeUser,
  onContinue,
  onStartNew,
  onDiscardAndStart,
  onNavigate,
}: MenuScreenProps): React.ReactElement {
  const [confirmNewOpen, setConfirmNewOpen] = useState(false);

  const handlePlayClick = () => {
    if (resumeState) {
      setConfirmNewOpen(true);
    } else {
      onStartNew();
    }
  };

  return (
    <div className="menu-screen">
      <div className="menu-top-bar">
        <Button variant="primary" onClick={onChangeUser}>
          {activeUser ? `Cambiar usuario · ${activeUser.name}` : 'Cambiar usuario'}
        </Button>
      </div>

      <main className="menu-center">
        <BrandLogo size="lg" />

        <nav className="menu-actions-row" aria-label="Menú principal">
          {resumeState ? (
            <button
              type="button"
              className="menu-circle-item"
              onClick={onContinue}
            >
              <span className="menu-circle-badge menu-circle-badge--continue">
                <img
                  src={continuarIcon}
                  alt=""
                  aria-hidden="true"
                  className="menu-circle-icon"
                />
              </span>
              <span className="menu-circle-label">Continuar</span>
              <span className="menu-circle-sub">
                {resumeState.destination === 'POST' ? (
                  'Cierre de partida'
                ) : (
                  <>
                    Compañero {resumeState.encounterIndex} de 6
                    <br />
                    Ronda {resumeState.roundNumber}
                  </>
                )}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            className="menu-circle-item"
            onClick={handlePlayClick}
          >
            <span className="menu-circle-badge menu-circle-badge--play">
              <img
                src={jugarIcon}
                alt=""
                aria-hidden="true"
                className="menu-circle-icon"
              />
            </span>
            <span className="menu-circle-label">Jugar</span>
          </button>

          <button
            type="button"
            className="menu-circle-item"
            onClick={() => onNavigate('RECORDS')}
          >
            <span className="menu-circle-badge menu-circle-badge--records">
              <img
                src={verAvanceIcon}
                alt=""
                aria-hidden="true"
                className="menu-circle-icon"
              />
            </span>
            <span className="menu-circle-label">Ver avance</span>
          </button>

          <button
            type="button"
            className="menu-circle-item"
            onClick={() => onNavigate('SETTINGS')}
          >
            <span className="menu-circle-badge menu-circle-badge--settings">
              <img
                src={ajustesIcon}
                alt=""
                aria-hidden="true"
                className="menu-circle-icon"
              />
            </span>
            <span className="menu-circle-label">Configuración</span>
          </button>
        </nav>
      </main>

      <footer className="menu-disclaimer">
        TrustLoop es una herramienta de práctica y reflexión; no mide la personalidad.
      </footer>

      <ConfirmDialog
        open={confirmNewOpen}
        title="Empezar una partida nueva"
        message={
          resumeState
            ? `Tienes una partida a medias (compañero ${resumeState.encounterIndex} de 6). Si empiezas una nueva, esa partida se descartará. Las partidas completadas no se tocan.`
            : ''
        }
        cancelLabel="Cancelar"
        confirmLabel="Descartar y empezar"
        confirmVariant="discard"
        onCancel={() => setConfirmNewOpen(false)}
        onConfirm={() => {
          setConfirmNewOpen(false);
          void onDiscardAndStart();
        }}
      />
    </div>
  );
}
