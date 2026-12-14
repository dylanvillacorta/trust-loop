import React from 'react';

export interface BackButtonProps {
  label?: string;
  onClick: () => void;
}

export function BackButton({
  label = 'Volver al menú',
  onClick,
}: BackButtonProps): React.ReactElement {
  return (
    <button type="button" className="btn btn-back" onClick={onClick}>
      {label}
    </button>
  );
}
