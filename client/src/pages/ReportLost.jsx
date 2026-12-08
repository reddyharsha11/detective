import React, { useState } from 'react';
import { GitCompare, MapPin, ShieldCheck } from 'lucide-react';
import AgentMatchModal from '../components/AgentMatchModal';
import VerificationQuiz from '../components/VerificationQuiz';
import QrHandoffCard from '../components/QrHandoffCard';
import ImageUpload from '../components/ImageUpload';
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
  { value: 'ELECTRONICS', label: 'Electronics' },
  { value: 'CARDS_KEYS', label: 'Cards & Keys' },
  { value: 'BAGS_WALLETS', label: 'Bags & Wallets' },
  { value: 'CLOTHING', label: 'Clothing' },
  { value: 'BOOKS', label: 'Books' },
  { value: 'OTHERS', label: 'Others' }
];

export default function ReportLost({
  token,
  onRequireAuth,
  selectedClaimItem = null,
  onClearSelectedClaimItem
}) {
  const [directClaimText, setDirectClaimText] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    category: 'ELECTRONICS',
    publicDescription: '',
    zoneName: 'Main Library',
    longitude: -122.2585,
    latitude: 37.8719,
    eventTime: new Date().toISOString().slice(0, 16),
    colors: '',
    brand: '',
    radiusMeters: 500,
    windowDays: 7
  });

  const [optionalImage, setOptionalImage] = useState(null);
  const [altText, setAltText] = useState('');
  const [imageFallback, setImageFallback] = useState('');

  const [matches, setMatches] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [quizSession, setQuizSession] = useState(null);
  const [verificationResult, setVerificationResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  const handleSearchLost = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    if (!token) {
      onRequireAuth();
      return;
    }

    setLoading(true);
    setStatusMessage('Searching nearby items and ranking candidate matches...');
    try {
      const mergedDescription = imageFallback.trim()
        ? `${formData.publicDescription} (${imageFallback.trim()})`
        : formData.publicDescription;

      let data;
      if (optionalImage) {
        const body = new FormData();
        body.append('image', optionalImage);
        body.append('title', formData.title);
        body.append('category', formData.category);
        body.append('publicDescription', mergedDescription);
        body.append('zoneName', formData.zoneName);
        body.append('longitude', String(formData.longitude));
        body.append('latitude', String(formData.latitude));
        body.append('eventTime', new Date(formData.eventTime).toISOString());
        body.append('colors', formData.colors);
        body.append('brand', formData.brand);
        body.append('radiusMeters', String(formData.radiusMeters));
        body.append('windowDays', String(formData.windowDays));

        data = await apiRequest('/api/items/lost', {
          method: 'POST',
          token,
          body,
          isFormData: true
        });
      } else {
        data = await apiRequest('/api/items/lost', {
          method: 'POST',
          token,
          body: {
            ...formData,
            publicDescription: mergedDescription,
            eventTime: new Date(formData.eventTime).toISOString(),
            colors: formData.colors
              .split(',')
              .map((c) => c.trim())
              .filter(Boolean)
          }
        });
      }

      setMatches(data.matches || []);
      setIsModalOpen(true);
      setStatusMessage('');
    } catch (err) {
      setError(err.message);
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  };

  const handleInitiateVerification = async (foundItemId, customLostText) => {
    setError('');
    setLoading(true);
    setStatusMessage('Preparing non-leading verification questions...');
    try {
      const data = await apiRequest('/api/claims/initiate', {
        method: 'POST',
        token,
        body: {
          foundItemId,
          lostReportText: (customLostText || formData.publicDescription).trim()
        }
      });
      setQuizSession(data);
      setVerificationResult(null);
      setIsModalOpen(false);
      setStatusMessage('');
    } catch (err) {
      setError(err.message);
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAnswers = async (claimId, answers) => {
    setError('');
    setLoading(true);
    setStatusMessage('Grading answers semantically...');
    try {
      const data = await apiRequest(`/api/claims/${claimId}/submit`, {
        method: 'POST',
        token,
        body: { answers }
      });
      setVerificationResult(data);
      if (!data.passed && quizSession) {
        setQuizSession({
          ...quizSession,
          attemptsRemaining: data.attemptsRemaining
        });
      }
      setStatusMessage('');
    } catch (err) {
      setError(err.message);
      setStatusMessage('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Badge variant="accent" icon={GitCompare}>
          Step 2 · Find &amp; Claim
        </Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-primary">
          I Lost Something
        </h1>
        <p className="text-sm text-muted max-w-2xl">
          Describe your lost item in simple words (short phrases are fine). We&apos;ll find matching items and ask 2 easy questions to give you a pickup pass.
        </p>
      </div>

      <div aria-live="polite">
        {statusMessage && (
          <p className="text-sm font-bold text-ink bg-lilac border-2 border-ink rounded-2xl p-3 shadow-neo-sm">
            {statusMessage}
          </p>
        )}
      </div>

      <div aria-live="assertive">
        {error && !isModalOpen && (
          <p
            role="alert"
            className="text-sm font-bold text-danger bg-danger-bg border-2 border-danger-border rounded-2xl p-3"
          >
            {error}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {selectedClaimItem && !quizSession && !verificationResult?.passed && (
            <GlassCard
              as="form"
              onSubmit={(e) => {
                e.preventDefault();
                handleInitiateVerification(selectedClaimItem._id, directClaimText);
              }}
              className="p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <Badge variant="lime">Direct Claim Verification</Badge>
                  <h2 className="font-display text-xl font-extrabold text-primary pt-1">
                    {selectedClaimItem.title}
                  </h2>
                  <p className="text-xs font-semibold text-muted">
                    Zone: {selectedClaimItem.location?.zoneName || 'Campus'} &middot;{' '}
                    {selectedClaimItem.category}
                  </p>
                  <p className="text-sm text-muted pt-1">
                    {selectedClaimItem.publicDescription}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onClearSelectedClaimItem?.()}
                >
                  Search all
                </Button>
              </div>

              <FloatingLabelInput
                id="direct-claim-lost-text"
                as="textarea"
                rows={2}
                required
                minLength={5}
                label="Where did you lose it? (1 simple sentence)"
                placeholder="e.g., Lost my green bottle in the classroom"
                value={directClaimText}
                onChange={(e) => setDirectClaimText(e.target.value)}
                helperText="Simple words are totally fine."
              />

              <Button type="submit" loading={loading} className="w-full" size="lg">
                <span>Answer 2 Quick Questions</span>
              </Button>
            </GlassCard>
          )}

          {!selectedClaimItem && !quizSession && !verificationResult?.passed && (
            <GlassCard as="form" onSubmit={handleSearchLost} className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b-2 border-subtle/15">
                <h2 className="font-display text-lg font-extrabold text-primary">
                  Tell Us About Your Lost Item
                </h2>
                <Badge variant="accent">Step 2 · Search</Badge>
              </div>

              <FloatingLabelInput
                id="lost-title"
                label="What did you lose? (Item Name)"
                placeholder="e.g., Green water bottle, Black Dell charger"
                required
                minLength={3}
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  id="lost-category"
                  label="Type of item"
                  options={CATEGORIES}
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                />
                <Select
                  id="lost-zone"
                  label="Where did you lose it?"
                  options={CAMPUS_ZONES}
                  value={formData.zoneName}
                  onChange={(e) => setFormData({ ...formData, zoneName: e.target.value })}
                />
              </div>

              <FloatingLabelInput
                id="lost-description"
                as="textarea"
                rows={3}
                required
                minLength={5}
                label="Describe your item (simple words are fine)"
                placeholder="e.g., Green Borosil bottle left in library"
                value={formData.publicDescription}
                onChange={(e) => setFormData({ ...formData, publicDescription: e.target.value })}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FloatingLabelInput
                  id="lost-colors"
                  label="Color (optional)"
                  placeholder="e.g., green, red"
                  value={formData.colors}
                  onChange={(e) => setFormData({ ...formData, colors: e.target.value })}
                />
                <FloatingLabelInput
                  id="lost-brand"
                  label="Brand (optional)"
                  placeholder="e.g., Borosil, Apple, Asus"
                  value={formData.brand}
                  onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                />
              </div>

              <FloatingLabelInput
                id="lost-time"
                label="When did you lose it?"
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
                    id="lost-lat"
                    label="Latitude"
                    type="number"
                    step="any"
                    required
                    value={formData.latitude}
                    onChange={(e) => setFormData({ ...formData, latitude: Number(e.target.value) })}
                  />
                  <FloatingLabelInput
                    id="lost-lng"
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
                file={optionalImage}
                onFileChange={setOptionalImage}
                altText={altText}
                onAltTextChange={setAltText}
                textFallback={imageFallback}
                onTextFallbackChange={setImageFallback}
                allowTextFallback
              />

              <Button type="submit" loading={loading} className="w-full" size="lg">
                <span>{loading ? 'Searching for Matches...' : 'Find My Item'}</span>
              </Button>
            </GlassCard>
          )}

          {quizSession && !verificationResult?.passed && (
            <div className="space-y-4">
              <VerificationQuiz
                claimId={quizSession.claimId}
                questions={quizSession.questions}
                attemptsRemaining={quizSession.attemptsRemaining}
                lastResult={verificationResult}
                onSubmitAnswers={handleSubmitAnswers}
                isSubmitting={loading}
              />
              {verificationResult?.status === 'LOCKED' && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuizSession(null);
                    setVerificationResult(null);
                    onClearSelectedClaimItem?.();
                  }}
                >
                  Search Other Campus Items
                </Button>
              )}
            </div>
          )}

          {verificationResult?.passed && (
            <div className="space-y-4">
              <QrHandoffCard
                score={verificationResult.score}
                qrCodeDataUrl={verificationResult.qrCodeDataUrl}
                qrToken={verificationResult.qrToken}
                handoffCode={verificationResult.handoffCode}
                itemTitle={selectedClaimItem?.title || formData.title || 'Verified Item'}
              />
              <div className="text-center">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setVerificationResult(null);
                    setQuizSession(null);
                    onClearSelectedClaimItem?.();
                  }}
                >
                  Search or Claim Another Item
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <GlassCard variant="ink" className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-lilac text-ink">
                <MapPin size={15} aria-hidden="true" />
              </span>
              <h2 className="font-display text-base font-extrabold">
                Spatiotemporal &amp; Matchmaker
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              Searches within <strong className="text-limeacid">{formData.radiusMeters} m</strong> and{' '}
              <strong className="text-limeacid">&plusmn;{formData.windowDays} days</strong>, ranking pairs using 40% Visual, 40% Text/OCR, and 20% Category/Zone similarity.
            </p>
          </GlassCard>

          <GlassCard className="p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-success" aria-hidden="true" />
              <h2 className="font-display text-base font-extrabold text-primary">
                Verification Policy
              </h2>
            </div>
            <ul className="space-y-1.5 text-xs font-medium text-muted">
              <li>&bull; 2–3 open-ended questions generated from hidden photo features.</li>
              <li>&bull; 50%+ semantic match unlocks a single-use JWT QR pass.</li>
              <li>&bull; Up to 5 attempts allowed before a 15-minute cooldown lock.</li>
            </ul>
          </GlassCard>
        </div>
      </div>

      <AgentMatchModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        matches={matches}
        onInitiateVerification={handleInitiateVerification}
        loading={loading}
        error={error}
      />
    </div>
  );
}
