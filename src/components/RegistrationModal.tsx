import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { type User } from 'firebase/auth';
import { formatUserError } from '../firebase';
import { downloadQrPng, QrCodeSvg } from './QrCodeSvg';
import { compressPaymentScreenshot, estimateDataUrlKb } from '../utils/imageCompress';
import {
  saveUserProfile,
  submitRegistration,
  updatePendingRegistration,
} from '../services/tournamentService';
import {
  sendRegistrationWhatsAppConfirmation,
  type WhatsAppConfirmationResult,
} from '../services/whatsappService';
import {
  COMMUNITY_CONTACT,
  formatInr,
  getAllowedSquadSizes,
  getDefaultSquadSize,
  SERVER_REGIONS,
  TEAMMATE_ROLES,
  type DeviceType,
  type PaymentMethod,
  type Registration,
  type ServerRegion,
  type Teammate,
  type TeammateRole,
  type Tournament,
  type UserProfile,
  VALIDATION,
} from '../types';

interface RegistrationModalProps {
  tournament: Tournament;
  user: User;
  userProfile: UserProfile | null;
  editingRegistration?: Registration | null;
  onClose: () => void;
  onSuccess: (registration: Registration) => void;
  onProfileUpdated: (profile: UserProfile) => void;
}

const DEFAULT_ROLES: TeammateRole[] = ['Rusher', 'Sniper', 'Support', 'Substitute'];

function resizeTeammates(current: Teammate[], desiredTeammates: number): Teammate[] {
  const next = current.slice(0, desiredTeammates);
  while (next.length < desiredTeammates) {
    const idx = next.length;
    next.push({
      ign: '',
      uid: '',
      role: DEFAULT_ROLES[idx] ?? 'Substitute',
    });
  }
  return next;
}

function suggestTag(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return parts
      .map((p) => p[0])
      .join('')
      .toUpperCase()
      .slice(0, 4);
  }
  return cleaned.slice(0, 4).toUpperCase();
}

