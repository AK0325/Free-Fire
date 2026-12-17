import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import {
  adminPublishRoomCredentials,
  fetchRoomCredentials,
} from '../services/tournamentService';
import {
  broadcastRoomCredentialsWhatsApp,
  buildGroupRoomAnnouncement,
  buildRegistrationConfirmationMessage,
  buildRoomCredentialsMessage,
  buildWhatsAppLink,
  cancelScheduledRoomJob,
  fetchConfirmationLog,
  fetchScheduledRoomJobs,
  scheduleTenMinRoomBroadcast,
  sendRegistrationWhatsAppConfirmation,
  type BroadcastResultItem,
  type ConfirmationLogEntry,
  type ScheduledRoomJobInfo,
  type WhatsAppProvider,
} from '../services/whatsappService';
import {
  COMMUNITY_CONTACT,
  formatScheduleDate,
  type Registration,
  type Tournament,
} from '../types';

interface OrganizerWhatsAppPanelProps {
  user: User;
  tournaments: Tournament[];
  registrations: Registration[];
  onNotify: (msg: string) => void;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00m 00s';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function OrganizerWhatsAppPanel({
  user,
  tournaments,
  registrations,
  onNotify,
}: OrganizerWhatsAppPanelProps) {
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    tournaments[0]?.id ?? ''
  );
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [hostNotes, setHostNotes] = useState(
    'Join your assigned slot number immediately. Match launches sharp on time.'
  );
  const [includePending, setIncludePending] = useState(true);

  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [activeProvider, setActiveProvider] = useState<WhatsAppProvider>('none');
  const [confirmationLogs, setConfirmationLogs] = useState<ConfirmationLogEntry[]>([]);
  const [resendingRegId, setResendingRegId] = useState<string | null>(null);
  const [scheduledJobs, setScheduledJobs] = useState<ScheduledRoomJobInfo[]>([]);
  const [broadcastResults, setBroadcastResults] = useState<Record<string, BroadcastResultItem>>({});
  const [manualSentIds, setManualSentIds] = useState<Record<string, boolean>>({});
  const [sendingNow, setSendingNow] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [copiedGroup, setCopiedGroup] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!selectedTournamentId && tournaments.length > 0) {
      setSelectedTournamentId(tournaments[0].id);
    }
  }, [tournaments, selectedTournamentId]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const selectedTournament = useMemo(
    () => tournaments.find((t) => t.id === selectedTournamentId) ?? null,
    [tournaments, selectedTournamentId]
  );

  // Load existing room credentials when tournament changes
  useEffect(() => {
    if (!selectedTournamentId) return;
    let active = true;
    setBroadcastResults({});
    setManualSentIds({});
    void fetchRoomCredentials(selectedTournamentId).then((creds) => {
      if (!active) return;
      if (creds) {
        setRoomId(creds.roomId);
        setRoomPassword(creds.roomPassword);
        setHostNotes(
          creds.hostNotes ||
            'Join your assigned slot number immediately. Match launches sharp on time.'
        );
      } else {
        setRoomId('');
        setRoomPassword('');
      }
    });
    return () => {
      active = false;
    };
  }, [selectedTournamentId]);

  const loadJobs = async () => {
    try {
      const [jobsRes, logRes] = await Promise.all([
        fetchScheduledRoomJobs(user),
        fetchConfirmationLog(user),
      ]);
      setCloudConfigured(jobsRes.configured || logRes.configured);
      setActiveProvider(logRes.provider);
      setScheduledJobs(jobsRes.jobs);
      setConfirmationLogs(logRes.logs);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    void loadJobs();
  }, [user]);

  const handleAutoSendConfirmation = async (reg: Registration) => {
    if (!selectedTournament) return;
    setResendingRegId(reg.id);
    try {
      const res = await sendRegistrationWhatsAppConfirmation(user, reg, selectedTournament);
      await loadJobs();
      if (res.delivered) {
        onNotify(
          `Official confirmation sent automatically by Organizer Team to ${reg.teamName} (${reg.whatsappNumber}).`
        );
      } else if (!res.configured) {
        onNotify(
          'Add Meta WhatsApp Cloud API or Twilio WhatsApp credentials in Render Environment Variables for automatic delivery, or use the WhatsApp button to send from your Organizer WhatsApp.'
        );
      } else {
        onNotify(res.error || 'Could not deliver confirmation via WhatsApp API.');
      }
    } finally {
      setResendingRegId(null);
    }
  };

  const targetRegistrations = useMemo(() => {
    if (!selectedTournamentId) return [];
    return registrations
      .filter((r) => {
        if (r.tournamentId !== selectedTournamentId) return false;
        if (r.status === 'confirmed') return true;
        if (includePending && r.status === 'pending') return true;
        return false;
      })
      .sort((a, b) => a.slotNumber - b.slotNumber);
  }, [registrations, selectedTournamentId, includePending]);

  const timingState = useMemo(() => {
    if (!selectedTournament) return null;
    const startMs = new Date(selectedTournament.scheduledAt).getTime();
    if (Number.isNaN(startMs)) return null;
    const dropMs = startMs - 10 * 60 * 1000;
    const msToStart = startMs - nowMs;
    const msToDrop = dropMs - nowMs;

    if (msToStart <= 0) {
      return { phase: 'started' as const, label: 'Match start time reached', dropMs };
    }
    if (msToDrop <= 0) {
      return {
        phase: 'window_open' as const,
        label: `10-Min Drop Window Open · Starts in ${formatCountdown(msToStart)}`,
        dropMs,
      };
    }
    return {
      phase: 'waiting' as const,
      label: `10-Min Drop opens in ${formatCountdown(msToDrop)} (Match in ${formatCountdown(msToStart)})`,
      dropMs,
    };
  }, [selectedTournament, nowMs]);

  const buildRecipientsPayload = () =>
    targetRegistrations.map((r) => ({
      registrationId: r.id,
      teamName: r.teamName,
      captainIgn: r.captainIgn,
      slotNumber: r.slotNumber,
      whatsappNumber: r.whatsappNumber,
    }));

  const handleBroadcastNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTournament) return;
    if (!roomId.trim() || !roomPassword.trim()) {
      onNotify('Enter both Free Fire Custom Room ID and Password before sending.');
      return;
    }

    setSendingNow(true);
    try {
      // 1. Always save Room ID & Password to Firestore so confirmed players can also view it in My Entries
      await adminPublishRoomCredentials(
        selectedTournament.id,
        roomId,
        roomPassword,
        hostNotes,
        user.uid
      );

      if (targetRegistrations.length === 0) {
        onNotify(
          `Saved Room ID & Password for ${selectedTournament.title}. No registered participants found to message yet.`
        );
        return;
      }

      // 2. Dispatch via WhatsApp API (or build personalized one-click links in manual mode)
      const summary = await broadcastRoomCredentialsWhatsApp(user, {
        tournamentTitle: selectedTournament.title,
        mapName: selectedTournament.mapName,
        mode: selectedTournament.mode,
        scheduledAt: selectedTournament.scheduledAt,
        roomId: roomId.trim(),
        roomPassword: roomPassword.trim(),
        hostNotes: hostNotes.trim(),
        recipients: buildRecipientsPayload(),
      });

      const nextMap: Record<string, BroadcastResultItem> = {};
      for (const item of summary.results) {
        nextMap[item.registrationId] = item;
      }
      setBroadcastResults(nextMap);
      setCloudConfigured(summary.configured);

      if (summary.configured) {
        onNotify(
          `Room ID & Password published and sent on WhatsApp to ${summary.sentCount}/${summary.results.length} participants${summary.failedCount > 0 ? ` (${summary.failedCount} failed)` : ''}.`
        );
      } else {
        onNotify(
          `Room ID & Password published live! Use the one-click WhatsApp buttons below to send to all ${summary.results.length} participants (or copy the group announcement).`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send Room ID & Password.');
    } finally {
      setSendingNow(false);
    }
  };

  const handleScheduleTenMin = async () => {
    if (!selectedTournament) return;
    if (!roomId.trim() || !roomPassword.trim()) {
      onNotify('Enter Room ID & Password first to schedule the 10-minute pre-match drop.');
      return;
    }
    if (targetRegistrations.length === 0) {
      onNotify('No registered participants in this tournament yet.');
      return;
    }

    setScheduling(true);
    try {
      await adminPublishRoomCredentials(
        selectedTournament.id,
        roomId,
        roomPassword,
        hostNotes,
        user.uid
      );

      const res = await scheduleTenMinRoomBroadcast(user, {
        tournamentId: selectedTournament.id,
        tournamentTitle: selectedTournament.title,
        mapName: selectedTournament.mapName,
        mode: selectedTournament.mode,
        scheduledAt: selectedTournament.scheduledAt,
        roomId: roomId.trim(),
        roomPassword: roomPassword.trim(),
        hostNotes: hostNotes.trim(),
        recipients: buildRecipientsPayload(),
      });

      if (res.results) {
        const nextMap: Record<string, BroadcastResultItem> = {};
        for (const item of res.results) {
          nextMap[item.registrationId] = item;
        }
        setBroadcastResults(nextMap);
      }

      await loadJobs();

      if (res.immediate) {
        onNotify(
          `Match is within 10 minutes — Room ID & Password published and triggered immediately for ${res.job.recipientCount} participants.`
        );
      } else {
        onNotify(
          `Scheduled 10-minute pre-match WhatsApp drop for ${formatScheduleDate(res.job.sendAtIso)} (${res.job.recipientCount} participants).`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not schedule 10-minute drop.');
    } finally {
      setScheduling(false);
    }
  };

  const handleCancelJob = async (tournamentId: string) => {
    await cancelScheduledRoomJob(user, tournamentId);
    await loadJobs();
    onNotify('Cancelled scheduled 10-minute pre-match broadcast.');
  };

  const handleCopyGroupAnnouncement = () => {
    if (!selectedTournament || !roomId.trim() || !roomPassword.trim()) {
      onNotify('Enter Room ID and Password first to copy the group broadcast.');
      return;
    }
    const text = buildGroupRoomAnnouncement({
      tournamentTitle: selectedTournament.title,
      mapName: selectedTournament.mapName,
      mode: selectedTournament.mode,
      scheduledAt: selectedTournament.scheduledAt,
      roomId: roomId.trim(),
      roomPassword: roomPassword.trim(),
      hostNotes: hostNotes.trim(),
      teamCount: targetRegistrations.length,
    });
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedGroup(true);
    setTimeout(() => setCopiedGroup(false), 1800);
  };

  if (tournaments.length === 0) {
    return (
      <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
        <p className="text-sm font-medium text-zinc-200 mb-1">No tournaments available</p>
        <p className="text-xs text-zinc-500">
          Create or seed a tournament first to configure 10-minute pre-match WhatsApp Room ID drops.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Delivery Mode Info Strip */}
      <div className="bg-[#121418] border border-[#242832] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <p className="text-xs font-semibold text-white">
            Organizer & Team Auto-Sender:{' '}
            <span className={cloudConfigured ? 'text-emerald-400' : 'text-amber-400'}>
              {activeProvider === 'meta'
                ? 'Meta WhatsApp Business Cloud API Connected (100% Automatic)'
                : activeProvider === 'twilio'
                  ? 'Twilio WhatsApp API Connected (100% Automatic)'
                  : 'Connect WhatsApp API in Render Environment Variables for Hands-Free Sending'}
            </span>
          </p>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {cloudConfigured
              ? 'Official confirmations are sent automatically from the Inferno Arena Organizer & Team to every registrant (with instant Organizer Team alerts to +91 99255 48062 / +91 84889 95518), and Room IDs dispatch automatically 10 minutes before match start.'
              : 'To send confirmations and 10-minute Room IDs 100% automatically from your official Organizer WhatsApp number, add WHATSAPP_ACCESS_TOKEN + WHATSAPP_PHONE_NUMBER_ID (Meta Cloud API) or TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_WHATSAPP_FROM (Twilio) in Render Environment Variables. Until connected, you can send directly from your Organizer WhatsApp below.'}
          </p>
        </div>
        <a
          href={COMMUNITY_CONTACT.whatsappGroupUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1F29] hover:bg-[#232A37] border border-[#2C3342] text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          Open Official Group
          <ExternalLink className="w-3 h-3 opacity-75" />
        </a>
      </div>

      {/* Main Composer & Countdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleBroadcastNow}
          className="lg:col-span-7 bg-[#121418] border border-[#242832] rounded-xl p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                10-Minute Pre-Match Room ID & Password Dispatch
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Publish Room ID & Password to My Entries and send directly to all registered
                participants on WhatsApp.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Select Tournament
              </label>
              <select
                value={selectedTournamentId}
                onChange={(e) => setSelectedTournamentId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {formatScheduleDate(t.scheduledAt)} ({t.registeredSlots}/
                    {t.maxSlots} slots)
                  </option>
                ))}
              </select>
            </div>

            {timingState && (
              <div className="sm:col-span-2 px-4 py-3 rounded-lg bg-[#0D0F13] border border-[#242832] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-zinc-300">
                  <Clock className="w-4 h-4 text-orange-400 shrink-0" />
                  <span
                    className={
                      timingState.phase === 'window_open'
                        ? 'font-semibold text-emerald-400'
                        : 'font-mono tabular-nums text-zinc-200'
                    }
                  >
                    {timingState.label}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-zinc-400">
                  Target: {targetRegistrations.length} participants
                </span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Custom Room ID *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                placeholder="e.g. 58291044"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Room Password *
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={roomPassword}
                onChange={(e) => setRoomPassword(e.target.value)}
                placeholder="e.g. 9912"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Lobby Instructions (Included in WhatsApp Message)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={hostNotes}
                onChange={(e) => setHostNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-xs text-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includePending}
              onChange={(e) => setIncludePending(e.target.checked)}
              className="w-4 h-4 rounded border-[#363B47] bg-[#0D0F13] accent-orange-500"
            />
            <span>Include both Confirmed and Pending registrations ({targetRegistrations.length})</span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#1F232C]">
            <button
              type="submit"
              disabled={sendingNow || scheduling}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingNow
                ? 'Publishing & Sending...'
                : `Publish & Send Now (${targetRegistrations.length})`}
            </button>

            <button
              type="button"
              disabled={sendingNow || scheduling}
              onClick={() => void handleScheduleTenMin()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              <Clock className="w-3.5 h-3.5" />
              {scheduling ? 'Scheduling...' : 'Schedule 10 Mins Before Match'}
            </button>

            <button
              type="button"
              onClick={handleCopyGroupAnnouncement}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#1A1E27] hover:bg-[#232835] border border-[#2A303E] text-xs font-medium text-zinc-200 transition-colors"
            >
              {copiedGroup ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied Group Post
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Group Broadcast
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right 5 Cols: Scheduled 10-Min Pre-Match Queue */}
        <aside className="lg:col-span-5 bg-[#121418] border border-[#242832] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="font-display text-2xl font-bold text-white">
              Scheduled T-10m Room Drops
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Queued pre-match Room ID & Password broadcasts automatically trigger 10 minutes before
              match start.
            </p>
          </div>

          {scheduledJobs.length === 0 ? (
            <div className="rounded-lg bg-[#0D0F13] border border-[#222630] p-5 text-xs text-zinc-400 leading-relaxed">
              No scheduled 10-minute room drops queued right now. Enter a Room ID & Password on the
              left and click <strong className="text-zinc-200">Schedule 10 Mins Before Match</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {scheduledJobs.map((job) => (
                <div
                  key={job.tournamentId}
                  className="rounded-lg bg-[#0D0F13] border border-[#242832] p-4 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">{job.tournamentTitle}</p>
                      <p className="font-mono tabular-nums text-zinc-400 mt-0.5">
                        Drop At: {formatScheduleDate(job.sendAtIso)} · {job.recipientCount} teams
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCancelJob(job.tournamentId)}
                      aria-label={`Cancel scheduled drop for ${job.tournamentTitle}`}
                      className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p
                    className={`font-semibold ${
                      job.status === 'dispatched'
                        ? 'text-emerald-400'
                        : job.status === 'manual_due'
                          ? 'text-amber-400'
                          : 'text-orange-400'
                    }`}
                  >
                    {job.status === 'dispatched'
                      ? `Auto-Sent (${job.sentCount}/${job.recipientCount})`
                      : job.status === 'manual_due'
                        ? 'Due Now — Send via Participant List Below'
                        : 'Armed — Waiting for T-10m Window'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* Per-Participant WhatsApp Dispatch Table */}
      <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#22252E] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Registered Participants ({targetRegistrations.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Send individual WhatsApp registration confirmations or 10-minute Room ID & Password
              messages directly to each squad captain.
            </p>
          </div>
        </div>

        {targetRegistrations.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No registered participants for this tournament yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#22252E] text-zinc-400 bg-[#15181E]">
                  <th className="py-3 px-4 font-medium">Slot</th>
                  <th className="py-3 px-4 font-medium">Team & Captain</th>
                  <th className="py-3 px-4 font-medium">WhatsApp</th>
                  <th className="py-3 px-4 font-medium">Entry Status</th>
                  <th className="py-3 px-4 font-medium">Delivery</th>
                  <th className="py-3 px-4 font-medium text-right">WhatsApp Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E222B]">
                {targetRegistrations.map((reg) => {
                  const result = broadcastResults[reg.id];
                  const manualDone = Boolean(manualSentIds[reg.id]);
                  const hasCreds = Boolean(roomId.trim() && roomPassword.trim());

                  const roomWaUrl =
                    result?.waUrl ||
                    (selectedTournament && hasCreds
                      ? buildWhatsAppLink(
                          reg.whatsappNumber,
                          buildRoomCredentialsMessage({
                            tournamentTitle: selectedTournament.title,
                            mapName: selectedTournament.mapName,
                            mode: selectedTournament.mode,
                            scheduledAt: selectedTournament.scheduledAt,
                            roomId: roomId.trim(),
                            roomPassword: roomPassword.trim(),
                            hostNotes: hostNotes.trim(),
                            teamName: reg.teamName,
                            slotNumber: reg.slotNumber,
                          })
                        )
                      : '');

                  const confirmWaUrl = selectedTournament
                    ? buildWhatsAppLink(
                        reg.whatsappNumber,
                        buildRegistrationConfirmationMessage(reg, selectedTournament)
                      )
                    : '';

                  return (
                    <tr key={reg.id} className="hover:bg-[#171A21]">
                      <td className="py-3 px-4 font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                        #{String(reg.slotNumber).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">{reg.teamName}</p>
                        <p className="text-zinc-400">
                          {reg.captainIgn} · <span className="font-mono">{reg.captainUid}</span>
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-zinc-200 whitespace-nowrap">
                        {reg.whatsappNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold capitalize ${
                            reg.status === 'confirmed' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {result?.status === 'sent' ? (
                          <span className="text-emerald-400 font-semibold">Auto-Sent</span>
                        ) : result?.status === 'failed' ? (
                          <span className="text-rose-400" title={result.error}>
                            Failed (Use Manual)
                          </span>
                        ) : manualDone ? (
                          <span className="text-emerald-400 font-medium">Sent</span>
                        ) : (
                          <span className="text-zinc-500">Pending Drop</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {cloudConfigured ? (
                            <button
                              type="button"
                              disabled={resendingRegId === reg.id}
                              onClick={() => void handleAutoSendConfirmation(reg)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1A1F29] hover:bg-[#232A37] border border-[#2B3240] text-zinc-200 font-medium transition-colors disabled:opacity-50"
                            >
                              {resendingRegId === reg.id ? 'Sending...' : 'Auto-Confirm'}
                            </button>
                          ) : (
                            confirmWaUrl && (
                              <a
                                href={confirmWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1A1F29] hover:bg-[#232A37] border border-[#2B3240] text-zinc-200 font-medium transition-colors"
                              >
                                Send Confirmation
                              </a>
                            )
                          )}
                          {hasCreds && roomWaUrl ? (
                            <a
                              href={roomWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                setManualSentIds((prev) => ({ ...prev, [reg.id]: true }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-emerald-300 font-semibold transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Send Room ID
                            </a>
                          ) : (
                            <span className="text-zinc-600">Enter Room ID above</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Automatic Organizer & Team Confirmation Dispatch Log */}
      {confirmationLogs.length > 0 && (
        <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#22252E]">
            <h3 className="font-display text-xl font-bold text-white">
              Recent Organizer & Team Auto-Confirmations ({confirmationLogs.length})
            </h3>
            <p className="text-xs text-zinc-400">
              Live log of automatic confirmation dispatches triggered when teams register or get
              approved.
            </p>
          </div>
          <div className="divide-y divide-[#1E222B] text-xs">
            {confirmationLogs.slice(0, 12).map((entry) => (
              <div
                key={entry.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-white">
                    #{String(entry.slotNumber).padStart(2, '0')} · {entry.teamName}{' '}
                    <span className="font-normal text-zinc-400">({entry.tournamentTitle})</span>
                  </p>
                  <p className="font-mono text-zinc-400 mt-0.5">
                    {entry.whatsappNumber}
                    {entry.teamAlertSent && (
                      <span className="ml-2 font-sans text-emerald-400">
                        · Organizer Team Alerted
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-semibold ${
                      entry.status === 'auto_sent'
                        ? 'text-emerald-400'
                        : entry.status === 'queued_for_organizer'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {entry.status === 'auto_sent'
                      ? `Auto-Sent (${entry.provider.toUpperCase()})`
                      : entry.status === 'queued_for_organizer'
                        ? 'Queued for Organizer'
                        : `Failed: ${entry.error ?? 'Error'}`}
                  </span>
                  {entry.status !== 'auto_sent' && entry.waUrl && (
                    <a
                      href={entry.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-emerald-300 font-medium transition-colors"
                    >
                      Send Now
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
