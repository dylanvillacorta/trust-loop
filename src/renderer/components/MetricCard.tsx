import React from 'react';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  tag?: string;
  ariaLabel?: string;
  tone?:
    | 'salmon'
    | 'teal'
    | 'yellow'
    | 'violet'
    | 'blue'
    | 'alert'
    | 'summary-alert'
    | 'summary-teal';
  valueColor?: string;
}

export function MetricCard({
  label,
  value,
  subtitle,
  tag,
  ariaLabel,
  tone = 'blue',
  valueColor,
}: MetricCardProps): React.ReactElement {
  const resolvedAriaLabel =
    ariaLabel ?? `${label}: ${value}${subtitle ? `, ${subtitle}` : ''}`;

  return (
    <section
      className={`feedback-card feedback-card--${tone}`}
      aria-label={resolvedAriaLabel}
    >
      <div className="metric-card-header">
        <span className="feedback-card-title">{label}</span>
        {tag ? <span className="metric-card-tag">{tag}</span> : null}
      </div>
      <div
        className="feedback-card-value"
        style={valueColor ? { color: valueColor } : undefined}
      >
        {value}
      </div>
      {subtitle ? <div className="feedback-card-sub">{subtitle}</div> : null}
    </section>
  );
}
