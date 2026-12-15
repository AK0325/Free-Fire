import { type User } from 'firebase/auth';
import {
  COMMUNITY_CONTACT,
  formatInr,
  formatScheduleDate,
  type Registration,
  type Tournament,
} from '../types';

export type WhatsAppProvider = 'meta' | 'twilio' | 'none';

export interface WhatsAppConfirmationResult {
  configured: boolean;
  provider?: WhatsAppProvider;
  delivered: boolean;
  teamAlertSent?: boolean;
  status?: 'auto_sent' | 'queued_for_organizer' | 'failed';
  waUrl: string;
  messageText: string;
  error?: string | null;
}

export interface ConfirmationLogEntry {
  id: string;
  tournamentTitle: string;
  teamName: string;
  slotNumber: number;
  whatsappNumber: string;
  status: 'auto_sent' | 'queued_for_organizer' | 'failed';
  provider: WhatsAppProvider;
  teamAlertSent: boolean;
  error?: string | null;
  waUrl: string;
  createdAt: string;
}

export interface WhatsAppRecipientPayload {
  registrationId: string;
  teamName: string;
  captainIgn: string;
  slotNumber: number;
  whatsappNumber: string;
}

export interface BroadcastResultItem {
  registrationId: string;
  teamName: string;
  slotNumber: number;
  whatsappNumber: string;
  status: 'sent' | 'manual_ready' | 'failed';
  waUrl: string;
  error?: string;
}

export interface BroadcastRoomSummary {
  configured: boolean;
  sentCount: number;
  failedCount: number;
  results: BroadcastResultItem[];
}

export interface ScheduledRoomJobInfo {
  tournamentId: string;
  tournamentTitle: string;
  scheduledAt?: string;
  sendAtIso: string;
  recipientCount: number;
  status: 'scheduled' | 'dispatched' | 'manual_due';
  dispatchedAt?: string | null;
  sentCount: number;
  failedCount: number;
}

