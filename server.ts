import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const BOOTSTRAP_ADMIN_EMAIL = 'ankitkumar048123@gmail.com';
const DISPLAY_TIME_ZONE = process.env.TZ?.trim() || 'Asia/Kolkata';
const TEN_MINUTES_MS = 10 * 60 * 1000;

function getAllowedAdminEmails(): Set<string> {
  const emails = new Set<string>([BOOTSTRAP_ADMIN_EMAIL]);
  const extra = process.env.ADMIN_EMAILS?.trim();
  if (extra) {
    for (const item of extra.split(',')) {
      const normalized = item.trim().toLowerCase();
      if (normalized) emails.add(normalized);
    }
  }
  return emails;
}

function parseMatchDate(raw: string): Date {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return new Date(NaN);
  // datetime-local strings (YYYY-MM-DDTHH:mm) have no offset; interpret as IST (+05:30)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return new Date(`${trimmed}+05:30`);
  }
  return new Date(trimmed);
}

function formatMatchDateIst(raw: string, fallback?: string): string {
  const dt = parseMatchDate(raw);
  if (Number.isNaN(dt.getTime())) return fallback ?? raw;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: DISPLAY_TIME_ZONE,
  });
}

interface FirebaseClientConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseApiKey(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseClientConfig;
      return parsed.apiKey ?? '';
    }
  } catch {
    // Ignore missing config during static analysis
  }
  return '';
}

const FIREBASE_WEB_API_KEY = loadFirebaseApiKey();

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(req: Request): Promise<VerifiedUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096 || !FIREBASE_WEB_API_KEY) return null;

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    if (!account?.localId) return null;
    return {
      uid: account.localId,
      email: (account.email ?? '').toLowerCase(),
      emailVerified: Boolean(account.emailVerified),
    };
  } catch {
    return null;
  }
}

function isOrganizerUser(user: VerifiedUser | null): boolean {
  if (!user || !user.emailVerified) return false;
  return getAllowedAdminEmails().has(user.email);
}

function normalizeWhatsappDigits(raw: string): string | null {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return null;
}

function buildWaMeUrl(digits: string, text: string): string {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

const DEFAULT_ORGANIZER_TEAM_NUMBERS = ['919925548062', '918488995518'];

type WhatsAppProvider = 'meta' | 'twilio' | 'none';

function getActiveWhatsAppProvider(): WhatsAppProvider {
  if (
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  ) {
    return 'meta';
  }
  if (
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim() &&
    process.env.TWILIO_WHATSAPP_FROM?.trim()
  ) {
    return 'twilio';
  }
  return 'none';
}

function isWhatsAppCloudConfigured(): boolean {
  return getActiveWhatsAppProvider() !== 'none';
}

function getOrganizerTeamDigits(): string[] {
  const raw = process.env.ORGANIZER_WHATSAPP_NUMBERS?.trim();
  if (!raw) return DEFAULT_ORGANIZER_TEAM_NUMBERS;
  const parsed = raw
    .split(',')
    .map((entry) => normalizeWhatsappDigits(entry))
    .filter((d): d is string => Boolean(d));
  return parsed.length > 0 ? parsed : DEFAULT_ORGANIZER_TEAM_NUMBERS;
}

async function sendViaMetaCloudApi(
  toDigits: string,
  bodyText: string
): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();

  if (!token || !phoneNumberId) {
    return { sent: false, error: 'Meta WhatsApp Cloud API credentials not configured.' };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: {
            preview_url: false,
            body: bodyText.slice(0, 4096),
          },
        }),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        sent: false,
        error: payload.error?.message || `WhatsApp API error (${response.status})`,
      };
    }

    return {
      sent: true,
      messageId: payload.messages?.[0]?.id,
    };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Network error contacting Meta WhatsApp API.',
    };
  }
}

