import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle, Eye, Lock, MapPin, PlusCircle, Sparkles } from 'lucide-react';
import ImageUpload from '../components/ImageUpload';
import ItemCard from '../components/ItemCard';
import { Badge, Button, FloatingLabelInput, GlassCard, Select } from '../components/ui';
import { apiRequest } from '../utils/api';

const CAMPUS_ZONES = [
  { value: 'Main Library', label: 'Main Library' },
  { value: 'Science Hall', label: 'Science Hall' },
  { value: 'Student Union', label: 'Student Union' },
  { value: 'Engineering Block', label: 'Engineering Block' },
  { value: 'Classroom', label: 'Classroom' },
  { value: 'Recreation Center', label: 'Recreation Center' }
];

const CATEGORIES = [
  { value: '', label: 'Auto-detect from photo' },
  { value: 'ELECTRONICS', label: 'Electronics' },
  { value: 'CARDS_KEYS', label: 'Cards & Keys' },
  { value: 'BAGS_WALLETS', label: 'Bags & Wallets' },
  { value: 'CLOTHING', label: 'Clothing' },
  { value: 'BOOKS', label: 'Books' },
  { value: 'OTHERS', label: 'Others' }
];

const createInitialFormState = () => ({
  title: '',
  category: '',
  zoneName: 'Main Library',
  longitude: -122.2585,
  latitude: 37.8719,
  eventTime: new Date().toISOString().slice(0, 16)
});

