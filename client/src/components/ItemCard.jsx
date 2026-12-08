import React from 'react';
import { MapPin, Clock, Tag, ShieldCheck } from 'lucide-react';
import { Badge, Button, GlassCard } from './ui';

const STATUS_VARIANTS = {
  OPEN: 'success',
  VERIFICATION_IN_PROGRESS: 'warning',
  RESOLVED: 'neutral'
};

export default function ItemCard({ item, onAction, actionLabel }) {
  const isFound = item.type === 'FOUND';

  return (
    <GlassCard as="article" hoverGlow className="overflow-hidden flex flex-col justify-between">
      <div>
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={`${item.title} (${item.category})`}
            className="w-full h-44 object-cover bg-elevated border-b-2 border-subtle"
          />
        ) : (
          <div
            className="w-full h-32 bg-elevated border-b-2 border-subtle flex items-center justify-center text-muted text-xs font-bold px-4 text-center"
            aria-label="No image provided for this report"
          >
            Text-based report (no photo attached)
          </div>
        )}

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Badge variant={isFound ? 'lime' : 'accent'}>{item.type}</Badge>
            <Badge variant={STATUS_VARIANTS[item.status] || 'neutral'}>{item.status}</Badge>
          </div>

          <div>
            <h3 className="font-display text-base font-extrabold text-primary">{item.title}</h3>
            <p className="text-sm text-muted mt-1 line-clamp-3">{item.publicDescription}</p>
          </div>

          <dl className="space-y-1.5 text-xs font-medium text-muted pt-1">
            <div className="flex items-center gap-2">
              <Tag size={14} className="text-accent shrink-0" aria-hidden="true" />
              <dt className="sr-only">Category</dt>
              <dd>{item.category}</dd>
            </div>
            <div className="flex items-center gap-2">
              <MapPin size={14} className="text-primary shrink-0" aria-hidden="true" />
              <dt className="sr-only">Campus Zone</dt>
              <dd>{item.location?.zoneName || 'Campus'}</dd>
            </div>
            <div className="flex items-center gap-2">
              <Clock size={14} className="text-muted shrink-0" aria-hidden="true" />
              <dt className="sr-only">Reported Time</dt>
              <dd>{new Date(item.eventTime).toLocaleString()}</dd>
            </div>
          </dl>

          {item.visualData?.colors?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Detected visual tags">
              {item.visualData.colors.map((color) => (
                <Badge key={color} variant="neutral">{color}</Badge>
              ))}
              {item.visualData.brand && (
                <Badge variant="accent">{item.visualData.brand}</Badge>
              )}
            </div>
          )}
        </div>
      </div>

      {onAction && actionLabel && item.status === 'OPEN' && (
        <div className="p-4 pt-0">
          <Button onClick={() => onAction(item)} className="w-full" size="sm">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{actionLabel}</span>
          </Button>
        </div>
      )}
    </GlassCard>
  );
}
