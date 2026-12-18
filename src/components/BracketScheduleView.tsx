import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarClock,
  Check,
  Copy,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import { formatUserError } from '../firebase';
import {
  adminGenerateBracketOrSchedule,
  fetchMatchRoomCredentials,
  fetchRoomCredentials,
  fetchTournamentRoster,
  subscribeTournamentMatches,
} from '../services/tournamentService';
import {
  formatMatchTimeOnly,
  formatScheduleDate,
  type MatchRoomCredentials,
  type Registration,
  type RoomCredentials,
  type RosterEntry,
  type Tournament,
  type TournamentMatch,
} from '../types';
import { LiveBeacon } from './InfernoEffects';

interface BracketScheduleViewProps {
  tournaments: Tournament[];
  initialTournamentId?: string | null;
  myRegByTournamentId: Record<string, Registration>;
  user: User | null;
  isAdmin: boolean;
  onRegisterTeam: (tournament: Tournament) => void;
  onOpenOrganizer: () => void;
}

type SubView = 'bracket' | 'opponents';

export function BracketScheduleView({
  tournaments,
  initialTournamentId = null,
  myRegByTournamentId,
  user,
  isAdmin,
  onRegisterTeam,
  onOpenOrganizer,
}: BracketScheduleViewProps) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialTournamentId) return initialTournamentId;
    const firstRegistered = tournaments.find((t) => Boolean(myRegByTournamentId[t.id]));
    return firstRegistered?.id ?? tournaments[0]?.id ?? '';
  });

  const [subView, setSubView] = useState<SubView>('bracket');
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [opponentQuery, setOpponentQuery] = useState('');

  // Room credentials state keyed by matchId (and fallback tournament room)
  const [matchRooms, setMatchRooms] = useState<
    Record<string, MatchRoomCredentials | RoomCredentials | 'empty' | 'loading'>
  >({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Sync selected tournament when tournaments arrive or initialTournamentId changes
  useEffect(() => {
    if (initialTournamentId && tournaments.some((t) => t.id === initialTournamentId)) {
      setSelectedId(initialTournamentId);
      return;
    }
    if (!selectedId && tournaments.length > 0) {
      const registered = tournaments.find((t) => Boolean(myRegByTournamentId[t.id]));
      setSelectedId(registered?.id ?? tournaments[0].id);
    }
  }, [initialTournamentId, tournaments, selectedId, myRegByTournamentId]);

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedId) ?? null,
    [tournaments, selectedId]
  );

  const myReg = selectedTournament ? myRegByTournamentId[selectedTournament.id] ?? null : null;
  const canAccessRooms = isAdmin || myReg?.status === 'confirmed';

  // Subscribe to real-time matches & fetch opponent roster for selected tournament
  useEffect(() => {
    if (!selectedId) {
      setMatches([]);
      setRoster([]);
      return;
    }

    setLoadingMatches(true);
    setMatchRooms({});
    const unsub = subscribeTournamentMatches(
      selectedId,
      (list) => {
        setMatches(list);
        setLoadingMatches(false);
      },
      () => {
        setMatches([]);
        setLoadingMatches(false);
      }
    );

    let active = true;
    setLoadingRoster(true);
    fetchTournamentRoster(selectedId)
      .then((entries) => {
        if (active) setRoster(entries.filter((e) => e.status !== 'cancelled'));
      })
      .catch(() => {
        if (active) setRoster([]);
      })
      .finally(() => {
        if (active) setLoadingRoster(false);
      });

    return () => {
      active = false;
      unsub();
    };
  }, [selectedId]);

  const handleRevealMatchRoom = async (match: TournamentMatch) => {
    if (!selectedTournament || !canAccessRooms) return;
    setMatchRooms((prev) => ({ ...prev, [match.id]: 'loading' }));
    try {
      const perMatch = await fetchMatchRoomCredentials(selectedTournament.id, match.id);
      if (perMatch) {
        setMatchRooms((prev) => ({ ...prev, [match.id]: perMatch }));
        return;
      }
      // Fallback to tournament-wide room credentials if organizer published a single lobby
      const tournamentRoom = await fetchRoomCredentials(selectedTournament.id);
      setMatchRooms((prev) => ({ ...prev, [match.id]: tournamentRoom ?? 'empty' }));
    } catch {
      setMatchRooms((prev) => ({ ...prev, [match.id]: 'empty' }));
    }
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleQuickGenerate = async () => {
    if (!selectedTournament || !user || !isAdmin) return;
    setGenerating(true);
    setNotice(null);
    try {
      const count = await adminGenerateBracketOrSchedule(selectedTournament, roster, user.uid);
      setNotice(
        `Generated ${count} ${
          selectedTournament.mode === 'Clash Squad 4v4' ? 'bracket matchups' : 'scheduled matches'
        } for ${selectedTournament.title}.`
      );
    } catch (err) {
      setNotice(formatUserError(err, 'Unable to generate schedule.'));
    } finally {
      setGenerating(false);
    }
  };

  const bracketMatches = useMemo(
    () => matches.filter((m) => m.format === 'bracket'),
    [matches]
  );
  const brMatches = useMemo(
    () => matches.filter((m) => m.format === 'battle_royale'),
    [matches]
  );

  // Group bracket matches by roundIndex for horizontal bracket columns
  const bracketRounds = useMemo(() => {
    const grouped = new Map<number, { roundName: string; items: TournamentMatch[] }>();
    for (const m of bracketMatches) {
      const existing = grouped.get(m.roundIndex);
      if (existing) {
        existing.items.push(m);
      } else {
        grouped.set(m.roundIndex, { roundName: m.roundName, items: [m] });
      }
    }
    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val);
  }, [bracketMatches]);

  const isMyTeamInMatch = (m: TournamentMatch): boolean => {
    if (!myReg) return false;
    const myName = myReg.teamName.toLowerCase();
    if (m.teamAName.toLowerCase() === myName || m.teamBName.toLowerCase() === myName) {
      return true;
    }
    return m.participantTeams.some((name) => name.toLowerCase() === myName);
  };

  const filteredRoster = useMemo(() => {
    if (!opponentQuery.trim()) return roster;
    const q = opponentQuery.toLowerCase();
    return roster.filter((r) =>
      `${r.teamName} ${r.teamTag ?? ''} ${r.captainIgn} ${r.guildName}`.toLowerCase().includes(q)
    );
  }, [roster, opponentQuery]);

  if (tournaments.length === 0) {
    return (
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
        <div className="max-w-lg mx-auto bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
          <Trophy className="w-8 h-8 text-orange-400 mx-auto mb-4" />
          <h1 className="font-display text-3xl font-bold text-white mb-2">
            No Tournament Brackets Yet
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            Once Free Fire tournaments are published, their live brackets, match schedules, room
            IDs, and opponent rosters will appear here.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenOrganizer}
              className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors"
            >
              Open Organizer Console
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[#22252E] pb-6">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
            Brackets & Match Schedule
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            Track round timings, knockout opponents, Battle Royale lobby groups, and Custom Room
            IDs in real time.
          </p>
        </div>

        {/* Tournament selector */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <label className="sr-only" htmlFor="schedule-tournament-select">
            Select tournament
          </label>
          <select
            id="schedule-tournament-select"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3.5 py-2.5 rounded-lg bg-[#14171D] border border-[#2B303C] focus:border-orange-500 focus:outline-none text-sm font-medium text-white min-w-[260px]"
          >
            {tournaments.map((t) => {
              const reg = myRegByTournamentId[t.id];
              return (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.mode}){reg ? ` · Slot #${reg.slotNumber}` : ''}
                </option>
              );
            })}
          </select>

          {selectedTournament &&
            !myReg &&
            selectedTournament.status === 'open' &&
            selectedTournament.registeredSlots < selectedTournament.maxSlots && (
              <button
                type="button"
                onClick={() => onRegisterTeam(selectedTournament)}
                className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Register Team
              </button>
            )}
        </div>
      </div>

      {/* Selected Tournament Context Bar */}
      {selectedTournament && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-6 border-b border-[#20242D]">
          <div>
            <p className="text-xs text-zinc-500 mb-1">Format & Map</p>
            <p className="text-sm font-semibold text-white">
              {selectedTournament.mode} · {selectedTournament.mapName}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Match Kickoff</p>
            <p className="font-mono tabular-nums text-sm font-semibold text-zinc-100">
              {formatScheduleDate(selectedTournament.scheduledAt)}
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Registered Opponents</p>
            <p className="font-mono tabular-nums text-sm font-semibold text-zinc-100">
              {roster.length} / {selectedTournament.maxSlots} Teams
            </p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Your Access Status</p>
            {myReg ? (
              <p
                className={`text-sm font-semibold ${
                  myReg.status === 'confirmed'
                    ? 'text-emerald-400'
                    : myReg.status === 'pending'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                }`}
              >
                {myReg.teamName} · Slot #{myReg.slotNumber} ({myReg.status})
              </p>
            ) : isAdmin ? (
              <p className="text-sm font-semibold text-orange-400">Organizer Full Access</p>
            ) : (
              <p className="text-sm text-zinc-400">Spectator (Room IDs locked)</p>
            )}
          </div>
        </div>
      )}

      {notice && (
        <div className="px-4 py-3 rounded-lg bg-[#181B22] border border-[#2A303D] text-xs text-zinc-200">
          {notice}
        </div>
      )}

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#14171D] border border-[#242832] rounded-lg">
          {(
            [
              { id: 'bracket', label: `Brackets & Match Timings (${matches.length})` },
              { id: 'opponents', label: `Opponents & Lobby Roster (${roster.length})` },
            ] as const
          ).map((tab) => {
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`relative px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="bracket-subview-pill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-gradient-to-r from-orange-500/25 to-amber-500/20 border border-orange-500/45"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {isAdmin && selectedTournament && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleQuickGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C23] hover:bg-[#232732] border border-[#2B303B] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              {generating
                ? 'Generating...'
                : selectedTournament.mode === 'Clash Squad 4v4'
                  ? 'Generate 8-Team Bracket'
                  : 'Generate 3-Map Schedule'}
            </button>
            <button
              type="button"
              onClick={onOpenOrganizer}
              className="px-3.5 py-2 rounded-lg bg-[#191C23] hover:bg-[#232732] border border-[#2B303B] text-xs font-medium text-zinc-300 transition-colors whitespace-nowrap"
            >
              Edit Matches
            </button>
          </div>
        )}
      </div>

      {/* SUBVIEW 1: BRACKET TREE + SCHEDULE TIMELINE */}
      {subView === 'bracket' && (
        <div className="space-y-10">
          {loadingMatches ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-44 rounded-xl bg-[#121418] border border-[#22252E] animate-pulse" />
              ))}
            </div>
          ) : matches.length === 0 ? (
            <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center max-w-2xl mx-auto">
              <CalendarClock className="w-8 h-8 text-zinc-500 mx-auto mb-3" />
              <h2 className="font-display text-2xl font-bold text-white mb-1.5">
                Schedule & Bracket Not Published Yet
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed mb-6">
                Match pairings and round timings for{' '}
                <strong className="text-zinc-200">{selectedTournament?.title}</strong> will appear
                here once the organizer locks the seeding. You can already view registered opponents
                in the Opponents tab.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSubView('opponents')}
                  className="px-4 py-2 rounded-lg bg-[#1D212B] hover:bg-[#272C39] text-xs font-semibold text-white transition-colors"
                >
                  View Registered Opponents ({roster.length})
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleQuickGenerate}
                    disabled={generating}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white transition-colors disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {generating ? 'Generating...' : 'Auto-Generate Bracket / Schedule'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* KNOCKOUT BRACKET TREE (Clash Squad 4v4 / Elimination) */}
              {bracketRounds.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold text-white">
                      Knockout Tournament Bracket
                    </h2>
                    <span className="text-xs text-zinc-400">
                      Scroll horizontally on narrow screens to view Finals
                    </span>
                  </div>

                  <div className="overflow-x-auto pb-4">
                    <div className="flex items-stretch gap-6 min-w-max">
                      {bracketRounds.map((round) => (
                        <div key={round.roundName} className="w-[310px] flex flex-col">
                          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#242832]">
                            <h3 className="font-display text-lg font-bold text-white tracking-wide">
                              {round.roundName}
                            </h3>
                            <span className="font-mono text-xs text-zinc-500">
                              {round.items.length} {round.items.length === 1 ? 'Match' : 'Matches'}
                            </span>
                          </div>

                          <div className="flex-1 flex flex-col justify-around gap-5">
                            {round.items.map((match) => {
                              const mine = isMyTeamInMatch(match);
                              const roomState = matchRooms[match.id];
                              const aWon =
                                match.winnerName &&
                                match.winnerName.toLowerCase() === match.teamAName.toLowerCase();
                              const bWon =
                                match.winnerName &&
                                match.winnerName.toLowerCase() === match.teamBName.toLowerCase();

                              return (
                                <motion.div
                                  key={match.id}
                                  initial={{ opacity: 0, y: 12 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  whileHover={{ y: -2 }}
                                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                                  className={`rounded-xl border bg-[#121418] p-4 space-y-3 transition-all ${
                                    mine
                                      ? 'border-orange-500/75 shadow-[0_0_24px_rgba(249,115,22,0.18)]'
                                      : 'border-[#242832] hover:border-orange-500/40'
                                  }`}
                                >
                                  {/* Match metadata header — clean unboxed text */}
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-mono tabular-nums text-zinc-400">
                                      M{match.matchNumber} · {formatMatchTimeOnly(match.scheduledAt)} ·{' '}
                                      {match.mapName}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1.5 font-semibold ${
                                        match.status === 'live'
                                          ? 'text-orange-400'
                                          : match.status === 'completed'
                                            ? 'text-emerald-400'
                                            : match.status === 'check_in'
                                              ? 'text-amber-400'
                                              : 'text-zinc-400'
                                      }`}
                                    >
                                      {(match.status === 'live' || match.status === 'check_in') && (
                                        <LiveBeacon
                                          color={match.status === 'live' ? 'orange' : 'amber'}
                                        />
                                      )}
                                      {mine ? 'Your Match · ' : ''}
                                      {match.status === 'check_in'
                                        ? 'Check-In'
                                        : match.status === 'live'
                                          ? 'Live'
                                          : match.status === 'completed'
                                            ? 'Final'
                                            : 'Scheduled'}
                                    </span>
                                  </div>

                                  {/* Team A vs Team B */}
                                  <div className="divide-y divide-[#1E222B] border-t border-b border-[#1E222B]">
                                    <div className="py-2 flex items-center justify-between gap-2">
                                      <div className="min-w-0 flex items-center gap-2">
                                        <span className="font-mono text-[11px] text-zinc-500 shrink-0 w-9">
                                          {match.teamATag || 'TBD'}
                                        </span>
                                        <span
                                          className={`text-sm truncate ${
                                            aWon
                                              ? 'font-bold text-emerald-400'
                                              : myReg?.teamName.toLowerCase() ===
                                                  match.teamAName.toLowerCase()
                                                ? 'font-semibold text-orange-300'
                                                : 'text-zinc-100'
                                          }`}
                                        >
                                          {match.teamAName || 'TBD'}
                                        </span>
                                      </div>
                                      <span
                                        className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
                                          aWon ? 'text-emerald-400' : 'text-zinc-400'
                                        }`}
                                      >
                                        {match.status === 'scheduled' ? '—' : match.teamAScore}
                                      </span>
                                    </div>

                                    <div className="py-2 flex items-center justify-between gap-2">
                                      <div className="min-w-0 flex items-center gap-2">
                                        <span className="font-mono text-[11px] text-zinc-500 shrink-0 w-9">
                                          {match.teamBTag || 'TBD'}
                                        </span>
                                        <span
                                          className={`text-sm truncate ${
                                            bWon
                                              ? 'font-bold text-emerald-400'
                                              : myReg?.teamName.toLowerCase() ===
                                                  match.teamBName.toLowerCase()
                                                ? 'font-semibold text-orange-300'
                                                : 'text-zinc-100'
                                          }`}
                                        >
                                          {match.teamBName || 'TBD'}
                                        </span>
                                      </div>
                                      <span
                                        className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
                                          bWon ? 'text-emerald-400' : 'text-zinc-400'
                                        }`}
                                      >
                                        {match.status === 'scheduled' ? '—' : match.teamBScore}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Room ID reveal row */}
                                  <div className="pt-0.5">
                                    {!canAccessRooms ? (
                                      <p className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500">
                                        <Lock className="w-3 h-3" />
                                        Room ID unlocks for confirmed squads
                                      </p>
                                    ) : !roomState ? (
                                      <button
                                        type="button"
                                        onClick={() => handleRevealMatchRoom(match)}
                                        className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 hover:text-orange-300 transition-colors"
                                      >
                                        <KeyRound className="w-3.5 h-3.5" />
                                        {match.roomPublished
                                          ? 'View Custom Room ID & Pass'
                                          : 'Check Room ID'}
                                      </button>
                                    ) : roomState === 'loading' ? (
                                      <p className="text-[11px] text-zinc-400">
                                        Loading room credentials...
                                      </p>
                                    ) : roomState === 'empty' ? (
                                      <p className="text-[11px] text-zinc-500">
                                        Room ID not published yet (check 15m before start).
                                      </p>
                                    ) : (
                                      <div className="space-y-1.5 text-xs bg-[#0D0F13] border border-[#242934] rounded-lg p-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-zinc-400">
                                            ID:{' '}
                                            <strong className="font-mono text-white">
                                              {roomState.roomId}
                                            </strong>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCopy(`${match.id}-id`, roomState.roomId)
                                            }
                                            className="text-orange-400 hover:text-orange-300 inline-flex items-center gap-1"
                                          >
                                            {copiedKey === `${match.id}-id` ? (
                                              <Check className="w-3 h-3" />
                                            ) : (
                                              <Copy className="w-3 h-3" />
                                            )}
                                            {copiedKey === `${match.id}-id` ? 'Copied' : 'Copy'}
                                          </button>
                                        </div>
                                        <div className="flex items-center justify-between gap-2">
                                          <span className="text-zinc-400">
                                            Pass:{' '}
                                            <strong className="font-mono text-white">
                                              {roomState.roomPassword}
                                            </strong>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCopy(`${match.id}-pw`, roomState.roomPassword)
                                            }
                                            className="text-orange-400 hover:text-orange-300 inline-flex items-center gap-1"
                                          >
                                            {copiedKey === `${match.id}-pw` ? (
                                              <Check className="w-3 h-3" />
                                            ) : (
                                              <Copy className="w-3 h-3" />
                                            )}
                                            {copiedKey === `${match.id}-pw` ? 'Copied' : 'Copy'}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* BATTLE ROYALE MATCH SCHEDULE TIMELINE */}
              {brMatches.length > 0 && (
                <div className="space-y-4">
                  <h2 className="font-display text-2xl font-bold text-white">
                    Battle Royale Match Schedule
                  </h2>

                  <div className="divide-y divide-[#20242D] bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
                    {brMatches.map((match) => {
                      const roomState = matchRooms[match.id];
                      const lobbyOpponents =
                        match.participantTeams.length > 0
                          ? match.participantTeams
                          : roster.map((r) => r.teamName);

                      return (
                        <article key={match.id} className="p-5 sm:p-6 space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-zinc-400 mb-1">
                                <span className="font-mono tabular-nums text-zinc-200">
                                  {formatScheduleDate(match.scheduledAt)}
                                </span>
                                <span className="mx-2 text-zinc-600">·</span>
                                {match.lobbyGroup || 'Main Lobby'}
                                <span className="mx-2 text-zinc-600">·</span>
                                <span
                                  className={`font-semibold ${
                                    match.status === 'live'
                                      ? 'text-orange-400'
                                      : match.status === 'completed'
                                        ? 'text-emerald-400'
                                        : match.status === 'check_in'
                                          ? 'text-amber-400'
                                          : 'text-zinc-300'
                                  }`}
                                >
                                  {match.status === 'check_in'
                                    ? 'Lobby Check-In Open'
                                    : match.status === 'live'
                                      ? 'Match Live'
                                      : match.status === 'completed'
                                        ? 'Completed'
                                        : 'Scheduled'}
                                </span>
                              </p>
                              <h3 className="font-display text-2xl font-bold text-white">
                                {match.roundName}
                              </h3>
                              {match.winnerName && (
                                <p className="text-xs text-emerald-400 mt-1">
                                  Booyah Winner: <strong className="text-white">{match.winnerName}</strong>
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              {canAccessRooms ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevealMatchRoom(match)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1A1E27] hover:bg-[#242936] border border-[#2C3240] text-xs font-semibold text-orange-300 transition-colors whitespace-nowrap"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  {match.roomPublished ? 'Reveal Room ID & Pass' : 'Check Room ID'}
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                                  <Lock className="w-3.5 h-3.5" />
                                  Confirm slot to unlock Room ID
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Room credentials expanded area */}
                          {roomState && roomState !== 'loading' && (
                            <div className="pt-3 border-t border-[#1E222B]">
                              {roomState === 'empty' ? (
                                <p className="text-xs text-zinc-400">
                                  Custom Room ID & Password not published yet for this match. Check
                                  back 15 minutes before kickoff.
                                </p>
                              ) : (
                                <div className="space-y-2.5">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                                    <ShieldCheck className="w-4 h-4" />
                                    <span>Custom Room Credentials Live</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#262B35]">
                                      <div>
                                        <p className="text-[11px] text-zinc-500">Room ID</p>
                                        <p className="font-mono text-sm font-semibold text-white">
                                          {roomState.roomId}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(`${match.id}-id`, roomState.roomId)
                                        }
                                        className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
                                      >
                                        {copiedKey === `${match.id}-id` ? (
                                          <>
                                            <Check className="w-3.5 h-3.5" /> Copied
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3.5 h-3.5" /> Copy
                                          </>
                                        )}
                                      </button>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#262B35]">
                                      <div>
                                        <p className="text-[11px] text-zinc-500">Room Password</p>
                                        <p className="font-mono text-sm font-semibold text-white">
                                          {roomState.roomPassword}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCopy(`${match.id}-pw`, roomState.roomPassword)
                                        }
                                        className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
                                      >
                                        {copiedKey === `${match.id}-pw` ? (
                                          <>
                                            <Check className="w-3.5 h-3.5" /> Copied
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="w-3.5 h-3.5" /> Copy
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  {roomState.hostNotes && (
                                    <p className="text-xs text-zinc-400">{roomState.hostNotes}</p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Opponents in lobby */}
                          <div className="pt-3 border-t border-[#1E222B]">
                            <p className="text-xs text-zinc-500 mb-2">
                              Lobby Opponents ({lobbyOpponents.length})
                            </p>
                            {lobbyOpponents.length === 0 ? (
                              <p className="text-xs text-zinc-500">
                                Waiting for teams to fill lobby slots.
                              </p>
                            ) : (
                              <p className="text-xs text-zinc-300 leading-relaxed">
                                {lobbyOpponents.map((name, idx) => {
                                  const isMine =
                                    myReg && name.toLowerCase() === myReg.teamName.toLowerCase();
                                  return (
                                    <span key={`${name}-${idx}`}>
                                      {idx > 0 && <span className="mx-2 text-zinc-600">·</span>}
                                      <span className={isMine ? 'text-orange-400 font-semibold' : ''}>
                                        {name}
                                        {isMine ? ' (You)' : ''}
                                      </span>
                                    </span>
                                  );
                                })}
                              </p>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUBVIEW 2: OPPONENTS & LOBBY ROSTER TABLE */}
      {subView === 'opponents' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={opponentQuery}
                onChange={(e) => setOpponentQuery(e.target.value)}
                placeholder="Search opponent team, tag, IGN, or guild..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#121418] border border-[#242832] focus:border-orange-500 focus:outline-none text-xs text-white placeholder:text-zinc-500"
              />
            </div>
            <p className="text-xs text-zinc-400 font-mono tabular-nums">
              Showing {filteredRoster.length} of {roster.length} teams
            </p>
          </div>

          {loadingRoster ? (
            <div className="space-y-3 py-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-12 rounded-lg bg-[#121418] animate-pulse" />
              ))}
            </div>
          ) : filteredRoster.length === 0 ? (
            <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
              <Users className="w-7 h-7 text-zinc-500 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-200 mb-1">No opponent teams found</p>
              <p className="text-xs text-zinc-400">
                Registered squads and solo players for this tournament will appear here live.
              </p>
            </div>
          ) : (
            <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#22252E] bg-[#15181E] text-xs text-zinc-400">
                      <th className="py-3 px-4 font-medium">Lobby Slot</th>
                      <th className="py-3 px-4 font-medium">Team & Tag</th>
                      <th className="py-3 px-4 font-medium">Captain IGN</th>
                      <th className="py-3 px-4 font-medium">Squad Size</th>
                      <th className="py-3 px-4 font-medium">Guild</th>
                      <th className="py-3 px-4 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E222B] text-sm">
                    {filteredRoster.map((entry) => {
                      const isMine = user && entry.userId === user.uid;
                      return (
                        <tr
                          key={entry.id}
                          className={`transition-colors ${
                            isMine ? 'bg-orange-500/8' : 'hover:bg-[#171A21]'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-300">
                            #{String(entry.slotNumber).padStart(2, '0')}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-white">{entry.teamName}</span>
                            {entry.teamTag && (
                              <span className="ml-2 font-mono text-xs text-orange-400">
                                [{entry.teamTag}]
                              </span>
                            )}
                            {isMine && (
                              <span className="ml-2 text-xs font-medium text-orange-300">
                                (Your Team)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-300">{entry.captainIgn}</td>
                          <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-400">
                            {entry.squadSize ?? (entry.mode === 'Solo' ? 1 : entry.mode === 'Duo' ? 2 : 4)}{' '}
                            {entry.squadSize === 1 ? 'Player' : 'Players'}
                          </td>
                          <td className="py-3.5 px-4 text-zinc-400">{entry.guildName || '—'}</td>
                          <td className="py-3.5 px-4 text-right text-xs font-semibold">
                            <span
                              className={
                                entry.status === 'confirmed'
                                  ? 'text-emerald-400'
                                  : entry.status === 'rejected'
                                    ? 'text-rose-400'
                                    : 'text-amber-400'
                              }
                            >
                              {entry.status === 'confirmed'
                                ? 'Confirmed'
                                : entry.status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending UTR'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
