import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-lilac hover:bg-lilac-hover text-ink border-2 border-ink shadow-neo-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  lime:
    'bg-limeacid hover:bg-limeacid-hover text-ink border-2 border-ink shadow-neo-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none',
  dark:
    'bg-ink hover:opacity-95 text-white border-2 border-ink shadow-neo-sm',
  secondary:
    'bg-surface hover:bg-elevated text-primary border-2 border-subtle shadow-neo-sm',
  ghost:
    'bg-transparent hover:bg-elevated text-primary border-2 border-transparent'
};

const SIZE_CLASSES = {
  sm: 'px-4 py-2 text-xs min-h-[44px]',
  md: 'px-5 py-2.5 text-sm min-h-[44px]',
  lg: 'px-6 py-3 text-base min-h-[48px]'
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    type = 'button',
    className = '',
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-bold transition-all duration-theme disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={16} className="animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
});

Button.displayName = 'Button';
export default Button;
