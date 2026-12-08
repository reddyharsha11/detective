import React, { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button, FloatingLabelInput, Modal } from './components/ui';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import ReportFound from './pages/ReportFound';
import ReportLost from './pages/ReportLost';
import RedeemQr from './pages/RedeemQr';
import Profile from './pages/Profile';
import { apiRequest } from './utils/api';

function AppShell() {
  const navigate = useNavigate();
  const [authToken, setAuthToken] = useState(() => localStorage.getItem('token') || '');
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [selectedClaimItem, setSelectedClaimItem] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(
    () => import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  );
  const [showEmailForm, setShowEmailForm] = useState(false);
  const googleBtnRef = useRef(null);

  useEffect(() => {
    if (googleClientId) return undefined;
    let active = true;
    apiRequest('/api/auth/config')
      .then((data) => {
        if (active && data?.googleClientId) {
          setGoogleClientId(data.googleClientId);
        }
      })
      .catch(() => {
        // Non-blocking fallback to env or email login
      });
    return () => {
      active = false;
    };
  }, [showAuthModal, googleClientId]);

  const handleGoogleCredential = async (response) => {
    if (!response?.credential) return;
    setAuthError('');
    setAuthLoading(true);
    try {
      const data = await apiRequest('/api/auth/google', {
        method: 'POST',
        body: { credential: response.credential }
      });
      persistSession(data.token, data.user);
      setShowAuthModal(false);
      setAuthForm({ name: '', email: '', password: '' });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  useEffect(() => {
    if (!showAuthModal || !googleClientId) return undefined;

    let cancelled = false;
    let timerId;

    const initGoogleButton = () => {
      if (cancelled || !googleBtnRef.current) return false;
      const gsi = window.google?.accounts?.id;
      if (!gsi) return false;

      googleBtnRef.current.innerHTML = '';
      gsi.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredential
      });
      gsi.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 340
      });
      return true;
    };

    if (!initGoogleButton()) {
      timerId = setInterval(() => {
        if (initGoogleButton()) {
          clearInterval(timerId);
        }
      }, 250);
    }

    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
    };
  }, [showAuthModal, googleClientId]);

  const persistSession = (token, userObj) => {
    try {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userObj));
    } catch {
      // Ignore storage quota errors
    }
    setAuthToken(token);
    setUser(userObj);
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    } catch {
      // Ignore storage errors
    }
    setAuthToken('');
    setUser(null);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        authMode === 'register'
          ? authForm
          : { email: authForm.email, password: authForm.password };
      const data = await apiRequest(endpoint, { method: 'POST', body: payload });
      persistSession(data.token, data.user);
      setShowAuthModal(false);
      setAuthForm({ name: '', email: '', password: '' });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-page text-primary transition-colors duration-theme">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-btn-primary focus:text-white focus:font-semibold"
      >
        Skip to main content
      </a>

      <Navbar
        user={user}
        onOpenAuth={() => setShowAuthModal(true)}
        onLogout={handleLogout}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8"
      >
        {!authToken && (
          <div
            role="status"
            className="mb-6 p-4 rounded-2xl border-2 border-warning-border bg-warning-bg text-warning shadow-neo-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3"
          >
            <span className="text-sm font-medium">
              Sign in or register a campus account to submit reports and run verification.
            </span>
            <Button
              size="sm"
              onClick={() => setShowAuthModal(true)}
              className="shrink-0"
            >
              Sign In / Register
            </Button>
          </div>
        )}

        <Routes>
          <Route
            path="/"
            element={
              <Dashboard
                token={authToken}
                onRequireAuth={() => setShowAuthModal(true)}
                onSelectItemForClaim={(item) => {
                  setSelectedClaimItem(item);
                  navigate('/report-lost');
                }}
              />
            }
          />
          <Route
            path="/report-found"
            element={
              <ReportFound
                token={authToken}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            }
          />
          <Route
            path="/report-lost"
            element={
              <ReportLost
                token={authToken}
                onRequireAuth={() => setShowAuthModal(true)}
                selectedClaimItem={selectedClaimItem}
                onClearSelectedClaimItem={() => setSelectedClaimItem(null)}
              />
            }
          />
          <Route
            path="/redeem-qr"
            element={
              <RedeemQr
                token={authToken}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            }
          />
          <Route
            path="/profile"
            element={
              <Profile
                token={authToken}
                user={user}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="border-t-2 border-subtle bg-surface">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-semibold text-muted">
          <span>The Lost &amp; Found Detective &middot; Campus AI Recovery Platform</span>
          <span>WCAG AA Editorial Interface</span>
        </div>
      </footer>

      <Modal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        title="Sign In to Detective"
        subtitle="Sign in with your Google account to report items or claim yours"
        icon={ShieldCheck}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {googleClientId ? (
            <div className="flex flex-col items-center gap-2 py-1">
              <div ref={googleBtnRef} className="min-h-[44px] flex items-center justify-center" />
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl border-2 border-ink bg-limeacid/30 text-xs font-semibold text-primary">
              Google Sign-In is ready once <code>GOOGLE_CLIENT_ID</code> is added to your server &amp; Vercel settings. Use email below for now.
            </div>
          )}

          {googleClientId && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowEmailForm((v) => !v)}
                className="text-xs font-bold text-muted underline hover:text-primary"
              >
                {showEmailForm ? 'Hide email & password form' : 'Or sign in with email & password'}
              </button>
            </div>
          )}

          {(!googleClientId || showEmailForm) && (
            <form onSubmit={handleAuthSubmit} className="space-y-4 pt-1 border-t border-subtle/20">
              {authMode === 'register' && (
                <FloatingLabelInput
                  id="auth-name"
                  label="Full Name"
                  type="text"
                  required
                  minLength={2}
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                />
              )}

              <FloatingLabelInput
                id="auth-email"
                label="Email Address"
                type="email"
                required
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
              />

              <FloatingLabelInput
                id="auth-password"
                label="Password (min 8 characters)"
                type="password"
                required
                minLength={8}
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
              />

              <Button type="submit" loading={authLoading} className="w-full">
                {authMode === 'login' ? 'Sign In' : 'Create Account'}
              </Button>

              <div className="text-center pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setAuthMode((m) => (m === 'login' ? 'register' : 'login'));
                    setAuthError('');
                  }}
                >
                  {authMode === 'login'
                    ? 'Need an account? Register here'
                    : 'Already have an account? Sign in'}
                </Button>
              </div>
            </form>
          )}

          <div aria-live="assertive">
            {authError && (
              <p
                role="alert"
                className="text-xs font-semibold text-danger bg-danger-bg border border-danger-border rounded-xl p-3"
              >
                {authError}
              </p>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}