import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Crown,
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
  fetchRecentChampions,
  fetchUserProfile,
  subscribeMyRegistrations,
  subscribeTournaments,
  type ChampionRecord,
} from './services/tournamentService';
import {
  COMMUNITY_CONTACT,
  formatInr,
  formatScheduleDate,
  formatTimeRemainingShort,
  isTournamentRegistrationOpen,
  MAP_IMAGES,
  OFFICIAL_BANNER,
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
import { CountUpNumber, ScrollProgressRule, StatusDot } from './components/InfernoEffects';

type ModeFilter = 'All' | TournamentMode;
type BoardViewMode = 'grid' | 'list';

const EASE_SHARP = [0.22, 1, 0.36, 1] as const;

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
  const [champions, setChampions] = useState<ChampionRecord[]>([]);
  const [loadingChampions, setLoadingChampions] = useState(false);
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

  // Fetch live recorded champions from tournament match results
  useEffect(() => {
    if (tournaments.length === 0) {
      setChampions([]);
      return;
    }
    let active = true;
    setLoadingChampions(true);
    fetchRecentChampions(tournaments)
      .then((list) => {
        if (active) setChampions(list);
      })
      .catch(() => {
        if (active) setChampions([]);
      })
      .finally(() => {
        if (active) setLoadingChampions(false);
      });
    return () => {
      active = false;
    };
  }, [tournaments]);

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
    () => tournaments.filter((t) => t.status === 'completed'),
    [tournaments]
  );

  const totalDisbursedPrize = useMemo(
    () => completedTournaments.reduce((sum, t) => sum + t.prizePool, 0),
    [completedTournaments]
  );

  const topBountyTournaments = useMemo(
    () =>
      [...tournaments]
        .filter((t) => t.status !== 'cancelled')
        .sort((a, b) => b.prizePool - a.prizePool)
        .slice(0, 3),
    [tournaments]
  );

  const firstOpenLobby = useMemo(() => {
    return openLobbies.find((t) => !myRegByTournamentId[t.id]) ?? openLobbies[0] ?? null;
  }, [openLobbies, myRegByTournamentId]);

  return (
    <div className="min-h-screen bg-[#08080A] text-[#F4F4F6] flex flex-col">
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
          className="bg-[#16171D] border-b border-[#2B2D36] px-5 py-2.5 text-xs text-[#F5B800] flex items-center justify-center gap-3"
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
              {/* HERO STAGE — Official Inferno Arena Banner (100% Unobstructed) + Command Dock */}
              <section className="bg-[#08080A] border-b-2 border-[#E11D1D]">
                {/* Full Official Banner Presentation */}
                <div className="relative bg-black overflow-hidden">
                  <motion.div
                    initial={{ opacity: 0, scale: 1.02 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.55, ease: EASE_SHARP }}
                    className="max-w-[1440px] mx-auto relative"
                  >
                    <MediaImage
                      src={OFFICIAL_BANNER}
                      alt="Inferno Arena — Play, Fight, Win Official Free Fire Tournament Banner"
                      fallbackLabel="INFERNO ARENA"
                      className="w-full h-auto max-h-[420px] object-cover object-center block"
                    />
                    {/* Crisp side-fade only on ultra-wide monitors so edges blend into jet black */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none hidden 2xl:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#08080A] to-transparent"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none hidden 2xl:block absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#08080A] to-transparent"
                    />
                  </motion.div>
                </div>

                {/* Championship Command Bar & Live Telemetry Dock */}
                <div className="bg-[#0E0F14] border-t border-[#22242D]">
                  <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
                    {/* Telemetry Readouts — Single-Line Crisp Alignment */}
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-x-6 gap-y-3 flex-1">
                      <div className="min-w-[96px]">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-500 whitespace-nowrap">
                          Open Lobbies
                        </p>
                        <p className="font-display text-3xl font-bold leading-none text-white mt-1 tabular-nums whitespace-nowrap">
                          <CountUpNumber value={openTournamentsCount} />
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#22242D] sm:pl-6 min-w-[125px]">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-500 whitespace-nowrap">
                          Active Prize Pool
                        </p>
                        <p className="font-display text-3xl font-bold leading-none text-[#F5B800] mt-1 tabular-nums whitespace-nowrap">
                          <CountUpNumber value={totalPrizePool} prefix="₹" formatIndian />
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#22242D] sm:pl-6 min-w-[92px]">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-500 whitespace-nowrap">
                          Open Slots
                        </p>
                        <p className="font-display text-3xl font-bold leading-none text-white mt-1 tabular-nums whitespace-nowrap">
                          <CountUpNumber value={totalAvailableSlots} />
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#22242D] sm:pl-6">
                        <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-500 whitespace-nowrap">
                          Room Delivery
                        </p>
                        <p className="font-display text-2xl sm:text-3xl font-bold leading-none text-zinc-100 mt-1 inline-flex items-center gap-2 whitespace-nowrap">
                          <StatusDot tone="open" />
                          T-10M AUTO
                        </p>
                      </div>
                    </div>

                    {/* Primary Chamfered Action Buttons */}
                    <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          if (firstOpenLobby) {
                            void handleOpenRegistration(firstOpenLobby);
                          } else {
                            document
                              .getElementById('tournament-board')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className="clip-angled inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-[#E11D1D] hover:bg-[#C81818] text-xs sm:text-sm font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
                      >
                        {firstOpenLobby ? 'Register Next' : 'Browse Lobbies'}
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setActiveTab('brackets')}
                        className="inline-flex items-center justify-center px-3.5 sm:px-5 py-2.5 sm:py-3 border border-[#F5B800]/65 text-[#F5B800] hover:bg-[#F5B800] hover:text-[#08080A] text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
                      >
                        Brackets & Schedule
                      </motion.button>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 2: HIGH-CONTRAST WARM-IVORY EDITORIAL TOURNAMENT SCHEDULE */}
              <section id="tournament-board" className="bg-ivory-grid text-[#101116] py-12 sm:py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-7">
                  {/* Editorial Section Header & Controls */}
                  <div className="flex flex-col gap-5 pb-6 border-b-2 border-[#101116]">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                      <div>
                        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#E11D1D] mb-1">
                          <span className="w-5 h-[2px] bg-[#E11D1D]" />
                          Free Fire & Free Fire MAX · Official Schedule
                        </p>
                        <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-tight text-[#101116] leading-[0.88]">
                          Upcoming Tournaments
                        </h1>
                      </div>

                      {/* Search + Grid/List Toggle */}
                      <div className="flex items-center gap-2.5">
                        <div className="relative flex-1 sm:flex-initial">
                          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search map or tournament..."
                            className="w-full sm:w-60 pl-9 pr-3 py-2.5 bg-white border border-[#CECBC2] focus:border-[#101116] focus:outline-none text-xs font-medium text-[#101116] placeholder:text-zinc-500 transition-colors"
                          />
                        </div>

                        <div
                          className="inline-flex items-center p-1 bg-white border border-[#CECBC2] shrink-0"
                          role="group"
                          aria-label="Toggle layout view"
                        >
                          <button
                            type="button"
                            onClick={() => setBoardView('grid')}
                            aria-label="Grid view"
                            aria-pressed={boardView === 'grid'}
                            className={`p-1.5 transition-colors ${
                              boardView === 'grid'
                                ? 'bg-[#101116] text-white'
                                : 'text-zinc-500 hover:text-[#101116]'
                            }`}
                          >
                            <LayoutGrid className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBoardView('list')}
                            aria-label="Schedule list view"
                            aria-pressed={boardView === 'list'}
                            className={`p-1.5 transition-colors ${
                              boardView === 'list'
                                ? 'bg-[#101116] text-white'
                                : 'text-zinc-500 hover:text-[#101116]'
                            }`}
                          >
                            <List className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Format Tabs + Open Only / Free Entry Quick Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1 p-1 bg-white border border-[#CECBC2] overflow-x-auto"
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
                                className={`relative px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                                  selected ? 'text-white' : 'text-zinc-600 hover:text-[#101116]'
                                }`}
                              >
                                {selected && (
                                  <motion.span
                                    layoutId="mode-filter-active"
                                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                    className="absolute inset-0 bg-[#101116]"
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
                          className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wider border transition-colors whitespace-nowrap ${
                            openOnly
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'bg-white border-[#CECBC2] text-zinc-700 hover:border-[#101116] hover:text-[#101116]'
                          }`}
                        >
                          Open Only ({openTournamentsCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFreeOnly((prev) => !prev)}
                          aria-pressed={freeOnly}
                          className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wider border transition-colors whitespace-nowrap ${
                            freeOnly
                              ? 'bg-[#E11D1D] border-[#E11D1D] text-white'
                              : 'bg-white border-[#CECBC2] text-zinc-700 hover:border-[#101116] hover:text-[#101116]'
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
                      className="px-4 py-3 bg-rose-50 border border-rose-300 text-xs font-medium text-rose-800"
                    >
                      Unable to load tournaments: {tournamentsError}
                    </div>
                  )}

                  {loadingTournaments ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="h-96 bg-white border border-[#DCD8CE] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredTournaments.length === 0 ? (
                    <div className="bg-white border border-[#D4D0C6] p-12 text-center max-w-2xl mx-auto">
                      <h3 className="font-display text-3xl font-bold uppercase text-[#101116] mb-1">
                        {tournaments.length === 0
                          ? 'No Tournaments Scheduled Yet'
                          : 'No Lobbies Match Your Filters'}
                      </h3>
                      <p className="text-sm text-zinc-600 leading-relaxed mb-6">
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
                            className="clip-angled-sm inline-flex items-center gap-2 px-5 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-60"
                          >
                            <Sparkles className="w-4 h-4" />
                            {seedingFromEmpty ? 'Publishing...' : 'Load 4 Sample Tournaments'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('organizer')}
                            className="px-5 py-2.5 bg-[#101116] hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                          >
                            Open Organizer Console
                          </button>
                        </div>
                      ) : tournaments.length === 0 && !user ? (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={handleSignIn}
                            className="clip-angled-sm px-5 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors"
                          >
                            Sign In as Player
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrganizerLoginOpen(true)}
                            className="px-5 py-2.5 bg-[#101116] hover:bg-zinc-800 text-xs font-bold uppercase tracking-wider text-white transition-colors"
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
                          className="px-5 py-2.5 bg-[#101116] hover:bg-[#E11D1D] text-xs font-bold uppercase tracking-wider text-white transition-colors"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  ) : boardView === 'list' ? (
                    /* Stark White Pro Schedule List View */
                    <div className="bg-white border border-[#D4D0C6] divide-y divide-[#E7E4DC]">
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
                            className="p-4 sm:p-5 hover:bg-[#FAF9F6] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                              <div
                                onClick={() => setSelectedTournament(t)}
                                className="w-20 h-13 overflow-hidden bg-[#101116] shrink-0 cursor-pointer hidden sm:block"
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
                                    className={`inline-flex items-center gap-1.5 uppercase font-bold ${
                                      myReg
                                        ? myReg.status === 'confirmed'
                                          ? 'text-emerald-700'
                                          : 'text-amber-700'
                                        : isOpen
                                          ? 'text-emerald-700'
                                          : t.status === 'live'
                                            ? 'text-[#E11D1D]'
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
                                  <span className="text-zinc-400">·</span>
                                  <span className="text-zinc-600">
                                    {formatScheduleDate(t.scheduledAt)}
                                  </span>
                                  <span className="text-zinc-400">·</span>
                                  <span className="text-zinc-700 font-semibold">
                                    {t.mode} · {t.mapName}
                                  </span>
                                  {closesIn && (
                                    <>
                                      <span className="text-zinc-400">·</span>
                                      <span className="text-[#B45309] font-semibold">
                                        Closes in {closesIn}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <h3
                                  onClick={() => setSelectedTournament(t)}
                                  className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-tight text-[#101116] hover:text-[#E11D1D] cursor-pointer truncate leading-none mt-1 transition-colors"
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
                                  <span className="font-bold text-[#101116]">
                                    {formatInr(t.prizePool)}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-zinc-500">
                                    Entry
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      t.entryFee === 0 ? 'text-emerald-700' : 'text-[#E11D1D]'
                                    }`}
                                  >
                                    {formatInr(t.entryFee)}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-zinc-500">
                                    Slots
                                  </span>
                                  <span className="font-semibold text-zinc-800">
                                    {t.registeredSlots}/{t.maxSlots}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTournament(t)}
                                  className="px-3.5 py-2 border border-[#CECBC2] hover:border-[#101116] text-xs font-bold uppercase tracking-wider text-[#101116] transition-colors"
                                >
                                  Details
                                </button>
                                {myReg ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('entries')}
                                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                                  >
                                    My Slot
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!isOpen}
                                    onClick={() => void handleOpenRegistration(t)}
                                    className="clip-angled-sm px-4 py-2 bg-[#101116] hover:bg-[#E11D1D] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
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
                    /* Stark White Editorial Tournament Card Grid */
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
                              duration: 0.25,
                              delay: Math.min(cardIndex * 0.04, 0.16),
                              ease: EASE_SHARP,
                            }}
                            className="group bg-white border border-[#D4D0C6] hover:border-[#101116] hover:shadow-[0_14px_34px_rgba(16,17,22,0.09)] overflow-hidden flex flex-col transition-all duration-200"
                          >
                            {/* Vibrant Unobstructed 16:9 Map Artwork */}
                            <div
                              onClick={() => setSelectedTournament(t)}
                              className="relative aspect-[16/9] overflow-hidden bg-[#101116] cursor-pointer"
                            >
                              <MediaImage
                                src={MAP_IMAGES[t.mapImageKey]}
                                alt={`${t.title} — ${t.mapName}`}
                                fallbackLabel={t.mapName}
                                className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
                              />
                              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                                <span className="px-2.5 py-1 bg-[#101116]/90 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                                  {t.mode} · {t.mapName}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                                    myReg
                                      ? myReg.status === 'confirmed'
                                        ? 'bg-emerald-700 text-white'
                                        : myReg.status === 'rejected'
                                          ? 'bg-rose-700 text-white'
                                          : 'bg-[#101116] text-[#F5B800]'
                                      : isOpen
                                        ? 'bg-emerald-700 text-white'
                                        : t.status === 'live'
                                          ? 'bg-[#E11D1D] text-white'
                                          : 'bg-[#101116]/90 text-zinc-300'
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

                            {/* Stark Editorial Card Body */}
                            <div className="p-5 flex-1 flex flex-col">
                              <p className="font-mono tabular-nums text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                                {t.gameVersion} · {formatScheduleDate(t.scheduledAt)}
                              </p>
                              <h3
                                onClick={() => setSelectedTournament(t)}
                                className="font-display text-3xl font-bold uppercase tracking-tight text-[#101116] group-hover:text-[#E11D1D] transition-colors leading-[0.95] cursor-pointer mb-4"
                              >
                                {t.title}
                              </h3>

                              <div className="grid grid-cols-3 border-t border-b border-[#E7E4DC] divide-x divide-[#E7E4DC] py-3 mb-4">
                                <div className="pr-2">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Prize Pool
                                  </p>
                                  <p className="font-mono tabular-nums text-sm font-bold text-[#101116] mt-0.5">
                                    {formatInr(t.prizePool)}
                                  </p>
                                </div>
                                <div className="px-2.5">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Entry Fee
                                  </p>
                                  <p
                                    className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
                                      t.entryFee === 0 ? 'text-emerald-700' : 'text-[#E11D1D]'
                                    }`}
                                  >
                                    {formatInr(t.entryFee)}
                                  </p>
                                </div>
                                <div className="pl-2.5">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Per Kill
                                  </p>
                                  <p className="font-mono tabular-nums text-sm font-bold text-zinc-700 mt-0.5">
                                    {t.perKillReward > 0 ? formatInr(t.perKillReward) : '—'}
                                  </p>
                                </div>
                              </div>

                              <div className="mb-5">
                                <div className="flex items-center justify-between text-xs mb-1.5">
                                  <span className="font-medium text-zinc-600">
                                    {closesIn ? (
                                      <span className="inline-flex items-center gap-1 text-[#B45309] font-mono text-[11px] font-semibold">
                                        <Clock className="w-3 h-3" />
                                        Closes in {closesIn}
                                      </span>
                                    ) : (
                                      `${Math.max(0, t.maxSlots - t.registeredSlots)} slots remaining`
                                    )}
                                  </span>
                                  <span className="font-mono tabular-nums font-bold text-[#101116]">
                                    {t.registeredSlots}/{t.maxSlots}
                                  </span>
                                </div>
                                <div className="h-[4px] w-full bg-[#E6E3DA] overflow-hidden">
                                  <motion.div
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: fillPercent / 100 }}
                                    transition={{ duration: 0.42, ease: EASE_SHARP }}
                                    className={`h-full w-full origin-left ${
                                      !isOpen || fillPercent >= 100 ? 'bg-zinc-400' : 'bg-[#E11D1D]'
                                    }`}
                                  />
                                </div>
                              </div>

                              <div className="mt-auto flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTournament(t)}
                                  className="flex-1 py-2.5 px-3 border border-[#CECBC2] hover:border-[#101116] text-xs font-bold uppercase tracking-wider text-[#101116] transition-colors whitespace-nowrap"
                                >
                                  Details
                                </button>
                                {myReg ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('entries')}
                                    className="flex-1 py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
                                  >
                                    My Slot
                                  </button>
                                ) : (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.98 }}
                                    disabled={!isOpen}
                                    onClick={() => void handleOpenRegistration(t)}
                                    className="clip-angled-sm flex-1 py-2.5 px-3 bg-[#101116] hover:bg-[#E11D1D] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap disabled:bg-zinc-200 disabled:text-zinc-500 disabled:cursor-not-allowed"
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
                </div>
              </section>

              {/* SECTION 3: HALL OF CHAMPIONS & VERIFIED UPI PAYOUTS (DARK JET) */}
              <section className="bg-[#0B0C10] text-white border-t-2 border-[#E11D1D] py-12 sm:py-16 bg-championship-stripes">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
                  {/* Section Header + Payout Ledger Summary */}
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#22242E]">
                    <div>
                      <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5B800] mb-1">
                        <span className="w-5 h-[2px] bg-[#F5B800]" />
                        Verified Match Results & Settlement Ledger
                      </p>
                      <h2 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-tight text-white leading-[0.88]">
                        Hall of Champions & Payouts
                      </h2>
                    </div>

                    <div className="grid grid-cols-3 gap-4 sm:gap-7 bg-[#121319] border border-[#242630] px-4 sm:px-6 py-3.5 shrink-0">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          {totalDisbursedPrize > 0 ? 'Verified Paid' : 'Season Pool'}
                        </p>
                        <p className="font-display text-2xl sm:text-3xl font-bold leading-none text-[#F5B800] mt-1 tabular-nums">
                          {formatInr(totalDisbursedPrize > 0 ? totalDisbursedPrize : totalPrizePool)}
                        </p>
                      </div>
                      <div className="border-l border-[#242630] pl-4 sm:pl-6">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          Champions
                        </p>
                        <p className="font-display text-2xl sm:text-3xl font-bold leading-none text-white mt-1 tabular-nums">
                          {champions.length}
                        </p>
                      </div>
                      <div className="border-l border-[#242630] pl-4 sm:pl-6">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          UPI Payout
                        </p>
                        <p className="font-display text-2xl sm:text-3xl font-bold leading-none text-emerald-400 mt-1 whitespace-nowrap">
                          ≤ 2 HRS
                        </p>
                      </div>
                    </div>
                  </div>

                  {loadingChampions ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="h-44 bg-[#121319] border border-[#23252E] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : champions.length > 0 ? (
                    /* Live Recorded Champions & Verified Payout Cards */
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {champions.map((champ, idx) => (
                        <motion.article
                          key={champ.id}
                          initial={{ opacity: 0, y: 10 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.15 }}
                          transition={{
                            duration: 0.24,
                            delay: Math.min(idx * 0.05, 0.2),
                            ease: EASE_SHARP,
                          }}
                          className={`bg-[#121319] border p-5 flex flex-col justify-between gap-4 transition-colors ${
                            idx === 0
                              ? 'border-[#F5B800]/75'
                              : 'border-[#252731] hover:border-[#3A3D4A]'
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${
                                  idx === 0
                                    ? 'bg-[#F5B800] text-[#08080A]'
                                    : 'bg-[#1D1F28] text-zinc-200'
                                }`}
                              >
                                <Crown className="w-3 h-3" />#{String(idx + 1).padStart(2, '0')} ·{' '}
                                {champ.scoreLabel}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                <BadgeCheck className="w-3.5 h-3.5" />
                                {champ.tournamentCompleted ? 'UPI Settled' : 'Verified Winner'}
                              </span>
                            </div>

                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                {champ.roundName} · {champ.mode} · {champ.mapName}
                              </p>
                              <h3 className="font-display text-3xl font-bold uppercase tracking-tight text-white leading-none mt-1">
                                {champ.winnerName}
                              </h3>
                              <p className="text-xs text-zinc-400 mt-1 truncate">
                                {champ.tournamentTitle}
                              </p>
                            </div>
                          </div>

                          <div className="pt-3.5 border-t border-[#22242E] flex items-center justify-between gap-3">
                            <div>
                              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                Lobby Prize Pool
                              </p>
                              <p className="font-mono tabular-nums text-sm font-bold text-[#F5B800]">
                                {formatInr(champ.prizePool)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setScheduleTournamentId(champ.tournamentId);
                                setActiveTab('brackets');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:text-[#F5B800] transition-colors"
                            >
                              Match Bracket
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.article>
                      ))}
                    </div>
                  ) : (
                    /* Zero-Fake-Data Live Season Board — Top Prize Bounties + Payout Guarantee */
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                      {/* Left 7 Cols: Top Prize Titles Up For Grabs */}
                      <div className="lg:col-span-7 bg-[#121319] border border-[#242630] flex flex-col">
                        <div className="px-5 py-3.5 bg-[#161820] border-b border-[#242630] flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F5B800]">
                            <Crown className="w-3.5 h-3.5" />
                            Season Titles Up For Grabs
                          </span>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                            Winners Auto-Sync From Brackets
                          </span>
                        </div>

                        {topBountyTournaments.length > 0 ? (
                          <div className="divide-y divide-[#1E202A] flex-1">
                            {topBountyTournaments.map((t, idx) => (
                              <div
                                key={t.id}
                                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#161820] transition-colors"
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <span
                                    className={`w-8 h-8 flex items-center justify-center font-mono text-xs font-bold shrink-0 ${
                                      idx === 0
                                        ? 'bg-[#F5B800] text-[#08080A]'
                                        : 'bg-[#1D1F29] text-zinc-300'
                                    }`}
                                  >
                                    0{idx + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                      {t.mode} · {t.mapName} · Entry {formatInr(t.entryFee)}
                                    </p>
                                    <h3 className="font-display text-2xl font-bold uppercase tracking-tight text-white leading-none mt-0.5 truncate">
                                      {t.title}
                                    </h3>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                                  <div className="text-left sm:text-right">
                                    <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                      Prize Pool
                                    </p>
                                    <p className="font-mono tabular-nums text-base font-bold text-[#F5B800]">
                                      {formatInr(t.prizePool)}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedTournament(t)}
                                    className="px-3.5 py-2 border border-[#2F3240] hover:border-[#F5B800] text-xs font-bold uppercase tracking-wider text-zinc-100 hover:text-[#F5B800] transition-colors whitespace-nowrap"
                                  >
                                    Inspect →
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-8 text-center text-xs text-zinc-400">
                            As soon as tournaments conclude, verified Booyah champions and UPI
                            payout totals appear here automatically.
                          </div>
                        )}
                      </div>

                      {/* Right 5 Cols: Verified UPI Payout Proof Guarantee */}
                      <div className="lg:col-span-5 relative bg-[#121319] border border-[#242630] border-l-4 border-l-[#F5B800] overflow-hidden flex flex-col justify-between">
                        <div className="absolute inset-0">
                          <MediaImage
                            src={SHOWCASE_BANNERS.arenaStage}
                            alt="Inferno Arena stage"
                            fallbackLabel="Arena Stage"
                            className="w-full h-full object-cover opacity-20"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E13] via-[#0D0E13]/85 to-[#0D0E13]/70" />
                        </div>

                        <div className="relative z-10 p-6 flex flex-col justify-between h-full gap-5">
                          <div className="space-y-3">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                              <BadgeCheck className="w-4 h-4" />
                              100% Transparent Payout Protocol
                            </span>
                            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white leading-[0.92]">
                              Win The Lobby. Get Paid In 2 Hours.
                            </h3>
                            <ul className="space-y-2.5 text-xs text-zinc-300 pt-1">
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">01.</span>
                                <span>
                                  Squads submit end-of-match scoreboard screenshots after Booyah or
                                  elimination.
                                </span>
                              </li>
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">02.</span>
                                <span>
                                  Admins verify registered Free Fire UIDs and publish winners live
                                  to this Hall of Champions.
                                </span>
                              </li>
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">03.</span>
                                <span>
                                  Prize money is sent directly via UPI and payout receipts are
                                  posted in our official WhatsApp group.
                                </span>
                              </li>
                            </ul>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-2">
                            <a
                              href={COMMUNITY_CONTACT.whatsappGroupUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="clip-angled-sm inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              View Payout Proofs on WhatsApp
                            </a>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('organizer')}
                                className="px-3.5 py-2.5 border border-[#F5B800]/50 text-[#F5B800] hover:bg-[#F5B800] hover:text-[#08080A] text-xs font-bold uppercase tracking-wider transition-colors"
                              >
                                Record Winners
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* SECTION 4: CRISP WARM-IVORY FAIR-PLAY, ARSENAL & ARENA STRIP */}
              <section className="bg-[#F4F2EC] text-[#101116] border-t border-[#DCD8CE] py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  {/* Left 6 Cols: Fair-Play & Verified Settlements Spec */}
                  <div className="lg:col-span-6 space-y-6">
                    <div>
                      <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#E11D1D] mb-1">
                        <span className="w-5 h-[2px] bg-[#E11D1D]" />
                        Competitive Integrity Standard
                      </p>
                      <h2 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-[#101116] leading-[0.9]">
                        Fair-Play & Verified UPI Payouts
                      </h2>
                    </div>

                    <div className="grid grid-cols-2 border-t-2 border-[#101116] pt-5 gap-x-6 gap-y-5">
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          01 · Devices
                        </p>
                        <p className="text-sm font-bold text-[#101116] mt-0.5">
                          Mobile & Tablet Only
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          02 · Weapon Balance
                        </p>
                        <p className="text-sm font-bold text-[#101116] mt-0.5">
                          Gun Attributes OFF
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          03 · Custom Room Drop
                        </p>
                        <p className="text-sm font-bold text-[#101116] mt-0.5">
                          T-10m Auto & My Entries
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                          04 · Prize Settlement
                        </p>
                        <p className="text-sm font-bold text-[#101116] mt-0.5">
                          Direct UPI Within 2 Hours
                        </p>
                      </div>
                    </div>

                    {completedTournaments.length > 0 && (
                      <div className="px-4 py-3 bg-white border border-[#D4D0C6] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-mono font-bold uppercase text-emerald-700">
                          <Trophy className="w-4 h-4" />
                          {completedTournaments.length} Completed ·{' '}
                          {formatInr(completedTournaments.reduce((s, t) => s + t.prizePool, 0))}{' '}
                          Disbursed
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('brackets')}
                          className="font-bold uppercase text-[#101116] hover:text-[#E11D1D]"
                        >
                          View Results →
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab('rules')}
                        className="clip-angled-sm inline-flex items-center gap-2 px-5 py-3 bg-[#101116] hover:bg-[#E11D1D] text-xs font-bold uppercase tracking-wider text-white transition-colors"
                      >
                        Official Rulebook & FFWS Matrix
                        <ArrowUpRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Right 6 Cols: Crisp Full-Color Pro Arsenal & Arena Stage Editorial Photos */}
                  <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-white border border-[#D4D0C6] overflow-hidden">
                      <div className="aspect-[4/3] overflow-hidden bg-[#101116]">
                        <MediaImage
                          src={SHOWCASE_BANNERS.gunsArsenal}
                          alt="Competitive Free Fire weapon arsenal"
                          fallbackLabel="Pro Arsenal"
                          className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                        />
                      </div>
                      <div className="p-3.5 border-t border-[#E7E4DC]">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E11D1D]">
                          Standardized Gear
                        </p>
                        <p className="font-display text-xl font-bold uppercase text-[#101116] leading-tight mt-0.5">
                          Skill-First Custom Rooms
                        </p>
                      </div>
                    </div>

                    <div className="bg-white border border-[#D4D0C6] overflow-hidden">
                      <div className="aspect-[4/3] overflow-hidden bg-[#101116]">
                        <MediaImage
                          src={SHOWCASE_BANNERS.arenaStage}
                          alt="Inferno Arena competitive LAN stage"
                          fallbackLabel="Arena Stage"
                          className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                        />
                      </div>
                      <div className="p-3.5 border-t border-[#E7E4DC]">
                        <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E11D1D]">
                          Verified Lobbies
                        </p>
                        <p className="font-display text-xl font-bold uppercase text-[#101116] leading-tight mt-0.5">
                          Live Brackets & Rosters
                        </p>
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
              transition={{ duration: 0.18, ease: EASE_SHARP }}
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
              transition={{ duration: 0.18, ease: EASE_SHARP }}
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
              transition={{ duration: 0.18, ease: EASE_SHARP }}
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
              transition={{ duration: 0.18, ease: EASE_SHARP }}
            >
              <OrganizerConsole user={user} tournaments={tournaments} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Unified Official Support & Jet Obsidian Footer */}
      <footer className="border-t-2 border-[#E11D1D] bg-[#08080A] pt-10 pb-24 md:pb-10 text-zinc-400">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-8 border-b border-[#1E2027] items-center">
            <div className="lg:col-span-6 space-y-1.5">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#F5B800]">
                Official Community & Support Desk
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white leading-none">
                Inferno Arena WhatsApp Group
              </h2>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-lg">
                Instant room drops, slot verifications, bracket updates, and UPI payout proofs
                posted directly by tournament admins.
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
                      className="text-zinc-100 hover:text-[#F5B800] transition-colors"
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
                className="clip-angled-sm inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                Join WhatsApp Group
                <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
            <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
              INFERNO <span className="text-[#E11D1D]">ARENA</span>{' '}
              <span className="font-mono text-[10px] tracking-[0.22em] text-zinc-500 ml-2">
                PLAY ◆ FIGHT ◆ WIN
              </span>
            </span>
            <div className="flex flex-wrap items-center justify-center gap-5">
              <button
                type="button"
                onClick={() => setActiveTab('tournaments')}
                className="hover:text-white transition-colors"
              >
                Tournaments
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('brackets')}
                className="hover:text-white transition-colors"
              >
                Brackets
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('entries')}
                className="hover:text-white transition-colors"
              >
                My Entries
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rules')}
                className="hover:text-white transition-colors"
              >
                Rules
              </button>
              <button
                type="button"
                onClick={() => setOrganizerLoginOpen(true)}
                className="text-[#F5B800] hover:text-white font-semibold transition-colors whitespace-nowrap"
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