async function sendViaTwilioWhatsApp(
  toDigits: string,
  bodyText: string
): Promise<{ sent: boolean; messageId?: string; error?: string }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const rawFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();

  if (!accountSid || !authToken || !rawFrom) {
    return { sent: false, error: 'Twilio WhatsApp credentials not configured.' };
  }

  const fromFormatted = rawFrom.startsWith('whatsapp:') ? rawFrom : `whatsapp:${rawFrom}`;
  const toFormatted = `whatsapp:+${toDigits}`;
  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
  const formBody = new URLSearchParams({
    From: fromFormatted,
    To: toFormatted,
    Body: bodyText.slice(0, 1600),
  });

  try {
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!response.ok) {
      return {
        sent: false,
        error: payload.message || `Twilio WhatsApp error (${response.status})`,
      };
    }

    return {
      sent: true,
      messageId: payload.sid,
    };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Network error contacting Twilio API.',
    };
  }
}

async function sendViaWhatsAppCloudApi(
  toDigits: string,
  bodyText: string
): Promise<{ sent: boolean; provider: WhatsAppProvider; messageId?: string; error?: string }> {
  const provider = getActiveWhatsAppProvider();
  if (provider === 'meta') {
    const res = await sendViaMetaCloudApi(toDigits, bodyText);
    return { ...res, provider: 'meta' };
  }
  if (provider === 'twilio') {
    const res = await sendViaTwilioWhatsApp(toDigits, bodyText);
    return { ...res, provider: 'twilio' };
  }
  return {
    sent: false,
    provider: 'none',
    error: 'WhatsApp Business API credentials not configured in Secrets.',
  };
}

