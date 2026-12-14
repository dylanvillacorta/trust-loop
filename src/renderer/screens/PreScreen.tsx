import React, { useEffect, useState } from 'react';
import type { SelfReport } from '../../shared/types';
import { BackButton, Button, LikertScale, ScreenLayout } from '../components';

export interface PreScreenProps {
  onBack: () => void;
  onSubmit: (pre: SelfReport) => Promise<void>;
}

export function PreScreen({
  onBack,
  onSubmit,
}: PreScreenProps): React.ReactElement {
  const [mood, setMood] = useState<number | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = mood !== null && stress !== null && !submitting;

  const handleConfirm = async () => {
    if (mood === null || stress === null || submitting) {
      return;
    }
    setSubmitting(true);
    await onSubmit({ mood, stress });
    setSubmitting(false);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && canSubmit) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'A') {
          return;
        }
        event.preventDefault();
        void handleConfirm();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  return (
    <ScreenLayout
      title="ANTES DE EMPEZAR, ¿CÓMO TE SIENTES?"
      headerLeft={<BackButton onClick={onBack} />}
      footerLeft="Se guarda en esta PC, por perfil"
      footerRight={
        <>
          <Button variant="secondary" onClick={onBack}>
            Anterior
          </Button>
          <Button
            variant="primary"
            kbdHint="Enter"
            disabled={!canSubmit}
            onClick={() => void handleConfirm()}
          >
            Empezar a jugar
          </Button>
        </>
      }
    >
      <div className="self-report-stack">
        <LikertScale
          title="Estado de ánimo"
          value={mood}
          minLabel="1 · Muy bajo"
          maxLabel="5 · Muy bueno"
          onChange={setMood}
        />
        <LikertScale
          title="Nivel de estrés o frustración"
          value={stress}
          minLabel="1 · Muy tranquilo"
          maxLabel="5 · Muy tenso"
          onChange={setStress}
        />
      </div>
    </ScreenLayout>
  );
}
