import React from 'react';

export interface VolumeSliderProps {
  value: number;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (value: number) => void;
}

export function VolumeSlider({
  value,
  disabled = false,
  ariaLabel = 'Volumen',
  onChange,
}: VolumeSliderProps): React.ReactElement {
  const displayValue = Math.round(value * 100);

  return (
    <div className="volume-slider-wrap">
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        className="volume-slider"
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="volume-value">{displayValue}</span>
    </div>
  );
}
