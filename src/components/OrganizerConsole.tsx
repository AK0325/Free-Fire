import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Download,
  Image as ImageIcon,
  KeyRound,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import { formatUserError } from '../firebase';
import {
  adminCreateTournament,
  adminDeleteTournament,
  adminPublishRoomCredentials,
  adminRefreshExpiredTournaments,
  adminUpdateTournament,
  adminUpdateTournamentStatus,
  adminVerifyRegistration,
  exportRegistrationsToCsv,
  fetchAllRegistrationsAdmin,
  fetchRoomCredentials,
} from '../services/tournamentService';
import {
  formatInr,
  formatScheduleDate,
  isRegistrationDeadlinePassed,
  toLocalDateTimeInputValue,
  type GameVersion,
  type MapImageKey,
  type MapName,
  type Perspective,
  type Registration,
  type RegistrationStatus,
  type Tournament,
  type TournamentMode,
  type TournamentStatus,
} from '../types';
import { OrganizerBracketsPanel } from './OrganizerBracketsPanel';
import { OrganizerWhatsAppPanel } from './OrganizerWhatsAppPanel';
import { QrCodeSvg } from './QrCodeSvg';
import { compressPaymentScreenshot } from '../utils/imageCompress';
import {
  buildRegistrationConfirmationMessage,
  buildWhatsAppLink,
  sendRegistrationWhatsAppConfirmation,
} from '../services/whatsappService';

interface OrganizerConsoleProps {
  user: User;
  tournaments: Tournament[];
  initialSection?: 'registrations' | 'whatsapp' | 'brackets' | 'tournaments' | 'create';
}

