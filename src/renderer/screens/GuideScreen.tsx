import React, { useEffect, useState } from 'react';
import { PARTNERS } from '../../shared/partners';
import { PAYOFF_MATRIX } from '../../shared/payoffs';
import { BackButton, Button, PartnerAvatar, ScreenLayout } from '../components';

export interface GuideScreenProps {
  onBack: () => void;
  onFinish: () => Promise<void>;
}

const PHASE_CARDS = [
  {
    badge: 'ANTES',
    text: '¿Cómo te sientes?',
    badgeBg: 'var(--primary)',
    boxBg: 'var(--card-blue-bg)',
    borderColor: 'var(--primary)',
  },
  {
    badge: 'DURANTE',
    text: 'Resultado de la ronda',
    badgeBg: 'var(--cooperate)',
    boxBg: 'var(--card-teal-bg)',
    borderColor: 'var(--cooperate)',
  },
  {
    badge: 'FIN DE ENCUENTRO',
    text: '¿Qué estilo tenía?',
    badgeBg: 'var(--salmon)',
    boxBg: 'var(--card-salmon-bg)',
    borderColor: 'var(--salmon)',
  },
  {
    badge: 'AL FINAL',
    text: '¿Cómo te sientes?\ny retroalimentación',
    badgeBg: 'var(--protect)',
    boxBg: 'var(--card-violet-bg)',
    borderColor: 'var(--protect)',
  },
] as const;

export function GuideScreen({
  onBack,
  onFinish,
}: GuideScreenProps): React.ReactElement {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && step === 3) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'A') {
          return;
        }
        event.preventDefault();
        void onFinish();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [step, onFinish]);

  return (
    <ScreenLayout
      title="INSTRUCCIONES"
      headerLeft={<BackButton onClick={onBack} />}
      headerRight={`Paso ${step} de 3`}
      footerLeft={
        step < 3 ? (
          <Button variant="secondary" onClick={() => void onFinish()}>
            Omitir
          </Button>
        ) : null
      }
      footerRight={
        <>
          <Button
            variant="secondary"
            className="guide-prev-btn"
            disabled={step === 1}
            onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : prev))}
          >
            Anterior
          </Button>
          {step < 3 ? (
            <Button
              variant="primary"
              onClick={() => setStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : prev))}
            >
              Siguiente
            </Button>
          ) : (
            <Button
              variant="primary"
              kbdHint="Enter"
              onClick={() => void onFinish()}
            >
              Empezar a jugar
            </Button>
          )}
        </>
      }
    >
      <div className="guide-body">
        {step === 1 ? (
          <>
            <div className="guide-avatars-pair">
              <PartnerAvatar partnerId="alba" size="lg" decorative />
              <PartnerAvatar partnerId="bruno" size="lg" decorative />
            </div>
            <p className="guide-lead">
              En cada ronda tú y tu compañero eligen a la vez: cooperar o protegerse.
            </p>
            <table className="guide-payoff-table" aria-label="Tabla de puntos por ronda">
              <thead>
                <tr>
                  <th scope="col" aria-label="Tu decisión" />
                  <th scope="col">El otro coopera</th>
                  <th scope="col">El otro se protege</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Tú cooperas</th>
                  <td>
                    Tú {PAYOFF_MATRIX.cooperate.cooperate.studentPoints} · el otro{' '}
                    {PAYOFF_MATRIX.cooperate.cooperate.partnerPoints}
                  </td>
                  <td>
                    Tú {PAYOFF_MATRIX.cooperate.protect.studentPoints} · el otro{' '}
                    {PAYOFF_MATRIX.cooperate.protect.partnerPoints}
                  </td>
                </tr>
                <tr>
                  <th scope="row">Tú te proteges</th>
                  <td>
                    Tú {PAYOFF_MATRIX.protect.cooperate.studentPoints} · el otro{' '}
                    {PAYOFF_MATRIX.protect.cooperate.partnerPoints}
                  </td>
                  <td>
                    Tú {PAYOFF_MATRIX.protect.protect.studentPoints} · el otro{' '}
                    {PAYOFF_MATRIX.protect.protect.partnerPoints}
                  </td>
                </tr>
              </tbody>
            </table>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <div className="guide-avatars-all">
              {PARTNERS.map((partner) => (
                <div key={partner.id} className="guide-avatar-col">
                  <PartnerAvatar partnerId={partner.id} size="lg" decorative />
                  <span className="guide-avatar-name">{partner.name}</span>
                </div>
              ))}
            </div>
            <div className="guide-note-box">
              Bloque 1: tres compañeros, 6 rondas con cada uno. Bloque 2: otros tres, 5
              rondas y estilos más difíciles; alguno puede cambiar a mitad del encuentro.
              Observa cómo responde a lo que haces.
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <div className="guide-timeline-grid">
              {PHASE_CARDS.map((card) => (
                <div key={card.badge} className="guide-phase-card">
                  <div
                    className="guide-phase-badge"
                    style={{ backgroundColor: card.badgeBg }}
                  >
                    {card.badge}
                  </div>
                  <div
                    className="guide-phase-box"
                    style={{
                      backgroundColor: card.boxBg,
                      borderColor: card.borderColor,
                    }}
                  >
                    {card.text.split('\n').map((line, i) => (
                      <React.Fragment key={i}>
                        {i > 0 ? <br /> : null}
                        {line}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="guide-note-box">
              No hay respuestas buenas o malas: cada decisión tiene consecuencias
              distintas según con quién juegas.
            </div>
          </>
        ) : null}
      </div>
    </ScreenLayout>
  );
}
