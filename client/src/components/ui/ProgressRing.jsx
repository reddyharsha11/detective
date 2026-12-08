import React, { forwardRef } from 'react';

export const ProgressRing = forwardRef(function ProgressRing(
  {
    value = 0,
    size = 76,
    strokeWidth = 7,
    className = '',
    label,
    showValue = true,
    ...props
  },
  ref
) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const colorClass =
    clamped >= 80 ? 'text-success' : clamped >= 50 ? 'text-accent' : 'text-warning';

  return (
    <div className={`inline-flex flex-col items-center ${className}`} ref={ref} {...props}>
      <div className="relative">
        <svg
          width={size}
          height={size}
          role="img"
          aria-label={
            label
              ? `${label}: ${Math.round(clamped)} percent`
              : `${Math.round(clamped)} percent match`
          }
        >
          <circle
            className="text-elevated"
            strokeWidth={strokeWidth}
            stroke="currentColor"
            fill="none"
            r={radius}
            cx={size / 2}
            cy={size / 2}
          />
          <circle
            className={`${colorClass} transition-all duration-theme`}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            stroke="currentColor"
            fill="none"
            r={radius}
            cx={size / 2}
            cy={size / 2}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        {showValue && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="font-mono font-bold text-sm text-primary">
              {Math.round(clamped)}%
            </span>
          </div>
        )}
      </div>
      {label && (
        <span className="mt-1.5 text-xs font-bold text-muted text-center max-w-[110px]">
          {label}
        </span>
      )}
    </div>
  );
});

ProgressRing.displayName = 'ProgressRing';
export default ProgressRing;