export default function ReportFound({ token, onRequireAuth }) {
  const navigate = useNavigate();
  const [formData, setFormData] = useState(createInitialFormState);
  const [imageFile, setImageFile] = useState(null);
  const [altText, setAltText] = useState('');
  const [uploadKey, setUploadKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdItem, setCreatedItem] = useState(null);

  const handleResetForNew = () => {
    setCreatedItem(null);
    setError('');
    setFormData(createInitialFormState());
    setImageFile(null);
    setAltText('');
    setUploadKey((k) => k + 1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading || createdItem) return;

    setError('');

    if (!token) {
      onRequireAuth();
      return;
    }

    if (!imageFile) {
      setError('Please upload a clear photo of the found item for Step 1 analysis.');
      return;
    }

    setLoading(true);
    try {
      const body = new FormData();
      body.append('image', imageFile);
      body.append('title', formData.title);
      body.append('zoneName', formData.zoneName);
      body.append('longitude', String(formData.longitude));
      body.append('latitude', String(formData.latitude));
      body.append('eventTime', new Date(formData.eventTime).toISOString());
      if (formData.category) body.append('category', formData.category);
      if (altText.trim()) body.append('imageAltText', altText.trim());

      const data = await apiRequest('/api/items/found', {
        method: 'POST',
        token,
        body,
        isFormData: true
      });

      setCreatedItem(data.item);
      setFormData(createInitialFormState());
      setImageFile(null);
      setAltText('');
      setUploadKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Badge variant="lime" icon={Eye}>
          Step 1 · Found Item
        </Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-primary">
          I Found Something
        </h1>
        <p className="text-sm text-muted max-w-2xl">
          Take or upload a clear photo of the item. We automatically fill in the description and hide private details so only the real owner can claim it.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {createdItem ? (
          <GlassCard className="lg:col-span-7 p-6 space-y-5" aria-live="polite">
            <div className="flex items-start gap-3 pb-4 border-b-2 border-subtle/15">
              <span
                className="w-11 h-11 rounded-full bg-limeacid border-2 border-ink shadow-neo-sm inline-flex items-center justify-center text-ink shrink-0"
                aria-hidden="true"
              >
                <CheckCircle size={22} />
              </span>
              <div>
                <h2 className="font-display text-xl font-extrabold text-primary">
                  Found Item Indexed!
                </h2>
                <p className="text-xs font-medium text-muted mt-0.5">
                  Your report is live in the campus database and ready for matchmaker queries. Hidden verification features are stored server-side only.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-subtle bg-elevated p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-primary">
                  <Sparkles size={14} className="text-accent" aria-hidden="true" />
                  <span>Vision Analysis (Public Fields Only)</span>
                </span>
                <Badge variant="lime">Hidden features secured</Badge>
              </div>
              <p className="text-sm text-primary font-medium">{createdItem.publicDescription}</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="accent">{createdItem.category}</Badge>
                {createdItem.visualData?.brand && (
                  <Badge variant="neutral">{createdItem.visualData.brand}</Badge>
                )}
                {(createdItem.visualData?.colors || []).map((c) => (
                  <Badge key={c} variant="neutral">{c}</Badge>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button type="button" variant="lime" onClick={handleResetForNew}>
                <PlusCircle size={17} aria-hidden="true" />
                <span>Report Another Found Item</span>
              </Button>
              <Button type="button" variant="secondary" onClick={() => navigate('/')}>
                <span>View Overview</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" onClick={() => navigate('/profile')}>
                <span>My Submissions</span>
              </Button>
            </div>
          </GlassCard>
        ) : (
          <GlassCard as="form" onSubmit={handleSubmit} className="lg:col-span-7 p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b-2 border-subtle/15">
              <h2 className="font-display text-lg font-extrabold text-primary">
                Found Item Details
              </h2>
              <Badge variant="lime">Step 1 · Vision</Badge>
            </div>

            <FloatingLabelInput
              id="found-title"
              label="What did you find? (Item Name)"
              placeholder="e.g., Green water bottle, Black charger, Blue earbuds"
              required
              minLength={3}
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              helperText="Just write a simple name—no need to write secret marks or stickers."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                id="found-category"
                label="What type of item is it?"
                options={CATEGORIES}
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              />

              <Select
                id="found-zone"
                label="Where did you find it?"
                options={CAMPUS_ZONES}
                value={formData.zoneName}
                onChange={(e) => setFormData({ ...formData, zoneName: e.target.value })}
              />
            </div>

            <FloatingLabelInput
              id="found-time"
              label="When did you find it?"
              type="datetime-local"
              required
              value={formData.eventTime}
              onChange={(e) => setFormData({ ...formData, eventTime: e.target.value })}
            />

            <details className="rounded-2xl border-2 border-subtle/30 bg-elevated/60 p-3">
              <summary className="cursor-pointer text-xs font-bold text-muted">
                Exact Map Coordinates (Optional — auto-filled)
              </summary>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
                <FloatingLabelInput
                  id="found-lat"
                  label="Latitude"
                  type="number"
                  step="any"
                  required
                  value={formData.latitude}
                  onChange={(e) => setFormData({ ...formData, latitude: Number(e.target.value) })}
                />
                <FloatingLabelInput
                  id="found-lng"
                  label="Longitude"
                  type="number"
                  step="any"
                  required
                  value={formData.longitude}
                  onChange={(e) => setFormData({ ...formData, longitude: Number(e.target.value) })}
                />
              </div>
            </details>

            <ImageUpload
              key={uploadKey}
              file={imageFile}
              onFileChange={setImageFile}
              altText={altText}
              onAltTextChange={setAltText}
              analyzing={loading}
              required
            />

            <div aria-live="polite">
              {loading && (
                <p className="text-xs font-bold text-accent">
                  Analyzing photo and isolating private verification features...
                </p>
              )}
            </div>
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

            <Button type="submit" variant="lime" loading={loading} className="w-full" size="lg">
              <CheckCircle size={18} aria-hidden="true" />
              <span>{loading ? 'Indexing Found Item...' : 'Submit & Index Found Item'}</span>
            </Button>
          </GlassCard>
        )}

        <div className="lg:col-span-5 space-y-5">
          <GlassCard variant="ink" className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-limeacid text-ink">
                <Lock size={15} aria-hidden="true" />
              </span>
              <h2 className="font-display text-base font-extrabold">
                Privacy &amp; Security Guarantee
              </h2>
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-start gap-2">
                <MapPin size={14} className="text-limeacid shrink-0 mt-0.5" aria-hidden="true" />
                <span>Indexed with a 2dsphere geo-point for fast campus radius matching.</span>
              </li>
              <li className="flex items-start gap-2">
                <Lock size={14} className="text-lilac shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Stickers, scratches, engravings, and serial fragments are stored server-side only and never displayed publicly.
                </span>
              </li>
            </ul>
          </GlassCard>

          {createdItem && (
            <div className="space-y-3" aria-live="polite">
              <ItemCard item={createdItem} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
