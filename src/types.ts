export type GameVersion = 'Free Fire MAX' | 'Free Fire';
export type TournamentMode = 'Squad' | 'Duo' | 'Solo' | 'Clash Squad 4v4';
export type MapName =
  | 'Bermuda'
  | 'Purgatory'
  | 'Kalahari'
  | 'Alpine'
  | 'Nexterra'
  | 'Bermuda Remastered';
export type Perspective = 'TPP' | 'FPP';
export type TournamentStatus = 'open' | 'full' | 'live' | 'completed' | 'cancelled';
export type MapImageKey = 'bermuda' | 'clash_squad' | 'purgatory' | 'arena';
export type DeviceType = 'Mobile' | 'Tablet';
export type PaymentMethod = 'Free' | 'UPI' | 'GPay' | 'PhonePe' | 'Paytm';
export type RegistrationStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';
export type ServerRegion = 'India' | 'Bangladesh' | 'Nepal' | 'Singapore' | 'MENA' | 'Global';
export type TeammateRole =
  | 'Player 2'
  | 'Player 3'
  | 'Player 4'
  | 'Substitute'
  | 'IGL'
  | 'Rusher'
  | 'Sniper'
  | 'Support'
  | 'Fragger';

export type MatchFormat = 'bracket' | 'battle_royale';
export type MatchStatus = 'scheduled' | 'check_in' | 'live' | 'completed';

export interface Teammate {
  ign: string;
  uid: string;
  role: TeammateRole;
}

