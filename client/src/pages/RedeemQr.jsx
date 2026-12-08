import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Lock,
  QrCode,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react';
import { Badge, Button, FloatingLabelInput, GlassCard } from '../components/ui';
import { apiRequest } from '../utils/api';

export default function RedeemQr({ token, onRequireAuth }) {
  const [mode, setMode] = useState('code'); // 'code' | 'scan'
  const [pickupCode, setPickupCode] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = () => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const submitRedemption = async (payload) => {
    setError('');
    setResult(null);

    if (!token) {
      onRequireAuth();
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest('/api/claims/redeem', {
        method: 'POST',
        token,
        body: payload
      });
      setResult(data);
      setPickupCode('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = (e) => {
    e.preventDefault();
    const cleaned = pickupCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleaned)) {
      setError('Please enter all 6 letters/numbers from the pickup code.');
      return;
    }
    submitRedemption({ code: cleaned });
  };

  const handleDecodedQr = (rawText) => {
    const trimmed = String(rawText || '').trim();
    const compactCode = trimmed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(compactCode) && trimmed.length <= 12 && !trimmed.includes('.')) {
      submitRedemption({ code: compactCode });
      return;
    }
    if (trimmed.length < 10) {
      setError('This QR code is not a valid Detective pickup pass.');
      return;
    }
    submitRedemption({ token: trimmed });
  };

  const startCameraScanner = async () => {
    setError('');
    if (!token) {
      onRequireAuth();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not supported in this browser. Upload the QR PNG image instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const scanFrame = () => {
        const video = videoRef.current;
        if (video && video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const qr = jsQR(imgData.data, imgData.width, imgData.height);
          if (qr?.data) {
            stopCamera();
            handleDecodedQr(qr.data);
            return;
          }
        }
        scanLoopRef.current = requestAnimationFrame(scanFrame);
      };

      scanLoopRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setError('Unable to access camera. Allow camera permissions or upload the QR pass image.');
      stopCamera();
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);

      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (!decoded?.data) {
        setError('Could not detect a valid QR code in that image. Try entering the 6-character code.');
        return;
      }
      handleDecodedQr(decoded.data);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError('Failed to read the uploaded image.');
    };
    img.src = objectUrl;
    e.target.value = '';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="space-y-2">
        <Badge variant="lime" icon={QrCode}>
          Step 4 · Pickup Handover
        </Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-primary">
          Give Item to Owner
        </h1>
        <p className="text-sm text-muted max-w-2xl">
          Ask the owner for their 6-character pickup code, or scan/upload their QR pass to hand over the item and close the case.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <GlassCard className="lg:col-span-7 p-6 space-y-5">
          {/* Option Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1.5 rounded-full border-2 border-ink bg-elevated">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode('code');
                setError('');
              }}
              className={`min-h-[42px] rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                mode === 'code' ? 'bg-lilac text-ink border border-ink shadow-neo-sm' : 'text-primary'
              }`}
            >
              <KeyRound size={15} aria-hidden="true" />
              <span>6-Char Code</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('scan');
                setError('');
              }}
              className={`min-h-[42px] rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                mode === 'scan' ? 'bg-limeacid text-ink border border-ink shadow-neo-sm' : 'text-primary'
              }`}
            >
              <Camera size={15} aria-hidden="true" />
              <span>Scan / Upload QR</span>
            </button>
          </div>

          {mode === 'code' ? (
            <form onSubmit={handleCodeSubmit} className="space-y-4">
              <FloatingLabelInput
                id="pickup-code-input"
                label="6-Character Pickup Code"
                required
                placeholder="e.g., K7M9P2"
                value={pickupCode}
                onChange={(e) =>
                  setPickupCode(
                    e.target.value
                      .replace(/[^a-zA-Z0-9]/g, '')
                      .toUpperCase()
                      .slice(0, 6)
                  )
                }
                className="font-mono"
                helperText="Ask the verified owner for the 6-character code shown on their pickup pass."
              />

              <Button type="submit" variant="lime" loading={loading} className="w-full" size="lg">
                <KeyRound size={18} aria-hidden="true" />
                <span>{loading ? 'Checking Code...' : 'Confirm Code & Complete Pickup'}</span>
              </Button>
            </form>
          ) : (
            <div className="space-y-4">
              {!cameraActive ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Button type="button" variant="primary" size="lg" onClick={startCameraScanner}>
                    <Camera size={18} aria-hidden="true" />
                    <span>Open Camera Scanner</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    onClick={() => fileInputRef.current?.click()}
                    loading={loading}
                  >
                    <Upload size={18} aria-hidden="true" />
                    <span>Upload QR PNG Pass</span>
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrImageUpload}
                    className="sr-only"
                    aria-label="Upload QR pass image"
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden border-2 border-ink bg-ink">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-64 object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 border-4 border-limeacid/70 pointer-events-none rounded-2xl"
                    />
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={stopCamera} className="w-full">
                    <X size={16} aria-hidden="true" />
                    <span>Stop Camera</span>
                  </Button>
                </div>
              )}

              <p className="text-xs font-medium text-muted">
                Point your camera at the owner&apos;s QR code (or upload their downloaded pass PNG) to verify and mark the item returned.
              </p>
            </div>
          )}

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

          {result?.redeemed && (
            <div
              role="status"
              aria-live="polite"
              className="p-4 rounded-2xl border-2 border-success-border bg-success-bg text-success space-y-1 shadow-neo-sm"
            >
              <div className="flex items-center gap-2 font-extrabold">
                <CheckCircle2 size={20} aria-hidden="true" />
                <span>Pickup Confirmed!</span>
              </div>
              <p className="text-xs font-semibold">
                Item marked as returned at {new Date(result.usedAt).toLocaleString()}.
              </p>
            </div>
          )}
        </GlassCard>

        <div className="lg:col-span-5 space-y-5">
          <GlassCard variant="ink" className="p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold text-white">
              How Pickup Works
            </h2>

            <ol className="space-y-3 text-xs text-slate-300">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-lilac text-ink font-extrabold inline-flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <p className="font-bold text-white">Owner Gets Pickup Pass</p>
                  <p>Passing the quick check (50% or higher) gives them a QR code and a 6-letter/number code.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-limeacid text-ink font-extrabold inline-flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <p className="font-bold text-white">Finder Checks Code or QR</p>
                  <p>Scan the QR with your camera, upload the QR image, or type the 6-character code.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-full bg-white text-ink font-extrabold inline-flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <p className="font-bold text-white">Case Closed</p>
                  <p>The item is marked returned right away and the pass cannot be used again.</p>
                </div>
              </li>
            </ol>
          </GlassCard>

          <GlassCard className="p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-primary">
              <Lock size={16} className="text-accent" aria-hidden="true" />
              <span>Security Protections</span>
            </div>
            <p className="text-xs text-muted flex items-start gap-2">
              <ShieldCheck size={14} className="shrink-0 mt-0.5 text-success" aria-hidden="true" />
              <span>Both QR tokens and 6-char codes expire in 15 minutes and lock after one use.</span>
            </p>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
