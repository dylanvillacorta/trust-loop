import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'discard' | 'pink';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  compact?: boolean;
  kbdHint?: string;
}

export function Button({
  variant = 'primary',
  compact = false,
  kbdHint,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps): React.ReactElement {
  const classes = [
    'btn',
    `btn-${variant}`,
    compact ? 'btn-compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...rest}>
      <span>{children}</span>
      {kbdHint ? <kbd className="btn-kbd">{kbdHint}</kbd> : null}
    </button>
  );
}
