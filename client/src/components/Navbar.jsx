import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, X, LogIn, LogOut, User as UserIcon } from 'lucide-react';
import { Button } from './ui';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/report-found', label: 'I Found Something' },
  { to: '/report-lost', label: 'I Lost Something' },
  { to: '/redeem-qr', label: 'Pickup QR / Code' }
];

export function Navbar({ user, onOpenAuth, onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-page/95 backdrop-blur-md border-b border-subtle/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
        {/* Left: Bold Editorial Wordmark */}
        <NavLink
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 shrink-0 rounded-full px-1 py-1"
        >
          <span
            className="w-9 h-9 rounded-full bg-limeacid border-2 border-ink shadow-neo-sm inline-flex items-center justify-center font-display font-extrabold text-ink text-sm"
            aria-hidden="true"
          >
            D.
          </span>
          <span className="leading-tight">
            <span className="block font-display text-lg sm:text-xl font-extrabold tracking-tight text-primary">
              Detective<span className="text-accent">.</span>
            </span>
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
              <span
                className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"
                aria-hidden="true"
              />
              <span className="sr-only">Agent Engine Active: </span>
              <span>System Ready</span>
            </span>
          </span>
        </NavLink>

        {/* Center: Enclosed Pill Capsule Navigation */}
        <nav
          aria-label="Main"
          className="hidden lg:flex items-center gap-1 rounded-full border-2 border-subtle bg-surface px-1.5 py-1 shadow-neo-sm"
        >
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `px-4 py-2 rounded-full text-xs font-bold transition-colors duration-theme min-h-[38px] inline-flex items-center ${
                  isActive
                    ? 'bg-lilac text-ink border border-ink'
                    : 'text-primary hover:bg-elevated'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        {/* Right: User / Auth Pill */}
        <div className="flex items-center gap-2.5">
          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-full border-2 text-xs font-bold shadow-neo-sm transition-colors ${
                    isActive
                      ? 'bg-lilac text-ink border-ink'
                      : 'bg-surface text-primary border-subtle hover:bg-elevated'
                  }`
                }
              >
                <UserIcon size={14} className="text-accent" aria-hidden="true" />
                <span className="max-w-[96px] truncate">{user.name}</span>
              </NavLink>
              <Button variant="secondary" size="sm" onClick={onLogout} aria-label="Sign out">
                <LogOut size={15} aria-hidden="true" />
                <span className="hidden md:inline">Sign Out</span>
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" onClick={onOpenAuth} className="hidden sm:inline-flex">
              <LogIn size={15} aria-hidden="true" />
              <span>Sign In</span>
            </Button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-primary-nav"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-full border-2 border-subtle bg-surface text-primary shadow-neo-sm"
          >
            {mobileOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div
          id="mobile-primary-nav"
          className="lg:hidden border-t-2 border-subtle bg-surface px-4 py-4 space-y-3"
        >
          <nav aria-label="Mobile Main" className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `min-h-[44px] px-3 py-2 rounded-full text-sm font-bold inline-flex items-center justify-center border-2 ${
                    isActive
                      ? 'bg-lilac text-ink border-ink shadow-neo-sm'
                      : 'bg-elevated text-primary border-subtle'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="pt-2 border-t border-subtle/30 flex items-center justify-between gap-2">
            {user ? (
              <>
                <NavLink
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="text-xs font-bold text-primary underline truncate"
                >
                  Profile: {user.name}
                </NavLink>
                <Button variant="secondary" size="sm" onClick={onLogout}>
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign Out</span>
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                className="w-full"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenAuth();
                }}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Sign In / Register</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
