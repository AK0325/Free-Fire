import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Flame,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  auth,
  formatAuthError,
  formatUserError,
  resolveRedirectSignIn,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  adminSeedSampleTournaments,
  checkUserIsAdmin,
  fetchUserProfile,
  subscribeMyRegistrations,
  subscribeTournaments,
} from './services/tournamentService';
import {
  COMMUNITY_CONTACT,
  formatInr,
  formatScheduleDate,
  HERO_IMAGE,
  MAP_IMAGES,
  SHOWCASE_BANNERS,
  type Registration,
  type Tournament,
  type TournamentMode,
  type UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MediaImage } from './components/MediaImage';
import { Navbar, type ActiveTab } from './components/Navbar';
import { TournamentDetailModal } from './components/TournamentDetailModal';
import { RegistrationModal } from './components/RegistrationModal';
import { MyEntriesView } from './components/MyEntriesView';
import { OrganizerConsole } from './components/OrganizerConsole';
import { RulesView } from './components/RulesView';
import { BracketScheduleView } from './components/BracketScheduleView';
import { OrganizerLoginModal } from './components/OrganizerLoginModal';
import {
  CountUpNumber,
  EmberCanvas,
  LiveBeacon,
  LiveCountdownBadge,
  TacticalTiltCard,
} from './components/InfernoEffects';