export function RegistrationModal({
  tournament,
  user,
  userProfile,
  editingRegistration = null,
  onClose,
  onSuccess,
  onProfileUpdated,
}: RegistrationModalProps) {
  const isEditing = Boolean(editingRegistration);
  const allowedSquadSizes = getAllowedSquadSizes(tournament.mode);
  const defaultSize =
    editingRegistration?.squadSize ??
    (editingRegistration
      ? editingRegistration.teammates.length + 1
      : getDefaultSquadSize(tournament.mode));
  const isSolo = tournament.mode === 'Solo';
  const isFree = tournament.entryFee === 0;

  const [squadSize, setSquadSize] = useState<number>(defaultSize);
  const [teamName, setTeamName] = useState(editingRegistration?.teamName ?? '');
  const [teamTag, setTeamTag] = useState(editingRegistration?.teamTag ?? '');
  const [tagManuallyEdited, setTagManuallyEdited] = useState(Boolean(editingRegistration?.teamTag));
  const [serverRegion, setServerRegion] = useState<ServerRegion>(
    editingRegistration?.serverRegion ?? 'India'
  );
  const [guildName, setGuildName] = useState(
    editingRegistration?.guildName ?? userProfile?.defaultGuild ?? ''
  );
  const [captainName, setCaptainName] = useState(
    editingRegistration?.captainName ?? userProfile?.displayName ?? user.displayName ?? ''
  );
  const [captainIgn, setCaptainIgn] = useState(
    editingRegistration?.captainIgn ?? userProfile?.defaultIgn ?? ''
  );
  const [captainUid, setCaptainUid] = useState(
    editingRegistration?.captainUid ?? userProfile?.defaultFfUid ?? ''
  );
  const [whatsappNumber, setWhatsappNumber] = useState(
    editingRegistration?.whatsappNumber ?? userProfile?.defaultWhatsapp ?? ''
  );
  const [email, setEmail] = useState(editingRegistration?.email ?? user.email ?? '');
  const [deviceType, setDeviceType] = useState<DeviceType>(
    editingRegistration?.deviceType ?? userProfile?.defaultDevice ?? 'Mobile'
  );
  const [teammates, setTeammates] = useState<Teammate[]>(() =>
    resizeTeammates(editingRegistration?.teammates ?? [], Math.max(0, defaultSize - 1))
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingRegistration?.paymentMethod ?? (isFree ? 'Free' : 'UPI')
  );
  const [paymentRef, setPaymentRef] = useState(
    editingRegistration?.paymentRef ?? (isFree ? 'FREE' : '')
  );
  const [paymentScreenshot, setPaymentScreenshot] = useState(
    editingRegistration?.paymentScreenshot ?? ''
  );
  const [compressingScreenshot, setCompressingScreenshot] = useState(false);
  const [agreedToRules, setAgreedToRules] = useState(isEditing);
  const [saveAsDefault, setSaveAsDefault] = useState(!isEditing);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [confirmedReceipt, setConfirmedReceipt] = useState<Registration | null>(null);
  const [waSending, setWaSending] = useState(false);
  const [waResult, setWaResult] = useState<WhatsAppConfirmationResult | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  useEffect(() => {
    if (isSolo && !isEditing) {
      setTeamName(captainIgn);
      if (!tagManuallyEdited) {
        setTeamTag(suggestTag(captainIgn));
      }
    }
  }, [isSolo, isEditing, captainIgn, tagManuallyEdited]);

  const handleSquadSizeChange = (nextSize: number) => {
    setSquadSize(nextSize);
    setTeammates((prev) => resizeTeammates(prev, Math.max(0, nextSize - 1)));
  };

  const handleTeamNameChange = (value: string) => {
    setTeamName(value);
    if (!tagManuallyEdited) {
      setTeamTag(suggestTag(value));
    }
  };

  const handleAutofill = () => {
    if (!userProfile) return;
    if (userProfile.displayName) setCaptainName(userProfile.displayName);
    if (userProfile.defaultIgn) setCaptainIgn(userProfile.defaultIgn);
    if (userProfile.defaultFfUid) setCaptainUid(userProfile.defaultFfUid);
    if (userProfile.defaultGuild) setGuildName(userProfile.defaultGuild);
    if (userProfile.defaultWhatsapp) setWhatsappNumber(userProfile.defaultWhatsapp);
    setDeviceType(userProfile.defaultDevice);
  };

  const handleTeammateChange = (
    index: number,
    field: 'ign' | 'uid' | 'role',
    value: string
  ) => {
    setTeammates((prev) =>
      prev.map((tm, i) => (i === index ? { ...tm, [field]: value } : tm))
    );
  };

  const handleCopyUpi = () => {
    if (!tournament.upiId) return;
    navigator.clipboard.writeText(tournament.upiId).catch(() => {});
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleScreenshotChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressingScreenshot(true);
    try {
      const compressed = await compressPaymentScreenshot(file);
      setPaymentScreenshot(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process screenshot.');
    } finally {
      setCompressingScreenshot(false);
    }
  };

  const filledPlayersCount =
    (captainIgn.trim().length >= 2 && VALIDATION.FF_UID_PATTERN.test(captainUid.trim()) ? 1 : 0) +
    teammates.filter(
      (tm) => tm.ign.trim().length >= 2 && VALIDATION.FF_UID_PATTERN.test(tm.uid.trim())
    ).length;

  const validateForm = (): string | null => {
    const resolvedTeamName = (isSolo ? captainIgn : teamName).trim();
    if (
      resolvedTeamName.length < VALIDATION.TEAM_NAME_MIN ||
      resolvedTeamName.length > VALIDATION.TEAM_NAME_MAX
    ) {
      return `Team name must be between ${VALIDATION.TEAM_NAME_MIN} and ${VALIDATION.TEAM_NAME_MAX} characters.`;
    }
    if (teamTag.trim().length > VALIDATION.TEAM_TAG_MAX) {
      return `Team tag must be at most ${VALIDATION.TEAM_TAG_MAX} characters.`;
    }
    if (
      captainName.trim().length < VALIDATION.CAPTAIN_NAME_MIN ||
      captainName.trim().length > VALIDATION.CAPTAIN_NAME_MAX
    ) {
      return `Captain full name must be between ${VALIDATION.CAPTAIN_NAME_MIN} and ${VALIDATION.CAPTAIN_NAME_MAX} characters.`;
    }
    if (
      captainIgn.trim().length < VALIDATION.IGN_MIN ||
      captainIgn.trim().length > VALIDATION.IGN_MAX
    ) {
      return `Captain In-Game Name (IGN) must be between ${VALIDATION.IGN_MIN} and ${VALIDATION.IGN_MAX} characters.`;
    }
    if (!VALIDATION.FF_UID_PATTERN.test(captainUid.trim())) {
      return 'Captain Free Fire UID must be 7 to 13 numeric digits (e.g. 1948273645).';
    }
    if (!VALIDATION.WHATSAPP_PATTERN.test(whatsappNumber.trim())) {
      return 'Enter a valid WhatsApp / contact number (8 to 16 digits, optional + country code).';
    }
    if (!VALIDATION.EMAIL_PATTERN.test(email.trim())) {
      return 'Enter a valid email address.';
    }
    if (guildName.trim().length > VALIDATION.GUILD_MAX) {
      return `Guild name must be under ${VALIDATION.GUILD_MAX} characters.`;
    }

    const seenUids = new Set<string>([captainUid.trim()]);
    for (let i = 0; i < teammates.length; i += 1) {
      const tm = teammates[i];
      const playerLabel = `Player ${i + 2}`;

      if (tm.ign.trim().length < VALIDATION.IGN_MIN || tm.ign.trim().length > VALIDATION.IGN_MAX) {
        return `${playerLabel} In-Game Name must be ${VALIDATION.IGN_MIN}–${VALIDATION.IGN_MAX} characters.`;
      }
      if (!VALIDATION.FF_UID_PATTERN.test(tm.uid.trim())) {
        return `${playerLabel} Free Fire UID must be 7 to 13 numeric digits.`;
      }
      if (seenUids.has(tm.uid.trim())) {
        return `Duplicate Free Fire UID detected for ${playerLabel}. Every squad member must have a unique UID.`;
      }
      seenUids.add(tm.uid.trim());
    }

    if (!isFree) {
      if (paymentRef.trim().length < 6 || paymentRef.trim().length > VALIDATION.PAYMENT_REF_MAX) {
        return 'Enter your UPI Transaction ID / 12-digit UTR number (minimum 6 characters).';
      }
      if (!paymentScreenshot.trim()) {
        return 'Please upload your UPI payment screenshot showing the Transaction ID / UTR.';
      }
    }

    if (!agreedToRules) {
      return 'You must confirm the tournament rules and fair-play policy to register.';
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const resolvedTeamName = (isSolo ? captainIgn : teamName).trim();
    const resolvedTeamTag = (teamTag.trim() || suggestTag(resolvedTeamName))
      .toUpperCase()
      .slice(0, VALIDATION.TEAM_TAG_MAX);

    setSubmitting(true);
    try {
      if (isEditing && editingRegistration) {
        await updatePendingRegistration({
          registration: editingRegistration,
          teamName: resolvedTeamName,
          teamTag: resolvedTeamTag,
          squadSize,
          serverRegion,
          captainName,
          captainIgn,
          captainUid,
          whatsappNumber,
          guildName,
          deviceType,
          teammates,
          paymentMethod,
          paymentRef,
          paymentScreenshot: isFree ? '' : paymentScreenshot,
        });
        const updated: Registration = {
          ...editingRegistration,
          teamName: resolvedTeamName,
          teamTag: resolvedTeamTag,
          squadSize,
          serverRegion,
          captainName: captainName.trim(),
          captainIgn: captainIgn.trim(),
          captainUid: captainUid.trim(),
          whatsappNumber: whatsappNumber.trim(),
          guildName: guildName.trim(),
          deviceType,
          teammates,
          paymentMethod: isFree ? 'Free' : paymentMethod,
          paymentRef: isFree ? 'FREE' : paymentRef.trim(),
          paymentScreenshot: isFree ? '' : paymentScreenshot,
        };
        onSuccess(updated);
        onClose();
      } else {
        const created = await submitRegistration({
          tournament,
          userId: user.uid,
          teamName: resolvedTeamName,
          teamTag: resolvedTeamTag,
          squadSize,
          serverRegion,
          captainName,
          captainIgn,
          captainUid,
          whatsappNumber,
          email,
          guildName,
          deviceType,
          teammates,
          paymentMethod,
          paymentRef,
          paymentScreenshot: isFree ? '' : paymentScreenshot,
          agreedToRules,
        });

        if (saveAsDefault) {
          const nextProfile: UserProfile = {
            uid: user.uid,
            displayName: captainName.trim(),
            defaultIgn: captainIgn.trim(),
            defaultFfUid: captainUid.trim(),
            defaultGuild: guildName.trim(),
            defaultWhatsapp: whatsappNumber.trim(),
            defaultDevice: deviceType,
          };
          saveUserProfile(nextProfile)
            .then(() => onProfileUpdated(nextProfile))
            .catch(() => {});
        }

        setConfirmedReceipt(created);
        onSuccess(created);

        // Trigger automatic WhatsApp registration confirmation message
        setWaSending(true);
        void sendRegistrationWhatsAppConfirmation(user, created, tournament)
          .then((result) => setWaResult(result))
          .finally(() => setWaSending(false));
      }
    } catch (err) {
      const msg = formatUserError(err, 'Unable to complete registration.');
      if (msg.toLowerCase().includes('permission')) {
        setErrorMsg(
          'Registration rejected by server validation. Verify your Google email is verified, all UIDs are 7–13 digits, and slots are still open.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedReceipt) {
    const handleCopyReceipt = () => {
      if (!waResult?.messageText) return;
      navigator.clipboard.writeText(waResult.messageText).catch(() => {});
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 1800);
    };

    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#111215] border border-[#262932] shadow-2xl rounded-md p-6 sm:p-7"
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-white leading-tight">
                {confirmedReceipt.status === 'confirmed'
                  ? 'Team Slot Confirmed'
                  : 'Team Registration Submitted'}
              </h2>
              <p className="text-xs text-zinc-400">{tournament.title}</p>
            </div>
          </div>

          <div className="border-t border-b border-[#22252E] py-4 space-y-2.5 text-sm mb-5">
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Assigned Slot</span>
              <span className="font-mono tabular-nums font-semibold text-white">
                #{String(confirmedReceipt.slotNumber).padStart(2, '0')}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">{isSolo ? 'Player IGN' : 'Team & Tag'}</span>
              <span className="font-medium text-white">
                {confirmedReceipt.teamName}
                {confirmedReceipt.teamTag ? (
                  <span className="ml-1.5 font-mono text-xs text-orange-400">
                    [{confirmedReceipt.teamTag}]
                  </span>
                ) : null}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">WhatsApp Number</span>
              <span className="font-mono tabular-nums text-zinc-200">
                {confirmedReceipt.whatsappNumber}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-zinc-400">Verification Status</span>
              <span
                className={
                  confirmedReceipt.status === 'confirmed'
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-400 font-medium'
                }
              >
                {confirmedReceipt.status === 'confirmed'
                  ? 'Confirmed — Ready for Lobby'
                  : 'Pending Payment Verification'}
              </span>
            </div>
          </div>

          {/* Automatic Organizer & Team WhatsApp Confirmation Status */}
          <div className="rounded-lg bg-[#0D0F13] border border-[#242832] p-4 space-y-3 mb-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">
                  {waSending
                    ? 'Sending Official Confirmation from Organizer Team...'
                    : waResult?.delivered
                      ? 'Official Confirmation Sent on WhatsApp'
                      : 'Confirmation Queued — Inferno Arena Organizer Team'}
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {waSending
                    ? `Automatically dispatching your official confirmation from Inferno Arena Organizer & Team to ${confirmedReceipt.whatsappNumber}...`
                    : waResult?.delivered
                      ? `Sent automatically by the Inferno Arena Organizer & Team to ${confirmedReceipt.whatsappNumber}. Room ID & Password will also be sent automatically 10 minutes before match start.`
                      : `Your registration is logged with the Inferno Arena Organizer & Team. Your official confirmation and 10-minute pre-match Room ID & Password will be sent to ${confirmedReceipt.whatsappNumber} on WhatsApp.`}
                </p>
              </div>
              {waResult?.delivered && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
            </div>

            {!waSending && waResult && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyReceipt}
                  className="inline-flex items-center gap-1.5 py-2 px-3 rounded-lg bg-[#1A1E27] hover:bg-[#232835] border border-[#2A303E] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                >
                  {copiedReceipt ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Receipt Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Official Receipt
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-lg bg-[#171B22] border border-[#252B36] p-4 space-y-3 mb-5">
            <a
              href={COMMUNITY_CONTACT.whatsappGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Join Our Official WhatsApp Group
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
            <p className="text-[11px] text-zinc-400 text-center">
              For any queries DM us:{' '}
              {COMMUNITY_CONTACT.supportContacts.map((c, idx) => (
                <span key={c.display}>
                  {idx > 0 && <span className="mx-1.5 text-zinc-600">/</span>}
                  <a
                    href={c.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-zinc-200 hover:text-orange-400 transition-colors"
                  >
                    {c.display}
                  </a>
                </span>
              ))}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="clip-angled-sm w-full py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors"
          >
            Done
          </button>
        </motion.div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="registration-form-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-3xl max-h-[92vh] bg-[#111215] border border-[#262932] shadow-2xl rounded-md overflow-hidden flex flex-col"
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-[#22252E] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs text-zinc-400 mb-1">
              {tournament.mode}
              <span className="mx-2 text-zinc-600">·</span>
              {tournament.mapName}
              <span className="mx-2 text-zinc-600">·</span>
              Entry:{' '}
              <span className="font-mono text-orange-400">{formatInr(tournament.entryFee)}</span>
            </p>
            <h2
              id="registration-form-title"
              className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight"
            >
              {isEditing ? 'Edit Squad Registration' : `Team Registration — ${tournament.title}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close registration form"
            className="w-9 h-9 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1D2028] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
          {!isEditing && userProfile && userProfile.defaultIgn && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-lg bg-[#181B22] border border-[#262B35]">
              <div className="flex items-center gap-2.5 text-xs text-zinc-300">
                <UserCheck className="w-4 h-4 text-orange-400 shrink-0" />
                <span>
                  Saved captain profile ({userProfile.defaultIgn} · UID {userProfile.defaultFfUid})
                </span>
              </div>
              <button
                type="button"
                onClick={handleAutofill}
                className="text-xs font-semibold text-orange-400 hover:text-orange-300 whitespace-nowrap shrink-0"
              >
                Autofill Captain
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="px-4 py-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          {/* Section 1: Team Details & Squad Size */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-white tracking-tight">
                01. Team Details & Squad Size
              </h3>
              <span className="text-xs font-mono tabular-nums text-zinc-400">
                Roster Ready: {filledPlayersCount} / {squadSize}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
              {!isSolo && (
                <>
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Team / Squad Name <span className="text-orange-400">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={VALIDATION.TEAM_NAME_MIN}
                      maxLength={VALIDATION.TEAM_NAME_MAX}
                      value={teamName}
                      onChange={(e) => handleTeamNameChange(e.target.value)}
                      placeholder="e.g. Apex Predators"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Team Tag
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION.TEAM_TAG_MAX}
                      value={teamTag}
                      onChange={(e) => {
                        setTagManuallyEdited(true);
                        setTeamTag(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      }}
                      placeholder="APX"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm uppercase text-white placeholder:text-zinc-500"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Server Region
                    </label>
                    <select
                      value={serverRegion}
                      onChange={(e) => setServerRegion(e.target.value as ServerRegion)}
                      className="w-full px-3 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white"
                    >
                      {SERVER_REGIONS.map((region) => (
                        <option key={region} value={region}>
                          {region}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Squad Size Selector */}
              <div className="sm:col-span-6">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Squad Size <span className="text-orange-400">*</span>
                </label>
                <div className="flex items-center gap-2">
                  {allowedSquadSizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handleSquadSizeChange(size)}
                      className={`flex-1 py-2.5 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                        squadSize === size
                          ? 'bg-orange-500/15 border-orange-500 text-orange-300'
                          : 'bg-[#0D0F13] border-[#282C36] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {size === 1
                        ? '1 Player (Solo)'
                        : size === 2
                          ? '2 Players (Duo)'
                          : size === 4
                            ? '4 Players (Core Squad)'
                            : '5 Players (4 + 1 Sub)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Guild / Clan <span className="text-zinc-500">(Opt)</span>
                </label>
                <input
                  type="text"
                  maxLength={VALIDATION.GUILD_MAX}
                  value={guildName}
                  onChange={(e) => setGuildName(e.target.value)}
                  placeholder="IND Esports"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Device</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Mobile', 'Tablet'] as DeviceType[]).map((dev) => (
                    <button
                      key={dev}
                      type="button"
                      onClick={() => setDeviceType(dev)}
                      className={`py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                        deviceType === dev
                          ? 'bg-orange-500/15 border-orange-500 text-orange-300'
                          : 'bg-[#0D0F13] border-[#282C36] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {dev}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Captain Contact & Full Squad IGNs / UIDs */}
          <section className="space-y-4 pt-5 border-t border-[#22252E]">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-white tracking-tight">
                02. Captain Contact & Squad Roster ({squadSize}{' '}
                {squadSize === 1 ? 'Player' : 'Players'})
              </h3>
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Users className="w-3.5 h-3.5 text-orange-400" />
                7–13 digit numeric Free Fire UIDs
              </span>
            </div>

            {/* Captain contact row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Captain Full Name <span className="text-orange-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={VALIDATION.CAPTAIN_NAME_MIN}
                  maxLength={VALIDATION.CAPTAIN_NAME_MAX}
                  value={captainName}
                  onChange={(e) => setCaptainName(e.target.value)}
                  placeholder="Real name"
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Captain WhatsApp <span className="text-orange-400">*</span>
                </label>
                <input
                  type="tel"
                  required
                  maxLength={16}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Contact Email <span className="text-orange-400">*</span>
                </label>
                <input
                  type="email"
                  required
                  disabled={isEditing}
                  maxLength={VALIDATION.EMAIL_MAX}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="captain@example.com"
                  className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500 disabled:opacity-60"
                />
              </div>
            </div>

            {/* Unified Player IGN & UID Roster Table */}
            <div className="border-t border-[#1F232C] pt-4 space-y-3">
              {/* Row 1: Player 1 (Captain) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-2">
                  <span className="block text-xs font-semibold text-orange-400 pb-2.5">
                    Player 1
                  </span>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    Captain Free Fire IGN *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={VALIDATION.IGN_MIN}
                    maxLength={VALIDATION.IGN_MAX}
                    value={captainIgn}
                    onChange={(e) => setCaptainIgn(e.target.value)}
                    placeholder="In-game username"
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    Captain Free Fire UID *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={13}
                    value={captainUid}
                    onChange={(e) => setCaptainUid(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="e.g. 2049581736"
                    className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-zinc-500 mb-1">Role</label>
                  <div className="px-3 py-2 rounded-lg bg-[#171A21] border border-[#242832] text-xs font-medium text-zinc-300 text-center">
                    Captain / IGL
                  </div>
                </div>
              </div>

              {/* Rows 2..N: Teammates */}
              {teammates.map((tm, index) => {
                const isSubRow = index === 3 && squadSize === 5;
                return (
                  <div
                    key={`player-row-${index + 2}`}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
                  >
                    <div className="sm:col-span-2">
                      <span className="block text-xs font-medium text-zinc-400 pb-2.5">
                        {isSubRow ? 'Sub (P5)' : `Player ${index + 2}`}
                      </span>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-zinc-500 mb-1">
                        Free Fire IGN *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={VALIDATION.IGN_MIN}
                        maxLength={VALIDATION.IGN_MAX}
                        value={tm.ign}
                        onChange={(e) => handleTeammateChange(index, 'ign', e.target.value)}
                        placeholder={`Player ${index + 2} IGN`}
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-zinc-500"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] text-zinc-500 mb-1">
                        Free Fire UID *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        maxLength={13}
                        value={tm.uid}
                        onChange={(e) =>
                          handleTeammateChange(
                            index,
                            'uid',
                            e.target.value.replace(/[^0-9]/g, '')
                          )
                        }
                        placeholder="7–13 digit UID"
                        className="w-full px-3 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-zinc-500 mb-1">Role</label>
                      <select
                        value={tm.role}
                        onChange={(e) => handleTeammateChange(index, 'role', e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-orange-500 focus:outline-none text-xs text-zinc-200"
                      >
                        {TEAMMATE_ROLES.map((roleOpt) => (
                          <option key={roleOpt} value={roleOpt}>
                            {roleOpt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Entry Fee & UPI Verification */}
          <section className="space-y-4 pt-5 border-t border-[#22252E]">
            <h3 className="font-display text-lg font-bold text-white tracking-tight">
              03. Entry Fee & Verification
            </h3>

            {isFree ? (
              <div className="px-4 py-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 leading-relaxed">
                This tournament has free entry. Your slot will be confirmed immediately upon
                submission.
              </div>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const hasCustomQr = Boolean(tournament.paymentQrImage?.trim());
                  const upiPayUri = tournament.upiId
                    ? `upi://pay?pa=${encodeURIComponent(tournament.upiId)}&pn=${encodeURIComponent(tournament.organizerName || 'Inferno Arena')}&am=${encodeURIComponent(String(tournament.entryFee))}&cu=INR&tn=${encodeURIComponent(tournament.title.slice(0, 40))}`
                    : '';

                  const handleSaveQr = () => {
                    if (hasCustomQr && tournament.paymentQrImage) {
                      const link = document.createElement('a');
                      link.href = tournament.paymentQrImage;
                      link.download = `inferno-arena-${tournament.entryFee}inr-qr.jpg`;
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                    } else if (upiPayUri) {
                      downloadQrPng(upiPayUri, `inferno-arena-${tournament.entryFee}inr-qr.png`);
                    }
                  };

                  return (
                    <div className="p-4 sm:p-5 rounded-lg bg-[#14161D] border border-[#2A2D38] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                      <div className="space-y-3 min-w-0">
                        <div>
                          <p className="text-xs text-zinc-400">
                            Step 1 · Pay{' '}
                            <strong className="font-mono text-white">
                              {formatInr(tournament.entryFee)}
                            </strong>{' '}
                            by scanning QR{tournament.upiId ? ' or using UPI ID' : ''}
                          </p>
                          {tournament.upiId ? (
                            <p className="font-mono text-base font-bold text-[#F5B800] mt-1 break-all">
                              {tournament.upiId}
                            </p>
                          ) : hasCustomQr ? (
                            <p className="font-mono text-xs font-bold text-[#F5B800] mt-1">
                              Scan Official Organizer QR Code
                            </p>
                          ) : (
                            <p className="font-mono text-sm font-medium text-zinc-400 mt-1">
                              Contact organizer for UPI
                            </p>
                          )}
                          {(hasCustomQr || upiPayUri) && (
                            <p className="text-[11px] text-zinc-400 mt-1">
                              Scan QR in GPay / PhonePe / Paytm, or tap Save QR to scan from your
                              phone gallery.
                            </p>
                          )}
                        </div>
                        {(hasCustomQr || upiPayUri) && (
                          <div className="flex flex-wrap items-center gap-2">
                            {upiPayUri && (
                              <a
                                href={upiPayUri}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E11D1D] hover:bg-[#C81818] text-xs font-semibold text-white transition-colors"
                              >
                                Pay via UPI App
                                <ExternalLink className="w-3 h-3 opacity-85" />
                              </a>
                            )}
                            {tournament.upiId && (
                              <button
                                type="button"
                                onClick={handleCopyUpi}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#22252E] hover:bg-[#2C303C] text-xs font-medium text-white transition-colors"
                              >
                                {copiedUpi ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    Copied UPI
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    Copy UPI ID
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={handleSaveQr}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#22252E] hover:bg-[#2C303C] text-xs font-medium text-zinc-100 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5 text-[#F5B800]" />
                              Save QR
                            </button>
                          </div>
                        )}
                      </div>

                      {hasCustomQr && tournament.paymentQrImage ? (
                        <div className="flex flex-col items-center gap-1.5 shrink-0 p-2.5 rounded-lg bg-white/5 border border-white/10">
                          <img
                            src={tournament.paymentQrImage}
                            alt={`Official UPI QR code to pay ${formatInr(tournament.entryFee)}`}
                            className="w-40 h-40 rounded bg-white object-contain p-1"
                          />
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5B800]">
                            Scan & Pay · {formatInr(tournament.entryFee)}
                          </span>
                        </div>
                      ) : upiPayUri ? (
                        <div className="flex flex-col items-center gap-1.5 shrink-0 p-2.5 rounded-lg bg-white/5 border border-white/10">
                          <QrCodeSvg
                            value={upiPayUri}
                            size={152}
                            label={`UPI QR code to pay ${formatInr(tournament.entryFee)} to ${tournament.upiId}`}
                          />
                          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5B800]">
                            Scan & Pay · {formatInr(tournament.entryFee)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Payment App <span className="text-[#E11D1D]">*</span>
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-[#E11D1D] focus:outline-none text-sm text-white"
                    >
                      <option value="UPI">UPI (Any App)</option>
                      <option value="GPay">Google Pay (GPay)</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="Paytm">Paytm</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                      UTR / Transaction Number <span className="text-[#E11D1D]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={6}
                      maxLength={VALIDATION.PAYMENT_REF_MAX}
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="12-digit UTR e.g. 435182940123"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D0F13] border border-[#282C36] focus:border-[#E11D1D] focus:outline-none font-mono text-sm text-white placeholder:text-zinc-500"
                    />
                  </div>
                </div>

                {/* Required Payment Screenshot Upload */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-zinc-300">
                      Payment Screenshot <span className="text-[#E11D1D]">*</span>
                    </label>
                    <span className="text-[11px] text-zinc-500">
                      Must clearly show amount & UTR / Transaction ID
                    </span>
                  </div>

                  {paymentScreenshot ? (
                    <div className="p-3 rounded-lg bg-[#14161D] border border-emerald-500/35 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={paymentScreenshot}
                          alt="Uploaded UPI payment screenshot preview"
                          className="w-16 h-16 rounded object-cover border border-white/15 bg-black shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            Screenshot Attached
                          </p>
                          <p className="font-mono text-[11px] text-zinc-400 mt-0.5">
                            Compressed · {estimateDataUrlKb(paymentScreenshot)} KB
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="cursor-pointer px-3 py-1.5 rounded bg-[#22252E] hover:bg-[#2C303C] text-xs font-medium text-zinc-100 transition-colors">
                          Replace
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleScreenshotChange(e)}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setPaymentScreenshot('')}
                          aria-label="Remove payment screenshot"
                          className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex flex-col items-center justify-center gap-2 px-4 py-5 rounded-lg bg-[#0D0F13] border border-dashed border-[#343846] hover:border-[#F5B800]/65 transition-colors text-center">
                      <ImagePlus className="w-6 h-6 text-[#F5B800]" />
                      <div>
                        <p className="text-xs font-semibold text-zinc-100">
                          {compressingScreenshot
                            ? 'Compressing screenshot...'
                            : 'Tap to Upload Payment Screenshot'}
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          JPG, PNG, or WebP from GPay / PhonePe / Paytm
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={compressingScreenshot}
                        onChange={(e) => void handleScreenshotChange(e)}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Agreement & Save defaults */}
          <section className="space-y-3 pt-4 border-t border-[#22252E]">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={agreedToRules}
                onChange={(e) => setAgreedToRules(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#363B47] bg-[#0D0F13] accent-orange-500 shrink-0"
              />
              <span className="text-xs text-zinc-300 leading-relaxed">
                I confirm all {squadSize} registered players will compete on Mobile/Tablet without
                emulators, hacks, or teaming, and will join the custom room 10 minutes before match
                start.
              </span>
            </label>

            {!isEditing && (
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsDefault}
                  onChange={(e) => setSaveAsDefault(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-[#363B47] bg-[#0D0F13] accent-orange-500 shrink-0"
                />
                <span className="text-xs text-zinc-400 leading-relaxed">
                  Save my Captain IGN, Free Fire UID, Guild, and WhatsApp for one-click autofill in
                  future tournaments.
                </span>
              </label>
            )}
          </section>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-[#22252E] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-zinc-300 hover:text-white hover:bg-[#1B1F27] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="clip-angled-sm px-6 py-2.5 bg-[#E11D1D] hover:bg-[#C81818] text-xs font-bold uppercase tracking-wider text-white transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {submitting
                ? 'Submitting...'
                : isEditing
                  ? 'Save Squad Changes'
                  : isFree
                    ? 'Confirm Free Team Slot'
                    : 'Submit Team Registration'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
