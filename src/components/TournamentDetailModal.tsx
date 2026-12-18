import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  fetchRoomCredentials,
  fetchTournamentRoster,
} from '../services/tournamentService';
import {
  formatInr,
  formatScheduleDate,
  isTournamentRegistrationOpen,
  MAP_IMAGES,
  type Registration,
  type RoomCredentials,
  type RosterEntry,
  type Tournament,
} from '../types';
import { MediaImage } from './MediaImage';

interface TournamentDetailModalProps {
  tournament: Tournament;
  myRegistration: Registration | null;
  isAdmin: boolean;
  onClose: () => void;
  onRegisterClick: () => void;
  onViewMyEntries: () => void;
  onOpenSchedule: () => void;
}

export function TournamentDetailModal({
  tournament,
  myRegistration,
  isAdmin,
  onClose,
  onRegisterClick,
  onViewMyEntries,
  onOpenSchedule,
}: TournamentDetailModalProps) {
  const [subTab, setSubTab] = useState<'overview' | 'roster' | 'room'>('overview');
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [roomCreds, setRoomCreds] = useState<RoomCredentials | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const canAccessRoom = isAdmin || myRegistration?.status === 'confirmed';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    setLoadingRoster(true);
    fetchTournamentRoster(tournament.id)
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
    };
  }, [tournament.id]);

  useEffect(() => {
    if (!canAccessRoom) {
      setRoomCreds(null);
      return;
    }
    let active = true;
    setLoadingRoom(true);
    fetchRoomCredentials(tournament.id)
      .then((creds) => {
        if (active) setRoomCreds(creds);
      })
      .finally(() => {
        if (active) setLoadingRoom(false);
      });
    return () => {
      active = false;
    };
  }, [tournament.id, canAccessRoom]);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const slotsLeft = Math.max(0, tournament.maxSlots - tournament.registeredSlots);
  const canRegisterNow = isTournamentRegistrationOpen(tournament);
  const statusLabel =
    tournament.status === 'open'
      ? canRegisterNow
        ? 'Registration Open'
        : 'Registration Closed'
      : tournament.status === 'full'
        ? 'Slots Full'
        : tournament.status === 'live'
          ? 'Match Live'
          : tournament.status === 'completed'
            ? 'Completed'
            : 'Cancelled';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-3xl max-h-[90vh] bg-[#111215] border border-[#262932] shadow-2xl rounded-md overflow-hidden flex flex-col"
      >
        {/* Header banner */}
        <div className="relative h-44 sm:h-52 shrink-0 overflow-hidden bg-[#0E1014]">
          <MediaImage
            src={MAP_IMAGES[tournament.mapImageKey]}
            alt={`${tournament.mapName} tournament map preview`}
            fallbackLabel={tournament.mapName}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121418] via-[#121418]/65 to-black/25" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tournament details"
            className="absolute top-4 right-4 w-9 h-9 rounded-lg bg-black/60 hover:bg-black/85 border border-white/10 text-zinc-200 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute bottom-5 left-6 right-6">
            <p className="text-xs font-medium text-zinc-300 mb-1.5">
              {tournament.gameVersion}
              <span className="mx-2 text-zinc-500">·</span>
              {tournament.mode}
              <span className="mx-2 text-zinc-500">·</span>
              {tournament.mapName} ({tournament.perspective})
              <span className="mx-2 text-zinc-500">·</span>
              <span
                className={
                  tournament.status === 'open'
                    ? 'text-emerald-400'
                    : tournament.status === 'full' || tournament.status === 'cancelled'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                }
              >
                {statusLabel}
              </span>
            </p>
            <h2
              id="tournament-modal-title"
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight"
            >
              {tournament.title}
            </h2>
          </div>
        </div>

        {/* Sub-navigation segmented bar */}
        <div className="px-6 pt-4 pb-3 border-b border-[#22252E] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-[#1A1D24] rounded-lg">
            {(
              [
                { id: 'overview', label: 'Briefing & Rules' },
                { id: 'roster', label: `Registered Roster (${roster.length})` },
                { id: 'room', label: 'Room ID & Pass' },
              ] as const
            ).map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="detail-modal-subtab"
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      className="absolute inset-0 rounded-sm bg-[#242731]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {subTab === 'overview' && (
            <div className="space-y-6">
              {/* Key metrics strip — clean hairline dividers, no nested cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#22252E]">
                <div>
                  <p className="text-xs text-zinc-400 mb-1">Prize Pool</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-white">
                    {formatInr(tournament.prizePool)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400 mb-1">Entry Fee</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-orange-400">
                    {formatInr(tournament.entryFee)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400 mb-1">Per Kill Reward</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-zinc-100">
                    {tournament.perKillReward > 0 ? formatInr(tournament.perKillReward) : 'Placement'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400 mb-1">Slots Filled</p>
                  <p className="font-mono tabular-nums text-xl font-semibold text-zinc-100">
                    {tournament.registeredSlots} / {tournament.maxSlots}
                  </p>
                </div>
              </div>

              {/* Schedule & Organizer metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <p className="text-xs text-zinc-400">Match Schedule</p>
                  <p className="font-mono tabular-nums text-zinc-100">
                    {formatScheduleDate(tournament.scheduledAt)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-zinc-400">Registration Closes</p>
                  <p className="font-mono tabular-nums text-zinc-100">
                    {formatScheduleDate(tournament.registrationClosesAt)}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs text-zinc-400">Hosted By</p>
                  <p className="text-zinc-100">{tournament.organizerName}</p>
                </div>
                {tournament.entryFee > 0 && tournament.upiId && (
                  <div className="space-y-1">
                    <p className="text-xs text-zinc-400">Organizer UPI ID</p>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-zinc-100">{tournament.upiId}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('upi', tournament.upiId)}
                        className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
                      >
                        {copiedField === 'upi' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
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
                )}
              </div>

              {/* Rules summary */}
              <div className="pt-4 border-t border-[#22252E]">
                <h3 className="font-display text-lg font-bold tracking-tight text-white mb-2">
                  Match Rules & Lobby Protocol
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-line">
                  {tournament.rulesSummary}
                </p>
              </div>
            </div>
          )}

          {subTab === 'roster' && (
            <div>
              {loadingRoster ? (
                <div className="space-y-3 py-6">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-10 rounded bg-[#1A1D24] animate-pulse" />
                  ))}
                </div>
              ) : roster.length === 0 ? (
                <div className="py-12 text-center">
                  <Users className="w-7 h-7 text-zinc-500 mx-auto mb-3" />
                  <p className="text-sm font-medium text-zinc-200 mb-1">No teams registered yet</p>
                  <p className="text-xs text-zinc-400">
                    Claim Slot #1 by registering your squad or solo entry.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#22252E] text-xs text-zinc-400">
                        <th className="py-2.5 pr-4 font-medium">Slot</th>
                        <th className="py-2.5 pr-4 font-medium">Team / Player</th>
                        <th className="py-2.5 pr-4 font-medium">Captain IGN</th>
                        <th className="py-2.5 pr-4 font-medium">Guild</th>
                        <th className="py-2.5 text-right font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1D2028] text-sm">
                      {roster.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#171A21] transition-colors">
                          <td className="py-3 pr-4 font-mono tabular-nums text-zinc-400">
                            #{String(entry.slotNumber).padStart(2, '0')}
                          </td>
                          <td className="py-3 pr-4 font-medium text-white">
                            {entry.teamName}
                            {entry.teamTag && (
                              <span className="ml-1.5 font-mono text-xs text-orange-400">
                                [{entry.teamTag}]
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-zinc-300">{entry.captainIgn}</td>
                          <td className="py-3 pr-4 text-zinc-400">{entry.guildName || '—'}</td>
                          <td className="py-3 text-right text-xs font-medium">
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
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {subTab === 'room' && (
            <div className="py-2">
              {!canAccessRoom ? (
                <div className="py-10 text-center max-w-md mx-auto">
                  <Lock className="w-7 h-7 text-zinc-500 mx-auto mb-3" />
                  <h3 className="font-display text-xl font-bold text-white mb-1.5">
                    Protected Custom Room Lobby
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    {myRegistration?.status === 'pending'
                      ? 'Your registration is awaiting UPI payment verification. Once confirmed by the organizer, the Room ID and Password will unlock automatically here.'
                      : 'Only confirmed entrants for this tournament can view the Free Fire Custom Room ID and Password.'}
                  </p>
                </div>
              ) : loadingRoom ? (
                <div className="h-24 rounded-lg bg-[#1A1D24] animate-pulse" />
              ) : !roomCreds ? (
                <div className="py-10 text-center max-w-md mx-auto">
                  <KeyRound className="w-7 h-7 text-amber-400/80 mx-auto mb-3" />
                  <h3 className="font-display text-xl font-bold text-white mb-1.5">
                    Slot Confirmed — Room Not Published Yet
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    You are verified for Slot #{myRegistration?.slotNumber ?? 'Admin'}. Check back
                    15 minutes before match time ({formatScheduleDate(tournament.scheduledAt)}) when
                    the organizer publishes the Room ID and Password.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-400 text-xs font-medium">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verified Room Access Unlocked</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'roomBoth',
                          `Room ID: ${roomCreds.roomId} | Password: ${roomCreds.roomPassword}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1A1D24] hover:bg-[#242833] border border-[#2B303C] text-xs font-medium text-zinc-200 transition-colors"
                    >
                      {copiedField === 'roomBoth' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied Both
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy ID + Pass
                        </>
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-lg bg-[#181B22] border border-[#262B35]">
                      <p className="text-xs text-zinc-400 mb-1">Custom Room ID</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xl font-semibold text-white">
                          {roomCreds.roomId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('roomId', roomCreds.roomId)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#232732] hover:bg-[#2C3140] text-xs font-medium text-zinc-200 transition-colors"
                        >
                          {copiedField === 'roomId' ? (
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
                    <div className="p-4 rounded-lg bg-[#181B22] border border-[#262B35]">
                      <p className="text-xs text-zinc-400 mb-1">Room Password</p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xl font-semibold text-white">
                          {roomCreds.roomPassword}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('roomPass', roomCreds.roomPassword)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#232732] hover:bg-[#2C3140] text-xs font-medium text-zinc-200 transition-colors"
                        >
                          {copiedField === 'roomPass' ? (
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
                  </div>
                  {roomCreds.hostNotes && (
                    <div className="pt-3 border-t border-[#22252E]">
                      <p className="text-xs text-zinc-400 mb-1">Host Instructions</p>
                      <p className="text-sm text-zinc-200 leading-relaxed">{roomCreds.hostNotes}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA bar */}
        <div className="px-6 py-4 border-t border-[#22252E] bg-[#0F1115] flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="text-xs text-zinc-400">
            {myRegistration ? (
              <span>
                Your Slot:{' '}
                <strong className="font-mono text-white">#{myRegistration.slotNumber}</strong>
                <span className="mx-2 text-zinc-600">·</span>
                <span className="capitalize text-zinc-200">{myRegistration.status}</span>
              </span>
            ) : (
              <span>
                <strong className="font-mono tabular-nums text-white">{slotsLeft}</strong>{' '}
                {slotsLeft === 1 ? 'slot' : 'slots'} remaining
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenSchedule}
              className="px-4 py-2 rounded-lg bg-[#1A1E27] hover:bg-[#242936] border border-[#2B303C] text-xs sm:text-sm font-medium text-zinc-100 transition-colors whitespace-nowrap"
            >
              Bracket & Schedule
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-300 hover:text-white hover:bg-[#1B1F27] transition-colors whitespace-nowrap"
            >
              Close
            </button>
            {myRegistration ? (
              <button
                type="button"
                onClick={onViewMyEntries}
                className="px-5 py-2 rounded-lg bg-[#232732] hover:bg-[#2E3342] text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                Manage My Entry
              </button>
            ) : canRegisterNow ? (
              <button
                type="button"
                onClick={onRegisterClick}
                className="clip-angled-sm px-5 py-2 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap"
              >
                Register {tournament.mode === 'Solo' ? 'Player' : 'Squad'}
              </button>
            ) : (
              <span className="text-xs font-medium text-zinc-500">Registration Closed</span>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
