import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Edit3,
  KeyRound,
  Save,
  ShieldCheck,
  Ticket,
  XCircle,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import { formatUserError } from '../firebase';
import {
  cancelRegistration,
  fetchRoomCredentials,
  saveUserProfile,
} from '../services/tournamentService';
import {
  formatInr,
  formatScheduleDate,
  formatTimeRemainingShort,
  type DeviceType,
  type Registration,
  type RoomCredentials,
  type Tournament,
  type UserProfile,
  VALIDATION,
} from '../types';

interface MyEntriesViewProps {
  user: User | null;
  registrations: Registration[];
  tournamentsById: Record<string, Tournament>;
  userProfile: UserProfile | null;
  onSignIn: () => void;
  onBrowseTournaments: () => void;
  onOpenSchedule: (tournamentId: string) => void;
  onEditRegistration: (reg: Registration, tournament: Tournament) => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

export function MyEntriesView({
  user,
  registrations,
  tournamentsById,
  userProfile,
  onSignIn,
  onBrowseTournaments,
  onOpenSchedule,
  onEditRegistration,
  onProfileUpdated,
}: MyEntriesViewProps) {
  const [roomMap, setRoomMap] = useState<Record<string, RoomCredentials | 'empty' | 'loading'>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [busyCancelId, setBusyCancelId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Player autofill profile state
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName ?? user?.displayName ?? ''
  );
  const [defaultIgn, setDefaultIgn] = useState(userProfile?.defaultIgn ?? '');
  const [defaultFfUid, setDefaultFfUid] = useState(userProfile?.defaultFfUid ?? '');
  const [defaultGuild, setDefaultGuild] = useState(userProfile?.defaultGuild ?? '');
  const [defaultWhatsapp, setDefaultWhatsapp] = useState(userProfile?.defaultWhatsapp ?? '');
  const [defaultDevice, setDefaultDevice] = useState<DeviceType>(
    userProfile?.defaultDevice ?? 'Mobile'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || user?.displayName || '');
      setDefaultIgn(userProfile.defaultIgn || '');
      setDefaultFfUid(userProfile.defaultFfUid || '');
      setDefaultGuild(userProfile.defaultGuild || '');
      setDefaultWhatsapp(userProfile.defaultWhatsapp || '');
      setDefaultDevice(userProfile.defaultDevice || 'Mobile');
    } else if (user) {
      setDisplayName(user.displayName || '');
    }
  }, [userProfile, user]);

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16">
        <div className="max-w-lg mx-auto bg-[#121418] border border-[#242832] rounded-xl p-8 text-center">
          <Ticket className="w-8 h-8 text-orange-400 mx-auto mb-4" />
          <h1 className="font-display text-3xl font-bold text-white mb-2">
            Track Your Tournament Entries
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            Sign in with Google to view your assigned slots, check UPI verification status, copy
            Custom Room IDs & Passwords, and save your Free Fire UID for faster registration.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-6 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

  const handleLoadRoom = async (tournamentId: string) => {
    setRoomMap((prev) => ({ ...prev, [tournamentId]: 'loading' }));
    try {
      const creds = await fetchRoomCredentials(tournamentId);
      setRoomMap((prev) => ({ ...prev, [tournamentId]: creds ?? 'empty' }));
    } catch {
      setRoomMap((prev) => ({ ...prev, [tournamentId]: 'empty' }));
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleCancel = async (reg: Registration) => {
    setActionError(null);
    setBusyCancelId(reg.id);
    try {
      await cancelRegistration(reg);
      setConfirmCancelId(null);
    } catch (err) {
      setActionError(formatUserError(err, 'Unable to cancel registration.'));
    } finally {
      setBusyCancelId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);

    if (defaultFfUid.trim() && !VALIDATION.FF_UID_PATTERN.test(defaultFfUid.trim())) {
      setProfileNotice('Free Fire UID must be 7 to 13 digits.');
      return;
    }
    if (defaultWhatsapp.trim() && !VALIDATION.WHATSAPP_PATTERN.test(defaultWhatsapp.trim())) {
      setProfileNotice('Enter a valid WhatsApp number (8 to 16 digits).');
      return;
    }

    setSavingProfile(true);
    try {
      const next: UserProfile = {
        uid: user.uid,
        displayName: displayName.trim() || user.displayName || 'Player',
        defaultIgn: defaultIgn.trim(),
        defaultFfUid: defaultFfUid.trim(),
        defaultGuild: defaultGuild.trim(),
        defaultWhatsapp: defaultWhatsapp.trim(),
        defaultDevice,
      };
      await saveUserProfile(next);
      onProfileUpdated(next);
      setProfileNotice('Player profile saved for one-click autofill.');
    } catch (err) {
      setProfileNotice(formatUserError(err, 'Could not save profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const sortedRegs = [...registrations].sort((a, b) => {
    const order = { confirmed: 0, pending: 1, rejected: 2, cancelled: 3 };
    return order[a.status] - order[b.status];
  });

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 space-y-12">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#22252E] pb-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-white">
            My Entries & Player Profile
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Signed in as <span className="text-zinc-200">{user.email}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseTournaments}
          className="px-4 py-2 rounded-lg bg-[#191C23] hover:bg-[#232732] border border-[#2B303B] text-xs font-semibold text-zinc-100 transition-colors whitespace-nowrap"
        >
          Browse Tournaments
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300"
        >
          {actionError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 8 cols: Registrations list */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white">
              Registered Tournaments ({sortedRegs.length})
            </h2>
          </div>

          {sortedRegs.length === 0 ? (
            <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
              <p className="text-base font-medium text-zinc-200 mb-1.5">
                No tournament entries yet
              </p>
              <p className="text-sm text-zinc-400 mb-6">
                Pick an open Free Fire match to reserve your squad or solo slot.
              </p>
              <button
                type="button"
                onClick={onBrowseTournaments}
                className="px-5 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors"
              >
                Explore Open Matches
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {sortedRegs.map((reg) => {
                const tournament = tournamentsById[reg.tournamentId];
                const roomState = roomMap[reg.tournamentId];
                const statusColor =
                  reg.status === 'confirmed'
                    ? 'text-emerald-400'
                    : reg.status === 'pending'
                      ? 'text-amber-400'
                      : reg.status === 'rejected'
                        ? 'text-rose-400'
                        : 'text-zinc-500';
                const statusText =
                  reg.status === 'confirmed'
                    ? 'Confirmed'
                    : reg.status === 'pending'
                      ? 'Pending Verification'
                      : reg.status === 'rejected'
                        ? 'Rejected'
                        : 'Cancelled';

                return (
                  <motion.article
                    key={reg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="bg-[#111215] border border-[#23252C] hover:border-[#393D4A] rounded-md p-6 space-y-5 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-zinc-400 mb-1">
                          <span className="font-mono tabular-nums text-zinc-200">
                            Slot #{String(reg.slotNumber).padStart(2, '0')}
                          </span>
                          <span className="mx-2 text-zinc-600">·</span>
                          {reg.mode}
                          <span className="mx-2 text-zinc-600">·</span>
                          <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                        </p>
                        <h3 className="font-display text-2xl font-bold text-white leading-tight">
                          {reg.tournamentTitle}
                        </h3>
                        {tournament && (
                          <p className="text-xs text-zinc-400 mt-1 font-mono tabular-nums">
                            Starts {formatScheduleDate(tournament.scheduledAt)} · {tournament.mapName}
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-xs text-zinc-400">Entry Fee</p>
                        <p className="font-mono tabular-nums text-base font-semibold text-white">
                          {formatInr(reg.entryFeePaid)}
                        </p>
                      </div>
                    </div>

                    {/* Roster & UTR summary */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#1F232C] text-xs">
                      <div>
                        <p className="text-zinc-500 mb-0.5">Team & Squad Size</p>
                        <p className="text-zinc-100 font-medium">
                          {reg.teamName}
                          {reg.teamTag && (
                            <span className="ml-1.5 font-mono text-orange-400">[{reg.teamTag}]</span>
                          )}
                        </p>
                        <p className="text-zinc-400 font-mono mt-0.5">
                          {reg.squadSize ?? reg.teammates.length + 1} Players · {reg.captainIgn} ({reg.captainUid})
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 mb-0.5">Contact & Server</p>
                        <p className="text-zinc-200 font-mono">{reg.whatsappNumber}</p>
                        <p className="text-zinc-400 mt-0.5">
                          {reg.deviceType}
                          {reg.serverRegion ? ` · ${reg.serverRegion}` : ''}
                          {reg.guildName ? ` · ${reg.guildName}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500 mb-0.5">Payment Verification</p>
                        <p className="text-zinc-200">{reg.paymentMethod}</p>
                        <p className="text-zinc-400 font-mono mt-0.5 truncate" title={reg.paymentRef}>
                          Ref: {reg.paymentRef}
                        </p>
                      </div>
                    </div>

                    {reg.teammates.length > 0 && (
                      <div className="pt-3 border-t border-[#1F232C]">
                        <p className="text-xs text-zinc-500 mb-2">Squad Teammates</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs">
                          {reg.teammates.map((tm, idx) => (
                            <div
                              key={`${tm.uid}-${idx}`}
                              className="flex items-center justify-between gap-2 text-zinc-300"
                            >
                              <span className="truncate">
                                <span className="text-zinc-500 mr-1.5">{tm.role}:</span>
                                {tm.ign}
                              </span>
                              <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                                {tm.uid}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {reg.organizerNote && (
                      <div className="px-3.5 py-2.5 rounded-lg bg-[#181B22] border border-[#262B35] text-xs text-zinc-300">
                        <span className="text-zinc-500 font-medium mr-2">Organizer Note:</span>
                        {reg.organizerNote}
                      </div>
                    )}

                    {/* Room Credentials Reveal for Confirmed entries */}
                    {reg.status === 'confirmed' && (
                      <div className="pt-4 border-t border-[#1F232C]">
                        {!roomState ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleLoadRoom(reg.tournamentId)}
                              className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
                            >
                              <KeyRound className="w-4 h-4" />
                              Check Custom Room ID & Password
                            </button>
                            {tournament && (() => {
                              const unlockMs = new Date(tournament.scheduledAt).getTime() - 10 * 60 * 1000;
                              const left = Number.isNaN(unlockMs)
                                ? null
                                : formatTimeRemainingShort(new Date(unlockMs).toISOString());
                              return (
                                <span className="font-mono text-[11px] text-zinc-500">
                                  {left ? `Unlocks in ${left}` : 'T-10m unlock window open'}
                                </span>
                              );
                            })()}
                          </div>
                        ) : roomState === 'loading' ? (
                          <p className="text-xs text-zinc-400">Checking custom room lobby...</p>
                        ) : roomState === 'empty' ? (
                          <p className="text-xs text-zinc-400">
                            Room ID & Password not published yet. They will be sent to your WhatsApp
                            and unlocked here 10 minutes before match start.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                                <ShieldCheck className="w-4 h-4" />
                                <span>Custom Room Credentials Live</span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    `${reg.id}-both`,
                                    `Room ID: ${roomState.roomId} | Password: ${roomState.roomPassword}`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#181B22] hover:bg-[#222630] border border-[#292D38] text-[11px] font-medium text-zinc-200 transition-colors"
                              >
                                {copiedKey === `${reg.id}-both` ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" /> Copied Both
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" /> Copy ID + Pass
                                  </>
                                )}
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#262B35]">
                                <div>
                                  <p className="text-[11px] text-zinc-500">Room ID</p>
                                  <p className="font-mono text-sm font-semibold text-white">
                                    {roomState.roomId}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`${reg.id}-id`, roomState.roomId)}
                                  className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
                                >
                                  {copiedKey === `${reg.id}-id` ? (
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
                              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#262B35]">
                                <div>
                                  <p className="text-[11px] text-zinc-500">Password</p>
                                  <p className="font-mono text-sm font-semibold text-white">
                                    {roomState.roomPassword}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(`${reg.id}-pw`, roomState.roomPassword)
                                  }
                                  className="inline-flex items-center gap-1 text-xs text-orange-400 hover:text-orange-300"
                                >
                                  {copiedKey === `${reg.id}-pw` ? (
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

                    {/* Actions row */}
                    {(reg.status === 'pending' || reg.status === 'confirmed') && (
                      <div className="pt-3 border-t border-[#1F232C] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenSchedule(reg.tournamentId)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1E26] hover:bg-[#242935] text-xs font-medium text-orange-300 transition-colors"
                          >
                            Bracket & Schedule
                          </button>
                          {reg.status === 'pending' && tournament && (
                            <button
                              type="button"
                              onClick={() => onEditRegistration(reg, tournament)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1E26] hover:bg-[#242935] text-xs font-medium text-zinc-200 transition-colors"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit Squad / UTR
                            </button>
                          )}
                        </div>

                        {confirmCancelId === reg.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-amber-300">
                              Permanent — you cannot re-register for this lobby.
                            </span>
                            <button
                              type="button"
                              disabled={busyCancelId === reg.id}
                              onClick={() => handleCancel(reg)}
                              className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition-colors disabled:opacity-60"
                            >
                              {busyCancelId === reg.id ? 'Cancelling...' : 'Confirm Withdraw'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="px-2.5 py-1.5 text-xs text-zinc-400 hover:text-white"
                            >
                              Keep Slot
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(reg.id)}
                            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-rose-400 transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Withdraw Entry
                          </button>
                        )}
                      </div>
                    )}
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 4 cols: Saved Player Autofill Profile */}
        <aside className="lg:col-span-4 bg-[#121418] border border-[#242832] rounded-xl p-6">
          <h2 className="font-display text-2xl font-bold text-white mb-1">
            Saved Free Fire Profile
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed mb-5">
            Save your default IGN, numeric UID, and WhatsApp once to autofill tournament forms in
            one click.
          </p>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Full Name</label>
              <input
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Default Free Fire IGN
              </label>
              <input
                type="text"
                maxLength={VALIDATION.IGN_MAX}
                value={defaultIgn}
                onChange={(e) => setDefaultIgn(e.target.value)}
                placeholder="Your in-game name"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Default Free Fire UID
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={13}
                value={defaultFfUid}
                onChange={(e) => setDefaultFfUid(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="7–13 digit numeric UID"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                Guild / Clan Name
              </label>
              <input
                type="text"
                maxLength={VALIDATION.GUILD_MAX}
                value={defaultGuild}
                onChange={(e) => setDefaultGuild(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">
                WhatsApp Number
              </label>
              <input
                type="tel"
                maxLength={16}
                value={defaultWhatsapp}
                onChange={(e) => setDefaultWhatsapp(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1">Device</label>
              <div className="grid grid-cols-2 gap-2">
                {(['Mobile', 'Tablet'] as DeviceType[]).map((dev) => (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => setDefaultDevice(dev)}
                    className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      defaultDevice === dev
                        ? 'bg-orange-500/15 border-orange-500 text-orange-300'
                        : 'bg-[#0D0F13] border-[#282C36] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {dev}
                  </button>
                ))}
              </div>
            </div>

            {profileNotice && (
              <p className="text-xs text-orange-300 leading-relaxed">{profileNotice}</p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#222631] hover:bg-[#2B303E] border border-[#323847] text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingProfile ? 'Saving...' : 'Save Player Defaults'}
            </button>
          </form>
        </aside>
      </div>
    </section>
  );
}
