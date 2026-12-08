import React, { forwardRef } from 'react';

const BADGE_VARIANTS = {
  neutral: 'bg-elevated text-primary border-subtle',
  accent: 'bg-lilac text-ink border-ink',
  info: 'bg-lilac text-ink border-ink',
  lime: 'bg-limeacid text-ink border-ink',
  success: 'bg-success-bg text-success border-success-border',
  warning: 'bg-warning-bg text-warning border-warning-border',
  danger: 'bg-danger-bg text-danger border-danger-border',
  error: 'bg-danger-bg text-danger border-danger-border'
};

export const Badge = forwardRef(function Badge(
  { variant = 'neutral', icon: Icon, dot = false, className = '', children, ...props },
  ref
) {
  return (
    <span
      ref={ref}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold transition-colors duration-theme ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral
      } ${className}`}
      {...props}
    >
      {dot && (
        <span
          className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0"
          aria-hidden="true"
        />
      )}
      {Icon && <Icon size={13} aria-hidden="true" className="shrink-0" />}
      <span>{children}</span>
    </span>
  );
});

Badge.displayName = 'Badge';
export default Badge;
