import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { CheckCircle2, Clock, Copy, Check, Download, Printer, QrCode, KeyRound } from 'lucide-react';
import { Badge, Button, GlassCard } from './ui';

function getTokenExpiryMs(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function getCodeFromToken(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    return payload.handoffCode || null;
  } catch {
    return null;
  }
}

function formatRemaining(ms) {
  if (ms === null) return 'Active single-use pass';
  if (ms <= 0) return 'Expired';
  const totalSeconds = Math.floor(ms / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s remaining`;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function QrHandoffCard({
  score,
  qrCodeDataUrl,
  qrToken,
  handoffCode: providedCode,
  itemTitle = 'Verified Campus Item'
}) {
  const qrContainerRef = useRef(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const pickupCode = providedCode || getCodeFromToken(qrToken) || 'PASSQR';
  const expiryMs = useMemo(() => getTokenExpiryMs(qrToken), [qrToken]);
  const [remainingMs, setRemainingMs] = useState(() =>
    expiryMs ? Math.max(0, expiryMs - Date.now()) : null
  );
  const [thresholdNotice, setThresholdNotice] = useState('');
  const announcedRef = useRef(new Set());

  useEffect(() => {
    if (!expiryMs) return undefined;

    const updateTimer = () => {
      const diff = Math.max(0, expiryMs - Date.now());
      setRemainingMs(diff);

      if (diff === 0 && !announcedRef.current.has('expired')) {
        announcedRef.current.add('expired');
        setThresholdNotice('Handoff QR pass has expired.');
      } else if (diff > 0 && diff <= 60_000 && !announcedRef.current.has('1m')) {
        announcedRef.current.add('1m');
        setThresholdNotice('Less than 1 minute remaining on your handoff pass.');
      } else if (diff > 60_000 && diff <= 300_000 && !announcedRef.current.has('5m')) {
        announcedRef.current.add('5m');
        setThresholdNotice('5 minutes remaining on your handoff pass.');
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [expiryMs]);

  const handleCopyCode = async () => {
    if (!pickupCode) return;
    await navigator.clipboard.writeText(pickupCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  /**
   * Renders a full branded Neo-Brutalist pickup pass PNG (header, item title, QR code,
   * 6-character pickup code, and instructions) so Download PNG matches the displayed/printed card.
   */
  const handleDownloadBrandedPng = () => {
    const qrCanvas = qrContainerRef.current?.querySelector('canvas');
    if (!qrCanvas && !qrCodeDataUrl) return;

    const out = document.createElement('canvas');
    out.width = 640;
    out.height = 820;
    const ctx = out.getContext('2d');

    // Warm paper background
    ctx.fillStyle = '#EAEAE6';
    ctx.fillRect(0, 0, out.width, out.height);

    // Hard ink shadow behind card
    ctx.fillStyle = '#171C2E';
    drawRoundedRect(ctx, 48, 48, 552, 732, 28);
    ctx.fill();

    // Main white card
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 40, 40, 552, 732, 28);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#171C2E';
    ctx.stroke();

    // Brand badge circle "D."
    ctx.fillStyle = '#C4ED68';
    drawRoundedRect(ctx, 72, 70, 52, 52, 26);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#171C2E';
    ctx.stroke();

    ctx.fillStyle = '#171C2E';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('D.', 98, 104);

    // Brand wordmark
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Detective.', 138, 96);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('VERIFIED CAMPUS PICKUP PASS', 138, 118);

    // Confidence pill on right
    ctx.fillStyle = '#AE8CF2';
    drawRoundedRect(ctx, 430, 74, 130, 38, 19);
    ctx.fill();
    ctx.strokeStyle = '#171C2E';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#171C2E';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`SCORE ${score}%`, 495, 98);

    // Title
    ctx.fillStyle = '#171C2E';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(String(itemTitle).slice(0, 34), 316, 174);

    // Lilac QR frame
    ctx.fillStyle = '#AE8CF2';
    drawRoundedRect(ctx, 168, 202, 296, 296, 24);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#171C2E';
    ctx.stroke();

    // Solid white QR box
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 188, 222, 256, 256, 16);
    ctx.fill();
    ctx.stroke();

    if (qrCanvas) {
      ctx.drawImage(qrCanvas, 208, 242, 216, 216);
    }

    // 6-char Pickup Code Banner
    ctx.fillStyle = '#C4ED68';
    drawRoundedRect(ctx, 116, 532, 400, 94, 20);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#171C2E';
    ctx.stroke();

    ctx.fillStyle = '#171C2E';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('6-CHARACTER PICKUP CODE', 316, 560);
    ctx.font = 'bold 42px monospace';
    ctx.fillText(pickupCode.split('').join(' '), 316, 608);

    // Instructions
    ctx.fillStyle = '#475569';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('Scan this QR code or enter the 6-character code at pickup.', 316, 672);
    ctx.fillText('Single-use pass · Expires 15 minutes after issue.', 316, 698);

    const link = document.createElement('a');
    link.href = out.toDataURL('image/png');
    link.download = `detective-pickup-${pickupCode}.png`;
    link.click();
  };

  const isExpired = remainingMs !== null && remainingMs <= 0;

  return (
    <GlassCard
      as="section"
      aria-label="Ownership Verified Handoff Pass"
      className="print-qr-only p-6 text-center space-y-5 max-w-md mx-auto"
    >
      {/* Print & Card Header Branding */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-subtle/15">
        <div className="flex items-center gap-2 text-left">
          <span
            className="w-8 h-8 rounded-full bg-limeacid border-2 border-ink inline-flex items-center justify-center font-display font-extrabold text-ink text-xs"
            aria-hidden="true"
          >
            D.
          </span>
          <div>
            <p className="font-display text-sm font-extrabold text-primary leading-none">
              Detective.
            </p>
            <p className="text-[10px] font-bold text-muted uppercase tracking-wider mt-0.5">
              Verified Pickup Pass
            </p>
          </div>
        </div>

        <Badge variant="success" icon={CheckCircle2}>
          {score}% Match
        </Badge>
      </div>

      <div className="space-y-1.5">
        <h2 className="font-display text-xl font-extrabold text-primary">{itemTitle}</h2>
        <div>
          <Badge variant={isExpired ? 'danger' : 'warning'} icon={Clock}>
            {formatRemaining(remainingMs)}
          </Badge>
        </div>
      </div>

      <div aria-live="polite" className="sr-only">
        {thresholdNotice}
      </div>

      {/* Lilac Frame around solid white QR box */}
      <div className="inline-block p-2.5 rounded-3xl bg-lilac border-2 border-ink shadow-neo">
        <div
          ref={qrContainerRef}
          className="bg-white p-4 rounded-2xl border-2 border-ink inline-block"
        >
          {qrToken ? (
            <QRCodeCanvas
              value={qrToken}
              size={188}
              bgColor="#ffffff"
              fgColor="#171c2e"
              level="M"
              aria-label="Single-use claim handoff QR code"
            />
          ) : qrCodeDataUrl ? (
            <img
              src={qrCodeDataUrl}
              alt="Single-use claim handoff QR code"
              className="w-48 h-48 mx-auto"
            />
          ) : null}
        </div>
      </div>

      {/* 6-Character Alphanumeric Pickup Code */}
      <div className="rounded-2xl border-2 border-ink bg-limeacid text-ink p-4 shadow-neo-sm space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider">
            <KeyRound size={13} aria-hidden="true" />
            <span>6-Character Pickup Code</span>
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="no-print inline-flex items-center gap-1 text-xs font-extrabold underline min-h-[28px]"
          >
            {copiedCode ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
          </button>
        </div>
        <p className="font-mono text-3xl font-extrabold tracking-[0.28em]">{pickupCode}</p>
      </div>

      <div className="no-print grid grid-cols-2 gap-3">
        <Button variant="secondary" size="sm" onClick={handleDownloadBrandedPng}>
          <Download size={15} aria-hidden="true" />
          <span>Download Pass PNG</span>
        </Button>
        <Button variant="dark" size="sm" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" />
          <span>Print Pass</span>
        </Button>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-primary bg-elevated border-2 border-subtle p-3 rounded-2xl">
        <QrCode size={16} className="text-success shrink-0" aria-hidden="true" />
        <span>
          Show this QR code or share the 6-character code at pickup. Redeemable once.
        </span>
      </div>
    </GlassCard>
  );
}
