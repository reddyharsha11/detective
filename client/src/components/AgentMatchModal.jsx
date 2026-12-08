import React, { useState } from 'react';
import { Bot, ChevronDown, ShieldCheck } from 'lucide-react';
import { Badge, Button, Modal, ProgressRing } from './ui';

export default function AgentMatchModal({
  isOpen,
  onClose,
  matches,
  onInitiateVerification,
  loading,
  error
}) {
  const [expandedIds, setExpandedIds] = useState({});

  const toggleBreakdown = (itemId) => {
    setExpandedIds((prev) => ({ ...prev, [itemId]: !prev[itemId] }));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Possible Matches Found"
      subtitle="Is one of these yours? Click Claim to answer 2 simple questions."
      icon={Bot}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div aria-live="assertive">
          {error && (
            <p
              role="alert"
              className="text-sm font-bold text-danger bg-danger-bg border-2 border-danger-border rounded-2xl p-3"
            >
              {error}
            </p>
          )}
        </div>

        {matches.length === 0 ? (
          <p className="text-sm font-medium text-muted text-center py-8">
            No found items met the minimum match confidence threshold in this radius and time window.
          </p>
        ) : (
          matches.map(({ item, score }) => {
            const totalPct = Math.round((score?.total || 0) * 100);
            const visualPct = Math.round((score?.breakdown?.visualAttributeSimilarity || 0) * 100);
            const textPct = Math.round((score?.breakdown?.textOcrMatch || 0) * 100);
            const zonePct = Math.round((score?.breakdown?.categoryZoneOverlap || 0) * 100);
            const isExpanded = Boolean(expandedIds[item._id]);
            const panelId = `breakdown-${item._id}`;

            return (
              <div
                key={item._id}
                className="p-4 rounded-2xl border-2 border-subtle bg-elevated/60 shadow-neo-sm space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-extrabold text-primary">
                        {item.title}
                      </h3>
                      <Badge variant="lime">{item.category}</Badge>
                    </div>
                    <p className="text-xs font-semibold text-muted">
                      Zone: {item.location?.zoneName || 'Campus'}
                    </p>
                    <p className="text-sm text-muted">{item.publicDescription}</p>
                  </div>

                  <div className="p-2 rounded-2xl bg-surface border-2 border-subtle shrink-0">
                    <ProgressRing value={totalPct} label="Confidence" size={68} />
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => toggleBreakdown(item._id)}
                    className="min-h-[44px] w-full px-3.5 py-2 rounded-full border-2 border-subtle bg-surface hover:bg-elevated text-xs font-bold text-primary flex items-center justify-between transition-colors duration-theme"
                  >
                    <span>Score Breakdown (Visual / OCR / Zone)</span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`transition-transform duration-theme ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isExpanded && (
                    <div
                      id={panelId}
                      className="mt-2 grid grid-cols-3 gap-2 p-3 rounded-2xl border-2 border-subtle bg-surface text-xs"
                    >
                      <div>
                        <span className="block text-muted font-semibold">Visual (40%)</span>
                        <span className="font-mono font-bold text-primary">{visualPct}%</span>
                      </div>
                      <div>
                        <span className="block text-muted font-semibold">Text/OCR (40%)</span>
                        <span className="font-mono font-bold text-primary">{textPct}%</span>
                      </div>
                      <div>
                        <span className="block text-muted font-semibold">Zone/Cat (20%)</span>
                        <span className="font-mono font-bold text-primary">{zonePct}%</span>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  loading={loading}
                  onClick={() => onInitiateVerification(item._id)}
                  className="w-full"
                >
                  <ShieldCheck size={17} aria-hidden="true" />
                  <span>{loading ? 'Preparing Questions...' : 'Yes, Claim This Item'}</span>
                </Button>
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
}