export function OrganizerConsole({
  user,
  tournaments,
  initialSection = 'tournaments',
}: OrganizerConsoleProps) {
  const [section, setSection] = useState<
    'registrations' | 'whatsapp' | 'brackets' | 'tournaments' | 'create'
  >(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [tournamentFilter, setTournamentFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyRegId, setBusyRegId] = useState<string | null>(null);
  const [proofModalReg, setProofModalReg] = useState<Registration | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Room publisher modal state
  const [roomModalTournament, setRoomModalTournament] = useState<Tournament | null>(null);
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomPassInput, setRoomPassInput] = useState('');
  const [roomNotesInput, setRoomNotesInput] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Edit tournament modal state
  const [editModalTournament, setEditModalTournament] = useState<Tournament | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editEntryFee, setEditEntryFee] = useState(0);
  const [editPrizePool, setEditPrizePool] = useState(0);
  const [editPerKill, setEditPerKill] = useState(0);
  const [editUpiId, setEditUpiId] = useState('');
  const [editPaymentQrImage, setEditPaymentQrImage] = useState('');
  const [uploadingEditQr, setUploadingEditQr] = useState(false);
  const [editMaxSlots, setEditMaxSlots] = useState(12);
  const [editScheduledAt, setEditScheduledAt] = useState('');
  const [editClosesAt, setEditClosesAt] = useState('');
  const [editOrganizerName, setEditOrganizerName] = useState('');
  const [editRules, setEditRules] = useState('');
  const [editStatus, setEditStatus] = useState<TournamentStatus>('open');
  const [savingEdit, setSavingEdit] = useState(false);

  // Create tournament form state
  const defaultStart = toLocalDateTimeInputValue(new Date(Date.now() + 24 * 3600 * 1000));
  const defaultClose = toLocalDateTimeInputValue(new Date(Date.now() + 22 * 3600 * 1000));

  const [title, setTitle] = useState('');
  const [gameVersion, setGameVersion] = useState<GameVersion>('Free Fire MAX');
  const [mode, setMode] = useState<TournamentMode>('Squad');
  const [mapName, setMapName] = useState<MapName>('Bermuda');
  const [perspective, setPerspective] = useState<Perspective>('TPP');
  const [entryFee, setEntryFee] = useState(100);
  const [prizePool, setPrizePool] = useState(2500);
  const [perKillReward, setPerKillReward] = useState(20);
  const [upiId, setUpiId] = useState('');
  const [paymentQrImage, setPaymentQrImage] = useState('');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [maxSlots, setMaxSlots] = useState(12);
  const [scheduledAt, setScheduledAt] = useState(defaultStart);
  const [registrationClosesAt, setRegistrationClosesAt] = useState(defaultClose);
  const [mapImageKey, setMapImageKey] = useState<MapImageKey>('bermuda');
  const [organizerName, setOrganizerName] = useState('Inferno Arena Esports');
  const [rulesSummary, setRulesSummary] = useState(
    'Mobile & Tablet devices only (no emulators). Join custom room 10 minutes before match start. Character skills ON, Gun Attributes OFF. Teaming or scripts result in immediate disqualification.'
  );
  const [creatingTournament, setCreatingTournament] = useState(false);
  const [refreshingDates, setRefreshingDates] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadRegistrations = async () => {
    setLoadingRegs(true);
    try {
      const list = await fetchAllRegistrationsAdmin();
      setRegistrations(list);
    } catch (err) {
      setFeedback(formatUserError(err, 'Could not load registrations.'));
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    void loadRegistrations();
  }, []);

  const handleVerify = async (
    reg: Registration,
    nextStatus: 'confirmed' | 'rejected'
  ) => {
    setBusyRegId(reg.id);
    setFeedback(null);
    try {
      const note = noteDrafts[reg.id] ?? reg.organizerNote ?? '';
      await adminVerifyRegistration(reg, nextStatus, note);
      const updatedReg: Registration = { ...reg, status: nextStatus, organizerNote: note };
      setRegistrations((prev) =>
        prev.map((item) => (item.id === reg.id ? updatedReg : item))
      );

      let extraNotice = '';
      if (nextStatus === 'confirmed') {
        const matchTournament = tournaments.find((t) => t.id === reg.tournamentId);
        if (matchTournament) {
          const waRes = await sendRegistrationWhatsAppConfirmation(
            user,
            updatedReg,
            matchTournament
          );
          if (waRes.delivered) {
            extraNotice = ' WhatsApp confirmation sent automatically.';
          }
        }
      }

      setFeedback(
        `Updated ${reg.teamName} (Slot #${reg.slotNumber}) to ${nextStatus.toUpperCase()}.${extraNotice}`
      );
    } catch (err) {
      setFeedback(formatUserError(err, 'Failed to update registration.'));
    } finally {
      setBusyRegId(null);
    }
  };

  const handleOpenEditModal = (t: Tournament) => {
    setEditModalTournament(t);
    setEditTitle(t.title);
    setEditEntryFee(t.entryFee);
    setEditPrizePool(t.prizePool);
    setEditPerKill(t.perKillReward);
    setEditUpiId(t.upiId);
    setEditPaymentQrImage(t.paymentQrImage ?? '');
    setEditMaxSlots(t.maxSlots);
    setEditScheduledAt(t.scheduledAt);
    setEditClosesAt(t.registrationClosesAt);
    setEditOrganizerName(t.organizerName);
    setEditRules(t.rulesSummary);
    setEditStatus(t.status);
  };

  const handleSaveEditTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalTournament) return;
    setFeedback(null);

    if (Number(editEntryFee) > 0 && !editUpiId.trim() && !editPaymentQrImage.trim()) {
      setFeedback('Enter your Organizer UPI ID or upload a Payment QR Code for paid tournaments.');
      return;
    }
    const startMs = new Date(editScheduledAt).getTime();
    const closeMs = new Date(editClosesAt).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(closeMs) && closeMs > startMs) {
      setFeedback('Registration close time must be before the match start time.');
      return;
    }

    setSavingEdit(true);
    try {
      await adminUpdateTournament(editModalTournament.id, {
        title: editTitle,
        entryFee: Number(editEntryFee),
        prizePool: Number(editPrizePool),
        perKillReward: Number(editPerKill),
        upiId: editUpiId,
        paymentQrImage: Number(editEntryFee) === 0 ? '' : editPaymentQrImage,
        maxSlots: Number(editMaxSlots),
        scheduledAt: editScheduledAt,
        registrationClosesAt: editClosesAt,
        rulesSummary: editRules,
        organizerName: editOrganizerName,
        status: editStatus,
        registeredSlots: editModalTournament.registeredSlots,
      });
      setFeedback(`Updated "${editTitle.trim()}" successfully.`);
      setEditModalTournament(null);
    } catch (err) {
      setFeedback(formatUserError(err, 'Could not update tournament.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenRoomModal = async (t: Tournament) => {
    setRoomModalTournament(t);
    setRoomIdInput('');
    setRoomPassInput('');
    setRoomNotesInput('');
    try {
      const existing = await fetchRoomCredentials(t.id);
      if (existing) {
        setRoomIdInput(existing.roomId);
        setRoomPassInput(existing.roomPassword);
        setRoomNotesInput(existing.hostNotes);
      }
    } catch (err) {
      setFeedback(formatUserError(err, 'Could not load existing room credentials.'));
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalTournament) return;
    setSavingRoom(true);
    setFeedback(null);
    try {
      await adminPublishRoomCredentials(
        roomModalTournament.id,
        roomIdInput,
        roomPassInput,
        roomNotesInput,
        user.uid
      );
      setFeedback(
        `Published Room ID & Password for ${roomModalTournament.title}. Confirmed players can now access it.`
      );
      setRoomModalTournament(null);
    } catch (err) {
      setFeedback(formatUserError(err, 'Could not publish room credentials.'));
    } finally {
      setSavingRoom(false);
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (Number(entryFee) > 0 && !upiId.trim() && !paymentQrImage.trim()) {
      setFeedback(
        'Enter your Organizer UPI ID or upload a Payment QR Code for paid tournaments (or set Entry Fee to 0 for Free).'
      );
      return;
    }
    const startMs = new Date(scheduledAt).getTime();
    const closeMs = new Date(registrationClosesAt).getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(closeMs) && closeMs > startMs) {
      setFeedback('Registration close time must be before the match start time.');
      return;
    }

    setCreatingTournament(true);
    try {
      await adminCreateTournament({
        title,
        gameVersion,
        mode,
        mapName,
        perspective,
        entryFee: Number(entryFee),
        prizePool: Number(prizePool),
        perKillReward: Number(perKillReward),
        upiId: Number(entryFee) === 0 ? '' : upiId,
        paymentQrImage: Number(entryFee) === 0 ? '' : paymentQrImage,
        maxSlots: Number(maxSlots),
        scheduledAt,
        registrationClosesAt,
        mapImageKey,
        rulesSummary,
        organizerName,
        createdBy: user.uid,
      });
      setTitle('');
      setPaymentQrImage('');
      setSection('tournaments');
      setFeedback('Tournament created and published live.');
    } catch (err) {
      setFeedback(formatUserError(err, 'Could not create tournament.'));
    } finally {
      setCreatingTournament(false);
    }
  };

  const expiredOpenCount = tournaments.filter(
    (t) => t.status === 'open' && isRegistrationDeadlinePassed(t.registrationClosesAt)
  ).length;

  const handleRefreshExpiredDates = async () => {
    setRefreshingDates(true);
    setFeedback(null);
    try {
      const updated = await adminRefreshExpiredTournaments(tournaments);
      setFeedback(
        updated > 0
          ? `Rolled ${updated} expired open ${updated === 1 ? 'lobby' : 'lobbies'} forward to upcoming schedules.`
          : 'All open lobbies already have upcoming schedules.'
      );
    } catch (err) {
      setFeedback(formatUserError(err, 'Failed to roll forward expired tournament dates.'));
    } finally {
      setRefreshingDates(false);
    }
  };

  const handleStatusChange = async (tournamentId: string, nextStatus: TournamentStatus) => {
    try {
      await adminUpdateTournamentStatus(tournamentId, nextStatus);
      setFeedback(`Tournament status updated to ${nextStatus}.`);
    } catch (err) {
      setFeedback(formatUserError(err, 'Failed to update status.'));
    }
  };

  const handleDeleteTournament = async (tournamentId: string) => {
    try {
      await adminDeleteTournament(tournamentId);
      setConfirmDeleteId(null);
      setFeedback('Tournament deleted.');
    } catch (err) {
      setFeedback(formatUserError(err, 'Failed to delete tournament.'));
    }
  };

  const filteredRegs = registrations.filter((reg) => {
    if (statusFilter !== 'all' && reg.status !== statusFilter) return false;
    if (tournamentFilter !== 'all' && reg.tournamentId !== tournamentFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = [
        reg.teamName,
        reg.captainIgn,
        reg.captainUid,
        reg.captainName,
        reg.whatsappNumber,
        reg.paymentRef,
        reg.tournamentTitle,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const pendingCount = registrations.filter((r) => r.status === 'pending').length;
  const confirmedCount = registrations.filter((r) => r.status === 'confirmed').length;
  const totalCollected = registrations
    .filter((r) => r.status === 'confirmed')
    .reduce((sum, r) => sum + r.entryFeePaid, 0);

  return (
    <section className="max-w-7xl mx-auto px-5 sm:px-8 py-12 space-y-8">
      {/* Header & Workspace Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#22252E] pb-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-white">
            Organizer Console
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Verify UPI payments, publish Free Fire Custom Room IDs, export rosters, and schedule
            matches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expiredOpenCount > 0 && (
            <button
              type="button"
              onClick={handleRefreshExpiredDates}
              disabled={refreshingDates}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5B800]/15 hover:bg-[#F5B800]/25 border border-[#F5B800]/40 text-xs font-semibold text-[#F5B800] transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              {refreshingDates
                ? 'Updating Dates...'
                : `Roll Forward Expired (${expiredOpenCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSection('create')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E11D1D] hover:bg-[#B91C1C] text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Tournament
          </button>
        </div>
      </div>

      {/* KPI Strip — flat hairline row, tabular figures */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-4 border-b border-[#22252E]">
        <div>
          <p className="text-xs text-zinc-400 mb-1">Active Tournaments</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-white">
            {tournaments.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400 mb-1">Pending Verification</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-amber-400">
            {pendingCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400 mb-1">Confirmed Entries</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {confirmedCount}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400 mb-1">Verified Entry Fees</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-white">
            ₹{totalCollected.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-lg bg-[#181B22] border border-[#2A303D] text-xs text-zinc-200">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented View Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#161920] rounded-lg border border-[#242832] overflow-x-auto">
          <button
            type="button"
            onClick={() => setSection('registrations')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'registrations'
                ? 'bg-[#252A36] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Registrations ({registrations.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('whatsapp')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'whatsapp'
                ? 'bg-[#252A36] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            WhatsApp & 10m Room Drop
          </button>
          <button
            type="button"
            onClick={() => setSection('brackets')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'brackets'
                ? 'bg-[#252A36] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Brackets & Matches
          </button>
          <button
            type="button"
            onClick={() => setSection('tournaments')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'tournaments'
                ? 'bg-[#252A36] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Manage Tournaments ({tournaments.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('create')}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === 'create'
                ? 'bg-[#252A36] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            New Tournament
          </button>
        </div>

        {section === 'registrations' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadRegistrations}
              disabled={loadingRegs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161920] hover:bg-[#20242E] border border-[#242832] text-xs font-medium text-zinc-300 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRegs ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={filteredRegs.length === 0}
              onClick={() =>
                exportRegistrationsToCsv(
                  filteredRegs,
                  `inferno-arena-registrations-${new Date().toISOString().slice(0, 10)}.csv`
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#161920] hover:bg-[#20242E] border border-[#242832] text-xs font-medium text-zinc-100 transition-colors disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        )}
      </div>

      {/* SECTION 1: REGISTRATIONS TABLE */}
      {section === 'registrations' && (
        <div className="space-y-4">
          {/* Filters toolbar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search team, IGN, UID, WhatsApp, or UTR..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#121418] border border-[#242832] focus:border-orange-500 focus:outline-none text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <select
              value={tournamentFilter}
              onChange={(e) => setTournamentFilter(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[#121418] border border-[#242832] text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | RegistrationStatus)}
              className="px-3 py-2 rounded-lg bg-[#121418] border border-[#242832] text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending UTR</option>
              <option value="confirmed">Confirmed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {loadingRegs ? (
            <div className="space-y-3 py-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 rounded-lg bg-[#14171D] animate-pulse" />
              ))}
            </div>
          ) : filteredRegs.length === 0 ? (
            <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-zinc-200 mb-1">No matching registrations</p>
              <p className="text-xs text-zinc-500">
                Player and squad submissions will appear here automatically for verification.
              </p>
            </div>
          ) : (
            <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#22252E] text-xs text-zinc-400 bg-[#15181E]">
                      <th className="py-3 px-4 font-medium">Slot & Match</th>
                      <th className="py-3 px-4 font-medium">Squad & Captain</th>
                      <th className="py-3 px-4 font-medium">Teammates</th>
                      <th className="py-3 px-4 font-medium">Payment & Contact</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Verify</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E222B] text-xs">
                    {filteredRegs.map((reg) => (
                      <tr key={reg.id} className="hover:bg-[#171A21] align-top">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-mono tabular-nums font-semibold text-white">
                            #{String(reg.slotNumber).padStart(2, '0')}
                          </p>
                          <p className="text-zinc-300 max-w-[170px] truncate mt-0.5">
                            {reg.tournamentTitle}
                          </p>
                          <p className="text-zinc-500 mt-0.5">{reg.mode}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-white">
                            {reg.teamName}
                            {reg.teamTag && (
                              <span className="ml-1.5 font-mono text-orange-400">
                                [{reg.teamTag}]
                              </span>
                            )}
                          </p>
                          <p className="text-zinc-300 mt-0.5">
                            {reg.captainIgn} ·{' '}
                            <span className="font-mono text-zinc-400">{reg.captainUid}</span>
                          </p>
                          <p className="text-zinc-500 mt-0.5">
                            {reg.squadSize ?? reg.teammates.length + 1}P · {reg.captainName} (
                            {reg.deviceType}
                            {reg.serverRegion ? `, ${reg.serverRegion}` : ''})
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          {reg.teammates.length === 0 ? (
                            <span className="text-zinc-500">Solo entry</span>
                          ) : (
                            <div className="space-y-1">
                              {reg.teammates.map((tm, idx) => (
                                <p key={`${tm.uid}-${idx}`} className="text-zinc-300 whitespace-nowrap">
                                  {tm.ign}{' '}
                                  <span className="font-mono text-zinc-500">({tm.uid})</span>
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-mono tabular-nums text-white">
                            {formatInr(reg.entryFeePaid)} · {reg.paymentMethod}
                          </p>
                          <p className="font-mono text-[#F5B800] mt-0.5">{reg.paymentRef}</p>
                          <p className="font-mono text-zinc-400 mt-0.5">{reg.whatsappNumber}</p>
                          {reg.paymentScreenshot && (
                            <button
                              type="button"
                              onClick={() => setProofModalReg(reg)}
                              className="mt-2 inline-flex items-center gap-2 px-2 py-1 rounded bg-[#1A1D26] hover:bg-[#242834] border border-[#2F3443] text-[11px] font-medium text-zinc-100 transition-colors"
                            >
                              <img
                                src={reg.paymentScreenshot}
                                alt="Payment proof thumbnail"
                                className="w-6 h-6 rounded object-cover border border-white/10"
                              />
                              <ImageIcon className="w-3 h-3 text-[#F5B800]" />
                              View Proof
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold capitalize ${
                              reg.status === 'confirmed'
                                ? 'text-emerald-400'
                                : reg.status === 'pending'
                                  ? 'text-amber-400'
                                  : reg.status === 'rejected'
                                    ? 'text-rose-400'
                                    : 'text-zinc-500'
                            }`}
                          >
                            {reg.status}
                          </span>
                          <input
                            type="text"
                            maxLength={200}
                            value={noteDrafts[reg.id] ?? reg.organizerNote ?? ''}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [reg.id]: e.target.value }))
                            }
                            placeholder="Optional note..."
                            className="block mt-2 w-36 px-2 py-1 rounded bg-[#0D0F13] border border-[#262B35] text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none"
                          />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {(() => {
                              const t = tournaments.find((item) => item.id === reg.tournamentId);
                              if (!t) return null;
                              const waUrl = buildWhatsAppLink(
                                reg.whatsappNumber,
                                buildRegistrationConfirmationMessage(reg, t)
                              );
                              return (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Send confirmation on WhatsApp"
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded bg-[#1A1F29] hover:bg-[#242B39] border border-[#2C3342] text-emerald-300 font-medium transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WA
                                </a>
                              );
                            })()}
                            <button
                              type="button"
                              disabled={busyRegId === reg.id || reg.status === 'confirmed'}
                              onClick={() => handleVerify(reg, 'confirmed')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-300 font-medium transition-colors disabled:opacity-35"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyRegId === reg.id || reg.status === 'rejected'}
                              onClick={() => handleVerify(reg, 'rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-rose-600/15 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 font-medium transition-colors disabled:opacity-35"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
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
        </div>
      )}

      {/* SECTION 1A: WHATSAPP & 10-MINUTE ROOM DROP */}
      {section === 'whatsapp' && (
        <OrganizerWhatsAppPanel
          user={user}
          tournaments={tournaments}
          registrations={registrations}
          onNotify={(msg) => setFeedback(msg)}
        />
      )}

      {/* SECTION 1B: BRACKETS & MATCHES */}
      {section === 'brackets' && (
        <OrganizerBracketsPanel
          user={user}
          tournaments={tournaments}
          onNotify={(msg) => setFeedback(msg)}
        />
      )}

      {/* SECTION 2: MANAGE TOURNAMENTS */}
      {section === 'tournaments' && (
        <div className="space-y-4">
          {tournaments.length === 0 ? (
            <div className="bg-[#121418] border border-[#242832] rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-zinc-200 mb-2">No tournaments published yet</p>
              <p className="text-xs text-zinc-400 mb-5">
                Only tournaments you create will be shown to players on Inferno Arena.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setSection('create')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E11D1D] hover:bg-[#B91C1C] text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Tournament
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {expiredOpenCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#181414] border border-[#E11D1D]/35">
                  <div className="flex items-center gap-2.5 text-xs">
                    <CalendarClock className="w-4 h-4 text-[#F5B800] shrink-0" />
                    <span className="text-zinc-200">
                      <strong className="text-white">{expiredOpenCount}</strong> open{' '}
                      {expiredOpenCount === 1 ? 'lobby has a' : 'lobbies have'} past registration deadline
                      and show <span className="text-zinc-400">Reg. Closed</span> on the homepage.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshExpiredDates}
                    disabled={refreshingDates}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#E11D1D] hover:bg-[#B91C1C] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    {refreshingDates ? 'Rolling Forward...' : 'Roll Forward to Upcoming'}
                  </button>
                </div>
              )}
              <div className="bg-[#121418] border border-[#242832] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#22252E] text-xs text-zinc-400 bg-[#15181E]">
                      <th className="py-3 px-4 font-medium">Tournament</th>
                      <th className="py-3 px-4 font-medium">Format & Map</th>
                      <th className="py-3 px-4 font-medium">Schedule</th>
                      <th className="py-3 px-4 font-medium text-right">Slots</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E222B] text-xs">
                    {tournaments.map((t) => (
                      <tr key={t.id} className="hover:bg-[#171A21]">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-white text-sm">{t.title}</p>
                          <p className="text-zinc-500 mt-0.5 font-mono">
                            Prize {formatInr(t.prizePool)} · Entry {formatInr(t.entryFee)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-300 whitespace-nowrap">
                          {t.mode} · {t.mapName}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-zinc-400 whitespace-nowrap">
                          {formatScheduleDate(t.scheduledAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-zinc-200 whitespace-nowrap">
                          {t.registeredSlots} / {t.maxSlots}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <select
                            value={t.status}
                            onChange={(e) =>
                              handleStatusChange(t.id, e.target.value as TournamentStatus)
                            }
                            className="px-2.5 py-1.5 rounded bg-[#0D0F13] border border-[#2A2F3B] text-xs text-zinc-200 focus:border-orange-500 focus:outline-none"
                          >
                            <option value="open">Open</option>
                            <option value="full">Full</option>
                            <option value="live">Live</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(t)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1A1D25] hover:bg-[#242833] border border-[#2B303C] text-zinc-200 font-medium transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenRoomModal(t)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 text-orange-300 font-medium transition-colors"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              Room ID
                            </button>

                            {confirmDeleteId === t.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTournament(t.id)}
                                  className="px-2.5 py-1.5 rounded bg-rose-600 text-white font-semibold"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-zinc-400 hover:text-white"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(t.id)}
                                aria-label={`Delete ${t.title}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 font-medium transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: CREATE TOURNAMENT */}
      {section === 'create' && (
        <form
          onSubmit={handleCreateTournament}
          className="bg-[#121418] border border-[#242832] rounded-xl p-6 sm:p-8 space-y-6 max-w-4xl"
        >
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Publish New Free Fire Tournament
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Set the format, slots, entry fee, and schedule. Players can register immediately once
              published.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Tournament Title *
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Bermuda Squad Scrim #15"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Game Version</label>
              <select
                value={gameVersion}
                onChange={(e) => setGameVersion(e.target.value as GameVersion)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
              >
                <option value="Free Fire MAX">Free Fire MAX</option>
                <option value="Free Fire">Free Fire</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Match Format</label>
              <select
                value={mode}
                onChange={(e) => {
                  const next = e.target.value as TournamentMode;
                  setMode(next);
                  if (next === 'Squad') setMaxSlots(12);
                  if (next === 'Duo') setMaxSlots(24);
                  if (next === 'Solo') setMaxSlots(48);
                  if (next === 'Clash Squad 4v4') setMaxSlots(16);
                }}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
              >
                <option value="Squad">Squad (4 Players)</option>
                <option value="Clash Squad 4v4">Clash Squad 4v4</option>
                <option value="Duo">Duo (2 Players)</option>
                <option value="Solo">Solo (1 Player)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Map</label>
              <select
                value={mapName}
                onChange={(e) => setMapName(e.target.value as MapName)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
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
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Perspective & Artwork
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={perspective}
                  onChange={(e) => setPerspective(e.target.value as Perspective)}
                  className="px-3 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
                >
                  <option value="TPP">TPP</option>
                  <option value="FPP">FPP</option>
                </select>
                <select
                  value={mapImageKey}
                  onChange={(e) => setMapImageKey(e.target.value as MapImageKey)}
                  className="px-3 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
                >
                  <option value="bermuda">Island Drop</option>
                  <option value="clash_squad">Urban Arena</option>
                  <option value="purgatory">Mountain Ridge</option>
                  <option value="arena">Esports Stage</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Entry Fee (₹, 0 = Free)
              </label>
              <input
                type="number"
                min={0}
                max={50000}
                required
                value={entryFee}
                onChange={(e) => setEntryFee(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Total Prize Pool (₹)
              </label>
              <input
                type="number"
                min={0}
                max={1000000}
                required
                value={prizePool}
                onChange={(e) => setPrizePool(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Per Kill Reward (₹)
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                required
                value={perKillReward}
                onChange={(e) => setPerKillReward(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Max Slots (2–100)
              </label>
              <input
                type="number"
                min={2}
                max={100}
                required
                value={maxSlots}
                onChange={(e) => setMaxSlots(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Match Start Date & Time
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Registration Closes At
              </label>
              <input
                type="datetime-local"
                required
                value={registrationClosesAt}
                onChange={(e) => setRegistrationClosesAt(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Organizer UPI ID {entryFee === 0 && '(Not required for free)'}
              </label>
              <input
                type="text"
                maxLength={100}
                required={entryFee > 0 && !paymentQrImage}
                disabled={entryFee === 0}
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#E11D1D] focus:outline-none disabled:opacity-50"
              />
              {entryFee > 0 && !paymentQrImage && upiId.trim().includes('@') && (
                <div className="mt-2.5 p-2.5 rounded-lg bg-[#161920] border border-[#262B36] flex items-center gap-3">
                  <QrCodeSvg
                    value={`upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(organizerName.trim() || 'Inferno Arena')}&am=${encodeURIComponent(String(entryFee))}&cu=INR&tn=${encodeURIComponent((title.trim() || 'Tournament Entry').slice(0, 40))}`}
                    size={68}
                    label="Live preview of player UPI QR code"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#F5B800]">
                      Auto-Generated Player QR Ready
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                      Or upload your own GPay / PhonePe / Paytm QR image right next to this field.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Manual Organizer Payment QR Code Upload */}
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Upload Custom Payment QR Code{' '}
                <span className="text-zinc-500">
                  {entryFee === 0 ? '(Not required for free)' : '(Optional — overrides auto QR)'}
                </span>
              </label>
              {entryFee === 0 ? (
                <div className="px-3.5 py-2.5 rounded-lg bg-[#0D0F13]/60 border border-[#242832] text-xs text-zinc-500">
                  Free tournament — no payment QR needed.
                </div>
              ) : paymentQrImage ? (
                <div className="p-2.5 rounded-lg bg-[#161920] border border-emerald-500/35 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={paymentQrImage}
                      alt="Uploaded custom UPI QR preview"
                      className="w-16 h-16 rounded bg-white object-contain p-1 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-400">Custom QR Uploaded</p>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Players will see and scan this exact QR code.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label className="cursor-pointer px-2.5 py-1.5 rounded bg-[#232734] hover:bg-[#2C3140] text-[11px] font-medium text-white transition-colors">
                      Replace
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingQr(true);
                          setFeedback(null);
                          try {
                            const compressed = await compressPaymentScreenshot(file);
                            setPaymentQrImage(compressed);
                          } catch (err) {
                            setFeedback(
                              err instanceof Error ? err.message : 'Could not process QR image.'
                            );
                          } finally {
                            setUploadingQr(false);
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPaymentQrImage('')}
                      className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300"
                      aria-label="Remove uploaded QR"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="cursor-pointer flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-dashed border-[#343846] hover:border-[#F5B800]/60 text-xs font-medium text-zinc-200 transition-colors">
                  <ImageIcon className="w-4 h-4 text-[#F5B800]" />
                  {uploadingQr ? 'Processing QR...' : 'Upload GPay / PhonePe / Paytm QR Image'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingQr}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingQr(true);
                      setFeedback(null);
                      try {
                        const compressed = await compressPaymentScreenshot(file);
                        setPaymentQrImage(compressed);
                      } catch (err) {
                        setFeedback(
                          err instanceof Error ? err.message : 'Could not process QR image.'
                        );
                      } finally {
                        setUploadingQr(false);
                      }
                    }}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Host / Organizer Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Tournament Rules & Notes
              </label>
              <textarea
                rows={4}
                maxLength={1200}
                value={rulesSummary}
                onChange={(e) => setRulesSummary(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] text-sm text-white focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#22252E]">
            <button
              type="button"
              onClick={() => setSection('tournaments')}
              className="px-4 py-2 rounded-lg text-sm text-zinc-400 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingTournament}
              className="px-6 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white transition-colors disabled:opacity-60"
            >
              {creatingTournament ? 'Publishing...' : 'Publish Tournament'}
            </button>
          </div>
        </form>
      )}

      {/* Edit Tournament Modal */}
      {editModalTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEditTournament}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#111215] border border-[#262932] rounded-md p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-white">
                  Edit Tournament
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {editModalTournament.mode} · {editModalTournament.mapName} ·{' '}
                  {editModalTournament.registeredSlots} registered
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditModalTournament(null)}
                className="p-1.5 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium text-zinc-300 mb-1">Tournament Title *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Match Start *</label>
                <input
                  type="datetime-local"
                  required
                  value={editScheduledAt}
                  onChange={(e) => setEditScheduledAt(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Registration Closes *</label>
                <input
                  type="datetime-local"
                  required
                  value={editClosesAt}
                  onChange={(e) => setEditClosesAt(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Entry Fee (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  required
                  value={editEntryFee}
                  onChange={(e) => setEditEntryFee(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Prize Pool (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  required
                  value={editPrizePool}
                  onChange={(e) => setEditPrizePool(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Per Kill Reward (₹)</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  required
                  value={editPerKill}
                  onChange={(e) => setEditPerKill(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">
                  Max Slots (min {Math.max(2, editModalTournament.registeredSlots)})
                </label>
                <input
                  type="number"
                  min={Math.max(2, editModalTournament.registeredSlots)}
                  max={100}
                  required
                  value={editMaxSlots}
                  onChange={(e) => setEditMaxSlots(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">
                  Organizer UPI ID {editEntryFee === 0 && '(Free)'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  required={editEntryFee > 0 && !editPaymentQrImage}
                  disabled={editEntryFee === 0}
                  value={editUpiId}
                  onChange={(e) => setEditUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] font-mono text-sm text-white focus:border-zinc-400 focus:outline-none disabled:opacity-50"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-300 mb-1">Organizer Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={editOrganizerName}
                  onChange={(e) => setEditOrganizerName(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>

              {editEntryFee > 0 && (
                <div className="sm:col-span-2">
                  <label className="block font-medium text-zinc-300 mb-1">
                    Custom Payment QR Code Image (Optional — overrides auto QR)
                  </label>
                  {editPaymentQrImage ? (
                    <div className="p-2.5 rounded bg-[#09090B] border border-emerald-500/35 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={editPaymentQrImage}
                          alt="Tournament custom QR preview"
                          className="w-14 h-14 rounded bg-white object-contain p-1"
                        />
                        <span className="text-xs text-emerald-400 font-medium">
                          Custom QR active for players
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label className="cursor-pointer px-2.5 py-1 rounded bg-[#232734] hover:bg-[#2C3140] text-xs text-white">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setUploadingEditQr(true);
                              try {
                                setEditPaymentQrImage(await compressPaymentScreenshot(file));
                              } catch (err) {
                                setFeedback(
                                  err instanceof Error ? err.message : 'Could not process QR image.'
                                );
                              } finally {
                                setUploadingEditQr(false);
                              }
                            }}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setEditPaymentQrImage('')}
                          className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                          aria-label="Remove custom QR"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex items-center justify-center gap-2 px-3 py-2.5 rounded bg-[#09090B] border border-dashed border-[#343846] hover:border-[#F5B800]/60 text-xs text-zinc-300">
                      <ImageIcon className="w-4 h-4 text-[#F5B800]" />
                      {uploadingEditQr ? 'Processing QR...' : 'Upload Custom Payment QR Image'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingEditQr}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingEditQr(true);
                          try {
                            setEditPaymentQrImage(await compressPaymentScreenshot(file));
                          } catch (err) {
                            setFeedback(
                              err instanceof Error ? err.message : 'Could not process QR image.'
                            );
                          } finally {
                            setUploadingEditQr(false);
                          }
                        }}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block font-medium text-zinc-300 mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as TournamentStatus)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] text-sm text-white focus:border-zinc-400 focus:outline-none"
                >
                  <option value="open">Open</option>
                  <option value="full">Full</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-zinc-300 mb-1">Rules & Notes</label>
                <textarea
                  rows={3}
                  maxLength={1200}
                  value={editRules}
                  onChange={(e) => setEditRules(e.target.value)}
                  className="w-full px-3 py-2 rounded bg-[#09090B] border border-[#262932] text-sm text-white focus:border-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#202229]">
              <button
                type="button"
                onClick={() => setEditModalTournament(null)}
                className="px-4 py-2 rounded text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 rounded bg-[#FF461F] hover:bg-[#E53A16] text-xs font-semibold text-white transition-colors disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Room Credentials Publisher Modal */}
      {roomModalTournament && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveRoom}
            className="w-full max-w-md bg-[#121418] border border-[#262A33] rounded-xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-white">
                  Publish Room ID & Password
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">{roomModalTournament.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRoomModalTournament(null)}
                className="p-1.5 rounded text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Free Fire Custom Room ID *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  placeholder="e.g. 58291044"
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
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  placeholder="e.g. 9912"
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
                  value={roomNotesInput}
                  onChange={(e) => setRoomNotesInput(e.target.value)}
                  placeholder="Join your assigned slot number 10 mins before launch."
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] text-xs text-white focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Protected by Firestore security rules: only players whose registration status is{' '}
              <strong className="text-emerald-400">Confirmed</strong> can read these credentials.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRoomModalTournament(null);
                  setSection('whatsapp');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Open 10m WhatsApp Drop
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRoomModalTournament(null)}
                  className="px-3.5 py-2 rounded-lg text-xs text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRoom}
                  className="px-5 py-2 rounded-lg bg-[#E11D1D] hover:bg-[#B91C1C] text-xs font-semibold text-white transition-colors disabled:opacity-60"
                >
                  {savingRoom ? 'Publishing...' : 'Save & Unlock for Confirmed'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* PAYMENT SCREENSHOT PROOF LIGHTBOX MODAL */}
      {proofModalReg && proofModalReg.paymentScreenshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setProofModalReg(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#12141A] border border-[#2A2E3A] rounded-xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#22252E] flex items-center justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#F5B800]">
                  Slot #{String(proofModalReg.slotNumber).padStart(2, '0')} ·{' '}
                  {proofModalReg.tournamentTitle}
                </p>
                <h3 className="font-display text-2xl font-bold text-white leading-tight">
                  {proofModalReg.teamName} — Payment Proof
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProofModalReg(null)}
                aria-label="Close payment proof"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1E222D]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start max-h-[80vh] overflow-y-auto">
              <div className="md:col-span-7 bg-black rounded-lg border border-[#242834] p-2 flex items-center justify-center">
                <img
                  src={proofModalReg.paymentScreenshot}
                  alt={`Payment proof from ${proofModalReg.teamName}`}
                  className="max-h-[60vh] w-auto object-contain rounded"
                />
              </div>

              <div className="md:col-span-5 space-y-4 text-xs">
                <div className="p-3.5 rounded-lg bg-[#171A22] border border-[#262B36] space-y-2.5">
                  <div>
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Amount & App</p>
                    <p className="font-mono font-bold text-white text-sm mt-0.5">
                      {formatInr(proofModalReg.entryFeePaid)} · {proofModalReg.paymentMethod}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-zinc-500">
                      Submitted UTR / Ref
                    </p>
                    <p className="font-mono font-bold text-[#F5B800] text-sm mt-0.5 break-all">
                      {proofModalReg.paymentRef}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Captain</p>
                    <p className="text-zinc-200 mt-0.5">
                      {proofModalReg.captainName} ({proofModalReg.captainIgn})
                    </p>
                    <p className="font-mono text-zinc-400">{proofModalReg.whatsappNumber}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase text-zinc-500">Current Status</p>
                    <p
                      className={`font-semibold capitalize mt-0.5 ${
                        proofModalReg.status === 'confirmed'
                          ? 'text-emerald-400'
                          : proofModalReg.status === 'rejected'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {proofModalReg.status}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={
                      busyRegId === proofModalReg.id || proofModalReg.status === 'confirmed'
                    }
                    onClick={async () => {
                      await handleVerify(proofModalReg, 'confirmed');
                      setProofModalReg(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold uppercase tracking-wider text-white transition-colors disabled:opacity-40"
                  >
                    <Check className="w-4 h-4" />
                    Approve & Confirm Slot
                  </button>
                  <button
                    type="button"
                    disabled={
                      busyRegId === proofModalReg.id || proofModalReg.status === 'rejected'
                    }
                    onClick={async () => {
                      await handleVerify(proofModalReg, 'rejected');
                      setProofModalReg(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-xs font-bold uppercase tracking-wider text-rose-300 transition-colors disabled:opacity-40"
                  >
                    <X className="w-4 h-4" />
                    Reject Payment
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