interface ConfirmationLogEntry {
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

const confirmationDispatchLog: ConfirmationLogEntry[] = [];

function recordConfirmationLog(entry: ConfirmationLogEntry): void {
  confirmationDispatchLog.unshift(entry);
  if (confirmationDispatchLog.length > 100) {
    confirmationDispatchLog.length = 100;
  }
}

interface BroadcastRecipient {
  registrationId: string;
  teamName: string;
  captainIgn: string;
  slotNumber: number;
  whatsappNumber: string;
}

interface BroadcastResultItem {
  registrationId: string;
  teamName: string;
  slotNumber: number;
  whatsappNumber: string;
  status: 'sent' | 'manual_ready' | 'failed';
  waUrl: string;
  error?: string;
}

interface ScheduledRoomJob {
  tournamentId: string;
  tournamentTitle: string;
  mapName: string;
  mode: string;
  scheduledAt: string;
  sendAtIso: string;
  sendAtMs: number;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  recipients: BroadcastRecipient[];
  status: 'scheduled' | 'dispatched' | 'manual_due';
  dispatchedAt?: string;
  sentCount: number;
  failedCount: number;
  createdByEmail: string;
}

const scheduledJobs = new Map<string, ScheduledRoomJob>();

function formatRoomMessage(params: {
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
  const startLabel = formatMatchDateIst(params.scheduledAt);

  const lines = [
    `*INFERNO ARENA TOURNAMENTS — ROOM ID & PASSWORD*`,
    ``,
    `Match starts in *10 minutes*! Join your assigned slot immediately.`,
    ``,
    `Tournament: *${params.tournamentTitle}*`,
    `Format / Map: ${params.mode} · ${params.mapName}`,
    `Match Start: ${startLabel}`,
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
    `Do not share this Room ID with unregistered players. Good luck for the Booyah!`,
    `— *Inferno Arena Organizer & Management Team*`
  );

  return lines.join('\n');
}

async function executeRoomBroadcast(job: {
  tournamentTitle: string;
  mapName: string;
  mode: string;
  scheduledAt: string;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  recipients: BroadcastRecipient[];
}): Promise<{
  configured: boolean;
  sentCount: number;
  failedCount: number;
  results: BroadcastResultItem[];
}> {
  const configured = isWhatsAppCloudConfigured();
  const results: BroadcastResultItem[] = [];
  let sentCount = 0;
  let failedCount = 0;

  for (const recipient of job.recipients) {
    const digits = normalizeWhatsappDigits(recipient.whatsappNumber);
    const text = formatRoomMessage({
      tournamentTitle: job.tournamentTitle,
      mapName: job.mapName,
      mode: job.mode,
      scheduledAt: job.scheduledAt,
      roomId: job.roomId,
      roomPassword: job.roomPassword,
      hostNotes: job.hostNotes,
      teamName: recipient.teamName,
      slotNumber: recipient.slotNumber,
    });

    if (!digits) {
      failedCount += 1;
      results.push({
        registrationId: recipient.registrationId,
        teamName: recipient.teamName,
        slotNumber: recipient.slotNumber,
        whatsappNumber: recipient.whatsappNumber,
        status: 'failed',
        waUrl: '',
        error: 'Invalid WhatsApp phone number format.',
      });
      continue;
    }

    const waUrl = buildWaMeUrl(digits, text);

    if (!configured) {
      results.push({
        registrationId: recipient.registrationId,
        teamName: recipient.teamName,
        slotNumber: recipient.slotNumber,
        whatsappNumber: recipient.whatsappNumber,
        status: 'manual_ready',
        waUrl,
      });
      continue;
    }

    const res = await sendViaWhatsAppCloudApi(digits, text);
    if (res.sent) {
      sentCount += 1;
      results.push({
        registrationId: recipient.registrationId,
        teamName: recipient.teamName,
        slotNumber: recipient.slotNumber,
        whatsappNumber: recipient.whatsappNumber,
        status: 'sent',
        waUrl,
      });
    } else {
      failedCount += 1;
      results.push({
        registrationId: recipient.registrationId,
        teamName: recipient.teamName,
        slotNumber: recipient.slotNumber,
        whatsappNumber: recipient.whatsappNumber,
        status: 'failed',
        waUrl,
        error: res.error,
      });
    }
  }

  return { configured, sentCount, failedCount, results };
}

// Poll every 20 seconds for any scheduled T-10m Room ID broadcasts due for dispatch
const schedulerInterval = setInterval(() => {
  const nowMs = Date.now();
  for (const job of scheduledJobs.values()) {
    if (job.status === 'scheduled' && nowMs >= job.sendAtMs) {
      if (isWhatsAppCloudConfigured()) {
        job.status = 'dispatched';
        job.dispatchedAt = new Date().toISOString();
        void executeRoomBroadcast(job).then((summary) => {
          job.sentCount = summary.sentCount;
          job.failedCount = summary.failedCount;
        });
      } else {
        job.status = 'manual_due';
      }
    }
  }
}, 20_000);

function sanitizeRecipients(raw: unknown): BroadcastRecipient[] {
  if (!Array.isArray(raw)) return [];
  const list: BroadcastRecipient[] = [];
  for (const item of raw.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const registrationId = String(obj.registrationId ?? '').trim().slice(0, 120);
    const teamName = String(obj.teamName ?? '').trim().slice(0, 60);
    const captainIgn = String(obj.captainIgn ?? '').trim().slice(0, 40);
    const slotNumber = Math.max(1, Math.min(200, Number(obj.slotNumber) || 1));
    const whatsappNumber = String(obj.whatsappNumber ?? '').trim().slice(0, 20);
    if (!registrationId || !teamName || !whatsappNumber) continue;
    list.push({ registrationId, teamName, captainIgn, slotNumber, whatsappNumber });
  }
  return list;
}

const confirmationRateLimit = new Map<string, number[]>();

function isRateLimited(uid: string, isOrganizer: boolean): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxRequests = isOrganizer ? 40 : 5;
  const recent = (confirmationRateLimit.get(uid) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    confirmationRateLimit.set(uid, recent);
    return true;
  }
  recent.push(now);
  confirmationRateLimit.set(uid, recent);
  return false;
}

function formatServerConfirmationMessage(body: Record<string, unknown>): string | null {
  const tournamentTitle = String(body.tournamentTitle ?? '').trim().slice(0, 100);
  const mode = String(body.mode ?? '').trim().slice(0, 30);
  const mapName = String(body.mapName ?? '').trim().slice(0, 40);
  const gameVersion = String(body.gameVersion ?? '').trim().slice(0, 30);
  const scheduledAt = String(body.scheduledAt ?? '').trim().slice(0, 40);
  const slotNumber = Math.max(1, Math.min(200, Number(body.slotNumber) || 1));
  const teamName = String(body.teamName ?? '').trim().slice(0, 60);
  const teamTag = String(body.teamTag ?? '').trim().toUpperCase().slice(0, 8);
  const captainIgn = String(body.captainIgn ?? '').trim().slice(0, 40);
  const captainUid = String(body.captainUid ?? '').trim().replace(/[^0-9]/g, '').slice(0, 13);
  const status = body.status === 'confirmed' ? 'confirmed' : 'pending';
  const entryFeePaid = Math.max(0, Math.min(50000, Number(body.entryFeePaid) || 0));
  const paymentRef = String(body.paymentRef ?? '').trim().slice(0, 60);

  if (!tournamentTitle || !teamName || !captainIgn || captainUid.length < 7) {
    return null;
  }

  const startLabel = formatMatchDateIst(scheduledAt, scheduledAt || 'TBA');

  const rawTeammates = Array.isArray(body.teammates) ? body.teammates.slice(0, 4) : [];
  const rosterLines = [
    `1. ${captainIgn} (UID: ${captainUid}) - Captain`,
    ...rawTeammates
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return '';
        const tm = item as Record<string, unknown>;
        const ign = String(tm.ign ?? '').trim().slice(0, 40);
        const uid = String(tm.uid ?? '').trim().replace(/[^0-9]/g, '').slice(0, 13);
        const role = String(tm.role ?? 'Player').trim().slice(0, 20);
        if (!ign || !uid) return '';
        return `${idx + 2}. ${ign} (UID: ${uid}) - ${role}`;
      })
      .filter(Boolean),
  ];

  const statusLabel =
    status === 'confirmed'
      ? 'CONFIRMED — Ready for Lobby'
      : 'RECEIVED — Pending UPI Verification';
  const feeLabel = entryFeePaid === 0 ? 'Free' : `₹${entryFeePaid.toLocaleString('en-IN')}`;
  const tagText = teamTag ? ` [${teamTag}]` : '';

  return [
    `*INFERNO ARENA TOURNAMENTS — OFFICIAL REGISTRATION CONFIRMATION*`,
    `From: *Inferno Arena Organizer & Management Team*`,
    ``,
    `Tournament: *${tournamentTitle}*`,
    `Format / Map: ${mode} · ${mapName}${gameVersion ? ` (${gameVersion})` : ''}`,
    `Match Start: ${startLabel}`,
    `Assigned Slot: *#${String(slotNumber).padStart(2, '0')}*`,
    `Team: *${teamName}${tagText}*`,
    `Status: *${statusLabel}*`,
    `Entry Fee: ${feeLabel}${paymentRef && paymentRef !== 'FREE' ? ` (UTR: ${paymentRef})` : ''}`,
    ``,
    `*Registered Roster:*`,
    ...rosterLines,
    ``,
    `*Room ID & Password* will be sent automatically to your WhatsApp *10 minutes before match start* and unlocked in My Entries.`,
    ``,
    `Official WhatsApp Group: https://chat.whatsapp.com/Jypxg2S8fWx1Zs0f8wKwXV?mode=gi_t`,
    `Organizer Team Support: +91 99255 48062 / +91 84889 95518`,
  ].join('\n');
}

