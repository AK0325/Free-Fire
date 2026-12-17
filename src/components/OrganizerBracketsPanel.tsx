import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { type User } from 'firebase/auth';
import { formatUserError } from '../firebase';
import {
  adminCreateMatch,
  adminDeleteMatch,
  adminGenerateBracketOrSchedule,
  adminPublishMatchRoomCredentials,
  adminUpdateMatch,
  fetchMatchRoomCredentials,
  fetchTournamentRoster,
  subscribeTournamentMatches,
} from '../services/tournamentService';
import {
  formatScheduleDate,
  toLocalDateTimeInputValue,
  type MapName,
  type MatchFormat,
  type MatchStatus,
  type RosterEntry,
  type Tournament,
  type TournamentMatch,
} from '../types';

interface OrganizerBracketsPanelProps {
  user: User;
  tournaments: Tournament[];
  onNotify: (msg: string) => void;
}

export function OrganizerBracketsPanel({
  user,
  tournaments,
  onNotify,
}: OrganizerBracketsPanelProps) {
  const [selectedTid, setSelectedTid] = useState<string>(tournaments[0]?.id ?? '');
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Add new match form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [format, setFormat] = useState<MatchFormat>('bracket');
  const [roundIndex, setRoundIndex] = useState(1);
  const [roundName, setRoundName] = useState('Quarterfinals');
  const [matchNumber, setMatchNumber] = useState(1);
  const [mapName, setMapName] = useState<MapName>('Bermuda');
  const [scheduledAt, setScheduledAt] = useState(
    toLocalDateTimeInputValue(new Date(Date.now() + 2 * 3600 * 1000))
  );
  const [lobbyGroup, setLobbyGroup] = useState('Upper Bracket');
  const [teamAName, setTeamAName] = useState('');
  const [teamATag, setTeamATag] = useState('');
  const [teamBName, setTeamBName] = useState('');
  const [teamBTag, setTeamBTag] = useState('');
  const [creating, setCreating] = useState(false);

  // Per-match room modal
  const [roomModalMatch, setRoomModalMatch] = useState<TournamentMatch | null>(null);
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [hostNotes, setHostNotes] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  useEffect(() => {
    if (!selectedTid && tournaments.length > 0) {
      setSelectedTid(tournaments[0].id);
    }
  }, [selectedTid, tournaments]);

  const selectedTournament = tournaments.find((t) => t.id === selectedTid) ?? null;

  useEffect(() => {
    if (!selectedTid) {
      setMatches([]);
      setRoster([]);
      return;
    }
    setLoading(true);
    const unsub = subscribeTournamentMatches(
      selectedTid,
      (list) => {
        setMatches(list);
        setLoading(false);
      },
      () => {
        setMatches([]);
        setLoading(false);
      }
    );

    let active = true;
    fetchTournamentRoster(selectedTid)
      .then((list) => {
        if (active) setRoster(list.filter((e) => e.status !== 'cancelled'));
      })
      .catch(() => {
        if (active) setRoster([]);
      });

    return () => {
      active = false;
      unsub();
    };
  }, [selectedTid]);

  const handleAutoGenerate = async () => {
    if (!selectedTournament) return;
    setGenerating(true);
    try {
      const count = await adminGenerateBracketOrSchedule(selectedTournament, roster, user.uid);
      onNotify(
        `Generated ${count} ${
          selectedTournament.mode === 'Clash Squad 4v4' ? 'bracket matchups' : 'scheduled matches'
        } for ${selectedTournament.title}.`
      );
    } catch (err) {
      onNotify(formatUserError(err, 'Unable to generate matches.'));
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournament) return;
    setCreating(true);
    try {
      const participants =
        format === 'bracket'
          ? [teamAName.trim(), teamBName.trim()].filter(Boolean)
          : roster.map((r) => r.teamName).slice(0, 24);
      await adminCreateMatch({
        tournamentId: selectedTournament.id,
        format,
        roundIndex: Number(roundIndex),
        roundName,
        matchNumber: Number(matchNumber),
        mapName,
        scheduledAt,
        lobbyGroup,
        teamAName: format === 'bracket' ? teamAName : '',
        teamATag: format === 'bracket' ? teamATag : '',
        teamAScore: 0,
        teamBName: format === 'bracket' ? teamBName : '',
        teamBTag: format === 'bracket' ? teamBTag : '',
        teamBScore: 0,
        winnerName: '',
        participantTeams: participants,
        status: 'scheduled',
        createdBy: user.uid,
      });
      setShowAddForm(false);
      setTeamAName('');
      setTeamATag('');
      setTeamBName('');
      setTeamBTag('');
      onNotify('Scheduled match added to tournament bracket.');
    } catch (err) {
      onNotify(formatUserError(err, 'Unable to add match.'));
    } finally {
      setCreating(false);
    }
  };

  const handleQuickUpdate = async (
    match: TournamentMatch,
    updates: Partial<
      Pick<
        TournamentMatch,
        'status' | 'teamAScore' | 'teamBScore' | 'winnerName' | 'teamAName' | 'teamBName'
      >
    >
  ) => {
    try {
      await adminUpdateMatch(match.tournamentId, match.id, updates);
    } catch (err) {
      onNotify(formatUserError(err, 'Could not update match.'));
    }
  };

  const handleDelete = async (match: TournamentMatch) => {
    try {
      await adminDeleteMatch(match.tournamentId, match.id);
      onNotify(`Removed ${match.roundName} M${match.matchNumber}.`);
    } catch (err) {
      onNotify(formatUserError(err, 'Could not delete match.'));
    }
  };

  const handleOpenRoomModal = async (match: TournamentMatch) => {
    setRoomModalMatch(match);
    setRoomId('');
    setRoomPassword('');
    setHostNotes('');
    try {
      const existing = await fetchMatchRoomCredentials(match.tournamentId, match.id);
      if (existing) {
        setRoomId(existing.roomId);
        setRoomPassword(existing.roomPassword);
        setHostNotes(existing.hostNotes);
      }
    } catch (err) {
      onNotify(formatUserError(err, 'Could not load room credentials.'));
    }
  };

  const handlePublishMatchRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalMatch) return;
    setSavingRoom(true);
    try {
      await adminPublishMatchRoomCredentials(
        roomModalMatch.tournamentId,
        roomModalMatch.id,
        roomId,
        roomPassword,
        hostNotes,
        user.uid
      );
      onNotify(
        `Published Room ID for ${roomModalMatch.roundName} (Match #${roomModalMatch.matchNumber}).`
      );
      setRoomModalMatch(null);
    } catch (err) {
      onNotify(formatUserError(err, 'Could not publish room credentials.'));
    } finally {
      setSavingRoom(false);
    }
  };

  if (tournaments.length === 0) {
    return (
      <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
        <p className="text-sm text-zinc-300">Create a tournament first to manage its bracket and schedule.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedTid}
            onChange={(e) => setSelectedTid(e.target.value)}
            className="px-3.5 py-2 rounded-lg bg-[#121418] border border-[#282C36] text-xs font-medium text-white focus:border-orange-500 focus:outline-none min-w-[240px]"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.mode})
              </option>
            ))}
          </select>
          <span className="text-xs font-mono text-zinc-400">
            {roster.length} registered teams · {matches.length} scheduled matches
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoGenerate}
            disabled={generating || !selectedTournament}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#191C23] hover:bg-[#232732] border border-[#2B303B] text-xs font-medium text-zinc-200 transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5 text-orange-400" />
            {generating
              ? 'Generating...'
              : selectedTournament?.mode === 'Clash Squad 4v4'
                ? 'Auto-Generate 8-Team Bracket'
                : 'Auto-Generate 3-Map Schedule'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedTournament) {
                setFormat(
                  selectedTournament.mode === 'Clash Squad 4v4' ? 'bracket' : 'battle_royale'
                );
                setMapName(selectedTournament.mapName);
                setScheduledAt(selectedTournament.scheduledAt);
                setMatchNumber(matches.length + 1);
              }
              setShowAddForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Match
          </button>
        </div>
      </div>

      {/* Add Match Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateMatch}
          className="bg-[#121418] border border-[#2A303D] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xl font-bold text-white">
              Add Bracket Match / Lobby Schedule
            </h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
            <div>
              <label className="block text-zinc-400 mb-1">Match Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as MatchFormat)}
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
              >
                <option value="bracket">Knockout Bracket (Team A vs Team B)</option>
                <option value="battle_royale">Battle Royale Lobby Match</option>
              </select>
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">Round Name *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                placeholder="Quarterfinals / Match 1 — Bermuda"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-zinc-400 mb-1">Round #</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={roundIndex}
                  onChange={(e) => setRoundIndex(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Match #</label>
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={matchNumber}
                  onChange={(e) => setMatchNumber(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">Map</label>
              <select
                value={mapName}
                onChange={(e) => setMapName(e.target.value as MapName)}
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
              >
                <option value="Bermuda">Bermuda</option>
                <option value="Bermuda Remastered">Bermuda Remastered</option>
                <option value="Purgatory">Purgatory</option>
                <option value="Kalahari">Kalahari</option>
                <option value="Alpine">Alpine</option>
                <option value="Nexterra">Nexterra</option>
              </select>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">Match Start Time *</label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">Lobby Group</label>
              <input
                type="text"
                maxLength={40}
                value={lobbyGroup}
                onChange={(e) => setLobbyGroup(e.target.value)}
                placeholder="Main Lobby A / Upper Bracket"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
              />
            </div>

            {format === 'bracket' && (
              <>
                <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1F232C]">
                  <div>
                    <label className="block text-zinc-400 mb-1">Team A Name</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={teamAName}
                      onChange={(e) => setTeamAName(e.target.value)}
                      placeholder="Apex Predators"
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">Team A Tag</label>
                    <input
                      type="text"
                      maxLength={8}
                      value={teamATag}
                      onChange={(e) => setTeamATag(e.target.value.toUpperCase())}
                      placeholder="APX"
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono uppercase text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">Team B Name</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={teamBName}
                      onChange={(e) => setTeamBName(e.target.value)}
                      placeholder="Shadow Wolves"
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">Team B Tag</label>
                    <input
                      type="text"
                      maxLength={8}
                      value={teamBTag}
                      onChange={(e) => setTeamBTag(e.target.value.toUpperCase())}
                      placeholder="SWV"
                      className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono uppercase text-white"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 text-xs text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white disabled:opacity-60"
            >
              {creating ? 'Adding...' : 'Save Match'}
            </button>
          </div>
        </form>
      )}

      {/* Scheduled Matches Table */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-14 rounded-lg bg-[#121418] animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-zinc-200 mb-1">No bracket or match schedule yet</p>
          <p className="text-xs text-zinc-500 mb-4">
            Auto-generate matches from the registered roster or add rounds manually.
          </p>
        </div>
      ) : (
        <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#22252E] bg-[#15181E] text-zinc-400">
                  <th className="py-3 px-4 font-medium">Round & Timing</th>
                  <th className="py-3 px-4 font-medium">Matchup / Lobby</th>
                  <th className="py-3 px-4 font-medium">Score / Winner</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Room & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222B]">
                {matches.map((m) => (
                  <tr key={m.id} className="hover:bg-[#171A21] align-middle">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <p className="font-semibold text-white">
                        {m.roundName} · M{m.matchNumber}
                      </p>
                      <p className="font-mono text-zinc-400 mt-0.5">
                        {formatScheduleDate(m.scheduledAt)} · {m.mapName}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      {m.format === 'bracket' ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            key={`${m.id}-a-${m.teamAName}`}
                            type="text"
                            defaultValue={m.teamAName}
                            onBlur={(e) => {
                              if (e.target.value !== m.teamAName) {
                                void handleQuickUpdate(m, { teamAName: e.target.value });
                              }
                            }}
                            className="w-32 px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-zinc-100"
                          />
                          <span className="text-zinc-500">vs</span>
                          <input
                            key={`${m.id}-b-${m.teamBName}`}
                            type="text"
                            defaultValue={m.teamBName}
                            onBlur={(e) => {
                              if (e.target.value !== m.teamBName) {
                                void handleQuickUpdate(m, { teamBName: e.target.value });
                              }
                            }}
                            className="w-32 px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-zinc-100"
                          />
                        </div>
                      ) : (
                        <span className="text-zinc-300">
                          {m.lobbyGroup} ({m.participantTeams.length || roster.length} Teams)
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {m.format === 'bracket' ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            key={`${m.id}-as-${m.teamAScore}`}
                            type="number"
                            min={0}
                            max={99}
                            defaultValue={m.teamAScore}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v !== m.teamAScore) {
                                void handleQuickUpdate(m, { teamAScore: v });
                              }
                            }}
                            className="w-12 px-1.5 py-1 rounded bg-[#0D0F13] border border-[#262B35] font-mono text-center text-white"
                          />
                          <span className="text-zinc-500">:</span>
                          <input
                            key={`${m.id}-bs-${m.teamBScore}`}
                            type="number"
                            min={0}
                            max={99}
                            defaultValue={m.teamBScore}
                            onBlur={(e) => {
                              const v = Number(e.target.value);
                              if (v !== m.teamBScore) {
                                void handleQuickUpdate(m, { teamBScore: v });
                              }
                            }}
                            className="w-12 px-1.5 py-1 rounded bg-[#0D0F13] border border-[#262B35] font-mono text-center text-white"
                          />
                          <select
                            value={m.winnerName}
                            onChange={(e) =>
                              void handleQuickUpdate(m, { winnerName: e.target.value })
                            }
                            className="ml-1 px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-zinc-200 max-w-[125px]"
                          >
                            <option value="">No Winner</option>
                            {m.teamAName && <option value={m.teamAName}>{m.teamAName}</option>}
                            {m.teamBName && <option value={m.teamBName}>{m.teamBName}</option>}
                          </select>
                        </div>
                      ) : (
                        <input
                          key={`${m.id}-w-${m.winnerName}`}
                          type="text"
                          defaultValue={m.winnerName}
                          placeholder="Booyah winner..."
                          onBlur={(e) => {
                            if (e.target.value !== m.winnerName) {
                              void handleQuickUpdate(m, { winnerName: e.target.value });
                            }
                          }}
                          className="w-36 px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-zinc-100 placeholder:text-zinc-600"
                        />
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <select
                        value={m.status}
                        onChange={(e) =>
                          void handleQuickUpdate(m, { status: e.target.value as MatchStatus })
                        }
                        className="px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-zinc-200"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="check_in">Check-In</option>
                        <option value="live">Live</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenRoomModal(m)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors ${
                            m.roomPublished
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-orange-500/15 border-orange-500/30 text-orange-300 hover:bg-orange-500/25'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {m.roomPublished ? 'Room Live' : 'Set Room ID'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(m)}
                          aria-label="Delete match"
                          className="p-1.5 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Per-Match Room Credentials Modal */}
      {roomModalMatch && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePublishMatchRoom}
            className="w-full max-w-md bg-[#121418] border border-[#262A33] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Publish Match Room ID
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {roomModalMatch.roundName} · Match #{roomModalMatch.matchNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoomModalMatch(null)}
                className="p-1.5 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Free Fire Custom Room ID *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  placeholder="e.g. 64920183"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Room Password *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={roomPassword}
                  onChange={(e) => setRoomPassword(e.target.value)}
                  placeholder="e.g. 4411"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Lobby Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={hostNotes}
                  onChange={(e) => setHostNotes(e.target.value)}
                  placeholder="Room starts sharply on schedule. Sit in assigned slot."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-xs text-white focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoomModalMatch(null)}
                className="px-4 py-2 rounded-lg text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRoom}
                className="px-5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white disabled:opacity-60"
              >
                {savingRoom ? 'Publishing...' : 'Publish Room ID'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
