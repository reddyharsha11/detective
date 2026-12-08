import React, { forwardRef } from 'react';

const VARIANT_CLASSES = {
  surface: 'bg-surface text-primary border-subtle',
  ink: 'bg-ink text-white border-ink',
  lilac: 'bg-lilac text-ink border-ink',
  lime: 'bg-limeacid text-ink border-ink'
};

export const GlassCard = forwardRef(function GlassCard(
  { as: Component = 'div', variant = 'surface', className = '', hoverGlow = false, children, ...props },
  ref
) {
  return (
    <Component
      ref={ref}
      className={`rounded-3xl border-2 shadow-neo transition-colors duration-theme ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.surface
      } ${hoverGlow ? 'neo-lift hover:shadow-neo-lg' : ''} ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
});

GlassCard.displayName = 'GlassCard';
export default GlassCard;