type ModeFilter = 'All' | TournamentMode;

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('tournaments');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loadingTournaments, setLoadingTournaments] = useState(true);
  const [tournamentsError, setTournamentsError] = useState<string | null>(null);

  const [myRegistrations, setMyRegistrations] = useState<Registration[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [modeFilter, setModeFilter] = useState<ModeFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [scheduleTournamentId, setScheduleTournamentId] = useState<string | null>(null);
  const [registerModalTournament, setRegisterModalTournament] = useState<Tournament | null>(null);
  const [editingRegistration, setEditingRegistration] = useState<Registration | null>(null);
  const [organizerLoginOpen, setOrganizerLoginOpen] = useState(false);
  const [seedingFromEmpty, setSeedingFromEmpty] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallaxY = useTransform(heroScrollProgress, [0, 1], ['0%', '10%']);
  const heroParallaxScale = useTransform(heroScrollProgress, [0, 1], [1.04, 1.12]);

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone).catch(() => {});
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 1600);
  };

  // Auth Readiness Gate & Mobile Redirect Resolution
  useEffect(() => {
    void resolveRedirectSignIn();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        try {
          const [adminFlag, profile] = await Promise.all([
            checkUserIsAdmin(nextUser),
            fetchUserProfile(nextUser.uid),
          ]);
          setIsAdmin(adminFlag);
          setUserProfile(profile);
        } catch {
          setIsAdmin(false);
          setUserProfile(null);
        }
      } else {
        setIsAdmin(false);
        setUserProfile(null);
        setMyRegistrations([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Public tournament catalog subscription
  useEffect(() => {
    const unsub = subscribeTournaments(
      (list) => {
        setTournaments(list);
        setLoadingTournaments(false);
        setTournamentsError(null);
      },
      (err) => {
        setLoadingTournaments(false);
        setTournamentsError(formatUserError(err, 'Unable to load tournaments.'));
      }
    );
    return unsub;
  }, []);

  // Signed-in user's private registrations subscription
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsub = subscribeMyRegistrations(
      uid,
      (regs) => setMyRegistrations(regs),
      () => {}
    );
    return unsub;
  }, [authReady, uid]);

  // Keep selectedTournament synced with real-time slot updates
  const liveSelectedTournament = useMemo(() => {
    if (!selectedTournament) return null;
    return tournaments.find((t) => t.id === selectedTournament.id) ?? selectedTournament;
  }, [selectedTournament, tournaments]);

  const tournamentsById = useMemo(() => {
    const map: Record<string, Tournament> = {};
    for (const t of tournaments) {
      map[t.id] = t;
    }
    return map;
  }, [tournaments]);

  const myRegByTournamentId = useMemo(() => {
    const map: Record<string, Registration> = {};
    for (const reg of myRegistrations) {
      map[reg.tournamentId] = reg;
    }
    return map;
  }, [myRegistrations]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const notice = formatAuthError(err);
      if (notice) setAuthNotice(notice);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      if (activeTab === 'organizer') setActiveTab('tournaments');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOrganizerSignIn = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        const adminFlag = await checkUserIsAdmin(signedIn);
        setIsAdmin(adminFlag);
        if (adminFlag) {
          setOrganizerLoginOpen(false);
          setActiveTab('organizer');
        }
      }
    } catch (err) {
      const notice = formatAuthError(err);
      if (notice) setAuthNotice(notice);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOrganizerSwitchAccount = async () => {
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      await signOutUser();
      const signedIn = await signInWithGoogle();
      if (signedIn) {
        const adminFlag = await checkUserIsAdmin(signedIn);
        setIsAdmin(adminFlag);
        if (adminFlag) {
          setOrganizerLoginOpen(false);
          setActiveTab('organizer');
        }
      }
    } catch (err) {
      const notice = formatAuthError(err);
      if (notice) setAuthNotice(notice);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenRegistration = async (tournament: Tournament) => {
    setSelectedTournament(null);
    if (!user) {
      setAuthBusy(true);
      try {
        const signedIn = await signInWithGoogle();
        if (signedIn) {
          setEditingRegistration(null);
          setRegisterModalTournament(tournament);
        }
      } catch (err) {
        const notice = formatAuthError(err);
        setAuthNotice(notice ?? 'Sign in with Google to reserve your tournament slot.');
      } finally {
        setAuthBusy(false);
      }
      return;
    }
    setEditingRegistration(null);
    setRegisterModalTournament(tournament);
  };

  const handleSeedFromEmpty = async () => {
    if (!user || !isAdmin) return;
    setSeedingFromEmpty(true);
    try {
      await adminSeedSampleTournaments(user.uid);
    } finally {
      setSeedingFromEmpty(false);
    }
  };

  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      if (modeFilter !== 'All' && t.mode !== modeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${t.title} ${t.mapName} ${t.mode} ${t.gameVersion} ${t.organizerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tournaments, modeFilter, searchQuery]);

  const openTournamentsCount = tournaments.filter((t) => t.status === 'open').length;
  const totalPrizePool = tournaments
    .filter((t) => t.status === 'open' || t.status === 'full' || t.status === 'live')
    .reduce((sum, t) => sum + t.prizePool, 0);
  const totalAvailableSlots = tournaments
    .filter((t) => t.status === 'open')
    .reduce((sum, t) => sum + Math.max(0, t.maxSlots - t.registeredSlots), 0);

  const firstOpenTournament = tournaments.find(
    (t) => t.status === 'open' && t.registeredSlots < t.maxSlots && !myRegByTournamentId[t.id]
  );

  const nextUpcomingTournament = useMemo(() => {
    const now = Date.now();
    return (
      tournaments.find(
        (t) =>
          (t.status === 'open' || t.status === 'full' || t.status === 'live') &&
          new Date(t.scheduledAt).getTime() > now
      ) ?? tournaments[0]
    );
  }, [tournaments]);

  const tickerItems = useMemo(() => {
    const dynamic = tournaments
      .filter((t) => t.status === 'open' || t.status === 'live')
      .map(
        (t) =>
          `${t.title} · ${t.mode} · Prize ${formatInr(t.prizePool)} · ${Math.max(0, t.maxSlots - t.registeredSlots)} slots left`
      );
    const defaults = [
      'INFERNO ARENA SEASON LIVE · FREE FIRE & FREE FIRE MAX',
      '10-MIN PRE-MATCH CUSTOM ROOM ID & PASSWORD WHATSAPP DROP',
      'MOBILE & TABLET ONLY · ZERO EMULATORS · FAIR-PLAY VERIFIED',
      'INSTANT UPI PAYOUTS WITHIN 2 HOURS OF OFFICIAL MATCH RESULTS',
    ];
    return dynamic.length > 0 ? [...dynamic, ...defaults] : defaults;
  }, [tournaments]);

  const jumpToModeFilter = (mode: ModeFilter) => {
    setModeFilter(mode);
    setSearchQuery('');
    document.getElementById('tournament-board')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F4F4F5] flex flex-col">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        isAdmin={isAdmin}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        authBusy={authBusy}
      />

      {authNotice && (
        <div
          role="alert"
          className="bg-[#171A21] border-b border-[#262B35] px-5 py-2.5 text-xs text-orange-300 flex items-center justify-center gap-3"
        >
          <span>{authNotice}</span>
          <button
            type="button"
            onClick={() => setAuthNotice(null)}
            aria-label="Dismiss notice"
            className="text-zinc-400 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          {activeTab === 'tournaments' && (
            <motion.div
              key="tab-tournaments"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              {/* Cinematic Parallax Hero with Rising Embers & Live Countdown HUD */}
              <section
                ref={heroRef}
                className="relative border-b border-[#20232C] overflow-hidden"
              >
                <motion.div
                  initial={{ scale: 1.09, opacity: 0.8 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 1.25, ease: [0.16, 1, 0.3, 1] }}
                  style={{ y: heroParallaxY, scale: heroParallaxScale }}
                  className="absolute inset-x-0 -top-20 -bottom-20 will-change-transform"
                >
                  <MediaImage
                    src={HERO_IMAGE}
                    alt="Four-player Free Fire tactical squad ready for battle in Inferno Arena"
                    fallbackLabel="Inferno Arena Squad"
                    className="w-full h-full object-cover object-[72%_20%] sm:object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0B0C0E] via-[#0B0C0E]/82 to-[#0B0C0E]/20" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C0E] via-transparent to-black/45" />
                </motion.div>

                {/* Atmospheric Ember Particle Canvas + Tactical HUD Overlays */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-tactical-grid opacity-55"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-24 top-1/4 w-[460px] h-[460px] rounded-full bg-orange-600/20 blur-[110px] animate-fire-breath"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 bottom-0 w-[380px] h-[300px] rounded-full bg-amber-500/15 blur-[100px] animate-fire-breath"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-orange-500/12 via-orange-400/4 to-transparent animate-scanline"
                />
                <EmberCanvas count={48} className="z-[1]" />

                <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 lg:py-32">
                  <div className="max-w-2xl space-y-6">
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-wrap items-center gap-3"
                    >
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/15 border border-orange-500/35 text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                        <Flame className="w-3.5 h-3.5 text-orange-400" />
                        Free Fire & Free Fire MAX
                      </span>
                      <LiveCountdownBadge
                        scheduledAt={nextUpcomingTournament?.scheduledAt}
                        label={nextUpcomingTournament?.title}
                      />
                    </motion.div>

                    <motion.h1
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.48, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                      className="font-display text-5xl sm:text-6xl lg:text-[74px] font-bold tracking-tight text-white leading-[0.98] drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)]"
                    >
                      INFERNO ARENA{' '}
                      <span className="text-inferno-gradient block sm:inline">TOURNAMENTS</span>
                    </motion.h1>

                    <motion.p
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.46, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl"
                    >
                      Skip manual Google Forms and spreadsheets. Lock verified Free Fire UIDs,
                      track live slot drops, confirm UPI entries, and unlock Custom Room IDs 10
                      minutes before launch.
                    </motion.p>

                    <motion.div
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.46, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="flex flex-wrap items-center gap-4 pt-2"
                    >
                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.01 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          if (firstOpenTournament) {
                            void handleOpenRegistration(firstOpenTournament);
                          } else {
                            document
                              .getElementById('tournament-board')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className="btn-inferno inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-gradient-to-r from-orange-500 via-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-sm font-semibold text-white transition-all whitespace-nowrap shadow-[0_0_32px_rgba(249,115,22,0.4)]"
                      >
                        <Zap className="w-4 h-4 fill-white/30" />
                        Register for Next Match
                        <ArrowRight className="w-4 h-4" />
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => setActiveTab('brackets')}
                        className="px-5 py-3.5 rounded-lg bg-[#14171D]/85 hover:bg-[#1E222B] border border-[#2D323E] hover:border-orange-500/45 backdrop-blur-md text-sm font-medium text-zinc-100 transition-colors whitespace-nowrap"
                      >
                        View Brackets & Schedule
                      </motion.button>
                    </motion.div>
                  </div>
                </div>
              </section>

              {/* Live Esports Broadcast Ticker */}
              <div className="border-b border-[#20232C] bg-[#0D0F14] overflow-hidden py-2.5 select-none">
                <div className="animate-marquee flex items-center gap-10 text-xs font-mono uppercase tracking-wider text-zinc-400">
                  {[...tickerItems, ...tickerItems].map((item, idx) => (
                    <span key={`${item}-${idx}`} className="inline-flex items-center gap-3 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.9)]" />
                      <span className={idx % 2 === 0 ? 'text-zinc-200' : 'text-orange-300/90'}>
                        {item}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Animated 4-Column Live Telemetry Strip */}
              <section className="border-b border-[#20232C] bg-[#0F1115] relative overflow-hidden">
                <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#20232C]">
                  {[
                    {
                      label: 'Open Tournaments',
                      node: <CountUpNumber value={openTournamentsCount} />,
                      valueClass: 'text-white',
                      cellClass: 'py-5 pr-4 lg:px-6 lg:first:pl-0',
                    },
                    {
                      label: 'Active Prize Pool',
                      node: <CountUpNumber value={totalPrizePool} prefix="₹" formatIndian />,
                      valueClass: 'text-orange-400 drop-shadow-[0_0_16px_rgba(249,115,22,0.3)]',
                      cellClass: 'py-5 pl-4 lg:px-6',
                    },
                    {
                      label: 'Slots Remaining',
                      node: <CountUpNumber value={totalAvailableSlots} />,
                      valueClass: 'text-white',
                      cellClass: 'py-5 pr-4 lg:px-6',
                    },
                    {
                      label: 'Room Delivery',
                      node: (
                        <span className="inline-flex items-center gap-2">
                          <LiveBeacon color="emerald" />
                          10m Pre-Match
                        </span>
                      ),
                      valueClass: 'text-zinc-100',
                      cellClass: 'py-5 pl-4 lg:px-6 lg:last:pr-0',
                    },
                  ].map((metric, idx) => (
                    <motion.div
                      key={metric.label}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: 0.2 + idx * 0.06,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`group relative transition-colors hover:bg-white/[0.015] ${metric.cellClass}`}
                    >
                      <p className="text-xs text-zinc-400 mb-1 uppercase tracking-wider font-mono text-[11px]">
                        {metric.label}
                      </p>
                      <p
                        className={`font-mono tabular-nums text-2xl sm:text-3xl font-semibold ${metric.valueClass}`}
                      >
                        {metric.node}
                      </p>
                    </motion.div>
                  ))}
                </div>
              </section>

            {/* Tournament Board Section */}
            <section id="tournament-board" className="max-w-7xl mx-auto px-5 sm:px-8 py-14 space-y-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                    Upcoming Free Fire Tournaments
                  </h2>
                  <p className="text-sm text-zinc-400 mt-1">
                    Select any tournament to inspect full match rules, view the registered roster,
                    or claim a slot.
                  </p>
                </div>

                {/* Search + Segmented Mode Filter */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search map or tournament..."
                      className="w-full sm:w-56 pl-9 pr-3 py-2 rounded-lg bg-[#121418] border border-[#242832] focus:border-orange-500 focus:outline-none text-xs text-white placeholder:text-zinc-500"
                    />
                  </div>

                  <div
                    className="flex items-center gap-1 p-1 bg-[#14171D] border border-[#242832] rounded-lg overflow-x-auto"
                    role="tablist"
                    aria-label="Filter tournaments by format"
                  >
                    {(['All', 'Squad', 'Clash Squad 4v4', 'Duo', 'Solo'] as ModeFilter[]).map(
                      (modeOpt) => {
                        const selected = modeFilter === modeOpt;
                        return (
                          <button
                            key={modeOpt}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setModeFilter(modeOpt)}
                            className={`relative px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              selected ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {selected && (
                              <motion.span
                                layoutId="mode-filter-active"
                                transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                                className="absolute inset-0 rounded-md bg-gradient-to-r from-orange-500/25 to-amber-500/20 border border-orange-500/45"
                              />
                            )}
                            <span className="relative z-10">
                              {modeOpt === 'Clash Squad 4v4' ? 'Clash Squad' : modeOpt}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>

              {tournamentsError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
                >
                  Unable to load tournaments: {tournamentsError}
                </div>
              )}

              {loadingTournaments ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-96 rounded-xl bg-[#121418] border border-[#22252E] animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredTournaments.length === 0 ? (
                <div className="bg-[#121418] border border-[#242832] rounded-xl p-12 text-center max-w-2xl mx-auto">
                  <h3 className="font-display text-2xl font-bold text-white mb-2">
                    {tournaments.length === 0
                      ? 'No Tournaments Scheduled Yet'
                      : 'No Matches Match Your Filter'}
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                    {tournaments.length === 0
                      ? isAdmin
                        ? 'Load 4 ready-to-play Free Fire tournament schedules into Firestore or create your own custom lobby from the Organizer Console.'
                        : 'Upcoming Free Fire Squad, Duo, Solo, and Clash Squad tournaments will appear here as soon as the organizer publishes them.'
                      : 'Try switching back to All formats or clearing your search term.'}
                  </p>
                  {tournaments.length === 0 && isAdmin ? (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleSeedFromEmpty}
                        disabled={seedingFromEmpty}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors disabled:opacity-60"
                      >
                        <Sparkles className="w-4 h-4" />
                        {seedingFromEmpty ? 'Publishing...' : 'Load 4 Sample Tournaments'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('organizer')}
                        className="px-5 py-2.5 rounded-lg bg-[#1D212B] hover:bg-[#272C39] text-sm font-medium text-zinc-100 transition-colors"
                      >
                        Open Organizer Console
                      </button>
                    </div>
                  ) : tournaments.length === 0 && !user ? (
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleSignIn}
                        className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors"
                      >
                        Sign In as Player
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrganizerLoginOpen(true)}
                        className="px-5 py-2.5 rounded-lg bg-[#1D212B] hover:bg-[#272C39] text-sm font-medium text-zinc-100 transition-colors"
                      >
                        Organizer Login
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setModeFilter('All');
                        setSearchQuery('');
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#1D212B] hover:bg-[#272C39] text-sm font-medium text-white transition-colors"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredTournaments.map((t, cardIndex) => {
                    const myReg = myRegByTournamentId[t.id] ?? null;
                    const fillPercent = Math.min(
                      100,
                      Math.round((t.registeredSlots / Math.max(1, t.maxSlots)) * 100)
                    );
                    const isOpen = t.status === 'open' && t.registeredSlots < t.maxSlots;
                    const statusText = myReg
                      ? myReg.status === 'confirmed'
                        ? `Confirmed · Slot #${myReg.slotNumber}`
                        : myReg.status === 'pending'
                          ? `Pending UTR · Slot #${myReg.slotNumber}`
                          : myReg.status === 'rejected'
                            ? 'Entry Rejected'
                            : 'Withdrawn'
                      : t.status === 'open'
                        ? 'Open'
                        : t.status === 'full'
                          ? 'Full'
                          : t.status === 'live'
                            ? 'Live Now'
                            : t.status === 'completed'
                              ? 'Completed'
                              : 'Cancelled';

                    return (
                      <TacticalTiltCard
                        key={t.id}
                        delay={Math.min(cardIndex * 0.06, 0.24)}
                        className="hud-corners bg-[#121418] border border-[#242832] hover:border-orange-500/55 hover:shadow-[0_14px_40px_rgba(249,115,22,0.14)] rounded-xl flex flex-col"
                      >
                        {/* 16:10 Map Artwork with Live HUD Overlay */}
                        <div
                          onClick={() => setSelectedTournament(t)}
                          className="relative aspect-[16/10] overflow-hidden bg-[#0D0F13] cursor-pointer"
                        >
                          <MediaImage
                            src={MAP_IMAGES[t.mapImageKey]}
                            alt={`${t.title} — ${t.mapName}`}
                            fallbackLabel={t.mapName}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#121418] via-[#121418]/30 to-black/25" />
                          <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/65 backdrop-blur-md border border-white/10 text-[11px] font-mono text-zinc-200">
                            <span>{t.gameVersion}</span>
                          </div>
                          <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between text-xs">
                            <span className="text-zinc-100 font-semibold drop-shadow">
                              {t.mode} · {t.mapName}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-md border border-white/10 ${
                                myReg
                                  ? myReg.status === 'confirmed'
                                    ? 'text-emerald-400'
                                    : myReg.status === 'rejected'
                                      ? 'text-rose-400'
                                      : myReg.status === 'cancelled'
                                        ? 'text-zinc-400'
                                        : 'text-amber-400'
                                  : isOpen
                                    ? 'text-emerald-400'
                                    : t.status === 'live'
                                      ? 'text-orange-400'
                                      : 'text-zinc-400'
                              }`}
                            >
                              {(isOpen || t.status === 'live') && !myReg && (
                                <LiveBeacon color={t.status === 'live' ? 'orange' : 'emerald'} />
                              )}
                              {statusText}
                            </span>
                          </div>
                        </div>

                        {/* Card Body */}
                        <div className="relative z-20 p-5 flex-1 flex flex-col">
                          <p className="text-xs text-zinc-400 mb-1.5 font-mono tabular-nums">
                            {formatScheduleDate(t.scheduledAt)} · {t.perspective}
                          </p>
                          <h3
                            onClick={() => setSelectedTournament(t)}
                            className="font-display text-2xl font-bold text-white group-hover:text-orange-400 transition-colors leading-tight cursor-pointer mb-4"
                          >
                            {t.title}
                          </h3>

                          {/* Metrics Row — unboxed, tabular */}
                          <div className="grid grid-cols-3 gap-2 py-3.5 border-t border-b border-[#1E222B] mb-4">
                            <div>
                              <p className="text-[11px] text-zinc-500">Prize Pool</p>
                              <p className="font-mono tabular-nums text-sm font-semibold text-white mt-0.5">
                                {formatInr(t.prizePool)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-zinc-500">Entry Fee</p>
                              <p className="font-mono tabular-nums text-sm font-semibold text-orange-400 mt-0.5">
                                {formatInr(t.entryFee)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] text-zinc-500">Per Kill</p>
                              <p className="font-mono tabular-nums text-sm font-semibold text-zinc-200 mt-0.5">
                                {t.perKillReward > 0 ? formatInr(t.perKillReward) : '—'}
                              </p>
                            </div>
                          </div>

                          {/* Glowing Slot Progress Bar */}
                          <div className="mb-5">
                            <div className="flex items-center justify-between text-xs mb-1.5">
                              <span className="text-zinc-400">
                                {Math.max(0, t.maxSlots - t.registeredSlots)} slots left
                              </span>
                              <span className="font-mono tabular-nums text-zinc-200">
                                {t.registeredSlots} / {t.maxSlots}
                              </span>
                            </div>
                            <div className="relative h-2 w-full rounded-full bg-[#1B1F29] overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: Math.max(0.03, fillPercent / 100) }}
                                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                                className={`relative h-full w-full origin-left rounded-full overflow-hidden ${
                                  fillPercent >= 100
                                    ? 'bg-zinc-500'
                                    : 'bg-gradient-to-r from-orange-600 via-orange-400 to-amber-300 shadow-[0_0_12px_rgba(249,115,22,0.65)]'
                                }`}
                              >
                                {fillPercent > 0 && fillPercent < 100 && (
                                  <span
                                    aria-hidden="true"
                                    className="animate-bar-sheen absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                                  />
                                )}
                              </motion.div>
                            </div>
                          </div>

                          {/* Card Actions */}
                          <div className="mt-auto flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setSelectedTournament(t)}
                              className="flex-1 py-2.5 px-3 rounded-lg bg-[#1A1D25] hover:bg-[#232833] border border-[#272C38] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                            >
                              Details & Roster
                            </button>
                            {myReg ? (
                              <button
                                type="button"
                                onClick={() => setActiveTab('entries')}
                                className="flex-1 py-2.5 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-300 transition-colors whitespace-nowrap"
                              >
                                View My Slot
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={!isOpen}
                                onClick={() => void handleOpenRegistration(t)}
                                className="btn-inferno flex-1 py-2.5 px-3 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-xs font-semibold text-white shadow-[0_4px_16px_rgba(249,115,22,0.28)] transition-all whitespace-nowrap disabled:bg-none disabled:bg-[#222630] disabled:text-zinc-500 disabled:shadow-none disabled:cursor-not-allowed"
                              >
                                {isOpen ? 'Register Now' : 'Closed'}
                              </button>
                            )}
                          </div>
                        </div>
                      </TacticalTiltCard>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Cinematic Esports Arena, Combat Roles & Arsenal Visual Showcase */}
            <section className="relative border-t border-[#20232C] bg-[#0B0D11] overflow-hidden py-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-tactical-grid opacity-45"
              />
              <div className="relative max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-orange-400 mb-2">
                      <Crosshair className="w-3.5 h-3.5" />
                      Competitive Circuit Experience
                    </p>
                    <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
                      BUILT FOR <span className="text-inferno-gradient">REAL SQUAD GRIND</span>
                    </h2>
                  </div>
                  <p className="text-sm text-zinc-400 max-w-md">
                    Every lobby runs on strict mobile-only custom rooms with verified rosters, live
                    brackets, and automated 10-minute WhatsApp room drops.
                  </p>
                </div>

                {/* Top Grid: Live LAN Stage + 2 Operator Role Cards */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Esports Stage Feature Card (6 cols) */}
                  <TacticalTiltCard className="lg:col-span-6 hud-corners rounded-2xl border border-[#242832] hover:border-orange-500/50 bg-[#121418] flex flex-col justify-between min-h-[380px]">
                    <div className="absolute inset-0">
                      <MediaImage
                        src={SHOWCASE_BANNERS.arenaStage}
                        alt="Packed Inferno Arena esports LAN stage under amber spotlights"
                        fallbackLabel="Inferno Arena Stage"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C0E] via-[#0B0C0E]/68 to-black/25" />
                      <EmberCanvas count={22} />
                    </div>

                    <div className="relative z-20 p-6 sm:p-7 flex flex-col justify-between h-full gap-8">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/65 backdrop-blur-md border border-orange-500/35 text-[11px] font-mono uppercase tracking-wider text-orange-300">
                          <LiveBeacon color="orange" />
                          Tournament Protocol
                        </span>
                        <Trophy className="w-5 h-5 text-amber-400" />
                      </div>

                      <div className="space-y-5">
                        <div>
                          <h3 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
                            From Squad Entry to Booyah in 3 Steps
                          </h3>
                          <p className="text-xs sm:text-sm text-zinc-300 mt-1.5 leading-relaxed">
                            No messy chats or missed lobbies—everything syncs live from
                            registration to payout.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {[
                            {
                              step: '01',
                              title: 'Reserve Slot',
                              desc: 'Pick Squad, Duo, Solo, or 4v4 & submit UIDs.',
                            },
                            {
                              step: '02',
                              title: 'Verify Entry',
                              desc: 'Free scrims confirm live; paid UPI verified fast.',
                            },
                            {
                              step: '03',
                              title: 'Drop T-10m',
                              desc: 'Room ID & Pass unlock in My Entries & WhatsApp.',
                            },
                          ].map((s) => (
                            <div
                              key={s.step}
                              className="rounded-xl bg-[#0D0F14]/85 backdrop-blur-md border border-white/10 p-3.5"
                            >
                              <p className="font-mono text-xs font-bold text-orange-400 mb-1">
                                {s.step}
                              </p>
                              <p className="font-display text-lg font-bold text-white leading-tight">
                                {s.title}
                              </p>
                              <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                                {s.desc}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </TacticalTiltCard>

                  {/* Operator Card 1: Rusher / Clash Squad (3 cols) */}
                  <TacticalTiltCard
                    delay={0.08}
                    className="lg:col-span-3 hud-corners rounded-2xl border border-[#242832] hover:border-orange-500/55 bg-[#121418] min-h-[380px] flex flex-col justify-end"
                  >
                    <div className="absolute inset-0">
                      <MediaImage
                        src={SHOWCASE_BANNERS.charRusher}
                        alt="Tactical Free Fire Rusher operator ready for Clash Squad"
                        fallbackLabel="Rusher Operator"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700 ease-out"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C0E] via-[#0B0C0E]/35 to-transparent" />
                    </div>
                    <div className="relative z-20 p-5 space-y-3">
                      <span className="inline-block font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 rounded bg-orange-500/20 border border-orange-500/40 text-orange-300">
                        Role · Entry Fragger
                      </span>
                      <h3 className="font-display text-2xl font-bold text-white leading-tight">
                        Clash Squad 4v4 Knockouts
                      </h3>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        13-round high-tempo elimination brackets with live match seeding.
                      </p>
                      <button
                        type="button"
                        onClick={() => jumpToModeFilter('Clash Squad 4v4')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors"
                      >
                        Filter Clash Squad
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </TacticalTiltCard>

                  {/* Operator Card 2: Sniper / Battle Royale (3 cols) */}
                  <TacticalTiltCard
                    delay={0.14}
                    className="lg:col-span-3 hud-corners rounded-2xl border border-[#242832] hover:border-orange-500/55 bg-[#121418] min-h-[380px] flex flex-col justify-end"
                  >
                    <div className="absolute inset-0">
                      <MediaImage
                        src={SHOWCASE_BANNERS.charSniper}
                        alt="Tactical Free Fire Sniper operator overlooking Battle Royale zone"
                        fallbackLabel="Sniper Operator"
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700 ease-out"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0C0E] via-[#0B0C0E]/35 to-transparent" />
                    </div>
                    <div className="relative z-20 p-5 space-y-3">
                      <span className="inline-block font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300">
                        Role · Overwatcher
                      </span>
                      <h3 className="font-display text-2xl font-bold text-white leading-tight">
                        Battle Royale Kill-Races
                      </h3>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        Bermuda, Purgatory & Kalahari lobbies with per-kill cash bounties.
                      </p>
                      <button
                        type="button"
                        onClick={() => jumpToModeFilter('Squad')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:text-orange-300 transition-colors"
                      >
                        Filter Squad Lobbies
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </TacticalTiltCard>
                </div>

                {/* Full-Width Arsenal & Fair-Play Banner */}
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="hud-corners group relative rounded-2xl border border-[#242832] hover:border-orange-500/45 overflow-hidden bg-[#121418]"
                >
                  <div className="absolute inset-0">
                    <MediaImage
                      src={SHOWCASE_BANNERS.gunsArsenal}
                      alt="Competitive Free Fire carbon and amber rifle, SMG, and sniper loadout"
                      fallbackLabel="Pro Arsenal"
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-700 ease-out"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0B0C0E] via-[#0B0C0E]/82 to-[#0B0C0E]/35" />
                  </div>
                  <div className="relative z-20 p-6 sm:p-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="max-w-xl space-y-2.5">
                      <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-400">
                        <ShieldCheck className="w-4 h-4" />
                        Standardized Competitive Loadout & Fair Play
                      </div>
                      <h3 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">
                        Pure Skill. Zero Pay-to-Win Attributes.
                      </h3>
                      <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                        Official FFWS placement points, Gun Attributes OFF, Mobile & Tablet
                        verified lobbies, and strict anti-cheat review on every payout.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setActiveTab('rules')}
                        className="px-5 py-3 rounded-lg bg-[#161A22]/90 hover:bg-[#222735] border border-[#2F3646] hover:border-orange-500/45 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        View Official Rules & FFWS Points
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              </div>
            </section>

            {/* Official WhatsApp Group & Query Support Band */}
            <section className="border-t border-[#20232C] bg-[#0F1115]">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-7xl mx-auto px-5 sm:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-7 space-y-3">
                  <p className="text-xs font-medium text-emerald-400 tracking-wide">
                    Official Community & Match Support
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                    Join Our Official WhatsApp Group
                  </h2>
                  <p className="text-sm text-zinc-400 leading-relaxed max-w-xl">
                    Get instant custom room announcements, live slot confirmations, bracket drops,
                    and prize payout updates directly in the official Inferno Arena WhatsApp group.
                  </p>
                  <div className="pt-2">
                    <a
                      href={COMMUNITY_CONTACT.whatsappGroupUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Join Official WhatsApp Group
                      <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-5 lg:border-l lg:border-[#20232C] lg:pl-8 space-y-3">
                  <h3 className="font-display text-xl font-bold text-white tracking-tight">
                    For Any Queries DM Us
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Reach our tournament admins directly on WhatsApp for payment checks, roster
                    changes, or match disputes.
                  </p>
                  <div className="divide-y divide-[#1E222B] border-t border-b border-[#1E222B]">
                    {COMMUNITY_CONTACT.supportContacts.map((contact) => (
                      <div
                        key={contact.display}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <a
                          href={contact.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono tabular-nums text-sm font-semibold text-zinc-100 hover:text-orange-400 transition-colors"
                        >
                          {contact.display}
                        </a>
                        <div className="flex items-center gap-3 shrink-0">
                          <a
                            href={contact.waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
                          >
                            WhatsApp DM
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(contact.display)}
                            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-colors whitespace-nowrap"
                          >
                            {copiedPhone === contact.display ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            </section>
          </motion.div>
        )}

        {activeTab === 'brackets' && (
          <motion.div
            key="tab-brackets"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <BracketScheduleView
              tournaments={tournaments}
              initialTournamentId={scheduleTournamentId}
              myRegByTournamentId={myRegByTournamentId}
              user={user}
              isAdmin={isAdmin}
              onRegisterTeam={(tournament) => void handleOpenRegistration(tournament)}
              onOpenOrganizer={() => setActiveTab('organizer')}
            />
          </motion.div>
        )}

        {activeTab === 'entries' && (
          <motion.div
            key="tab-entries"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <MyEntriesView
              user={user}
              registrations={myRegistrations}
              tournamentsById={tournamentsById}
              userProfile={userProfile}
              onSignIn={handleSignIn}
              onBrowseTournaments={() => setActiveTab('tournaments')}
              onOpenSchedule={(tid) => {
                setScheduleTournamentId(tid);
                setActiveTab('brackets');
              }}
              onEditRegistration={(reg, tournament) => {
                setEditingRegistration(reg);
                setRegisterModalTournament(tournament);
              }}
              onProfileUpdated={setUserProfile}
            />
          </motion.div>
        )}

        {activeTab === 'rules' && (
          <motion.div
            key="tab-rules"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <RulesView onBrowseTournaments={() => setActiveTab('tournaments')} />
          </motion.div>
        )}

        {activeTab === 'organizer' && user && isAdmin && (
          <motion.div
            key="tab-organizer"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            <OrganizerConsole user={user} tournaments={tournaments} />
          </motion.div>
        )}
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1D2028] bg-[#090A0C] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
            <span className="font-display text-base font-bold text-zinc-300">
              INFERNO ARENA TOURNAMENTS
            </span>
            <span>·</span>
            <a
              href={COMMUNITY_CONTACT.whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              Official WhatsApp Group
            </a>
            <span>·</span>
            <span className="font-mono tabular-nums text-zinc-400">
              DM: {COMMUNITY_CONTACT.supportContacts.map((c) => c.display).join(' / ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('tournaments')}
              className="hover:text-zinc-300 transition-colors"
            >
              Tournaments
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('brackets')}
              className="hover:text-zinc-300 transition-colors"
            >
              Brackets & Schedule
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('entries')}
              className="hover:text-zinc-300 transition-colors"
            >
              My Entries
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rules')}
              className="hover:text-zinc-300 transition-colors"
            >
              Rules & Scoring
            </button>
            <button
              type="button"
              onClick={() => setOrganizerLoginOpen(true)}
              className="text-orange-400 hover:text-orange-300 font-medium transition-colors whitespace-nowrap"
            >
              Organizer Login
            </button>
          </div>
        </div>
      </footer>

      {/* Tournament Details & Roster Modal */}
      {liveSelectedTournament && (
        <TournamentDetailModal
          tournament={liveSelectedTournament}
          myRegistration={myRegByTournamentId[liveSelectedTournament.id] ?? null}
          isAdmin={isAdmin}
          onClose={() => setSelectedTournament(null)}
          onRegisterClick={() => void handleOpenRegistration(liveSelectedTournament)}
          onViewMyEntries={() => {
            setSelectedTournament(null);
            setActiveTab('entries');
          }}
          onOpenSchedule={() => {
            setScheduleTournamentId(liveSelectedTournament.id);
            setSelectedTournament(null);
            setActiveTab('brackets');
          }}
        />
      )}

      {/* Registration Form Modal */}
      {registerModalTournament && user && (
        <RegistrationModal
          tournament={registerModalTournament}
          user={user}
          userProfile={userProfile}
          editingRegistration={editingRegistration}
          onClose={() => {
            setRegisterModalTournament(null);
            setEditingRegistration(null);
          }}
          onSuccess={() => {}}
          onProfileUpdated={setUserProfile}
        />
      )}

      {/* Organizer Login Portal Modal */}
      {organizerLoginOpen && (
        <OrganizerLoginModal
          user={user}
          isAdmin={isAdmin}
          authBusy={authBusy}
          onClose={() => setOrganizerLoginOpen(false)}
          onSignInOrganizer={handleOrganizerSignIn}
          onSwitchAccount={handleOrganizerSwitchAccount}
          onOpenConsole={() => {
            setOrganizerLoginOpen(false);
            setActiveTab('organizer');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AppContent />
      </MotionConfig>
    </ErrorBoundary>
  );
}
