import React, { useId, useRef, useState } from 'react';
import { Upload, X, Check, Loader2, Sparkles } from 'lucide-react';
import { Badge, FloatingLabelInput } from './ui';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export default function ImageUpload({
  file,
  onFileChange,
  altText,
  onAltTextChange,
  textFallback = '',
  onTextFallbackChange,
  required = false,
  allowTextFallback = false,
  analyzing = false,
  visionPreview = null
}) {
  const inputId = useId();
  const errorId = useId();
  const instructionsId = useId();
  const fileInputRef = useRef(null);

  const [preview, setPreview] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState('');

  const processFile = (selected) => {
    setError('');
    if (!selected) return;

    if (!ALLOWED_TYPES.includes(selected.type)) {
      setError('Unsupported file type. Upload JPEG, PNG, or WEBP.');
      return;
    }

    if (selected.size > MAX_SIZE_BYTES) {
      setError('Image exceeds the 5 MB file size limit.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setPreview(reader.result);
    };
    reader.readAsDataURL(selected);
    onFileChange(selected);
  };

  const clearImage = () => {
    setPreview(null);
    setError('');
    onFileChange(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) processFile(dropped);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-xs font-bold text-primary">
          Item Photo {required ? '(Required — JPEG, PNG, WEBP max 5 MB)' : '(Optional)'}
        </label>
        {analyzing && (
          <Badge variant="lime" icon={Loader2}>
            Analyzing photo...
          </Badge>
        )}
      </div>

      {!preview ? (
        <div
          role="button"
          tabIndex={0}
          aria-controls={inputId}
          aria-describedby={error ? `${instructionsId} ${errorId}` : instructionsId}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors duration-theme min-h-[120px] flex flex-col items-center justify-center gap-2 ${
            dragActive
              ? 'border-ink bg-limeacid/40'
              : 'border-control bg-elevated hover:bg-limeacid/20'
          }`}
        >
          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => processFile(e.target.files?.[0])}
            className="sr-only"
          />
          <Upload size={26} className="text-primary" aria-hidden="true" />
          <span className="text-sm font-bold text-primary">
            Drag &amp; drop a photo here, or click to browse
          </span>
          <span id={instructionsId} className="text-xs font-medium text-muted">
            JPEG, PNG, or WEBP up to 5 MB
          </span>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-subtle bg-elevated p-3.5 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="relative shrink-0">
            <img
              src={preview}
              alt={altText || file?.name || 'Uploaded item preview'}
              className="w-24 h-24 object-cover rounded-xl border-2 border-subtle bg-surface"
            />
            {analyzing && (
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-xl bg-slate-950/60 flex items-center justify-center text-white"
              >
                <Loader2 size={22} className="animate-spin" />
              </div>
            )}
          </div>

          <div className="flex-1 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-success">
              <Check size={14} aria-hidden="true" />
              <span className="truncate">{file?.name || 'Image ready for Vision Analysis'}</span>
            </div>

            <FloatingLabelInput
              id={`${inputId}-alt`}
              label="Image Alt Text (Accessibility)"
              value={altText}
              onChange={(e) => onAltTextChange(e.target.value)}
            />
          </div>

          <button
            type="button"
            onClick={clearImage}
            aria-label="Remove uploaded image"
            className="self-start sm:self-center min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border-2 border-subtle bg-surface text-primary hover:bg-danger-bg hover:text-danger transition-colors duration-theme"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {visionPreview && (
        <div className="rounded-2xl border-2 border-subtle bg-elevated p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
              <Sparkles size={14} className="text-accent" aria-hidden="true" />
              <span>Vision Analysis (Public Fields Only)</span>
            </span>
            <Badge variant="lime">
              {typeof visionPreview.hiddenCount === 'number'
                ? `${visionPreview.hiddenCount} hidden details secured`
                : 'Hidden features secured'}
            </Badge>
          </div>
          <p className="text-xs text-muted">{visionPreview.publicDescription}</p>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="accent">{visionPreview.category}</Badge>
            {visionPreview.visualData?.brand && (
              <Badge variant="neutral">{visionPreview.visualData.brand}</Badge>
            )}
            {(visionPreview.visualData?.colors || []).map((c) => (
              <Badge key={c} variant="neutral">{c}</Badge>
            ))}
          </div>
        </div>
      )}

      {allowTextFallback && onTextFallbackChange && (
        <FloatingLabelInput
          id={`${inputId}-fallback`}
          label="Text Fallback (optional visual cues if no photo)"
          value={textFallback}
          onChange={(e) => onTextFallbackChange(e.target.value)}
        />
      )}

      <div aria-live="assertive">
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-bold text-danger bg-danger-bg border-2 border-danger-border rounded-xl p-2.5"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
