import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, KeyRound, Lock, RefreshCw, ShieldCheck, User as UserIcon } from 'lucide-react';
import ItemCard from '../components/ItemCard';
import { Badge, Button, GlassCard } from '../components/ui';
import { apiRequest } from '../utils/api';

const CLAIM_BADGES = {
  PASSED: { variant: 'lime', label: 'ACCEPTED' },
  PENDING: { variant: 'neutral', label: 'PENDING' },
  FAILED: { variant: 'warning', label: 'FAILED' },
  LOCKED: { variant: 'danger', label: 'LOCKED' }
};

export default function Profile({ token, user, onRequireAuth }) {
  const navigate = useNavigate();
  const [activity, setActivity] = useState({ submissions: [], claims: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActivity = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/auth/activity', { token });
      setActivity({
        submissions: data.submissions || [],
        claims: data.claims || []
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivity();
  }, [token]);

  if (!token) {
    return (
      <GlassCard className="max-w-lg mx-auto p-8 text-center space-y-4">
        <UserIcon size={32} className="mx-auto text-primary" aria-hidden="true" />
        <h1 className="font-display text-2xl font-extrabold text-primary">
          Sign In to View Your Profile
        </h1>
        <p className="text-sm text-muted">
          View your past lost/found submissions, verification quiz outcomes, and active 6-character pickup codes.
        </p>
        <Button onClick={onRequireAuth}>Sign In / Register</Button>
      </GlassCard>
    );
  }

  const foundCount = activity.submissions.filter((i) => i.type === 'FOUND').length;
  const lostCount = activity.submissions.filter((i) => i.type === 'LOST').length;
  const acceptedCount = activity.claims.filter((c) => c.status === 'PASSED').length;

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <GlassCard className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-full bg-lilac border-2 border-ink shadow-neo-sm flex items-center justify-center font-display text-xl font-extrabold text-ink shrink-0"
            aria-hidden="true"
          >
            {(user?.name || 'U')[0].toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-primary">
              {user?.name || 'Campus User'}
            </h1>
            <p className="text-xs font-semibold text-muted">{user?.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="lime">{foundCount} Found Reports</Badge>
          <Badge variant="accent">{lostCount} Lost Reports</Badge>
          <Badge variant="success">{acceptedCount} Accepted Claims</Badge>
          <Button variant="secondary" size="sm" onClick={fetchActivity} loading={loading}>
            <RefreshCw size={14} aria-hidden="true" />
            <span>Refresh</span>
          </Button>
        </div>
      </GlassCard>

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

      {/* Claims & Acceptances */}
      <section aria-label="Claim Verifications and Acceptances" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-primary">
            Claim Verifications &amp; Acceptances
          </h2>
          <Button variant="secondary" size="sm" onClick={() => navigate('/redeem-qr')}>
            Redeem Pickup Pass
          </Button>
        </div>

        {!loading && activity.claims.length === 0 ? (
          <GlassCard className="p-6 text-center text-sm text-muted">
            You haven&apos;t initiated any ownership verification claims yet.
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activity.claims.map((claim) => {
              const badge = CLAIM_BADGES[claim.status] || CLAIM_BADGES.PENDING;
              const isRedeemed = Boolean(claim.usedAt);
              return (
                <GlassCard key={claim.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-primary">
                        {claim.item?.title || 'Item Claim'}
                      </h3>
                      <p className="text-xs font-medium text-muted">
                        Zone: {claim.item?.location?.zoneName || 'Campus'} &middot;{' '}
                        {new Date(claim.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {isRedeemed ? (
                      <Badge variant="success" icon={CheckCircle2}>
                        REDEEMED
                      </Badge>
                    ) : (
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    )}
                  </div>

                  <p className="text-xs font-semibold text-muted">
                    Attempts used: {claim.attempts} / 5
                  </p>

                  {claim.status === 'PASSED' && claim.handoffCode && !isRedeemed && (
                    <div className="rounded-2xl border-2 border-ink bg-limeacid text-ink p-3 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider block">
                          Pickup Code
                        </span>
                        <span className="font-mono text-xl font-extrabold tracking-widest">
                          {claim.handoffCode}
                        </span>
                      </div>
                      <Badge variant="neutral" icon={KeyRound}>
                        Active
                      </Badge>
                    </div>
                  )}

                  {isRedeemed && (
                    <p className="text-xs font-bold text-success flex items-center gap-1.5">
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>Picked up &amp; resolved on {new Date(claim.usedAt).toLocaleString()}</span>
                    </p>
                  )}

                  {claim.status === 'LOCKED' && claim.lockedUntil && (
                    <p className="text-xs font-bold text-danger flex items-center gap-1.5">
                      <Lock size={14} aria-hidden="true" />
                      <span>Locked until {new Date(claim.lockedUntil).toLocaleString()}</span>
                    </p>
                  )}

                  {claim.status === 'FAILED' && (
                    <p className="text-xs font-semibold text-warning flex items-center gap-1.5">
                      <Clock size={14} aria-hidden="true" />
                      <span>Did not reach 50% threshold yet.</span>
                    </p>
                  )}
                </GlassCard>
              );
            })}
          </div>
        )}
      </section>

      {/* Past Submissions (Found & Lost Items) */}
      <section aria-label="Past Submissions" className="space-y-4">
        <h2 className="font-display text-xl font-extrabold text-primary">
          My Past Submissions ({activity.submissions.length})
        </h2>

        {!loading && activity.submissions.length === 0 ? (
          <GlassCard className="p-6 text-center text-sm text-muted">
            You haven&apos;t reported any found or lost items yet.
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {activity.submissions.map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