export interface Tournament {
  id: string;
  title: string;
  gameVersion: GameVersion;
  mode: TournamentMode;
  mapName: MapName;
  perspective: Perspective;
  entryFee: number;
  prizePool: number;
  perKillReward: number;
  upiId: string;
  paymentQrImage?: string;
  maxSlots: number;
  registeredSlots: number;
  scheduledAt: string;
  registrationClosesAt: string;
  status: TournamentStatus;
  mapImageKey: MapImageKey;
  rulesSummary: string;
  organizerName: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TournamentMatch {
  id: string;
  tournamentId: string;
  format: MatchFormat;
  roundIndex: number;
  roundName: string;
  matchNumber: number;
  mapName: MapName;
  scheduledAt: string;
  lobbyGroup: string;
  teamAName: string;
  teamATag: string;
  teamAScore: number;
  teamBName: string;
  teamBTag: string;
  teamBScore: number;
  winnerName: string;
  participantTeams: string[];
  status: MatchStatus;
  roomPublished: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchRoomCredentials {
  tournamentId: string;
  matchId: string;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  publishedBy: string;
  updatedAt?: unknown;
}

export interface RoomCredentials {
  tournamentId: string;
  roomId: string;
  roomPassword: string;
  hostNotes: string;
  publishedBy: string;
  updatedAt?: unknown;
}

export interface RosterEntry {
  id: string;
  tournamentId: string;
  userId: string;
  teamName: string;
  teamTag?: string;
  squadSize?: number;
  captainIgn: string;
  guildName: string;
  mode: TournamentMode;
  slotNumber: number;
  status: RegistrationStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Registration {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  mode: TournamentMode;
  userId: string;
  teamName: string;
  teamTag?: string;
  squadSize?: number;
  serverRegion?: ServerRegion;
  captainName: string;
  captainIgn: string;
  captainUid: string;
  whatsappNumber: string;
  email: string;
  guildName: string;
  deviceType: DeviceType;
  teammates: Teammate[];
  paymentMethod: PaymentMethod;
  paymentRef: string;
  paymentScreenshot?: string;
  entryFeePaid: number;
  agreedToRules: boolean;
  slotNumber: number;
  status: RegistrationStatus;
  organizerNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  defaultIgn: string;
  defaultFfUid: string;
  defaultGuild: string;
  defaultWhatsapp: string;
  defaultDevice: DeviceType;
  updatedAt?: unknown;
}

/**
 * Validation constants synced verbatim with firebase-blueprint.json & firestore.rules
 */
export const VALIDATION = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  FF_UID_PATTERN: /^[0-9]{7,13}$/,
  OPTIONAL_FF_UID_PATTERN: /^(|[0-9]{7,13})$/,
  WHATSAPP_PATTERN: /^\+?[0-9\s-]{8,16}$/,
  OPTIONAL_WHATSAPP_PATTERN: /^(|\+?[0-9\s-]{8,16})$/,
  EMAIL_PATTERN: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
  TITLE_MIN: 3,
  TITLE_MAX: 100,
  TEAM_NAME_MIN: 2,
  TEAM_NAME_MAX: 60,
  TEAM_TAG_MAX: 8,
  CAPTAIN_NAME_MIN: 2,
  CAPTAIN_NAME_MAX: 80,
  IGN_MIN: 2,
  IGN_MAX: 40,
  GUILD_MAX: 60,
  EMAIL_MAX: 120,
  PAYMENT_REF_MIN: 2,
  PAYMENT_REF_MAX: 60,
  PAYMENT_SCREENSHOT_MAX: 360000,
  UPI_MAX: 100,
  RULES_MAX: 1200,
  ORGANIZER_NAME_MIN: 2,
  ORGANIZER_NAME_MAX: 80,
  NOTE_MAX: 200,
  HOST_NOTES_MAX: 300,
  ROOM_CRED_MAX: 40,
  MAX_TEAMMATES: 4,
  ROUND_NAME_MIN: 2,
  ROUND_NAME_MAX: 50,
  LOBBY_GROUP_MAX: 40,
} as const;

export const TEAMMATE_ROLES: TeammateRole[] = [
  'Rusher',
  'Sniper',
  'Support',
  'Fragger',
  'IGL',
  'Substitute',
];

export const SERVER_REGIONS: ServerRegion[] = [
  'India',
  'Bangladesh',
  'Nepal',
  'Singapore',
  'MENA',
  'Global',
];

export const MAP_IMAGES: Record<MapImageKey, string> = {
  bermuda: '/src/assets/images/map_bermuda_drop_1797329789975.jpg',
  clash_squad: '/src/assets/images/map_clash_squad_1797329793128.jpg',
  purgatory: '/src/assets/images/map_purgatory_ridge_1797329791091.jpg',
  arena: '/src/assets/images/hero_freefire_arena_1797329791058.jpg',
};

export const OFFICIAL_BANNER = '/src/assets/images/inferno_arena_official_banner.jpg';

export const HERO_IMAGE = '/src/assets/images/banner_ff_characters_1797331654346.jpg';

export const SHOWCASE_BANNERS = {
  officialBanner: '/src/assets/images/inferno_arena_official_banner.jpg',
  arenaStage: '/src/assets/images/hero_freefire_arena_1797329791058.jpg',
  squadHero: '/src/assets/images/banner_ff_characters_1797331654346.jpg',
  gunsArsenal: '/src/assets/images/banner_ff_guns_arsenal_1797331655422.jpg',
  charRusher: '/src/assets/images/card_char_rusher_1797331656513.jpg',
  charSniper: '/src/assets/images/card_char_sniper_1797331656806.jpg',
  charIgl: '/src/assets/images/card_char_igl_captain.jpg',
  charSupport: '/src/assets/images/card_char_support.jpg',
} as const;

export const COMMUNITY_CONTACT = {
  whatsappGroupUrl: 'https://chat.whatsapp.com/Jypxg2S8fWx1Zs0f8wKwXV?mode=gi_t',
  supportContacts: [
    {
      display: '+91 99255 48062',
      waUrl: 'https://wa.me/919925548062',
      telUrl: 'tel:+919925548062',
    },
    {
      display: '+91 84889 95518',
      waUrl: 'https://wa.me/918488995518',
      telUrl: 'tel:+918488995518',
    },
  ],
} as const;

export function getAllowedSquadSizes(mode: TournamentMode): number[] {
  switch (mode) {
    case 'Solo':
      return [1];
    case 'Duo':
      return [2];
    case 'Squad':
    case 'Clash Squad 4v4':
      return [4, 5];
  }
}

export function getDefaultSquadSize(mode: TournamentMode): number {
  switch (mode) {
    case 'Solo':
      return 1;
    case 'Duo':
      return 2;
    case 'Squad':
    case 'Clash Squad 4v4':
      return 4;
  }
}

export function getRequiredTeammateCount(mode: TournamentMode): number {
  return Math.max(0, getDefaultSquadSize(mode) - 1);
}

export function formatInr(amount: number): string {
  if (amount === 0) return 'Free';
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function toLocalDateTimeInputValue(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function isRegistrationDeadlinePassed(
  registrationClosesAt: string,
  nowMs: number = Date.now()
): boolean {
  const closeMs = new Date(registrationClosesAt).getTime();
  if (Number.isNaN(closeMs)) return false;
  return nowMs > closeMs;
}

export function isTournamentRegistrationOpen(
  tournament: Pick<Tournament, 'status' | 'registeredSlots' | 'maxSlots' | 'registrationClosesAt'>,
  nowMs: number = Date.now()
): boolean {
  if (tournament.status !== 'open') return false;
  if (tournament.registeredSlots >= tournament.maxSlots) return false;
  if (isRegistrationDeadlinePassed(tournament.registrationClosesAt, nowMs)) return false;
  return true;
}

export function formatTimeRemainingShort(iso: string, nowMs: number = Date.now()): string | null {
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diff = targetMs - nowMs;
  if (diff <= 0) return null;
  const totalMins = Math.floor(diff / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function formatLiveCountdown(iso: string, nowMs: number = Date.now()): string | null {
  const targetMs = new Date(iso).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diff = targetMs - nowMs;
  if (diff <= 0) return null;
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(mins)}m`;
  return `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

export function formatScheduleDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatMatchTimeOnly(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
