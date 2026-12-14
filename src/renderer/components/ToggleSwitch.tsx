import React from 'react';

export interface ToggleSwitchProps {
  checked: boolean;
  labelledBy?: string;
  ariaLabel?: string;
  onChange: (checked: boolean) => void;
}

export function ToggleSwitch({
  checked,
  labelledBy,
  ariaLabel,
  onChange,
}: ToggleSwitchProps): React.ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-label={ariaLabel}
      className={`toggle-switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-switch-thumb" aria-hidden="true" />
    </button>
  );
}
