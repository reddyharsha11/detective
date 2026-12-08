import React, { forwardRef, useId } from 'react';
import { ChevronDown } from 'lucide-react';

export const Select = forwardRef(function Select(
  {
    id: providedId,
    label,
    options = [],
    placeholder,
    error = '',
    helperText = '',
    hint = '',
    required = false,
    className = '',
    children,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const selectId = providedId || generatedId;
  const errorId = `${selectId}-error`;
  const helperId = `${selectId}-helper`;
  const helpCopy = helperText || hint;

  const describedBy = [error ? errorId : null, helpCopy ? helperId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={selectId} className="block text-xs font-extrabold text-primary">
          {label} {required && <span className="text-danger" aria-hidden="true">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          required={required}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={`input-neo w-full min-h-[46px] appearance-none rounded-2xl border-2 bg-elevated px-3.5 py-2.5 pr-10 text-sm font-semibold text-primary transition-colors duration-theme focus:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
            error ? 'border-danger-border' : 'border-ink'
          }`}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {children ||
            options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
        </select>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-primary"
        />
      </div>

      {helpCopy && !error && (
        <p id={helperId} className="text-xs font-medium text-muted">
          {helpCopy}
        </p>
      )}

      {error && (
        <p id={errorId} role="alert" className="text-xs font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  );
});

Select.displayName = 'Select';
export default Select;
