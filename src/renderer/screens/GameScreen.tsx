import React from 'react';
import type { MatchRecord } from '../../shared/types';

export interface GameScreenProps {
  match: MatchRecord | null;
  onExitToMenu: () => void;
  onSaveCheckpoint?: (updated: MatchRecord) => Promise<void>;
  onFinishEncounters?: () => void;
}

export function GameScreen({
  onExitToMenu,
}: GameScreenProps): React.ReactElement {
  return (
    <div>
      <button type="button" onClick={onExitToMenu}>
        Pausar y salir al menú
      </button>
    </div>
  );
}
