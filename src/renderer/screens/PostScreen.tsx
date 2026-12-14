import React, { useEffect, useState } from 'react';
import type { SelfReport } from '../../shared/types';
import { Button, LikertScale, ScreenLayout } from '../components';

export interface PostScreenProps {
  onSubmit: (post: SelfReport) => Promise<void>;
}

export function PostScreen({ onSubmit }: PostScreenProps): React.ReactElement {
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
      title="TERMINASTE LA PARTIDA. ¿CÓMO TE SIENTES AHORA?"
      footerLeft="Se guarda en esta PC, por perfil"
      footerRight={
        <Button
          variant="primary"
          kbdHint="Enter"
          disabled={!canSubmit}
          onClick={() => void handleConfirm()}
        >
          Ver retroalimentación
        </Button>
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