export function normalizeWhatsappDigits(raw: string): string {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digits = normalizeWhatsappDigits(phone);
  if (!digits || digits.length < 10) return COMMUNITY_CONTACT.whatsappGroupUrl;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildRegistrationConfirmationMessage(
  reg: Registration,
  tournament: Tournament
): string {
  const tagText = reg.teamTag ? ` [${reg.teamTag}]` : '';
  const statusLabel =
    reg.status === 'confirmed'
      ? 'CONFIRMED — Ready for Lobby'
      : 'RECEIVED — Pending UPI Verification';
  const rosterLines = [
    `1. ${reg.captainIgn} (UID: ${reg.captainUid}) - Captain`,
    ...reg.teammates.map(
      (tm, idx) => `${idx + 2}. ${tm.ign} (UID: ${tm.uid}) - ${tm.role}`
    ),
  ];

  return [
    `*INFERNO ARENA TOURNAMENTS — OFFICIAL REGISTRATION CONFIRMATION*`,
    `From: *Inferno Arena Organizer & Management Team*`,
    ``,
    `Tournament: *${tournament.title}*`,
    `Format / Map: ${tournament.mode} · ${tournament.mapName} (${tournament.gameVersion})`,
    `Match Start: ${formatScheduleDate(tournament.scheduledAt)}`,
    `Assigned Slot: *#${String(reg.slotNumber).padStart(2, '0')}*`,
    `Team: *${reg.teamName}${tagText}*`,
    `Status: *${statusLabel}*`,
    `Entry Fee: ${formatInr(reg.entryFeePaid)}${reg.paymentRef && reg.paymentRef !== 'FREE' ? ` (UTR: ${reg.paymentRef})` : ''}`,
    ``,
    `*Registered Roster:*`,
    ...rosterLines,
    ``,
    `*Room ID & Password* will be sent automatically to your WhatsApp *10 minutes before match start* and unlocked in My Entries.`,
    ``,
    `Official WhatsApp Group: ${COMMUNITY_CONTACT.whatsappGroupUrl}`,
    `Organizer Team Support: +91 99255 48062 / +91 84889 95518`,
  ].join('\n');
}

export function buildRoomCredentialsMessage(params: {
  tournamentTitle: string;
  mapName: string;
  mode: string;
  scheduledAt: string;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  teamName: string;
  slotNumber: number;
}): string {
  const lines = [
    `*INFERNO ARENA TOURNAMENTS — ROOM ID & PASSWORD*`,
    ``,
    `Match starts in *10 minutes*! Join your assigned slot immediately.`,
    ``,
    `Tournament: *${params.tournamentTitle}*`,
    `Format / Map: ${params.mode} · ${params.mapName}`,
    `Match Start: ${formatScheduleDate(params.scheduledAt)}`,
    `Your Team: *${params.teamName}* (Slot #${String(params.slotNumber).padStart(2, '0')})`,
    ``,
    `Room ID: *${params.roomId}*`,
    `Password: *${params.roomPassword}*`,
  ];

  if (params.hostNotes.trim()) {
    lines.push(``, `Host Note: ${params.hostNotes.trim()}`);
  }

  lines.push(
    ``,
    `Do not share this Room ID with unregistered players. Good luck for the Booyah!`
  );

  return lines.join('\n');
}

export function buildGroupRoomAnnouncement(params: {
  tournamentTitle: string;
  mapName: string;
  mode: string;
  scheduledAt: string;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  teamCount: number;
}): string {
  const lines = [
    `*INFERNO ARENA TOURNAMENTS — CUSTOM ROOM LIVE*`,
    ``,
    `Match starts in *10 minutes*! All ${params.teamCount} registered teams join your assigned slots now.`,
    ``,
    `Tournament: *${params.tournamentTitle}*`,
    `Format / Map: ${params.mode} · ${params.mapName}`,
    `Start Time: ${formatScheduleDate(params.scheduledAt)}`,
    ``,
    `Room ID: *${params.roomId}*`,
    `Password: *${params.roomPassword}*`,
  ];

  if (params.hostNotes.trim()) {
    lines.push(``, `Note: ${params.hostNotes.trim()}`);
  }

  lines.push(``, `Rules: Mobile/Tablet only · Sit in your assigned Slot # · No teaming.`);
  return lines.join('\n');
}

async function authHeaders(user: User): Promise<Record<string, string>> {
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchWhatsAppApiStatus(): Promise<{
  configured: boolean;
  scheduledJobsCount: number;
}> {
  try {
    const res = await fetch('/api/whatsapp/status');
    if (!res.ok) return { configured: false, scheduledJobsCount: 0 };
    return (await res.json()) as { configured: boolean; scheduledJobsCount: number };
  } catch {
    return { configured: false, scheduledJobsCount: 0 };
  }
}

export async function sendRegistrationWhatsAppConfirmation(
  user: User,
  registration: Registration,
  tournament: Tournament
): Promise<WhatsAppConfirmationResult> {
  const messageText = buildRegistrationConfirmationMessage(registration, tournament);
  const fallbackUrl = buildWhatsAppLink(registration.whatsappNumber, messageText);

  try {
    const headers = await authHeaders(user);
    const res = await fetch('/api/whatsapp/send-confirmation', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        whatsappNumber: registration.whatsappNumber,
        tournamentTitle: tournament.title,
        mode: tournament.mode,
        mapName: tournament.mapName,
        gameVersion: tournament.gameVersion,
        scheduledAt: tournament.scheduledAt,
        slotNumber: registration.slotNumber,
        teamName: registration.teamName,
        teamTag: registration.teamTag ?? '',
        captainIgn: registration.captainIgn,
        captainUid: registration.captainUid,
        status: registration.status,
        entryFeePaid: registration.entryFeePaid,
        paymentRef: registration.paymentRef,
        teammates: registration.teammates,
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        configured: false,
        delivered: false,
        waUrl: fallbackUrl,
        messageText,
        error: errData.error ?? 'Could not reach WhatsApp delivery server.',
      };
    }

    const data = (await res.json()) as WhatsAppConfirmationResult;
    return {
      configured: Boolean(data.configured),
      provider: data.provider ?? 'none',
      delivered: Boolean(data.delivered),
      teamAlertSent: Boolean(data.teamAlertSent),
      status: data.status ?? (data.delivered ? 'auto_sent' : 'queued_for_organizer'),
      waUrl: data.waUrl || fallbackUrl,
      messageText: data.messageText || messageText,
      error: data.error ?? null,
    };
  } catch {
    return {
      configured: false,
      provider: 'none',
      delivered: false,
      teamAlertSent: false,
      status: 'queued_for_organizer',
      waUrl: fallbackUrl,
      messageText,
      error: null,
    };
  }
}

export async function fetchConfirmationLog(user: User): Promise<{
  configured: boolean;
  provider: WhatsAppProvider;
  logs: ConfirmationLogEntry[];
}> {
  const headers = await authHeaders(user);
  const res = await fetch('/api/whatsapp/confirmation-log', { headers });
  if (!res.ok) {
    return { configured: false, provider: 'none', logs: [] };
  }
  return (await res.json()) as {
    configured: boolean;
    provider: WhatsAppProvider;
    logs: ConfirmationLogEntry[];
  };
}

export async function broadcastRoomCredentialsWhatsApp(
  user: User,
  payload: {
    tournamentTitle: string;
    mapName: string;
    mode: string;
    scheduledAt: string;
    roomId: string;
    roomPassword: string;
    hostNotes: string;
    recipients: WhatsAppRecipientPayload[];
  }
): Promise<BroadcastRoomSummary> {
  const headers = await authHeaders(user);
  const res = await fetch('/api/whatsapp/broadcast-room', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'Failed to broadcast Room ID & Password.');
  }

  return (await res.json()) as BroadcastRoomSummary;
}

export async function scheduleTenMinRoomBroadcast(
  user: User,
  payload: {
    tournamentId: string;
    tournamentTitle: string;
    mapName: string;
    mode: string;
    scheduledAt: string;
    roomId: string;
    roomPassword: string;
    hostNotes: string;
    recipients: WhatsAppRecipientPayload[];
  }
): Promise<{
  immediate: boolean;
  configured: boolean;
  job: ScheduledRoomJobInfo;
  sentCount?: number;
  failedCount?: number;
  results?: BroadcastResultItem[];
}> {
  const headers = await authHeaders(user);
  const res = await fetch('/api/whatsapp/schedule-room', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errData = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errData.error || 'Failed to schedule 10-minute pre-match broadcast.');
  }

  return (await res.json()) as {
    immediate: boolean;
    configured: boolean;
    job: ScheduledRoomJobInfo;
    sentCount?: number;
    failedCount?: number;
    results?: BroadcastResultItem[];
  };
}

export async function fetchScheduledRoomJobs(
  user: User
): Promise<{ configured: boolean; jobs: ScheduledRoomJobInfo[] }> {
  const headers = await authHeaders(user);
  const res = await fetch('/api/whatsapp/scheduled-jobs', { headers });
  if (!res.ok) {
    return { configured: false, jobs: [] };
  }
  return (await res.json()) as { configured: boolean; jobs: ScheduledRoomJobInfo[] };
}

export async function cancelScheduledRoomJob(
  user: User,
  tournamentId: string
): Promise<void> {
  const headers = await authHeaders(user);
  await fetch(`/api/whatsapp/scheduled-jobs/${encodeURIComponent(tournamentId)}`, {
    method: 'DELETE',
    headers,
  });
}
