import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  LayoutGrid,
  List,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  formatAuthError,
  formatUserError,
  resolveRedirectSignIn,
  signInOrganizerWithCredentials,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  adminDeleteTournament,
  adminPurgeSampleTournaments,
  adminRefreshExpiredTournaments,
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
  formatLiveCountdown,
  formatScheduleDate,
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
import { InstallAppPrompt } from './components/InstallAppPrompt';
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

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'entries' || tab === 'brackets' || tab === 'rules' || tab === 'tournaments') {
        return tab;
      }
    }
    return 'tournaments';
  });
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
  const [organizerStartSection, setOrganizerStartSection] = useState<
    'registrations' | 'tournaments' | 'create'
  >('tournaments');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingTournamentId, setDeletingTournamentId] = useState<string | null>(null);
  const [refreshingDates, setRefreshingDates] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  // Live 1-second clock for real-time match & registration countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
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
          if (adminFlag) {
            void adminPurgeSampleTournaments().catch(() => {});
          }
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

  const handleOrganizerCredentialLogin = async (
    organizerId: string,
    password: string
  ): Promise<'signed_in' | 'verified_needs_google' | 'invalid'> => {
    const result = await signInOrganizerWithCredentials(organizerId, password);
    if (result.status === 'signed_in' && result.user) {
      setIsAdmin(true);
      void adminPurgeSampleTournaments().catch(() => {});
      setOrganizerLoginOpen(false);
      setActiveTab('organizer');
      return 'signed_in';
    }
    if (result.status === 'verified_needs_google' && user && isAdmin) {
      setOrganizerLoginOpen(false);
      setActiveTab('organizer');
      return 'signed_in';
    }
    return result.status;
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

  const handleOpenCreateTournament = () => {
    setOrganizerStartSection('create');
    setActiveTab('organizer');
  };

  const handleDeleteTournamentFromBoard = async (tournamentId: string) => {
    setDeletingTournamentId(tournamentId);
    setAuthNotice(null);
    try {
      await adminDeleteTournament(tournamentId);
      setConfirmDeleteId(null);
      if (selectedTournament?.id === tournamentId) {
        setSelectedTournament(null);
      }
    } catch (err) {
      setAuthNotice(formatUserError(err, 'Could not delete tournament.'));
    } finally {
      setDeletingTournamentId(null);
    }
  };

  const handleRefreshExpiredDates = async () => {
    if (!user || !isAdmin) return;
    setRefreshingDates(true);
    setAuthNotice(null);
    try {
      const updated = await adminRefreshExpiredTournaments(tournaments);
      if (updated > 0) {
        setAuthNotice(`Updated ${updated} expired lobbies to fresh upcoming dates with live countdowns.`);
      }
    } catch (err) {
      setAuthNotice(formatUserError(err, 'Could not refresh tournament dates.'));
    } finally {
      setRefreshingDates(false);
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

  const expiredOpenCount = useMemo(
    () =>
      tournaments.filter(
        (t) =>
          t.status === 'open' &&
          t.registeredSlots < t.maxSlots &&
          !isTournamentRegistrationOpen(t, nowMs)
      ).length,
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
              {/* TOP HERO — Official Inferno Arena Banner + Live Command Dock (KEPT INTACT) */}
              <section className="bg-[#08080A] border-b-2 border-[#E11D1D]">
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

                    <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          if (firstOpenLobby) {
                            void handleOpenRegistration(firstOpenLobby);
                          } else if (isAdmin) {
                            handleOpenCreateTournament();
                          } else {
                            document
                              .getElementById('tournament-board')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }
                        }}
                        className="clip-angled inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 bg-[#E11D1D] hover:bg-[#C81818] text-xs sm:text-sm font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
                      >
                        {firstOpenLobby ? (
                          <>
                            Register Next
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </>
                        ) : isAdmin ? (
                          <>
                            <Plus className="w-4 h-4 shrink-0" />
                            Create Tournament
                          </>
                        ) : (
                          <>
                            Browse Lobbies
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </>
                        )}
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

              {/* MIDDLE PART 1: SEAMLESS DARK CRIMSON & GOLD TOURNAMENT ARENA */}
              <section
                id="tournament-board"
                className="bg-[#0A0B0F] bg-arena-grid text-white py-10 sm:py-14"
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
                  {/* Expired Lobbies Quick-Action Notice (for Admin / Owner) */}
                  {!loadingTournaments && expiredOpenCount > 0 && (
                    <div className="px-4 py-3 bg-[#14151C] border border-[#F5B800]/35 border-l-4 border-l-[#F5B800] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2.5 text-zinc-200">
                        <CalendarClock className="w-4 h-4 text-[#F5B800] shrink-0" />
                        <span>
                          <strong className="text-white">{expiredOpenCount}</strong> scheduled{' '}
                          {expiredOpenCount === 1 ? 'lobby has' : 'lobbies have'} past dates — roll
                          them forward to upcoming times to activate live countdowns & registration.
                        </span>
                      </div>
                      {isAdmin ? (
                        <button
                          type="button"
                          disabled={refreshingDates}
                          onClick={() => void handleRefreshExpiredDates()}
                          className="clip-angled-sm inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#F5B800] hover:bg-[#E0A800] text-[#08080A] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${refreshingDates ? 'animate-spin' : ''}`}
                          />
                          {refreshingDates ? 'Updating Dates...' : 'Roll Forward to Upcoming'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setOrganizerLoginOpen(true)}
                          className="px-3.5 py-1.5 border border-[#F5B800]/50 text-[#F5B800] hover:bg-[#F5B800] hover:text-[#08080A] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                        >
                          Organizer Login to Update
                        </button>
                      )}
                    </div>
                  )}

                  {/* Section Header & Filter Bar */}
                  <div className="flex flex-col gap-4 pb-5 border-b border-[#22242E]">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                      <div>
                        <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#E11D1D] mb-1">
                          <span className="w-5 h-[2px] bg-[#E11D1D]" />
                          Free Fire & Free Fire MAX · Official Schedule
                        </p>
                        <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-white leading-[0.9]">
                          Upcoming Tournaments
                        </h1>
                      </div>

                      {/* Search + Grid/List Toggle + Admin Create */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={handleOpenCreateTournament}
                            className="clip-angled-sm inline-flex items-center gap-1.5 px-4 py-2 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Create Tournament
                          </button>
                        )}
                        <div className="relative flex-1 sm:flex-initial">
                          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search map or tournament..."
                            className="w-full sm:w-60 pl-9 pr-3 py-2 bg-[#121319] border border-[#262834] focus:border-[#E11D1D] focus:outline-none text-xs text-white placeholder:text-zinc-500 transition-colors"
                          />
                        </div>

                        <div
                          className="inline-flex items-center p-1 bg-[#121319] border border-[#262834] shrink-0"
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
                                ? 'bg-[#E11D1D] text-white'
                                : 'text-zinc-400 hover:text-white'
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
                                ? 'bg-[#E11D1D] text-white'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            <List className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Format Tabs + Quick Toggles */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div
                        className="flex items-center gap-1 p-1 bg-[#121319] border border-[#262834] overflow-x-auto"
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
                                  selected ? 'text-white' : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {selected && (
                                  <motion.span
                                    layoutId="mode-filter-active"
                                    transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                                    className="absolute inset-0 bg-[#E11D1D]"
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
                              ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                              : 'bg-[#121319] border-[#262834] text-zinc-400 hover:border-zinc-500 hover:text-white'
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
                              ? 'bg-[#F5B800]/15 border-[#F5B800] text-[#F5B800]'
                              : 'bg-[#121319] border-[#262834] text-zinc-400 hover:border-zinc-500 hover:text-white'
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
                      className="px-4 py-3 bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300"
                    >
                      Unable to load tournaments: {tournamentsError}
                    </div>
                  )}

                  {loadingTournaments ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {[1, 2, 3].map((n) => (
                        <div
                          key={n}
                          className="h-96 bg-[#121319] border border-[#242630] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredTournaments.length === 0 ? (
                    <div className="bg-[#121319] border border-[#242630] p-12 text-center max-w-2xl mx-auto">
                      <h3 className="font-display text-3xl font-bold uppercase text-white mb-1">
                        {tournaments.length === 0
                          ? 'No Tournaments Scheduled Yet'
                          : 'No Lobbies Match Your Filters'}
                      </h3>
                      <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                        {tournaments.length === 0
                          ? isAdmin
                            ? 'Only tournaments you publish will appear here. Create your first live Free Fire tournament now.'
                            : 'No live tournaments are open right now. New Inferno Arena lobbies will appear here as soon as the organizer publishes them.'
                          : 'Try clearing Open Only / Free Entry or switching back to All formats.'}
                      </p>
                      {tournaments.length === 0 && isAdmin ? (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={handleOpenCreateTournament}
                            className="clip-angled-sm inline-flex items-center gap-2 px-5 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            Create Tournament
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOrganizerStartSection('tournaments');
                              setActiveTab('organizer');
                            }}
                            className="px-5 py-2.5 bg-[#1B1D26] hover:bg-[#262936] text-xs font-bold uppercase tracking-wider text-white transition-colors"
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
                            className="px-5 py-2.5 bg-[#1B1D26] hover:bg-[#262936] text-xs font-bold uppercase tracking-wider text-white transition-colors"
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
                          className="clip-angled-sm px-5 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors"
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  ) : boardView === 'list' ? (
                    /* Dark Pro Schedule List View */
                    <div className="bg-[#121319] border border-[#242630] divide-y divide-[#1E2029]">
                      {filteredTournaments.map((t) => {
                        const myReg = myRegByTournamentId[t.id] ?? null;
                        const isOpen = isTournamentRegistrationOpen(t, nowMs);
                        const liveClock = isOpen ? formatLiveCountdown(t.scheduledAt, nowMs) : null;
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
                            className="p-4 sm:p-5 hover:bg-[#171922] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                              <div
                                onClick={() => setSelectedTournament(t)}
                                className="w-20 h-13 overflow-hidden bg-[#0A0B0F] border border-[#262834] shrink-0 cursor-pointer hidden sm:block"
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
                                          ? 'text-emerald-400'
                                          : 'text-[#F5B800]'
                                        : isOpen
                                          ? 'text-emerald-400'
                                          : t.status === 'live'
                                            ? 'text-[#E11D1D]'
                                            : 'text-zinc-500'
                                    }`}
                                  >
                                    {(isOpen || t.status === 'live') && !myReg && (
                                      <StatusDot
                                        tone={t.status === 'live' ? 'live' : 'open'}
                                        pulse={isOpen || t.status === 'live'}
                                      />
                                    )}
                                    {statusText}
                                  </span>
                                  <span className="text-zinc-600">·</span>
                                  <span className="text-zinc-300">
                                    {t.mode} · {t.mapName}
                                  </span>
                                  <span className="text-zinc-600">·</span>
                                  {liveClock ? (
                                    <span className="text-[#F5B800] font-semibold tabular-nums">
                                      Starts in {liveClock}
                                    </span>
                                  ) : (
                                    <span className="text-zinc-500">
                                      {formatScheduleDate(t.scheduledAt)}
                                    </span>
                                  )}
                                </div>
                                <h3
                                  onClick={() => setSelectedTournament(t)}
                                  className="font-display text-2xl sm:text-[26px] font-bold uppercase tracking-tight text-white hover:text-[#F5B800] cursor-pointer truncate leading-none mt-1 transition-colors"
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
                                  <span className="font-bold text-[#F5B800]">
                                    {formatInr(t.prizePool)}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-zinc-500">
                                    Entry
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      t.entryFee === 0 ? 'text-emerald-400' : 'text-white'
                                    }`}
                                  >
                                    {formatInr(t.entryFee)}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[10px] uppercase text-zinc-500">
                                    Slots
                                  </span>
                                  <span className="font-semibold text-zinc-200">
                                    {t.registeredSlots}/{t.maxSlots}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTournament(t)}
                                  className="px-3.5 py-2 border border-[#2C2E3B] hover:border-zinc-400 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:text-white transition-colors"
                                >
                                  Details
                                </button>
                                {myReg ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('entries')}
                                    className="px-4 py-2 bg-emerald-600/20 border border-emerald-500/45 text-xs font-bold uppercase tracking-wider text-emerald-300 transition-colors"
                                  >
                                    My Slot
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!isOpen}
                                    onClick={() => void handleOpenRegistration(t)}
                                    className="clip-angled-sm px-4 py-2 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:bg-[#1E2029] disabled:text-zinc-500 disabled:cursor-not-allowed"
                                  >
                                    {isOpen ? 'Register' : 'Closed'}
                                  </button>
                                )}
                                {isAdmin && (
                                  confirmDeleteId === t.id ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={deletingTournamentId === t.id}
                                        onClick={() => void handleDeleteTournamentFromBoard(t.id)}
                                        className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-60"
                                      >
                                        {deletingTournamentId === t.id ? 'Deleting...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2.5 py-2 border border-[#2C2E3B] text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(t.id)}
                                      className="inline-flex items-center gap-1 px-3 py-2 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-xs font-bold uppercase tracking-wider text-rose-300 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Delete
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    /* Dark Championship Tournament Card Grid */
                    <div
                      className={`grid grid-cols-1 md:grid-cols-2 gap-5 ${
                        filteredTournaments.length === 4 || filteredTournaments.length === 2
                          ? ''
                          : 'lg:grid-cols-3'
                      }`}
                    >
                      {filteredTournaments.map((t, cardIndex) => {
                        const myReg = myRegByTournamentId[t.id] ?? null;
                        const fillPercent = Math.min(
                          100,
                          Math.round((t.registeredSlots / Math.max(1, t.maxSlots)) * 100)
                        );
                        const isOpen = isTournamentRegistrationOpen(t, nowMs);
                        const liveClock = isOpen ? formatLiveCountdown(t.scheduledAt, nowMs) : null;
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
                            className="group bg-[#121319] border border-[#242630] hover:border-[#E11D1D]/75 overflow-hidden flex flex-col transition-colors duration-200"
                          >
                            {/* Vivid 16:9 Map Artwork + Crown Gold Prize Tag */}
                            <div
                              onClick={() => setSelectedTournament(t)}
                              className="relative aspect-[16/9] overflow-hidden bg-[#0A0B0F] cursor-pointer"
                            >
                              <MediaImage
                                src={MAP_IMAGES[t.mapImageKey]}
                                alt={`${t.title} — ${t.mapName}`}
                                fallbackLabel={t.mapName}
                                className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
                              />
                              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#121319] to-transparent" />

                              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                                <span className="px-2.5 py-1 bg-[#08080A]/88 border border-white/10 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-100">
                                  {t.mode} · {t.mapName}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                                    myReg
                                      ? myReg.status === 'confirmed'
                                        ? 'bg-emerald-600 text-white'
                                        : myReg.status === 'rejected'
                                          ? 'bg-rose-600 text-white'
                                          : 'bg-[#08080A]/90 border border-[#F5B800]/50 text-[#F5B800]'
                                      : isOpen
                                        ? 'bg-emerald-600 text-white'
                                        : t.status === 'live'
                                          ? 'bg-[#E11D1D] text-white'
                                          : 'bg-[#08080A]/88 border border-white/10 text-zinc-400'
                                  }`}
                                >
                                  {(isOpen || t.status === 'live') && !myReg && (
                                    <StatusDot
                                      tone={t.status === 'live' ? 'live' : 'open'}
                                      pulse={isOpen || t.status === 'live'}
                                    />
                                  )}
                                  {statusText}
                                </span>
                              </div>

                              {/* Bottom-Right Prize Pool Callout */}
                              <div className="absolute bottom-2.5 right-3 px-2.5 py-1 bg-[#08080A]/92 border border-[#F5B800]/45 font-mono text-xs font-bold text-[#F5B800] tabular-nums">
                                PRIZE {formatInr(t.prizePool)}
                              </div>
                            </div>

                            {/* Card Body */}
                            <div className="p-5 flex-1 flex flex-col">
                              <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-[11px] uppercase tracking-wider text-zinc-400 mb-1">
                                <span>{t.gameVersion}</span>
                                <span className="text-zinc-500">
                                  {formatScheduleDate(t.scheduledAt)}
                                </span>
                              </div>

                              <h3
                                onClick={() => setSelectedTournament(t)}
                                className="font-display text-3xl font-bold uppercase tracking-tight text-white group-hover:text-[#F5B800] transition-colors leading-[0.95] cursor-pointer mb-3.5"
                              >
                                {t.title}
                              </h3>

                              {/* Live Countdown / Status Strip */}
                              {liveClock ? (
                                <div className="mb-4 px-3 py-2 bg-[#0B0C10] border border-[#242630] flex items-center justify-between text-[11px] font-mono">
                                  <span className="inline-flex items-center gap-1.5 text-zinc-400 uppercase">
                                    <Clock className="w-3.5 h-3.5 text-[#F5B800]" />
                                    Starts In
                                  </span>
                                  <span className="font-bold text-[#F5B800] tabular-nums">
                                    {liveClock}
                                  </span>
                                </div>
                              ) : null}

                              {/* 3-Column Metrics */}
                              <div className="grid grid-cols-3 border-t border-b border-[#20222C] divide-x divide-[#20222C] py-3 mb-4">
                                <div className="pr-2">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Entry Fee
                                  </p>
                                  <p
                                    className={`font-mono tabular-nums text-sm font-bold mt-0.5 ${
                                      t.entryFee === 0 ? 'text-emerald-400' : 'text-white'
                                    }`}
                                  >
                                    {formatInr(t.entryFee)}
                                  </p>
                                </div>
                                <div className="px-2.5">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Per Kill
                                  </p>
                                  <p className="font-mono tabular-nums text-sm font-bold text-[#F5B800] mt-0.5">
                                    {t.perKillReward > 0 ? formatInr(t.perKillReward) : '—'}
                                  </p>
                                </div>
                                <div className="pl-2.5">
                                  <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Slots
                                  </p>
                                  <p className="font-mono tabular-nums text-sm font-bold text-zinc-200 mt-0.5">
                                    {t.registeredSlots}/{t.maxSlots}
                                  </p>
                                </div>
                              </div>

                              {/* Crimson Slot Bar */}
                              <div className="mb-5">
                                <div className="flex items-center justify-between text-[11px] font-mono mb-1.5">
                                  <span className="text-zinc-400">
                                    {Math.max(0, t.maxSlots - t.registeredSlots)} slots left
                                  </span>
                                  <span className="text-zinc-400 tabular-nums">
                                    {fillPercent}% filled
                                  </span>
                                </div>
                                <div className="h-[3px] w-full bg-[#22242E] overflow-hidden">
                                  <motion.div
                                    initial={{ scaleX: 0 }}
                                    animate={{ scaleX: fillPercent / 100 }}
                                    transition={{ duration: 0.42, ease: EASE_SHARP }}
                                    className={`h-full w-full origin-left ${
                                      !isOpen || fillPercent >= 100
                                        ? 'bg-zinc-600'
                                        : 'bg-[#E11D1D]'
                                    }`}
                                  />
                                </div>
                              </div>

                              {/* Actions */}
                              <div className="mt-auto flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTournament(t)}
                                  className="flex-1 py-2.5 px-3 border border-[#2C2E3B] hover:border-zinc-400 text-xs font-bold uppercase tracking-wider text-zinc-200 hover:text-white transition-colors whitespace-nowrap"
                                >
                                  Details
                                </button>
                                {myReg ? (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('entries')}
                                    className="flex-1 py-2.5 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/45 text-xs font-bold uppercase tracking-wider text-emerald-300 transition-colors whitespace-nowrap"
                                  >
                                    My Slot
                                  </button>
                                ) : (
                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.98 }}
                                    disabled={!isOpen}
                                    onClick={() => void handleOpenRegistration(t)}
                                    className="clip-angled-sm flex-1 py-2.5 px-3 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap disabled:bg-[#1E2029] disabled:text-zinc-500 disabled:cursor-not-allowed"
                                  >
                                    {isOpen ? 'Register' : 'Closed'}
                                  </motion.button>
                                )}
                              </div>

                              {/* Organizer Direct Delete Control */}
                              {isAdmin && (
                                <div className="mt-3 pt-3 border-t border-[#20222C] flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                                    Organizer Control
                                  </span>
                                  {confirmDeleteId === t.id ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={deletingTournamentId === t.id}
                                        onClick={() => void handleDeleteTournamentFromBoard(t.id)}
                                        className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-[11px] font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-60"
                                      >
                                        {deletingTournamentId === t.id
                                          ? 'Deleting...'
                                          : 'Confirm Delete'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="px-2.5 py-1 border border-[#2C2E3B] text-[11px] font-bold uppercase tracking-wider text-zinc-400 hover:text-white transition-colors"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(t.id)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-[11px] font-bold uppercase tracking-wider text-rose-300 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Delete Tournament
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* MIDDLE PART 2: UNIFIED HALL OF CHAMPIONS, PAYOUTS & CIRCUIT STANDARDS (NO DUPLICATES) */}
              <section className="bg-[#0E0F14] text-white border-t border-[#22242E] py-12 sm:py-14 bg-championship-stripes">
                <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-[#22242E]">
                    <div>
                      <p className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#F5B800] mb-1">
                        <span className="w-5 h-[2px] bg-[#F5B800]" />
                        Verified Match Results & Settlement Ledger
                      </p>
                      <h2 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-white leading-[0.9]">
                        Hall of Champions & Payouts
                      </h2>
                    </div>

                    <div className="grid grid-cols-3 gap-4 sm:gap-7 bg-[#121319] border border-[#242630] px-4 sm:px-6 py-3 shrink-0">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          {totalDisbursedPrize > 0 ? 'Verified Paid' : 'Season Pool'}
                        </p>
                        <p className="font-display text-2xl sm:text-3xl font-bold leading-none text-[#F5B800] mt-1 tabular-nums">
                          ₹
                          {(totalDisbursedPrize > 0
                            ? totalDisbursedPrize
                            : totalPrizePool
                          ).toLocaleString('en-IN')}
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
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                      <div className="lg:col-span-7 bg-[#121319] border border-[#242630] flex flex-col">
                        <div className="px-5 py-3 bg-[#161820] border-b border-[#242630] flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#F5B800]">
                            <Crown className="w-3.5 h-3.5" />
                            Top Prize Titles Up For Grabs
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
                            Verified Booyah champions and UPI payout totals appear here
                            automatically as matches conclude.
                          </div>
                        )}
                      </div>

                      <div className="lg:col-span-5 relative bg-[#121319] border border-[#242630] border-l-4 border-l-[#F5B800] overflow-hidden flex flex-col justify-between">
                        <div className="absolute inset-0">
                          <MediaImage
                            src={SHOWCASE_BANNERS.arenaStage}
                            alt="Inferno Arena stage"
                            fallbackLabel="Arena Stage"
                            className="w-full h-full object-cover opacity-22"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0D0E13] via-[#0D0E13]/85 to-[#0D0E13]/65" />
                        </div>

                        <div className="relative z-10 p-6 flex flex-col justify-between h-full gap-5">
                          <div className="space-y-3">
                            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-400">
                              <BadgeCheck className="w-4 h-4" />
                              100% Verified UPI Settlement
                            </span>
                            <h3 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white leading-[0.92]">
                              Win The Lobby. Get Paid In 2 Hours.
                            </h3>
                            <ul className="space-y-2 text-xs text-zinc-300 pt-1">
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">01.</span>
                                <span>Submit your end-of-match scoreboard screenshot after Booyah.</span>
                              </li>
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">02.</span>
                                <span>Admins verify registered UIDs and publish winners live here.</span>
                              </li>
                              <li className="flex items-start gap-2">
                                <span className="font-mono text-[#F5B800] font-bold">03.</span>
                                <span>Winnings are transferred via UPI with proofs in WhatsApp.</span>
                              </li>
                            </ul>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <a
                              href={COMMUNITY_CONTACT.whatsappGroupUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="clip-angled-sm inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold uppercase tracking-wider text-white transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Payout Proofs on WhatsApp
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

                  {/* Compact 4-Column Circuit Standards Strip (Replaces Redundant White Section) */}
                  <div className="bg-[#121319] border border-[#242630] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 flex-1">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          01 · Devices
                        </p>
                        <p className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                          Mobile & Tablet Only
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#242630] sm:pl-5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          02 · Fair Play
                        </p>
                        <p className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                          Gun Attributes OFF
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#242630] sm:pl-5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          03 · Room Unlock
                        </p>
                        <p className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                          T-10m Auto Drop
                        </p>
                      </div>
                      <div className="sm:border-l sm:border-[#242630] sm:pl-5">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                          04 · Scoring
                        </p>
                        <p className="text-xs sm:text-sm font-semibold text-white mt-0.5">
                          Official FFWS Matrix
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('rules')}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#2F3240] hover:border-[#F5B800] text-xs font-bold uppercase tracking-wider text-zinc-200 hover:text-[#F5B800] transition-colors whitespace-nowrap shrink-0"
                    >
                      Full Rulebook
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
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
              <OrganizerConsole
                user={user}
                tournaments={tournaments}
                initialSection={organizerStartSection}
              />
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

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <a
                  href="/downloads/Inferno-Arena.apk"
                  download="Inferno-Arena.apk"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#161820] hover:bg-[#1E212C] border border-[#F5B800]/55 text-xs font-bold uppercase tracking-wider text-[#F5B800] transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Android App (.apk)
                </a>
                <a
                  href={COMMUNITY_CONTACT.whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="clip-angled-sm inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  Join WhatsApp Group
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
                </a>
              </div>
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
          onCredentialLogin={handleOrganizerCredentialLogin}
          onSignInOrganizer={handleOrganizerSignIn}
          onSwitchAccount={handleOrganizerSwitchAccount}
          onOpenConsole={() => {
            setOrganizerLoginOpen(false);
            setActiveTab('organizer');
          }}
        />
      )}
      {/* PWA Install App Prompt (Android Chrome & iOS Safari) */}
      <InstallAppPrompt />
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
