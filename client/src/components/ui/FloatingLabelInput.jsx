import React, { forwardRef, useId } from 'react';

export const FloatingLabelInput = forwardRef(function FloatingLabelInput(
  {
    id: providedId,
    label,
    as = 'input',
    multiline = false,
    type = 'text',
    error = '',
    helperText = '',
    hint = '',
    placeholder = '',
    required = false,
    className = '',
    rows = 3,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = providedId || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;
  const helpCopy = helperText || hint;

  const describedBy = [error ? errorId : null, helpCopy ? helperId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  const isTextarea = as === 'textarea' || multiline;
  const Field = isTextarea ? 'textarea' : 'input';

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-extrabold text-primary">
          {label} {required && <span className="text-danger" aria-hidden="true">*</span>}
        </label>
      )}
      <Field
        ref={ref}
        id={inputId}
        type={isTextarea ? undefined : type}
        rows={isTextarea ? rows : undefined}
        placeholder={placeholder}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`input-neo block w-full rounded-2xl border-2 bg-elevated px-3.5 py-2.5 text-sm font-medium text-primary placeholder:text-muted transition-colors duration-theme focus:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
          isTextarea ? 'min-h-[96px]' : 'min-h-[46px]'
        } ${error ? 'border-danger-border' : 'border-ink'}`}
        {...props}
      />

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

FloatingLabelInput.displayName = 'FloatingLabelInput';
export default FloatingLabelInput;
