import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  GitCompare,
  Lock,
  MapPin,
  Play,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import ItemCard from '../components/ItemCard';
import { Badge, Button, GlassCard, ProgressRing } from '../components/ui';
import { apiRequest } from '../utils/api';

const PIPELINE_TILES = [
  {
    id: 'vision',
    step: 'Step 1',
    title: 'Add Photo',
    subtitle: 'We read colors and hide private clues for safety',
    bgClass: 'bg-limeacid text-ink',
    icon: Eye
  },
  {
    id: 'match',
    step: 'Step 2',
    title: 'Find Match',
    subtitle: 'We search nearby spots and times for your item',
    bgClass: 'bg-lilac text-ink',
    icon: GitCompare
  },
  {
    id: 'verify',
    step: 'Steps 3–4',
    title: 'Quick Check',
    subtitle: 'Answer 2 easy questions (50% needed) for pickup pass',
    bgClass: 'bg-surface text-primary',
    icon: ShieldCheck
  }
];

export default function Dashboard({ token, onRequireAuth, onSelectItemForClaim }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedFound, setSelectedFound] = useState(null);
  const [activeTileId, setActiveTileId] = useState('vision');
  const [liveStatus, setLiveStatus] = useState('');

  const fetchItems = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '24' });
      if (typeFilter) params.set('type', typeFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const data = await apiRequest(`/api/items?${params.toString()}`);
      const loaded = data.items || [];
      setItems(loaded);
      setTotalCount(data.pagination?.total ?? loaded.length);
      const firstFound =
        loaded.find((i) => i.type === 'FOUND' && i.status === 'OPEN') ||
        loaded.find((i) => i.type === 'FOUND');
      setSelectedFound((prev) => prev || firstFound || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [typeFilter]);

  const stats = useMemo(() => {
    const found = items.filter((i) => i.type === 'FOUND').length;
    const lost = items.filter((i) => i.type === 'LOST').length;
    const resolved = items.filter((i) => i.status === 'RESOLVED').length;
    return { found, lost, resolved };
  }, [items]);

  const activeTile = useMemo(
    () => PIPELINE_TILES.find((t) => t.id === activeTileId) || PIPELINE_TILES[0],
    [activeTileId]
  );

  const handleStartClaim = (item) => {
    if (!item) return;
    if (!token) {
      onRequireAuth();
      return;
    }
    onSelectItemForClaim(item);
  };

  return (
    <div className="space-y-12 pb-6">
      {/* BAND 1: Editorial Split Hero + Floating Campus Zone Capsule */}
      <section aria-label="Introduction" className="pt-2 space-y-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-5">
            <h1 className="font-display text-4xl sm:text-5xl font-medium tracking-tight text-primary leading-[1.08]">
              Easy <span className="font-extrabold">Lost &amp; Found</span>
              <br />
              <span className="inline-flex items-center gap-3">
                <span>On Campus</span>
                <svg
                  width="64"
                  height="22"
                  viewBox="0 0 64 22"
                  fill="none"
                  aria-hidden="true"
                  className="text-primary hidden sm:inline-block"
                >
                  <path
                    d="M2 15C14 5 22 20 34 11C44 4 50 13 60 9M60 9L54 4M60 9L55 15"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="text-sm sm:text-base text-muted max-w-lg leading-relaxed">
              Lost something or found something? Upload a photo or tell us in simple words what happened. Answer 2 easy questions to prove it is yours and get a pickup code.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => navigate('/report-lost')}>
                <span>I Lost Something</span>
                <ArrowRight size={17} aria-hidden="true" />
              </Button>
              <Button variant="lime" size="lg" onClick={() => navigate('/report-found')}>
                <span>I Found Something</span>
              </Button>
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-full bg-lilac border-2 border-ink shadow-neo-sm inline-flex items-center justify-center text-ink"
              >
                <Sparkles size={14} />
              </span>
            </div>
          </div>

          {/* Right Neo-Brutalist Geometric Illustration */}
          <div className="lg:col-span-6 relative flex justify-center lg:justify-end">
            <div className="relative w-full max-w-md pt-4 pb-6 px-4">
              {/* Acid Lime Backdrop Block */}
              <div
                aria-hidden="true"
                className="mx-auto w-72 sm:w-80 h-60 rounded-3xl bg-limeacid border-2 border-ink shadow-neo-lg relative"
              >
                <div className="absolute -top-4 -left-4 w-28 h-24 rounded-2xl border-2 border-dashed border-ink" />
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="absolute top-6 left-10 text-ink"
                >
                  <path d="M5 3l14 9-6 2-3 6-5-17z" />
                </svg>
              </div>

              {/* Floating Deep-Ink Vision Window (Top Right) */}
              <div
                aria-hidden="true"
                className="absolute top-2 right-2 sm:right-4 w-52 sm:w-56 rounded-2xl bg-surface text-primary border-2 border-ink shadow-neo p-2.5 space-y-2"
              >
                <div className="h-24 rounded-xl bg-ink border border-ink flex flex-col items-center justify-center gap-2 p-2">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-4 rounded-full bg-white inline-flex items-center justify-center">
                      <span className="w-3 h-3 rounded-full bg-ink" />
                    </span>
                    <span className="w-9 h-4 rounded-full bg-white inline-flex items-center justify-center">
                      <span className="w-3 h-3 rounded-full bg-ink" />
                    </span>
                  </div>
                  <span className="w-6 h-2.5 rounded-full bg-white inline-flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-ink" />
                  </span>
                </div>
                <div className="flex items-center gap-2 px-1">
                  <Play size={11} className="text-ink fill-current shrink-0" />
                  <div className="h-1 flex-1 rounded-full bg-ink" />
                  <span className="text-[9px] font-mono font-bold text-ink">VISION</span>
                </div>
              </div>

              {/* Floating Lilac Sparkle */}
              <div
                aria-hidden="true"
                className="absolute -top-2 right-0 w-10 h-10 rounded-full bg-lilac border-2 border-ink shadow-neo-sm flex items-center justify-center text-ink"
              >
                <Sparkles size={18} />
              </div>

              {/* Floating White Attribute Card (Bottom Left) */}
              <div className="absolute bottom-2 left-2 sm:left-6 w-52 rounded-2xl bg-surface border-2 border-ink shadow-neo p-3 flex items-center justify-between gap-2">
                <div>
                  <span className="font-display text-lg font-extrabold text-primary block leading-none">
                    Aa
                  </span>
                  <span className="text-[11px] font-bold text-muted">
                    {totalCount} live campus reports
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-lilac border border-ink text-ink text-xs font-bold">
                  50% Gate
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Campus Zones & Live Metrics Pill Strip */}
        <div className="rounded-3xl sm:rounded-full border-2 border-subtle bg-surface shadow-neo px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <span className="text-xs font-extrabold uppercase tracking-wider text-muted">
            Live Campus Pulse
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-bold text-primary">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated border border-subtle">
              <MapPin size={13} className="text-accent" aria-hidden="true" />
              Main Library
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated border border-subtle">
              Science Hall
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-elevated border border-subtle">
              Student Union
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <Badge variant="lime">{stats.found} Found</Badge>
            <Badge variant="accent">{stats.lost} Lost</Badge>
            <Badge variant="success">{stats.resolved} Resolved</Badge>
          </div>
        </div>
      </section>

      {/* BAND 2: Full-Bleed Deep Midnight Navy Showcase Section + Interactive Browser Frame */}
      <section
        aria-label="Recovery Workflow Showcase"
        className="w-screen relative left-1/2 -translate-x-1/2 bg-ink text-white border-y-2 border-ink px-4 sm:px-10 py-12 sm:py-16 space-y-8 overflow-hidden"
      >
        <div className="text-center space-y-3 max-w-2xl mx-auto">
          <h2 className="font-display text-3xl sm:text-4xl font-medium tracking-tight">
            Get Your Stuff Back
            <span className="block font-extrabold">In 4 Easy Steps</span>
          </h2>
          <div className="inline-block px-5 py-1.5 rounded-lg bg-limeacid text-ink border-2 border-ink text-xs sm:text-sm font-extrabold shadow-neo-sm">
            Photo &rarr; Match Place &amp; Time &rarr; 2 Easy Questions &rarr; QR / Code Pickup
          </div>
        </div>

        <div aria-live="polite" className="sr-only">
          {liveStatus}
        </div>

        {/* Floating Decorative Accent Cards matching mockup */}
        <div className="relative max-w-5xl mx-auto">
          <div
            aria-hidden="true"
            className="hidden xl:flex flex-col items-center justify-center w-24 h-24 rounded-2xl bg-lilac text-ink border-2 border-ink shadow-neo -rotate-12 absolute -left-12 top-16 z-10 p-2 text-center"
          >
            <Eye size={20} />
            <span className="text-[11px] font-extrabold mt-1">Vision OCR</span>
          </div>

          <div
            aria-hidden="true"
            className="hidden xl:flex flex-col items-center justify-center w-24 h-24 rounded-2xl bg-limeacid text-ink border-2 border-ink shadow-neo rotate-6 absolute -right-12 top-24 z-10 p-2 text-center"
          >
            <Play size={20} />
            <span className="text-[11px] font-extrabold mt-1">5/5 Ready</span>
          </div>

          {/* Browser Window Showcase Card */}
          <div className="rounded-3xl bg-surface text-primary border-2 border-ink shadow-[6px_6px_0px_0px_#0B0E18] p-4 sm:p-6 space-y-5">
            {/* Top Browser Window Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b-2 border-subtle/20">
              <div className="flex items-center gap-2">
                <Badge variant="lime" icon={Lock}>
                  5 / 5 Nodes Online
                </Badge>
                <span className="text-xs font-bold text-muted hidden sm:inline">
                  {activeTile.step}: {activeTile.subtitle}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchItems();
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1 sm:w-56">
                  <label htmlFor="showcase-search" className="sr-only">
                    Search campus items
                  </label>
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  />
                  <input
                    id="showcase-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search items..."
                    className="w-full min-h-[40px] pl-8 pr-3 rounded-full border-2 border-subtle bg-elevated text-xs font-semibold text-primary placeholder:text-muted"
                  />
                </div>
                <Button type="submit" variant="secondary" size="sm" loading={loading}>
                  <RefreshCw size={14} aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Sync</span>
                </Button>
              </form>
            </div>

            {/* Inside Browser Window: Left 3-Tile Stack + Main Lilac Showcase */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left Vertical 3-Tile Stack */}
              <div className="lg:col-span-3 grid grid-cols-3 lg:grid-cols-1 gap-3">
                {PIPELINE_TILES.map((tile) => {
                  const Icon = tile.icon;
                  const isSelected = activeTileId === tile.id;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setActiveTileId(tile.id);
                        setLiveStatus(`${tile.step} ${tile.title}: ${tile.subtitle}`);
                      }}
                      className={`rounded-2xl border-2 border-ink p-3.5 text-left transition-all duration-theme min-h-[76px] flex flex-col justify-between ${
                        tile.bgClass
                      } ${isSelected ? 'shadow-neo -translate-y-0.5' : 'opacity-90 hover:opacity-100'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Icon size={20} aria-hidden="true" />
                        <span className="text-[10px] font-extrabold uppercase tracking-wider">
                          {tile.step}
                        </span>
                      </div>
                      <span className="font-display text-sm font-extrabold mt-2 block">
                        {tile.title}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Main Lilac Showcase + Filmstrip + Scrubber */}
              <div className="lg:col-span-9 space-y-4">
                <div className="rounded-2xl bg-lilac text-ink border-2 border-ink p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-limeacid border border-ink text-[11px] font-extrabold">
                        {selectedFound ? 'ACTIVE FOUND ITEM' : 'READY FOR REPORTS'}
                      </span>
                      {selectedFound && (
                        <span className="text-xs font-bold">
                          {selectedFound.location?.zoneName || 'Campus'} &middot; {selectedFound.category}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                      {selectedFound
                        ? selectedFound.title
                        : 'Upload a found item photo to start matching'}
                    </h3>

                    <p className="text-xs sm:text-sm font-medium max-w-lg">
                      {selectedFound
                        ? selectedFound.publicDescription
                        : 'Upload a photo of a found item so we can match it with people who lost theirs nearby.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {selectedFound ? (
                        <Button variant="dark" size="sm" onClick={() => handleStartClaim(selectedFound)}>
                          <span>Claim This Item</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Button>
                      ) : (
                        <Button variant="dark" size="sm" onClick={() => navigate('/report-found')}>
                          <span>I Found Something</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={() => navigate('/report-lost')}>
                        <span>Find My Lost Item</span>
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-center sm:self-auto">
                    {selectedFound?.imageUrl && (
                      <img
                        src={selectedFound.imageUrl}
                        alt={selectedFound.title}
                        className="w-24 h-24 rounded-2xl object-cover border-2 border-ink bg-white shadow-neo-sm"
                      />
                    )}
                    <div className="p-2.5 rounded-2xl bg-white border-2 border-ink shadow-neo-sm">
                      <ProgressRing value={selectedFound ? 50 : 0} size={64} label="Verify Gate" />
                    </div>
                  </div>
                </div>

                {/* Filmstrip Gallery */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-muted">
                    <span>Recent Campus Items Filmstrip (Click a Found item to preview)</span>
                    <span>{items.length} loaded</span>
                  </div>

                  {items.length === 0 ? (
                    <p className="text-xs text-muted py-5 text-center border-2 border-dashed border-subtle/40 rounded-2xl">
                      {loading ? 'Loading campus items...' : 'No reports found yet.'}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {items.slice(0, 4).map((item) => {
                        const isSelected = selectedFound?._id === item._id;
                        return (
                          <button
                            key={item._id}
                            type="button"
                            onClick={() =>
                              item.type === 'FOUND'
                                ? setSelectedFound(item)
                                : navigate('/report-lost')
                            }
                            className={`text-left rounded-2xl border-2 p-2.5 transition-all duration-theme bg-elevated ${
                              isSelected
                                ? 'border-ink ring-2 ring-lilac shadow-neo-sm'
                                : 'border-subtle/50 hover:border-ink'
                            }`}
                          >
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.title}
                                className="w-full h-20 object-cover rounded-xl border border-subtle mb-2"
                              />
                            ) : (
                              <div className="w-full h-20 rounded-xl bg-surface border border-subtle mb-2 flex items-center justify-center text-[11px] font-bold text-muted">
                                {item.type}
                              </div>
                            )}
                            <p className="text-xs font-extrabold text-primary truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] font-semibold text-muted truncate">
                              {item.location?.zoneName || 'Campus'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Bottom Timeline Progress Bar matching mockup */}
                <div aria-hidden="true" className="flex items-center gap-3 pt-1">
                  <Play size={14} className="text-primary fill-current shrink-0" />
                  <div className="flex-1 h-2.5 rounded-full bg-ink relative overflow-hidden">
                    <div className="h-full w-2/3 bg-limeacid rounded-full" />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-muted">50% GATE</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 3: Editorial Feed Header + Live Item Cards */}
      <section aria-label="Live Campus Item Feed" className="space-y-6">
        <div className="text-center space-y-3 max-w-xl mx-auto">
          <h2 className="font-display text-3xl sm:text-4xl font-medium text-primary leading-tight">
            Simply Bringing Your
            <span className="block font-extrabold">Items Back Safely</span>
          </h2>
          <span className="inline-block px-4 py-1 rounded-lg bg-lilac text-ink border-2 border-ink text-xs font-extrabold shadow-neo-sm">
            Verified With Zero Guesswork
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={typeFilter === '' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setTypeFilter('')}
            >
              All ({totalCount})
            </Button>
            <Button
              variant={typeFilter === 'FOUND' ? 'lime' : 'secondary'}
              size="sm"
              onClick={() => setTypeFilter('FOUND')}
            >
              Found Items
            </Button>
            <Button
              variant={typeFilter === 'LOST' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setTypeFilter('LOST')}
            >
              Lost Reports
            </Button>
          </div>

          <Button variant="dark" size="sm" onClick={() => navigate('/redeem-qr')}>
            <QrCode size={15} aria-hidden="true" />
            <span>Redeem Handoff QR</span>
          </Button>
        </div>

        <div aria-live="assertive">
          {error && (
            <div
              role="alert"
              className="p-4 rounded-2xl border-2 border-danger-border bg-danger-bg text-danger text-sm font-bold"
            >
              {error}
            </div>
          )}
        </div>

        {!loading && !error && items.length === 0 ? (
          <GlassCard className="p-10 text-center space-y-3">
            <p className="text-sm font-bold text-primary">No campus items reported yet.</p>
            <p className="text-xs text-muted">
              Start by reporting a found photo or submitting a lost report.
            </p>
          </GlassCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <ItemCard
                key={item._id}
                item={item}
                onAction={item.type === 'FOUND' ? handleStartClaim : undefined}
                actionLabel={item.type === 'FOUND' ? 'Match & Claim Item' : undefined}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