function formatOrganizerTeamAlert(body: Record<string, unknown>, participantDigits: string): string {
  const tournamentTitle = String(body.tournamentTitle ?? '').trim().slice(0, 100);
  const slotNumber = Math.max(1, Math.min(200, Number(body.slotNumber) || 1));
  const teamName = String(body.teamName ?? '').trim().slice(0, 60);
  const captainIgn = String(body.captainIgn ?? '').trim().slice(0, 40);
  const captainUid = String(body.captainUid ?? '').trim().replace(/[^0-9]/g, '').slice(0, 13);
  const status = body.status === 'confirmed' ? 'CONFIRMED' : 'PENDING UPI';
  const paymentRef = String(body.paymentRef ?? '').trim().slice(0, 60);

  return [
    `*NEW REGISTRATION ALERT — INFERNO ARENA*`,
    `Tournament: *${tournamentTitle}*`,
    `Slot: *#${String(slotNumber).padStart(2, '0')}* · Status: *${status}*`,
    `Team: *${teamName}*`,
    `Captain: ${captainIgn} (UID: ${captainUid})`,
    `WhatsApp: +${participantDigits}`,
    paymentRef && paymentRef !== 'FREE' ? `UPI Ref / UTR: ${paymentRef}` : `Entry: Free`,
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  // Health check endpoint for Render / cloud platforms
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      env: process.env.NODE_ENV || 'development',
      timestamp: new Date().toISOString(),
    });
  });

  // Non-sensitive WhatsApp integration status
  app.get('/api/whatsapp/status', (_req: Request, res: Response) => {
    const activeScheduled = Array.from(scheduledJobs.values()).filter(
      (j) => j.status === 'scheduled'
    ).length;
    const provider = getActiveWhatsAppProvider();
    res.json({
      configured: provider !== 'none',
      provider,
      scheduledJobsCount: activeScheduled,
    });
  });

  // Automatically send official registration confirmation from Organizer & Team to participant + alert Organizer Team
  app.post('/api/whatsapp/send-confirmation', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!caller || !caller.emailVerified) {
      res.status(401).json({ error: 'Verified sign-in is required.' });
      return;
    }

    const callerIsOrganizer = isOrganizerUser(caller);
    if (isRateLimited(caller.uid, callerIsOrganizer)) {
      res.status(429).json({ error: 'Too many WhatsApp requests. Please wait a few minutes.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const whatsappNumber = String(body.whatsappNumber ?? '').trim().slice(0, 20);
    const digits = normalizeWhatsappDigits(whatsappNumber);
    if (!digits) {
      res.status(400).json({ error: 'Valid WhatsApp number is required.' });
      return;
    }

    const messageText = formatServerConfirmationMessage(body);
    if (!messageText) {
      res.status(400).json({ error: 'Valid tournament registration details are required.' });
      return;
    }

    const tournamentTitle = String(body.tournamentTitle ?? '').trim().slice(0, 100);
    const teamName = String(body.teamName ?? '').trim().slice(0, 60);
    const slotNumber = Math.max(1, Math.min(200, Number(body.slotNumber) || 1));
    const waUrl = buildWaMeUrl(digits, messageText);
    const provider = getActiveWhatsAppProvider();
    const configured = provider !== 'none';

    if (!configured) {
      recordConfirmationLog({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tournamentTitle,
        teamName,
        slotNumber,
        whatsappNumber,
        status: 'queued_for_organizer',
        provider: 'none',
        teamAlertSent: false,
        waUrl,
        createdAt: new Date().toISOString(),
      });
      res.json({
        configured: false,
        provider: 'none',
        delivered: false,
        teamAlertSent: false,
        status: 'queued_for_organizer',
        waUrl,
        messageText,
      });
      return;
    }

    const result = await sendViaWhatsAppCloudApi(digits, messageText);

    // Also automatically notify Organizer & Management Team numbers when a new participant registers
    let teamAlertSent = false;
    if (!callerIsOrganizer) {
      const teamAlertText = formatOrganizerTeamAlert(body, digits);
      const teamDigits = getOrganizerTeamDigits().filter((d) => d !== digits);
      const teamResults = await Promise.all(
        teamDigits.map((td) => sendViaWhatsAppCloudApi(td, teamAlertText))
      );
      teamAlertSent = teamResults.some((r) => r.sent);
    }

    recordConfirmationLog({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tournamentTitle,
      teamName,
      slotNumber,
      whatsappNumber,
      status: result.sent ? 'auto_sent' : 'failed',
      provider: result.provider,
      teamAlertSent,
      error: result.error ?? null,
      waUrl,
      createdAt: new Date().toISOString(),
    });

    res.json({
      configured: true,
      provider: result.provider,
      delivered: result.sent,
      teamAlertSent,
      status: result.sent ? 'auto_sent' : 'failed',
      messageId: result.messageId ?? null,
      error: result.error ?? null,
      waUrl,
      messageText,
    });
  });

  // Organizer-only: view automatic confirmation dispatch log
  app.get('/api/whatsapp/confirmation-log', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!isOrganizerUser(caller)) {
      res.status(403).json({ error: 'Organizer authorization required.' });
      return;
    }
    const provider = getActiveWhatsAppProvider();
    res.json({
      configured: provider !== 'none',
      provider,
      logs: confirmationDispatchLog.slice(0, 50),
    });
  });

  // Organizer-only: immediately broadcast Room ID & Password to all registered participants
  app.post('/api/whatsapp/broadcast-room', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!isOrganizerUser(caller)) {
      res.status(403).json({ error: 'Organizer authorization required.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const tournamentTitle = String(body.tournamentTitle ?? '').trim().slice(0, 100);
    const mapName = String(body.mapName ?? '').trim().slice(0, 40);
    const mode = String(body.mode ?? '').trim().slice(0, 30);
    const scheduledAt = String(body.scheduledAt ?? '').trim().slice(0, 40);
    const roomId = String(body.roomId ?? '').trim().slice(0, 40);
    const roomPassword = String(body.roomPassword ?? '').trim().slice(0, 40);
    const hostNotes = String(body.hostNotes ?? '').trim().slice(0, 300);
    const recipients = sanitizeRecipients(body.recipients);

    if (!tournamentTitle || !roomId || !roomPassword) {
      res.status(400).json({ error: 'Tournament title, Room ID, and Password are required.' });
      return;
    }
    if (recipients.length === 0) {
      res.status(400).json({ error: 'At least one registered participant is required.' });
      return;
    }

    const summary = await executeRoomBroadcast({
      tournamentTitle,
      mapName,
      mode,
      scheduledAt,
      roomId,
      roomPassword,
      hostNotes,
      recipients,
    });

    res.json(summary);
  });

  // Organizer-only: schedule automatic Room ID & Password WhatsApp drop 10 minutes before match start
  app.post('/api/whatsapp/schedule-room', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!isOrganizerUser(caller)) {
      res.status(403).json({ error: 'Organizer authorization required.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const tournamentId = String(body.tournamentId ?? '').trim().slice(0, 80);
    const tournamentTitle = String(body.tournamentTitle ?? '').trim().slice(0, 100);
    const mapName = String(body.mapName ?? '').trim().slice(0, 40);
    const mode = String(body.mode ?? '').trim().slice(0, 30);
    const scheduledAt = String(body.scheduledAt ?? '').trim().slice(0, 40);
    const roomId = String(body.roomId ?? '').trim().slice(0, 40);
    const roomPassword = String(body.roomPassword ?? '').trim().slice(0, 40);
    const hostNotes = String(body.hostNotes ?? '').trim().slice(0, 300);
    const recipients = sanitizeRecipients(body.recipients);

    if (!tournamentId || !tournamentTitle || !roomId || !roomPassword || !scheduledAt) {
      res.status(400).json({ error: 'Missing required tournament or room credential fields.' });
      return;
    }
    if (recipients.length === 0) {
      res.status(400).json({ error: 'At least one registered participant is required.' });
      return;
    }

    const matchStartMs = parseMatchDate(scheduledAt).getTime();
    if (Number.isNaN(matchStartMs)) {
      res.status(400).json({ error: 'Invalid match start date/time.' });
      return;
    }

    const sendAtMs = matchStartMs - TEN_MINUTES_MS;
    const nowMs = Date.now();

    // If we are already within 10 minutes of match start, dispatch immediately
    if (nowMs >= sendAtMs) {
      const summary = await executeRoomBroadcast({
        tournamentTitle,
        mapName,
        mode,
        scheduledAt,
        roomId,
        roomPassword,
        hostNotes,
        recipients,
      });

      const job: ScheduledRoomJob = {
        tournamentId,
        tournamentTitle,
        mapName,
        mode,
        scheduledAt,
        sendAtIso: new Date(sendAtMs).toISOString(),
        sendAtMs,
        roomId,
        roomPassword,
        hostNotes,
        recipients,
        status: summary.configured ? 'dispatched' : 'manual_due',
        dispatchedAt: new Date().toISOString(),
        sentCount: summary.sentCount,
        failedCount: summary.failedCount,
        createdByEmail: caller!.email,
      };
      scheduledJobs.set(tournamentId, job);

      res.json({
        immediate: true,
        job: {
          tournamentId: job.tournamentId,
          tournamentTitle: job.tournamentTitle,
          sendAtIso: job.sendAtIso,
          recipientCount: job.recipients.length,
          status: job.status,
          sentCount: job.sentCount,
          failedCount: job.failedCount,
        },
        ...summary,
      });
      return;
    }

    const job: ScheduledRoomJob = {
      tournamentId,
      tournamentTitle,
      mapName,
      mode,
      scheduledAt,
      sendAtIso: new Date(sendAtMs).toISOString(),
      sendAtMs,
      roomId,
      roomPassword,
      hostNotes,
      recipients,
      status: 'scheduled',
      sentCount: 0,
      failedCount: 0,
      createdByEmail: caller!.email,
    };
    scheduledJobs.set(tournamentId, job);

    res.json({
      immediate: false,
      configured: isWhatsAppCloudConfigured(),
      job: {
        tournamentId: job.tournamentId,
        tournamentTitle: job.tournamentTitle,
        sendAtIso: job.sendAtIso,
        recipientCount: job.recipients.length,
        status: job.status,
        sentCount: 0,
        failedCount: 0,
      },
    });
  });

  // Organizer-only: list scheduled 10-min pre-match WhatsApp jobs
  app.get('/api/whatsapp/scheduled-jobs', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!isOrganizerUser(caller)) {
      res.status(403).json({ error: 'Organizer authorization required.' });
      return;
    }

    const list = Array.from(scheduledJobs.values()).map((j) => ({
      tournamentId: j.tournamentId,
      tournamentTitle: j.tournamentTitle,
      scheduledAt: j.scheduledAt,
      sendAtIso: j.sendAtIso,
      recipientCount: j.recipients.length,
      status: j.status,
      dispatchedAt: j.dispatchedAt ?? null,
      sentCount: j.sentCount,
      failedCount: j.failedCount,
    }));

    res.json({ configured: isWhatsAppCloudConfigured(), jobs: list });
  });

  // Organizer-only: cancel a scheduled T-10m job
  app.delete('/api/whatsapp/scheduled-jobs/:tournamentId', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseIdToken(req);
    if (!isOrganizerUser(caller)) {
      res.status(403).json({ error: 'Organizer authorization required.' });
      return;
    }

    const tournamentId = String(req.params.tournamentId ?? '').trim();
    const removed = scheduledJobs.delete(tournamentId);
    res.json({ removed });
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(distDir)) {
      console.error(`Missing production build at ${distDir}. Run "npm run build" first.`);
    }
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Inferno Arena server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Inferno Arena server...`);
    clearInterval(schedulerInterval);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void startServer();
