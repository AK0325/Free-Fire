import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  LayoutGrid,
  List,
  MessageCircle,
  Search,
  Sparkles,
  Trophy,
  X,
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
  formatTimeRemainingShort,
  HERO_IMAGE,
  isTournamentRegistrationOpen,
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
  MatchCountdownClock,
  ScrollProgressRule,
  StatusDot,
} from './components/InfernoEffects';

type ModeFilter = 'All' | TournamentMode;
type BoardViewMode = 'grid' | 'list';

const EASE_BROADCAST = [0.22, 1, 0.36, 1] as const;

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
  const [openOnly, setOpenOnly] = useState(false);
  const [freeOnly, setFreeOnly] = useState(false);
  const [boardView, setBoardView] = useState<BoardViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [selectedTournament, setSelectedTournament] = useState<Tournament | null>(null);
  const [scheduleTournamentId, setScheduleTournamentId] = useState<string | null>(null);
  const [registerModalTournament, setRegisterModalTournament] = useState<Tournament | null>(null);
  const [editingRegistration, setEditingRegistration] = useState<Registration | null>(null);
  const [organizerLoginOpen, setOrganizerLoginOpen] = useState(false);
  const [seedingFromEmpty, setSeedingFromEmpty] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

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
      if (openOnly && !isTournamentRegistrationOpen(t, nowMs)) return false;
      if (freeOnly && t.entryFee !== 0) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${t.title} ${t.mapName} ${t.mode} ${t.gameVersion} ${t.organizerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tournaments, modeFilter, openOnly, freeOnly, searchQuery, nowMs]);

  const openLobbies = useMemo(
    () => tournaments.filter((t) => isTournamentRegistrationOpen(t, nowMs)),
    [tournaments, nowMs]
  );

  const openTournamentsCount = openLobbies.length;
  const totalPrizePool = tournaments
    .filter((t) => t.status === 'open' || t.status === 'full' || t.status === 'live')
    .reduce((sum, t) => sum + t.prizePool, 0);
  const totalAvailableSlots = openLobbies.reduce(
    (sum, t) => sum + Math.max(0, t.maxSlots - t.registeredSlots),
    0
  );

  const completedTournaments = useMemo(
    () => tournaments.filter((t) => t.status === 'completed').slice(0, 4),
    [tournaments]
  );

  const featuredTournament = useMemo(() => {
    const activeOpenNotMine = openLobbies.find((t) => !myRegByTournamentId[t.id]);
    if (activeOpenNotMine) return activeOpenNotMine;
    if (openLobbies[0]) return openLobbies[0];
    const liveMatch = tournaments.find((t) => t.status === 'live');
    if (liveMatch) return liveMatch;
    return tournaments[0] ?? null;
  }, [openLobbies, tournaments, myRegByTournamentId]);

  const featuredIsOpen = featuredTournament
    ? isTournamentRegistrationOpen(featuredTournament, nowMs)
    : false;

  const jumpToModeFilter = (mode: ModeFilter) => {
    setModeFilter(mode);
    setOpenOnly(false);
    setFreeOnly(false);
    setSearchQuery('');
    document.getElementById('tournament-board')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F4F4F6] flex flex-col">
      <ScrollProgressRule />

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
          className="bg-[#14151A] border-b border-[#262933] px-5 py-2.5 text-xs text-amber-300 flex items-center justify-center gap-3"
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
              transition={{ duration: 0.18 }}
            >
              {/* Compact Split Broadcast Hero — Artwork Visible + Lobbies Peeking Above the Fold */}
              <section className="relative border-b border-[#23252C] overflow-hidden bg-[#09090B]">
                <div className="absolute inset-0">
                  <MediaImage
                    src={HERO_IMAGE}
                    alt="Free Fire competitive squad lineup"
                    fallbackLabel="Inferno Arena"
                    className="w-full h-full object-cover object-[72%_18%] opacity-65"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/76 to-[#09090B]/30" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-[#09090B]/30" />
                  <div className="absolute inset-0 bg-broadcast-grid" />
                </div>

                <div className="relative max-w-7xl mx-auto px-4 sm:px-8 py-9 sm:py-11 lg:py-13">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    {/* Left 7 Cols: Editorial Display Block */}
                    <div className="lg:col-span-7 space-y-4">
                      <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.28, ease: EASE_BROADCAST }}
                        className="inline-flex items-center gap-2.5 pl-3 border-l-2 border-[#FF461F]"
                      >
                        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-200">
                          India Circuit · Free Fire & Free Fire MAX
                        </span>
                      </motion.div>

                      <motion.h1
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.34, delay: 0.04, ease: EASE_BROADCAST }}
                        className="font-display text-4xl sm:text-6xl lg:text-[64px] font-bold uppercase tracking-tight text-white leading-[0.94] drop-shadow-[0_4px_24px_rgba(0,0,0,0.7)]"
                      >
                        Competitive Free Fire
                        <span className="block text-zinc-300">Custom Tournaments</span>
                      </motion.h1>

                      <motion.p
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.32, delay: 0.08, ease: EASE_BROADCAST }}
                        className="text-sm sm:text-[15px] text-zinc-300 leading-relaxed max-w-xl"
                      >
                        Verified UID rosters, real-time slot locking, QR UPI verification, and
                        automated custom room delivery 10 minutes before launch.
                      </motion.p>

                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: 0.12, ease: EASE_BROADCAST }}
                        className="flex flex-wrap items-center gap-3 pt-1"
                      >
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            if (
                              featuredTournament &&
                              featuredIsOpen &&
                              !myRegByTournamentId[featuredTournament.id]
                            ) {
                              void handleOpenRegistration(featuredTournament);
                            } else {
                              document
                                .getElementById('tournament-board')
                                ?.scrollIntoView({ behavior: 'smooth' });
                            }
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#FF461F] hover:bg-[#E53A16] text-sm font-semibold text-white transition-colors whitespace-nowrap"
                        >
                          {featuredIsOpen ? 'Register Next Match' : 'Browse Lobbies'}
                          <ArrowRight className="w-4 h-4" />
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setActiveTab('brackets')}
                          className="px-4 py-2.5 rounded bg-[#14161B]/90 hover:bg-[#1C1F26] border border-[#2D303B] text-sm font-medium text-zinc-100 backdrop-blur-sm transition-colors whitespace-nowrap"
                        >
                          Brackets & Schedule
                        </motion.button>
                      </motion.div>
                    </div>

                    {/* Right 5 Cols: Featured Next Match Live Ticket */}
                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.38, delay: 0.1, ease: EASE_BROADCAST }}
                      className="lg:col-span-5"
                    >
                      {featuredTournament ? (
                        <div className="rounded-md bg-[#111215]/92 backdrop-blur-md border border-[#2A2D37] overflow-hidden shadow-2xl">
                          <div className="px-4 py-2.5 bg-[#15171C]/95 border-b border-[#23252C] flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-200">
                              <StatusDot
                                tone={
                                  featuredTournament.status === 'live'
                                    ? 'live'
                                    : featuredIsOpen
                                      ? 'open'
                                      : 'muted'
                                }
                                pulse={featuredIsOpen || featuredTournament.status === 'live'}
                              />
                              {featuredIsOpen ? 'Featured Open Lobby' : 'Latest Lobby'}
                            </span>
                            <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                              {featuredTournament.mode} · {featuredTournament.mapName}
                            </span>
                          </div>

                          <div className="p-4 sm:p-5 space-y-4">
                            <div>
                              <p className="font-mono text-[11px] text-zinc-400 uppercase tracking-wider mb-0.5">
                                {featuredTournament.gameVersion} ·{' '}
                                {formatScheduleDate(featuredTournament.scheduledAt)}
                              </p>
                              <h2 className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-tight text-white leading-tight">
                                {featuredTournament.title}
                              </h2>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <MatchCountdownClock scheduledAt={featuredTournament.scheduledAt} />
                              {featuredIsOpen && (() => {
                                const closesIn = formatTimeRemainingShort(
                                  featuredTournament.registrationClosesAt,
                                  nowMs
                                );
                                return closesIn ? (
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-amber-300">
                                    <Clock className="w-3 h-3" />
                                    Closes in {closesIn}
                                  </span>
                                ) : null;
                              })()}
                            </div>

                            <div className="grid grid-cols-3 border-t border-b border-[#202229] divide-x divide-[#202229] py-2.5">
                              <div className="pr-3">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Prize Pool
                                </p>
                                <p className="font-mono tabular-nums text-sm sm:text-base font-semibold text-white mt-0.5">
                                  {formatInr(featuredTournament.prizePool)}
                                </p>
                              </div>
                              <div className="px-3">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Entry Fee
                                </p>
                                <p className="font-mono tabular-nums text-sm sm:text-base font-semibold text-[#FF461F] mt-0.5">
                                  {formatInr(featuredTournament.entryFee)}
                                </p>
                              </div>
                              <div className="pl-3">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Slots
                                </p>
                                <p className="font-mono tabular-nums text-sm sm:text-base font-semibold text-zinc-200 mt-0.5">
                                  {featuredTournament.registeredSlots}/{featuredTournament.maxSlots}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTournament(featuredTournament)}
                                className="flex-1 py-2 px-3 rounded bg-[#181A20] hover:bg-[#22252E] border border-[#282B35] text-xs font-medium text-zinc-200 transition-colors"
                              >
                                Inspect Roster
                              </button>
                              {myRegByTournamentId[featuredTournament.id] ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('entries')}
                                  className="flex-1 py-2 px-3 rounded bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/35 text-xs font-semibold text-emerald-400 transition-colors"
                                >
                                  View My Slot
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!featuredIsOpen}
                                  onClick={() => void handleOpenRegistration(featuredTournament)}
                                  className="flex-1 py-2 px-3 rounded bg-white hover:bg-zinc-200 text-xs font-semibold text-[#09090B] transition-colors disabled:bg-[#22252E] disabled:text-zinc-500 disabled:cursor-not-allowed"
                                >
                                  {featuredIsOpen ? 'Claim Slot' : 'Registration Closed'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-md bg-[#111215]/90 border border-[#23252C] p-5 space-y-2">
                          <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                            Match Schedule
                          </p>
                          <p className="font-display text-2xl font-bold text-white uppercase">
                            Lobbies Updating Live
                          </p>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Upcoming Free Fire Squad, Duo, Solo, and Clash Squad lobbies sync here
                            automatically as soon as published.
                          </p>
                        </div>
                      )}
                    </motion.div>
                  </div>
                </div>
              </section>

              {/* Compact 4-Column Telemetry Strip */}
              <section className="border-b border-[#23252C] bg-[#0D0E12]">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#202229]">
                  {[
                    {
                      label: 'Open Lobbies',
                      node: <CountUpNumber value={openTournamentsCount} />,
                      valueClass: 'text-white',
                      cellClass: 'py-3.5 pr-4 lg:px-6 lg:first:pl-0',
                    },
                    {
                      label: 'Active Prize Pool',
                      node: <CountUpNumber value={totalPrizePool} prefix="₹" formatIndian />,
                      valueClass: 'text-white',
                      cellClass: 'py-3.5 pl-4 lg:px-6',
                    },
                    {
                      label: 'Open Slots',
                      node: <CountUpNumber value={totalAvailableSlots} />,
                      valueClass: 'text-white',
                      cellClass: 'py-3.5 pr-4 lg:px-6',
                    },
                    {
                      label: 'Room Delivery',
                      node: (
                        <span className="inline-flex items-center gap-2">
                          <StatusDot tone="open" />
                          T-10 Min Auto
                        </span>
                      ),
                      valueClass: 'text-zinc-200',
                      cellClass: 'py-3.5 pl-4 lg:px-6 lg:last:pr-0',
                    },
                  ].map((metric) => (
                    <div key={metric.label} className={metric.cellClass}>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-500 mb-0.5">
                        {metric.label}
                      </p>
                      <p
                        className={`font-mono tabular-nums text-lg sm:text-xl font-semibold ${metric.valueClass}`}
                      >
                        {metric.node}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Tournament Board Section */}
              <section
                id="tournament-board"
                className="max-w-7xl mx-auto px-4 sm:px-8 py-10 space-y-6"
              >
                <div className="flex flex-col gap-4 pb-5 border-b border-[#1E2027]">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#FF461F] mb-1">
                        Live Schedule
                      </p>
                      <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white">
                        Upcoming Tournaments
                      </h2>
                    </div>

                    {/* Search + Grid/List Toggle */}
                    <div className="flex items-center gap-2.5">
                      <div className="relative flex-1 sm:flex-initial">
                        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search map or lobby..."
                          className="w-full sm:w-56 pl-9 pr-3 py-2 rounded bg-[#111215] border border-[#23252C] focus:border-zinc-400 focus:outline-none text-xs text-white placeholder:text-zinc-500 transition-colors"
                        />
                      </div>

                      <div
                        className="inline-flex items-center p-1 bg-[#111215] border border-[#23252C] rounded shrink-0"
                        role="group"
                        aria-label="Toggle layout view"
                      >
                        <button
                          type="button"
                          onClick={() => setBoardView('grid')}
                          aria-label="Grid view"
                          aria-pressed={boardView === 'grid'}
                          className={`p-1.5 rounded-sm transition-colors ${
                            boardView === 'grid'
                              ? 'bg-[#22252E] text-white'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setBoardView('list')}
                          aria-label="Schedule list view"
                          aria-pressed={boardView === 'list'}
                          className={`p-1.5 rounded-sm transition-colors ${
                            boardView === 'list'
                              ? 'bg-[#22252E] text-white'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <List className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Format Tabs + Open Only / Free Entry Quick Toggles */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                      className="flex items-center gap-1 p-1 bg-[#111215] border border-[#23252C] rounded overflow-x-auto"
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
                              className={`relative px-3 py-1.5 rounded-sm text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                selected ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {selected && (
                                <motion.span
                                  layoutId="mode-filter-active"
                                  transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                                  className="absolute inset-0 rounded-sm bg-[#22252E]"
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

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenOnly((prev) => !prev)}
                        aria-pressed={openOnly}
                        className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                          openOnly
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#111215] border-[#23252C] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Open Only ({openTournamentsCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreeOnly((prev) => !prev)}
                        aria-pressed={freeOnly}
                        className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                          freeOnly
                            ? 'bg-[#FF461F]/15 border-[#FF461F]/50 text-[#FF6B4A]'
                            : 'bg-[#111215] border-[#23252C] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Free Entry
                      </button>
                    </div>
                  </div>
                </div>

                {tournamentsError && (
                  <div
                    role="alert"
                    className="px-4 py-3 rounded bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
                  >
                    Unable to load tournaments: {tournamentsError}
                  </div>
                )}

                {loadingTournaments ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-88 rounded-md bg-[#111215] border border-[#23252C] animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredTournaments.length === 0 ? (
                  <div className="bg-[#111215] border border-[#23252C] rounded-md p-10 text-center max-w-2xl mx-auto">
                    <h3 className="font-display text-2xl font-bold uppercase text-white mb-2">
                      {tournaments.length === 0
                        ? 'No Tournaments Scheduled Yet'
                        : 'No Lobbies Match Your Filters'}
                    </h3>
                    <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                      {tournaments.length === 0
                        ? isAdmin
                          ? 'Load 4 ready-to-play Free Fire tournament schedules into Firestore or create your own custom lobby from the Organizer Console.'
                          : 'Upcoming Free Fire Squad, Duo, Solo, and Clash Squad tournaments will appear here as soon as the organizer publishes them.'
                        : 'Try clearing Open Only / Free Entry or switching back to All formats.'}
                    </p>
                    {tournaments.length === 0 && isAdmin ? (
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleSeedFromEmpty}
                          disabled={seedingFromEmpty}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#FF461F] hover:bg-[#E53A16] text-sm font-semibold text-white transition-colors disabled:opacity-60"
                        >
                          <Sparkles className="w-4 h-4" />
                          {seedingFromEmpty ? 'Publishing...' : 'Load 4 Sample Tournaments'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('organizer')}
                          className="px-5 py-2.5 rounded bg-[#1A1C22] hover:bg-[#23262F] text-sm font-medium text-zinc-100 transition-colors"
                        >
                          Open Organizer Console
                        </button>
                      </div>
                    ) : tournaments.length === 0 && !user ? (
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleSignIn}
                          className="px-5 py-2.5 rounded bg-[#FF461F] hover:bg-[#E53A16] text-sm font-semibold text-white transition-colors"
                        >
                          Sign In as Player
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrganizerLoginOpen(true)}
                          className="px-5 py-2.5 rounded bg-[#1A1C22] hover:bg-[#23262F] text-sm font-medium text-zinc-100 transition-colors"
                        >
                          Organizer Login
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setModeFilter('All');
                          setOpenOnly(false);
                          setFreeOnly(false);
                          setSearchQuery('');
                        }}
                        className="px-5 py-2.5 rounded bg-[#1A1C22] hover:bg-[#23262F] text-sm font-medium text-white transition-colors"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : boardView === 'list' ? (
                  /* Dense Esports Schedule List View */
                  <div className="bg-[#111215] border border-[#23252C] rounded-md overflow-hidden divide-y divide-[#1E2027]">
                    {filteredTournaments.map((t) => {
                      const myReg = myRegByTournamentId[t.id] ?? null;
                      const isOpen = isTournamentRegistrationOpen(t, nowMs);
                      const closesIn = isOpen
                        ? formatTimeRemainingShort(t.registrationClosesAt, nowMs)
                        : null;
                      const statusText = myReg
                        ? myReg.status === 'confirmed'
                          ? `Confirmed · #${myReg.slotNumber}`
                          : myReg.status === 'pending'
                            ? `Pending UTR · #${myReg.slotNumber}`
                            : myReg.status === 'rejected'
                              ? 'Rejected'
                              : 'Withdrawn'
                        : isOpen
                          ? 'Open'
                          : t.status === 'open'
                            ? 'Reg. Closed'
                            : t.status === 'full'
                              ? 'Full'
                              : t.status === 'live'
                                ? 'Live'
                                : t.status === 'completed'
                                  ? 'Completed'
                                  : 'Cancelled';

                      return (
                        <div
                          key={t.id}
                          className="p-4 hover:bg-[#15171C] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                        >
                          <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                            <div
                              onClick={() => setSelectedTournament(t)}
                              className="w-16 h-11 rounded-sm overflow-hidden bg-[#0C0D10] shrink-0 cursor-pointer hidden sm:block"
                            >
                              <MediaImage
                                src={MAP_IMAGES[t.mapImageKey]}
                                alt={t.mapName}
                                fallbackLabel={t.mapName}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                <span
                                  className={`inline-flex items-center gap-1.5 uppercase font-medium ${
                                    myReg
                                      ? myReg.status === 'confirmed'
                                        ? 'text-emerald-400'
                                        : 'text-amber-400'
                                      : isOpen
                                        ? 'text-emerald-400'
                                        : t.status === 'live'
                                          ? 'text-[#FF461F]'
                                          : 'text-zinc-500'
                                  }`}
                                >
                                  {(isOpen || t.status === 'live') && !myReg && (
                                    <StatusDot
                                      tone={t.status === 'live' ? 'live' : 'open'}
                                      pulse={t.status === 'live'}
                                    />
                                  )}
                                  {statusText}
                                </span>
                                <span className="text-zinc-600">·</span>
                                <span className="text-zinc-400">
                                  {formatScheduleDate(t.scheduledAt)}
                                </span>
                                <span className="text-zinc-600">·</span>
                                <span className="text-zinc-400">
                                  {t.mode} · {t.mapName}
                                </span>
                                {closesIn && (
                                  <>
                                    <span className="text-zinc-600">·</span>
                                    <span className="text-amber-300">Closes in {closesIn}</span>
                                  </>
                                )}
                              </div>
                              <h3
                                onClick={() => setSelectedTournament(t)}
                                className="font-display text-xl font-bold uppercase tracking-tight text-white hover:text-zinc-200 cursor-pointer truncate mt-0.5"
                              >
                                {t.title}
                              </h3>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-5 shrink-0">
                            <div className="flex items-center gap-5 font-mono tabular-nums text-xs">
                              <div>
                                <span className="block text-[10px] uppercase text-zinc-500">
                                  Prize
                                </span>
                                <span className="font-semibold text-white">
                                  {formatInr(t.prizePool)}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[10px] uppercase text-zinc-500">
                                  Entry
                                </span>
                                <span
                                  className={`font-semibold ${
                                    t.entryFee === 0 ? 'text-emerald-400' : 'text-[#FF461F]'
                                  }`}
                                >
                                  {formatInr(t.entryFee)}
                                </span>
                              </div>
                              <div>
                                <span className="block text-[10px] uppercase text-zinc-500">
                                  Slots
                                </span>
                                <span className="text-zinc-200">
                                  {t.registeredSlots}/{t.maxSlots}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedTournament(t)}
                                className="px-3 py-2 rounded bg-[#181A20] hover:bg-[#22252E] border border-[#262932] text-xs font-medium text-zinc-200 transition-colors"
                              >
                                Details
                              </button>
                              {myReg ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('entries')}
                                  className="px-3.5 py-2 rounded bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-400 transition-colors"
                                >
                                  My Slot
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!isOpen}
                                  onClick={() => void handleOpenRegistration(t)}
                                  className="px-3.5 py-2 rounded bg-[#FF461F] hover:bg-[#E53A16] text-xs font-semibold text-white transition-colors disabled:bg-[#1E2027] disabled:text-zinc-500 disabled:cursor-not-allowed"
                                >
                                  {isOpen ? 'Register' : 'Closed'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Architectural Card Grid View */
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filteredTournaments.map((t, cardIndex) => {
                      const myReg = myRegByTournamentId[t.id] ?? null;
                      const fillPercent = Math.min(
                        100,
                        Math.round((t.registeredSlots / Math.max(1, t.maxSlots)) * 100)
                      );
                      const isOpen = isTournamentRegistrationOpen(t, nowMs);
                      const closesIn = isOpen
                        ? formatTimeRemainingShort(t.registrationClosesAt, nowMs)
                        : null;
                      const statusText = myReg
                        ? myReg.status === 'confirmed'
                          ? `Confirmed · #${myReg.slotNumber}`
                          : myReg.status === 'pending'
                            ? `Pending UTR · #${myReg.slotNumber}`
                            : myReg.status === 'rejected'
                              ? 'Rejected'
                              : 'Withdrawn'
                        : isOpen
                          ? 'Open'
                          : t.status === 'open'
                            ? 'Reg. Closed'
                            : t.status === 'full'
                              ? 'Full'
                              : t.status === 'live'
                                ? 'Live'
                                : t.status === 'completed'
                                  ? 'Completed'
                                  : 'Cancelled';

                      return (
                        <motion.article
                          key={t.id}
                          layout
                          initial={{ opacity: 0, y: 12 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.1 }}
                          transition={{
                            duration: 0.26,
                            delay: Math.min(cardIndex * 0.04, 0.16),
                            ease: EASE_BROADCAST,
                          }}
                          className="group bg-[#111215] border border-[#23252C] hover:border-[#393D4A] rounded-md overflow-hidden flex flex-col transition-colors duration-200"
                        >
                          <div
                            onClick={() => setSelectedTournament(t)}
                            className="relative aspect-[16/9] overflow-hidden bg-[#0C0D10] cursor-pointer"
                          >
                            <MediaImage
                              src={MAP_IMAGES[t.mapImageKey]}
                              alt={`${t.title} — ${t.mapName}`}
                              fallbackLabel={t.mapName}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#111215] via-[#111215]/25 to-black/30" />

                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                              <span className="px-2 py-0.5 rounded-sm bg-[#09090B]/85 border border-white/10 font-mono text-[10px] uppercase tracking-wider text-zinc-200">
                                {t.mode} · {t.mapName}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#09090B]/85 border border-white/10 font-mono text-[10px] uppercase tracking-wider font-medium ${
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
                                        ? 'text-[#FF461F]'
                                        : 'text-zinc-400'
                                }`}
                              >
                                {(isOpen || t.status === 'live') && !myReg && (
                                  <StatusDot
                                    tone={t.status === 'live' ? 'live' : 'open'}
                                    pulse={t.status === 'live'}
                                  />
                                )}
                                {statusText}
                              </span>
                            </div>
                          </div>

                          <div className="p-5 flex-1 flex flex-col">
                            <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                              <span>
                                {t.gameVersion} · {formatScheduleDate(t.scheduledAt)}
                              </span>
                            </div>
                            <h3
                              onClick={() => setSelectedTournament(t)}
                              className="font-display text-2xl font-bold uppercase tracking-tight text-white group-hover:text-zinc-200 transition-colors leading-tight cursor-pointer mb-4"
                            >
                              {t.title}
                            </h3>

                            <div className="grid grid-cols-3 border-t border-b border-[#1E2027] divide-x divide-[#1E2027] py-3 mb-4">
                              <div className="pr-2">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Prize Pool
                                </p>
                                <p className="font-mono tabular-nums text-sm font-semibold text-white mt-0.5">
                                  {formatInr(t.prizePool)}
                                </p>
                              </div>
                              <div className="px-2.5">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Entry Fee
                                </p>
                                <p
                                  className={`font-mono tabular-nums text-sm font-semibold mt-0.5 ${
                                    t.entryFee === 0 ? 'text-emerald-400' : 'text-[#FF461F]'
                                  }`}
                                >
                                  {formatInr(t.entryFee)}
                                </p>
                              </div>
                              <div className="pl-2.5">
                                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                  Per Kill
                                </p>
                                <p className="font-mono tabular-nums text-sm font-semibold text-zinc-300 mt-0.5">
                                  {t.perKillReward > 0 ? formatInr(t.perKillReward) : '—'}
                                </p>
                              </div>
                            </div>

                            <div className="mb-5">
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="text-zinc-400">
                                  {closesIn ? (
                                    <span className="text-amber-300/90 font-mono text-[11px]">
                                      Closes in {closesIn}
                                    </span>
                                  ) : (
                                    `${Math.max(0, t.maxSlots - t.registeredSlots)} slots left`
                                  )}
                                </span>
                                <span className="font-mono tabular-nums text-zinc-300">
                                  {t.registeredSlots}/{t.maxSlots}
                                </span>
                              </div>
                              <div className="h-[3px] w-full bg-[#22242B] overflow-hidden">
                                <motion.div
                                  initial={{ scaleX: 0 }}
                                  animate={{ scaleX: fillPercent / 100 }}
                                  transition={{ duration: 0.45, ease: EASE_BROADCAST }}
                                  className={`h-full w-full origin-left ${
                                    !isOpen || fillPercent >= 100 ? 'bg-zinc-600' : 'bg-[#FF461F]'
                                  }`}
                                />
                              </div>
                            </div>

                            <div className="mt-auto flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => setSelectedTournament(t)}
                                className="flex-1 py-2.5 px-3 rounded bg-[#17191E] hover:bg-[#20232B] border border-[#262932] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                              >
                                Details & Roster
                              </button>
                              {myReg ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('entries')}
                                  className="flex-1 py-2.5 px-3 rounded bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-xs font-semibold text-emerald-400 transition-colors whitespace-nowrap"
                                >
                                  View My Slot
                                </button>
                              ) : (
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.98 }}
                                  disabled={!isOpen}
                                  onClick={() => void handleOpenRegistration(t)}
                                  className="flex-1 py-2.5 px-3 rounded bg-[#FF461F] hover:bg-[#E53A16] text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:bg-[#1E2027] disabled:text-zinc-500 disabled:cursor-not-allowed"
                                >
                                  {isOpen ? 'Register' : 'Closed'}
                                </motion.button>
                              )}
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Editorial Circuit Formats, Fair-Play Standards & Completed Payouts */}
              <section className="border-t border-[#23252C] bg-[#0D0E12] py-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Left 6 Cols: Format Directory Cards */}
                    <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <button
                        type="button"
                        onClick={() => jumpToModeFilter('Clash Squad 4v4')}
                        className="group relative text-left rounded-md border border-[#23252C] hover:border-[#3A3E4C] overflow-hidden bg-[#111215] min-h-[260px] flex flex-col justify-end transition-colors"
                      >
                        <div className="absolute inset-0">
                          <MediaImage
                            src={SHOWCASE_BANNERS.charRusher}
                            alt="Clash Squad 4v4 format"
                            fallbackLabel="Clash Squad"
                            className="w-full h-full object-cover object-top opacity-75 group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/55 to-transparent" />
                        </div>
                        <div className="relative z-10 p-5 space-y-1">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF461F]">
                            Format 01 · Elimination
                          </p>
                          <h3 className="font-display text-2xl font-bold uppercase text-white flex items-center justify-between gap-2">
                            Clash Squad 4v4
                            <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            13-round knockout brackets with seeded quarterfinals, semifinals, and
                            grand final.
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToModeFilter('Squad')}
                        className="group relative text-left rounded-md border border-[#23252C] hover:border-[#3A3E4C] overflow-hidden bg-[#111215] min-h-[260px] flex flex-col justify-end transition-colors"
                      >
                        <div className="absolute inset-0">
                          <MediaImage
                            src={SHOWCASE_BANNERS.charSniper}
                            alt="Battle Royale Squad format"
                            fallbackLabel="Battle Royale"
                            className="w-full h-full object-cover object-top opacity-75 group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/55 to-transparent" />
                        </div>
                        <div className="relative z-10 p-5 space-y-1">
                          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#FF461F]">
                            Format 02 · Survival
                          </p>
                          <h3 className="font-display text-2xl font-bold uppercase text-white flex items-center justify-between gap-2">
                            Battle Royale Lobbies
                            <ArrowUpRight className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                          </h3>
                          <p className="text-xs text-zinc-400 leading-relaxed">
                            Full-map Squad, Duo & Solo lobbies with FFWS placement points and
                            per-kill bounties.
                          </p>
                        </div>
                      </button>
                    </div>

                    {/* Right 6 Cols: Fair-Play Spec + Completed Payouts */}
                    <div className="lg:col-span-6 relative rounded-md border border-[#23252C] overflow-hidden bg-[#111215] flex flex-col justify-between">
                      <div className="absolute inset-0">
                        <MediaImage
                          src={SHOWCASE_BANNERS.gunsArsenal}
                          alt="Competitive Free Fire tournament ruleset"
                          fallbackLabel="Fair Play"
                          className="w-full h-full object-cover opacity-25"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#111215] via-[#111215]/92 to-[#111215]/80" />
                      </div>

                      <div className="relative z-10 p-6 flex flex-col justify-between h-full gap-5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400 mb-1">
                              Circuit Regulation & Payout Ledger
                            </p>
                            <h3 className="font-display text-3xl font-bold uppercase tracking-tight text-white">
                              Fair-Play & Verified Settlements
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('rules')}
                            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 hover:text-white transition-colors shrink-0"
                          >
                            Rulebook
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 border-t border-[#23252C] pt-4 gap-x-6 gap-y-3.5">
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                              Devices
                            </p>
                            <p className="text-sm font-medium text-zinc-100 mt-0.5">
                              Mobile & Tablet Only
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                              Weapon Balance
                            </p>
                            <p className="text-sm font-medium text-zinc-100 mt-0.5">
                              Gun Attributes OFF
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                              Room Credentials
                            </p>
                            <p className="text-sm font-medium text-zinc-100 mt-0.5">
                              Unlocked T-10m Pre-Match
                            </p>
                          </div>
                          <div>
                            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                              Prize Settlement
                            </p>
                            <p className="text-sm font-medium text-zinc-100 mt-0.5">
                              Direct UPI Within 2 Hours
                            </p>
                          </div>
                        </div>

                        {completedTournaments.length > 0 && (
                          <div className="border-t border-[#23252C] pt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                              <Trophy className="w-3.5 h-3.5" />
                              {completedTournaments.length} Completed Lobbies ·{' '}
                              {formatInr(
                                completedTournaments.reduce((s, t) => s + t.prizePool, 0)
                              )}{' '}
                              Disbursed
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab('brackets')}
                              className="text-zinc-300 hover:text-white underline underline-offset-4"
                            >
                              View Match Results
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {activeTab === 'brackets' && (
            <motion.div
              key="tab-brackets"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_BROADCAST }}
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
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_BROADCAST }}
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
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_BROADCAST }}
            >
              <RulesView onBrowseTournaments={() => setActiveTab('tournaments')} />
            </motion.div>
          )}

          {activeTab === 'organizer' && user && isAdmin && (
            <motion.div
              key="tab-organizer"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: EASE_BROADCAST }}
            >
              <OrganizerConsole user={user} tournaments={tournaments} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Unified Official Support & Architectural Footer (with mobile bottom nav clearance) */}
      <footer className="border-t border-[#23252C] bg-[#070709] pt-10 pb-24 md:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
          {/* Compact Official WhatsApp & Admin Desk Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-8 border-b border-[#1A1C23] items-center">
            <div className="lg:col-span-6 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-400">
                Official Community & Support Desk
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-tight text-white">
                Inferno Arena WhatsApp Group
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-lg">
                Instant room drops, slot verifications, bracket updates, and UPI payout proofs
                posted directly by admins.
              </p>
            </div>

            <div className="lg:col-span-6 flex flex-col sm:flex-row sm:items-center lg:justify-end gap-4">
              <div className="space-y-1.5">
                {COMMUNITY_CONTACT.supportContacts.map((contact) => (
                  <div
                    key={contact.display}
                    className="flex items-center gap-3 text-xs font-mono tabular-nums"
                  >
                    <a
                      href={contact.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-zinc-200 hover:text-[#FF461F] transition-colors"
                    >
                      {contact.display}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(contact.display)}
                      className="inline-flex items-center gap-1 font-sans text-[11px] text-zinc-500 hover:text-white transition-colors"
                    >
                      {copiedPhone === contact.display ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <a
                href={COMMUNITY_CONTACT.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                Join WhatsApp Group
                <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          </div>

          {/* Bottom Bar */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-zinc-300">
              INFERNO ARENA ESPORTS · INDIA CIRCUIT
            </span>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={() => setActiveTab('tournaments')}
                className="hover:text-zinc-200 transition-colors"
              >
                Tournaments
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('brackets')}
                className="hover:text-zinc-200 transition-colors"
              >
                Brackets
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('entries')}
                className="hover:text-zinc-200 transition-colors"
              >
                My Entries
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rules')}
                className="hover:text-zinc-200 transition-colors"
              >
                Rules
              </button>
              <button
                type="button"
                onClick={() => setOrganizerLoginOpen(true)}
                className="text-zinc-300 hover:text-[#FF461F] font-medium transition-colors whitespace-nowrap"
              >
                Organizer Login
              </button>
            </div>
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
