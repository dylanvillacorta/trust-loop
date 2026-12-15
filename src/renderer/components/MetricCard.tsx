import React from 'react';

export interface MetricCardProps {
  label: string;
  value: string;
  subtitle?: string;
  tag?: string;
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
  tone = 'blue',
  valueColor,
}: MetricCardProps): React.ReactElement {
  return (
    <div className={`feedback-card feedback-card--${tone}`}>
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
    </div>
  );
}
