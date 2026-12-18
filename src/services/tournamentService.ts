import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { type User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  type DeviceType,
  type GameVersion,
  type MapImageKey,
  type MapName,
  type MatchFormat,
  type MatchRoomCredentials,
  type MatchStatus,
  type PaymentMethod,
  type Perspective,
  type Registration,
  type RegistrationStatus,
  type RoomCredentials,
  type RosterEntry,
  type ServerRegion,
  type Teammate,
  type Tournament,
  type TournamentMatch,
  type TournamentMode,
  type TournamentStatus,
  type UserProfile,
  toLocalDateTimeInputValue,
  VALIDATION,
} from '../types';

export const BOOTSTRAP_ADMIN_EMAIL = 'ankitkumar048123@gmail.com';
export const ORGANIZER_AUTH_EMAIL = 'admin0018@infernoarena.app';

export const SAMPLE_TOURNAMENT_IDS = [
  'ff_bermuda_squad_s14',
  'ff_clash_squad_cup_08',
  'ff_purgatory_duo_blitz',
  'ff_open_solo_scrim',
] as const;

const SAMPLE_TOURNAMENT_ID_SET = new Set<string>(SAMPLE_TOURNAMENT_IDS);

export function isSampleTournamentId(id: string): boolean {
  return SAMPLE_TOURNAMENT_ID_SET.has(id);
}

export async function adminPurgeSampleTournaments(): Promise<number> {
  const batch = writeBatch(db);
  let foundCount = 0;

  for (const id of SAMPLE_TOURNAMENT_IDS) {
    try {
      const ref = doc(db, 'tournaments', id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        batch.delete(ref);
        foundCount += 1;
      }
    } catch {
      // Skip if unreadable
    }
  }

  if (foundCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'tournaments');
    }
  }

  return foundCount;
}

export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  const email = user.email?.toLowerCase();
  if (email === ORGANIZER_AUTH_EMAIL) return true;
  if (!user.emailVerified) return false;
  if (email === BOOTSTRAP_ADMIN_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeTournaments(
  onData: (tournaments: Tournament[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'tournaments';
  const q = query(
    collection(db, path),
    where('status', 'in', ['open', 'full', 'live', 'completed', 'cancelled']),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: Tournament[] = snap.docs
        .filter((d) => !isSampleTournamentId(d.id))
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Tournament, 'id'>),
        }));
      list.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function fetchTournamentRoster(tournamentId: string): Promise<RosterEntry[]> {
  const path = `tournaments/${tournamentId}/roster`;
  try {
    const q = query(
      collection(db, 'tournaments', tournamentId, 'roster'),
      where('tournamentId', '==', tournamentId),
      limit(100)
    );
    const snap = await getDocs(q);
    const entries: RosterEntry[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RosterEntry, 'id'>),
    }));
    entries.sort((a, b) => a.slotNumber - b.slotNumber);
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ChampionRecord {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  mode: TournamentMode;
  mapName: MapName;
  roundName: string;
  winnerName: string;
  scoreLabel: string;
  prizePool: number;
  scheduledAt: string;
  tournamentCompleted: boolean;
}

export async function fetchRecentChampions(
  tournaments: Tournament[]
): Promise<ChampionRecord[]> {
  if (tournaments.length === 0) return [];

  // Prioritize completed and live tournaments first, then newest scheduled
  const prioritized = [...tournaments]
    .sort((a, b) => {
      const rank = (s: TournamentStatus) =>
        s === 'completed' ? 0 : s === 'live' ? 1 : s === 'full' ? 2 : 3;
      return rank(a.status) - rank(b.status) || b.scheduledAt.localeCompare(a.scheduledAt);
    })
    .slice(0, 8);

  const results = await Promise.all(
    prioritized.map(async (t) => {
      try {
        const q = query(
          collection(db, 'tournaments', t.id, 'matches'),
          where('tournamentId', '==', t.id),
          limit(32)
        );
        const snap = await getDocs(q);
        const matches: TournamentMatch[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TournamentMatch, 'id'>),
        }));

        // Prefer Grand Final / highest round completed matches with a recorded winner
        const decided = matches
          .filter((m) => Boolean(m.winnerName?.trim()))
          .sort((a, b) => b.roundIndex - a.roundIndex || b.matchNumber - a.matchNumber);

        return decided.slice(0, 2).map((m): ChampionRecord => {
          const scoreLabel =
            m.format === 'bracket' && (m.teamAScore > 0 || m.teamBScore > 0)
              ? `${m.teamAScore}–${m.teamBScore}`
              : 'Booyah';
          return {
            id: `${t.id}_${m.id}`,
            tournamentId: t.id,
            tournamentTitle: t.title,
            mode: t.mode,
            mapName: m.mapName || t.mapName,
            roundName: m.roundName,
            winnerName: m.winnerName.trim(),
            scoreLabel,
            prizePool: t.prizePool,
            scheduledAt: m.scheduledAt || t.scheduledAt,
            tournamentCompleted: t.status === 'completed',
          };
        });
      } catch {
        return [] as ChampionRecord[];
      }
    })
  );

  return results.flat().slice(0, 6);
}

export function subscribeTournamentMatches(
  tournamentId: string,
  onData: (matches: TournamentMatch[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `tournaments/${tournamentId}/matches`;
  const q = query(
    collection(db, 'tournaments', tournamentId, 'matches'),
    where('tournamentId', '==', tournamentId),
    limit(64)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: TournamentMatch[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TournamentMatch, 'id'>),
      }));
      list.sort((a, b) => a.roundIndex - b.roundIndex || a.matchNumber - b.matchNumber);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function fetchMatchRoomCredentials(
  tournamentId: string,
  matchId: string
): Promise<MatchRoomCredentials | null> {
  const path = `tournaments/${tournamentId}/matchRooms/${matchId}`;
  try {
    const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'matchRooms', matchId));
    if (!snap.exists()) return null;
    return snap.data() as MatchRoomCredentials;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchRoomCredentials(tournamentId: string): Promise<RoomCredentials | null> {
  const path = `tournaments/${tournamentId}/roomCredentials/info`;
  try {
    const snap = await getDoc(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'info'));
    if (!snap.exists()) return null;
    return snap.data() as RoomCredentials;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMyRegistrations(
  userId: string,
  onData: (regs: Registration[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'registrations';
  const q = query(collection(db, path), where('userId', '==', userId), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list: Registration[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Registration, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  );
}

export async function fetchAllRegistrationsAdmin(): Promise<Registration[]> {
  const path = 'registrations';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Registration, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SubmitRegistrationInput {
  tournament: Tournament;
  userId: string;
  teamName: string;
  teamTag: string;
  squadSize: number;
  serverRegion: ServerRegion;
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
  agreedToRules: boolean;
}

export async function submitRegistration(input: SubmitRegistrationInput): Promise<Registration> {
  const { tournament, userId } = input;
  const regId = `${tournament.id}_${userId}`;
  const path = `registrations/${regId}`;

  const cleanTeamName = input.teamName.trim().slice(0, VALIDATION.TEAM_NAME_MAX);
  const cleanTeamTag = input.teamTag.trim().toUpperCase().slice(0, VALIDATION.TEAM_TAG_MAX);
  const cleanSquadSize = Math.max(1, Math.min(5, Math.round(input.squadSize)));
  const cleanCaptainName = input.captainName.trim().slice(0, VALIDATION.CAPTAIN_NAME_MAX);
  const cleanCaptainIgn = input.captainIgn.trim().slice(0, VALIDATION.IGN_MAX);
  const cleanCaptainUid = input.captainUid.trim();
  const cleanWhatsapp = input.whatsappNumber.trim().slice(0, 16);
  const cleanEmail = input.email.trim().slice(0, VALIDATION.EMAIL_MAX);
  const cleanGuild = input.guildName.trim().slice(0, VALIDATION.GUILD_MAX);
  const cleanTeammates: Teammate[] = input.teammates.slice(0, VALIDATION.MAX_TEAMMATES).map((tm) => ({
    ign: tm.ign.trim().slice(0, VALIDATION.IGN_MAX),
    uid: tm.uid.trim(),
    role: tm.role,
  }));

  const tournamentRef = doc(db, 'tournaments', tournament.id);
  const regRef = doc(db, 'registrations', regId);
  const rosterRef = doc(db, 'tournaments', tournament.id, 'roster', regId);

  // Check duplicate registration via user-scoped list query (never getDoc on a
  // non-existent registration doc, because Firestore's allow get rule reads existing().userId).
  try {
    const existingMine = await getDocs(
      query(collection(db, 'registrations'), where('userId', '==', userId), limit(50))
    );
    if (existingMine.docs.some((d) => d.id === regId)) {
      throw new Error('You have already registered for this tournament. Check My Entries.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already registered')) {
      throw error;
    }
    // Non-fatal pre-check error; server rules still enforce uniqueness atomically
  }

  try {
    return await runTransaction(db, async (tx) => {
      const tSnap = await tx.get(tournamentRef);

      if (!tSnap.exists()) {
        throw new Error('This tournament no longer exists.');
      }
      const latestTournament: Tournament = {
        id: tSnap.id,
        ...(tSnap.data() as Omit<Tournament, 'id'>),
      };

      if (latestTournament.status !== 'open') {
        throw new Error('Registration is closed or this tournament is full.');
      }
      if (latestTournament.registeredSlots >= latestTournament.maxSlots) {
        throw new Error('All slots for this tournament are filled.');
      }
      const closesAtMs = new Date(latestTournament.registrationClosesAt).getTime();
      if (!Number.isNaN(closesAtMs) && Date.now() > closesAtMs) {
        throw new Error('Registration deadline for this tournament has passed.');
      }

      const nextSlot = latestTournament.registeredSlots + 1;
      const nextTournamentStatus: TournamentStatus =
        nextSlot >= latestTournament.maxSlots ? 'full' : 'open';
      const initialRegStatus: RegistrationStatus =
        latestTournament.entryFee === 0 ? 'confirmed' : 'pending';
      const cleanPaymentRef =
        latestTournament.entryFee === 0
          ? 'FREE'
          : input.paymentRef.trim().slice(0, VALIDATION.PAYMENT_REF_MAX);
      const cleanPaymentMethod: PaymentMethod =
        latestTournament.entryFee === 0 ? 'Free' : input.paymentMethod;
      const cleanPaymentScreenshot =
        latestTournament.entryFee === 0
          ? ''
          : (input.paymentScreenshot ?? '').trim().slice(0, VALIDATION.PAYMENT_SCREENSHOT_MAX);
      const now = serverTimestamp();

      const regPayload = {
        tournamentId: latestTournament.id,
        tournamentTitle: latestTournament.title.slice(0, VALIDATION.TITLE_MAX),
        mode: latestTournament.mode,
        userId,
        teamName: cleanTeamName,
        teamTag: cleanTeamTag,
        squadSize: cleanSquadSize,
        serverRegion: input.serverRegion,
        captainName: cleanCaptainName,
        captainIgn: cleanCaptainIgn,
        captainUid: cleanCaptainUid,
        whatsappNumber: cleanWhatsapp,
        email: cleanEmail,
        guildName: cleanGuild,
        deviceType: input.deviceType,
        teammates: cleanTeammates,
        paymentMethod: cleanPaymentMethod,
        paymentRef: cleanPaymentRef,
        ...(cleanPaymentScreenshot ? { paymentScreenshot: cleanPaymentScreenshot } : {}),
        entryFeePaid: latestTournament.entryFee,
        agreedToRules: true,
        slotNumber: nextSlot,
        status: initialRegStatus,
        organizerNote: '',
        createdAt: now,
        updatedAt: now,
      };

      const rosterPayload = {
        tournamentId: latestTournament.id,
        userId,
        teamName: cleanTeamName,
        teamTag: cleanTeamTag,
        squadSize: cleanSquadSize,
        captainIgn: cleanCaptainIgn,
        guildName: cleanGuild,
        mode: latestTournament.mode,
        slotNumber: nextSlot,
        status: initialRegStatus,
        createdAt: now,
        updatedAt: now,
      };

      tx.set(regRef, regPayload);
      tx.set(rosterRef, rosterPayload);
      tx.update(tournamentRef, {
        registeredSlots: nextSlot,
        status: nextTournamentStatus,
        updatedAt: now,
      });

      return {
        id: regId,
        ...regPayload,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Registration is closed') ||
        error.message.includes('All slots') ||
        error.message.includes('deadline') ||
        error.message.includes('already registered'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface UpdatePendingRegistrationInput {
  registration: Registration;
  teamName: string;
  teamTag: string;
  squadSize: number;
  serverRegion: ServerRegion;
  captainName: string;
  captainIgn: string;
  captainUid: string;
  whatsappNumber: string;
  guildName: string;
  deviceType: DeviceType;
  teammates: Teammate[];
  paymentMethod: PaymentMethod;
  paymentRef: string;
  paymentScreenshot?: string;
}

export async function updatePendingRegistration(
  input: UpdatePendingRegistrationInput
): Promise<void> {
  const { registration } = input;
  const path = `registrations/${registration.id}`;
  const now = serverTimestamp();

  const cleanTeamName = input.teamName.trim().slice(0, VALIDATION.TEAM_NAME_MAX);
  const cleanTeamTag = input.teamTag.trim().toUpperCase().slice(0, VALIDATION.TEAM_TAG_MAX);
  const cleanSquadSize = Math.max(1, Math.min(5, Math.round(input.squadSize)));
  const cleanCaptainIgn = input.captainIgn.trim().slice(0, VALIDATION.IGN_MAX);
  const cleanGuild = input.guildName.trim().slice(0, VALIDATION.GUILD_MAX);

  const batch = writeBatch(db);
  batch.update(doc(db, 'registrations', registration.id), {
    teamName: cleanTeamName,
    teamTag: cleanTeamTag,
    squadSize: cleanSquadSize,
    serverRegion: input.serverRegion,
    captainName: input.captainName.trim().slice(0, VALIDATION.CAPTAIN_NAME_MAX),
    captainIgn: cleanCaptainIgn,
    captainUid: input.captainUid.trim(),
    whatsappNumber: input.whatsappNumber.trim().slice(0, 16),
    guildName: cleanGuild,
    deviceType: input.deviceType,
    teammates: input.teammates.slice(0, VALIDATION.MAX_TEAMMATES).map((tm) => ({
      ign: tm.ign.trim().slice(0, VALIDATION.IGN_MAX),
      uid: tm.uid.trim(),
      role: tm.role,
    })),
    paymentMethod: registration.entryFeePaid === 0 ? 'Free' : input.paymentMethod,
    paymentRef:
      registration.entryFeePaid === 0
        ? 'FREE'
        : input.paymentRef.trim().slice(0, VALIDATION.PAYMENT_REF_MAX),
    ...(input.paymentScreenshot !== undefined && registration.entryFeePaid > 0
      ? {
          paymentScreenshot: input.paymentScreenshot
            .trim()
            .slice(0, VALIDATION.PAYMENT_SCREENSHOT_MAX),
        }
      : {}),
    updatedAt: now,
  });

  batch.update(doc(db, 'tournaments', registration.tournamentId, 'roster', registration.id), {
    teamName: cleanTeamName,
    teamTag: cleanTeamTag,
    squadSize: cleanSquadSize,
    captainIgn: cleanCaptainIgn,
    guildName: cleanGuild,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelRegistration(registration: Registration): Promise<void> {
  const path = `registrations/${registration.id}`;
  const tournamentRef = doc(db, 'tournaments', registration.tournamentId);
  const regRef = doc(db, 'registrations', registration.id);
  const rosterRef = doc(db, 'tournaments', registration.tournamentId, 'roster', registration.id);

  try {
    await runTransaction(db, async (tx) => {
      const [tSnap, rSnap] = await Promise.all([tx.get(tournamentRef), tx.get(regRef)]);
      if (!tSnap.exists()) throw new Error('Tournament no longer exists.');
      if (!rSnap.exists()) throw new Error('Registration no longer exists.');

      const tData = tSnap.data() as Tournament;
      const rData = rSnap.data() as Registration;

      if (tData.status !== 'open' && tData.status !== 'full') {
        throw new Error('Cannot cancel after the match has started or completed.');
      }
      if (rData.status !== 'pending' && rData.status !== 'confirmed') {
        throw new Error('This registration is already cancelled or rejected.');
      }

      const now = serverTimestamp();
      tx.update(regRef, {
        status: 'cancelled',
        updatedAt: now,
      });
      tx.update(rosterRef, {
        status: 'cancelled',
        updatedAt: now,
      });
      tx.update(tournamentRef, {
        registeredSlots: Math.max(0, tData.registeredSlots - 1),
        status: 'open',
        updatedAt: now,
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer exists') ||
        error.message.includes('Cannot cancel') ||
        error.message.includes('already cancelled'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminVerifyRegistration(
  registration: Registration,
  nextStatus: 'confirmed' | 'rejected' | 'pending',
  organizerNote: string
): Promise<void> {
  const path = `registrations/${registration.id}`;
  const cleanNote = organizerNote.trim().slice(0, VALIDATION.NOTE_MAX);
  const now = serverTimestamp();

  const wasActiveSlot = registration.status === 'pending' || registration.status === 'confirmed';
  const willBeActiveSlot = nextStatus === 'pending' || nextStatus === 'confirmed';
  const slotDelta = (willBeActiveSlot ? 1 : 0) - (wasActiveSlot ? 1 : 0);

  const batch = writeBatch(db);
  batch.update(doc(db, 'registrations', registration.id), {
    status: nextStatus,
    organizerNote: cleanNote,
    updatedAt: now,
  });
  batch.update(doc(db, 'tournaments', registration.tournamentId, 'roster', registration.id), {
    status: nextStatus,
    updatedAt: now,
  });

  if (slotDelta !== 0) {
    try {
      const tSnap = await getDoc(doc(db, 'tournaments', registration.tournamentId));
      if (tSnap.exists()) {
        const tData = tSnap.data() as Tournament;
        const nextSlots = Math.min(tData.maxSlots, Math.max(0, tData.registeredSlots + slotDelta));
        let nextTStatus = tData.status;
        if (tData.status === 'open' && nextSlots >= tData.maxSlots) nextTStatus = 'full';
        if (tData.status === 'full' && nextSlots < tData.maxSlots) nextTStatus = 'open';
        batch.update(doc(db, 'tournaments', registration.tournamentId), {
          registeredSlots: nextSlots,
          status: nextTStatus,
          updatedAt: now,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `tournaments/${registration.tournamentId}`);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface CreateTournamentInput {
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
  scheduledAt: string;
  registrationClosesAt: string;
  mapImageKey: MapImageKey;
  rulesSummary: string;
  organizerName: string;
  createdBy: string;
}

export async function adminCreateTournament(input: CreateTournamentInput): Promise<string> {
  const slug = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `tournaments/${slug}`;
  const now = serverTimestamp();

  const payload = {
    title: input.title.trim().slice(0, VALIDATION.TITLE_MAX),
    gameVersion: input.gameVersion,
    mode: input.mode,
    mapName: input.mapName,
    perspective: input.perspective,
    entryFee: Math.max(0, Math.min(50000, Math.round(input.entryFee))),
    prizePool: Math.max(0, Math.min(1000000, Math.round(input.prizePool))),
    perKillReward: Math.max(0, Math.min(10000, Math.round(input.perKillReward))),
    upiId: input.upiId.trim().slice(0, VALIDATION.UPI_MAX),
    ...(input.paymentQrImage?.trim()
      ? { paymentQrImage: input.paymentQrImage.trim().slice(0, VALIDATION.PAYMENT_SCREENSHOT_MAX) }
      : {}),
    maxSlots: Math.max(2, Math.min(100, Math.round(input.maxSlots))),
    registeredSlots: 0,
    scheduledAt: input.scheduledAt,
    registrationClosesAt: input.registrationClosesAt,
    status: 'open' as TournamentStatus,
    mapImageKey: input.mapImageKey,
    rulesSummary: input.rulesSummary.trim().slice(0, VALIDATION.RULES_MAX),
    organizerName: input.organizerName.trim().slice(0, VALIDATION.ORGANIZER_NAME_MAX),
    createdBy: input.createdBy,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'tournaments', slug), payload);
    return slug;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateTournamentStatus(
  tournamentId: string,
  status: TournamentStatus
): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface UpdateTournamentInput {
  title: string;
  entryFee: number;
  prizePool: number;
  perKillReward: number;
  upiId: string;
  paymentQrImage?: string;
  maxSlots: number;
  scheduledAt: string;
  registrationClosesAt: string;
  rulesSummary: string;
  organizerName: string;
  status: TournamentStatus;
  registeredSlots: number;
}

export async function adminUpdateTournament(
  tournamentId: string,
  input: UpdateTournamentInput
): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  const cleanEntryFee = Math.max(0, Math.min(50000, Math.round(input.entryFee)));
  const cleanMaxSlots = Math.max(
    Math.max(2, input.registeredSlots),
    Math.min(100, Math.round(input.maxSlots))
  );
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      title: input.title.trim().slice(0, VALIDATION.TITLE_MAX),
      entryFee: cleanEntryFee,
      prizePool: Math.max(0, Math.min(1000000, Math.round(input.prizePool))),
      perKillReward: Math.max(0, Math.min(10000, Math.round(input.perKillReward))),
      upiId: cleanEntryFee === 0 ? '' : input.upiId.trim().slice(0, VALIDATION.UPI_MAX),
      ...(input.paymentQrImage !== undefined
        ? {
            paymentQrImage:
              cleanEntryFee === 0
                ? ''
                : input.paymentQrImage.trim().slice(0, VALIDATION.PAYMENT_SCREENSHOT_MAX),
          }
        : {}),
      maxSlots: cleanMaxSlots,
      scheduledAt: input.scheduledAt,
      registrationClosesAt: input.registrationClosesAt,
      rulesSummary: input.rulesSummary.trim().slice(0, VALIDATION.RULES_MAX),
      organizerName: input.organizerName.trim().slice(0, VALIDATION.ORGANIZER_NAME_MAX),
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminRefreshExpiredTournaments(
  tournaments: Tournament[]
): Promise<number> {
  const nowMs = Date.now();
  const expired = tournaments.filter((t) => {
    if (t.status !== 'open') return false;
    const closeMs = new Date(t.registrationClosesAt).getTime();
    const startMs = new Date(t.scheduledAt).getTime();
    return (!Number.isNaN(closeMs) && closeMs <= nowMs) || (!Number.isNaN(startMs) && startMs <= nowMs);
  });

  if (expired.length === 0) return 0;

  const offsetsHours = [6, 18, 28, 42, 54, 66];
  const batch = writeBatch(db);
  const now = serverTimestamp();

  expired.forEach((t, idx) => {
    const startHours = offsetsHours[idx % offsetsHours.length];
    const closeHours = Math.max(2, startHours - 1);
    batch.update(doc(db, 'tournaments', t.id), {
      scheduledAt: toLocalDateTimeInputValue(new Date(nowMs + startHours * 3600 * 1000)),
      registrationClosesAt: toLocalDateTimeInputValue(new Date(nowMs + closeHours * 3600 * 1000)),
      updatedAt: now,
    });
  });

  try {
    await batch.commit();
    return expired.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'tournaments');
  }
}

export async function adminDeleteTournament(tournamentId: string): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminPublishRoomCredentials(
  tournamentId: string,
  roomId: string,
  roomPassword: string,
  hostNotes: string,
  publishedBy: string
): Promise<void> {
  const path = `tournaments/${tournamentId}/roomCredentials/info`;
  const payload = {
    tournamentId,
    roomId: roomId.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
    roomPassword: roomPassword.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
    hostNotes: hostNotes.trim().slice(0, VALIDATION.HOST_NOTES_MAX),
    publishedBy,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'tournaments', tournamentId, 'roomCredentials', 'info'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Bracket & Match Schedule Management
// ---------------------------------------------------------------------------
export interface CreateMatchInput {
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
  createdBy: string;
}

export async function adminCreateMatch(input: CreateMatchInput): Promise<string> {
  const matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `tournaments/${input.tournamentId}/matches/${matchId}`;
  const now = serverTimestamp();

  const payload = {
    tournamentId: input.tournamentId,
    format: input.format,
    roundIndex: Math.max(1, Math.min(10, Math.round(input.roundIndex))),
    roundName: input.roundName.trim().slice(0, VALIDATION.ROUND_NAME_MAX),
    matchNumber: Math.max(1, Math.min(64, Math.round(input.matchNumber))),
    mapName: input.mapName,
    scheduledAt: input.scheduledAt,
    lobbyGroup: input.lobbyGroup.trim().slice(0, VALIDATION.LOBBY_GROUP_MAX),
    teamAName: input.teamAName.trim().slice(0, VALIDATION.TEAM_NAME_MAX),
    teamATag: input.teamATag.trim().toUpperCase().slice(0, VALIDATION.TEAM_TAG_MAX),
    teamAScore: Math.max(0, Math.min(999, Math.round(input.teamAScore))),
    teamBName: input.teamBName.trim().slice(0, VALIDATION.TEAM_NAME_MAX),
    teamBTag: input.teamBTag.trim().toUpperCase().slice(0, VALIDATION.TEAM_TAG_MAX),
    teamBScore: Math.max(0, Math.min(999, Math.round(input.teamBScore))),
    winnerName: input.winnerName.trim().slice(0, VALIDATION.TEAM_NAME_MAX),
    participantTeams: input.participantTeams
      .map((s) => s.trim().slice(0, VALIDATION.TEAM_NAME_MAX))
      .filter(Boolean)
      .slice(0, 24),
    status: input.status,
    roomPublished: false,
    createdBy: input.createdBy,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'tournaments', input.tournamentId, 'matches', matchId), payload);
    return matchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateMatch(
  tournamentId: string,
  matchId: string,
  updates: Partial<
    Pick<
      TournamentMatch,
      | 'roundName'
      | 'mapName'
      | 'scheduledAt'
      | 'lobbyGroup'
      | 'teamAName'
      | 'teamATag'
      | 'teamAScore'
      | 'teamBName'
      | 'teamBTag'
      | 'teamBScore'
      | 'winnerName'
      | 'participantTeams'
      | 'status'
    >
  >
): Promise<void> {
  const path = `tournaments/${tournamentId}/matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId, 'matches', matchId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteMatch(tournamentId: string, matchId: string): Promise<void> {
  const path = `tournaments/${tournamentId}/matches/${matchId}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'matches', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminPublishMatchRoomCredentials(
  tournamentId: string,
  matchId: string,
  roomId: string,
  roomPassword: string,
  hostNotes: string,
  publishedBy: string
): Promise<void> {
  const path = `tournaments/${tournamentId}/matchRooms/${matchId}`;
  const now = serverTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'tournaments', tournamentId, 'matchRooms', matchId), {
    tournamentId,
    matchId,
    roomId: roomId.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
    roomPassword: roomPassword.trim().slice(0, VALIDATION.ROOM_CRED_MAX),
    hostNotes: hostNotes.trim().slice(0, VALIDATION.HOST_NOTES_MAX),
    publishedBy,
    updatedAt: now,
  });
  batch.update(doc(db, 'tournaments', tournamentId, 'matches', matchId), {
    roomPublished: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminGenerateBracketOrSchedule(
  tournament: Tournament,
  roster: RosterEntry[],
  adminUid: string
): Promise<number> {
  const activeRoster = roster.filter(
    (r) => r.status === 'confirmed' || r.status === 'pending'
  );
  const baseMs = new Date(tournament.scheduledAt).getTime() || Date.now() + 2 * 3600 * 1000;
  const plusMins = (mins: number) =>
    toLocalDateTimeInputValue(new Date(baseMs + mins * 60 * 1000));

  const batch = writeBatch(db);
  const now = serverTimestamp();
  let created = 0;

  if (tournament.mode === 'Clash Squad 4v4') {
    // Generate 8-team knockout bracket (4 Quarterfinals -> 2 Semifinals -> 1 Grand Final)
    const teamSlots: Array<{ name: string; tag: string }> = Array.from({ length: 8 }, (_, i) => {
      const entry = activeRoster[i];
      if (entry) {
        return {
          name: entry.teamName,
          tag: entry.teamTag || entry.teamName.slice(0, 3).toUpperCase(),
        };
      }
      return { name: `Open Seed #${i + 1}`, tag: `S${i + 1}` };
    });

    for (let m = 0; m < 4; m += 1) {
      const a = teamSlots[m * 2];
      const b = teamSlots[m * 2 + 1];
      const id = `qf_${m + 1}`;
      batch.set(doc(db, 'tournaments', tournament.id, 'matches', id), {
        tournamentId: tournament.id,
        format: 'bracket',
        roundIndex: 1,
        roundName: 'Quarterfinals',
        matchNumber: m + 1,
        mapName: tournament.mapName,
        scheduledAt: plusMins(m * 20),
        lobbyGroup: 'Upper Bracket',
        teamAName: a.name,
        teamATag: a.tag,
        teamAScore: 0,
        teamBName: b.name,
        teamBTag: b.tag,
        teamBScore: 0,
        winnerName: '',
        participantTeams: [a.name, b.name],
        status: 'scheduled',
        roomPublished: false,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      });
      created += 1;
    }

    for (let s = 0; s < 2; s += 1) {
      const id = `sf_${s + 1}`;
      batch.set(doc(db, 'tournaments', tournament.id, 'matches', id), {
        tournamentId: tournament.id,
        format: 'bracket',
        roundIndex: 2,
        roundName: 'Semifinals',
        matchNumber: s + 1,
        mapName: tournament.mapName,
        scheduledAt: plusMins(90 + s * 25),
        lobbyGroup: 'Semifinals',
        teamAName: `Winner QF${s * 2 + 1}`,
        teamATag: 'TBD',
        teamAScore: 0,
        teamBName: `Winner QF${s * 2 + 2}`,
        teamBTag: 'TBD',
        teamBScore: 0,
        winnerName: '',
        participantTeams: [],
        status: 'scheduled',
        roomPublished: false,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      });
      created += 1;
    }

    batch.set(doc(db, 'tournaments', tournament.id, 'matches', 'gf_1'), {
      tournamentId: tournament.id,
      format: 'bracket',
      roundIndex: 3,
      roundName: 'Grand Final',
      matchNumber: 1,
      mapName: tournament.mapName,
      scheduledAt: plusMins(150),
      lobbyGroup: 'Championship',
      teamAName: 'Winner SF1',
      teamATag: 'TBD',
      teamAScore: 0,
      teamBName: 'Winner SF2',
      teamBTag: 'TBD',
      teamBScore: 0,
      winnerName: '',
      participantTeams: [],
      status: 'scheduled',
      roomPublished: false,
      createdBy: adminUid,
      createdAt: now,
      updatedAt: now,
    });
    created += 1;
  } else {
    // Generate 3-map Battle Royale series schedule
    const maps: MapName[] = ['Bermuda', 'Purgatory', 'Kalahari'];
    const teamsList = activeRoster.map((r) => r.teamName).slice(0, 24);
    maps.forEach((mName, idx) => {
      const id = `br_match_${idx + 1}`;
      batch.set(doc(db, 'tournaments', tournament.id, 'matches', id), {
        tournamentId: tournament.id,
        format: 'battle_royale',
        roundIndex: idx + 1,
        roundName: `Match ${idx + 1} — ${mName}`,
        matchNumber: idx + 1,
        mapName: mName,
        scheduledAt: plusMins(idx * 35),
        lobbyGroup: 'Main Lobby A',
        teamAName: '',
        teamATag: '',
        teamAScore: 0,
        teamBName: '',
        teamBTag: '',
        teamBScore: 0,
        winnerName: '',
        participantTeams: teamsList,
        status: 'scheduled',
        roomPublished: false,
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      });
      created += 1;
    });
  }

  try {
    await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/matches`);
  }
}

export async function adminSeedSampleTournaments(adminUid: string): Promise<number> {
  const nowDate = Date.now();
  const hoursFromNow = (h: number) =>
    toLocalDateTimeInputValue(new Date(nowDate + h * 3600 * 1000));

  const samples: Array<{ id: string; data: Omit<CreateTournamentInput, 'createdBy'> }> = [
    {
      id: 'ff_bermuda_squad_s14',
      data: {
        title: 'Bermuda Squad Showdown S14',
        gameVersion: 'Free Fire MAX',
        mode: 'Squad',
        mapName: 'Bermuda',
        perspective: 'TPP',
        entryFee: 100,
        prizePool: 2500,
        perKillReward: 20,
        upiId: 'infernoarena@okaxis',
        maxSlots: 12,
        scheduledAt: hoursFromNow(18),
        registrationClosesAt: hoursFromNow(16),
        mapImageKey: 'bermuda',
        rulesSummary:
          'Mobile & Tablet devices only (strictly no emulators). All 4 squad members must join the custom room 10 minutes before launch. Character skills ON, Gun Attributes OFF. Teaming or third-party scripts result in permanent disqualification without refund.',
        organizerName: 'Inferno Arena Esports',
      },
    },
    {
      id: 'ff_clash_squad_cup_08',
      data: {
        title: 'Clash Squad 4v4 Knockout Cup',
        gameVersion: 'Free Fire MAX',
        mode: 'Clash Squad 4v4',
        mapName: 'Bermuda Remastered',
        perspective: 'TPP',
        entryFee: 160,
        prizePool: 3200,
        perKillReward: 0,
        upiId: 'infernoarena@okaxis',
        maxSlots: 16,
        scheduledAt: hoursFromNow(28),
        registrationClosesAt: hoursFromNow(26),
        mapImageKey: 'clash_squad',
        rulesSummary:
          'Single-elimination 4v4 Clash Squad bracket (13 rounds, 1500 default coins, limited ammo OFF, grenade throwables disabled). Rooftop climbing and Double Vector are prohibited. Winner takes ₹2,200, Runner-up takes ₹1,000.',
        organizerName: 'Inferno Arena Esports',
      },
    },
    {
      id: 'ff_purgatory_duo_blitz',
      data: {
        title: 'Purgatory Duo Kill-Race',
        gameVersion: 'Free Fire MAX',
        mode: 'Duo',
        mapName: 'Purgatory',
        perspective: 'TPP',
        entryFee: 60,
        prizePool: 1400,
        perKillReward: 15,
        upiId: 'infernoarena@okaxis',
        maxSlots: 24,
        scheduledAt: hoursFromNow(42),
        registrationClosesAt: hoursFromNow(40),
        mapImageKey: 'purgatory',
        rulesSummary:
          'Standard Battle Royale Duo scoring: Booyah +₹500, 2nd Place +₹250, plus ₹15 per verified elimination. Minimum Level 35 account required. Match screenshot must be preserved in case of score dispute.',
        organizerName: 'Inferno Arena Esports',
      },
    },
    {
      id: 'ff_open_solo_scrim',
      data: {
        title: 'Community Solo Free-Entry Scrim',
        gameVersion: 'Free Fire',
        mode: 'Solo',
        mapName: 'Bermuda',
        perspective: 'TPP',
        entryFee: 0,
        prizePool: 500,
        perKillReward: 10,
        upiId: '',
        maxSlots: 48,
        scheduledAt: hoursFromNow(10),
        registrationClosesAt: hoursFromNow(9),
        mapImageKey: 'arena',
        rulesSummary:
          'Free community scrimmage with instant slot confirmation. Solo survival format across Bermuda. Room ID and password unlock inside My Entries 10 minutes before match start.',
        organizerName: 'Inferno Arena Community',
      },
    },
  ];

  const batch = writeBatch(db);
  const now = serverTimestamp();
  let createdCount = 0;

  for (const item of samples) {
    const ref = doc(db, 'tournaments', item.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      batch.set(ref, {
        ...item.data,
        registeredSlots: 0,
        status: 'open',
        createdBy: adminUid,
        createdAt: now,
        updatedAt: now,
      });
      createdCount += 1;
    }
  }

  if (createdCount > 0) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'tournaments');
    }
  }

  // Also seed initial sample schedule & bracket for Clash Squad and Bermuda Squad if empty
  const csMatchesSnap = await getDocs(
    query(
      collection(db, 'tournaments', 'ff_clash_squad_cup_08', 'matches'),
      where('tournamentId', '==', 'ff_clash_squad_cup_08'),
      limit(1)
    )
  );
  if (csMatchesSnap.empty) {
    const csDoc = await getDoc(doc(db, 'tournaments', 'ff_clash_squad_cup_08'));
    if (csDoc.exists()) {
      await adminGenerateBracketOrSchedule(
        { id: csDoc.id, ...(csDoc.data() as Omit<Tournament, 'id'>) },
        [],
        adminUid
      );
    }
  }

  const brMatchesSnap = await getDocs(
    query(
      collection(db, 'tournaments', 'ff_bermuda_squad_s14', 'matches'),
      where('tournamentId', '==', 'ff_bermuda_squad_s14'),
      limit(1)
    )
  );
  if (brMatchesSnap.empty) {
    const brDoc = await getDoc(doc(db, 'tournaments', 'ff_bermuda_squad_s14'));
    if (brDoc.exists()) {
      await adminGenerateBracketOrSchedule(
        { id: brDoc.id, ...(brDoc.data() as Omit<Tournament, 'id'>) },
        [],
        adminUid
      );
    }
  }

  return createdCount;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(profile: Omit<UserProfile, 'updatedAt'>): Promise<void> {
  const path = `users/${profile.uid}`;
  const payload = {
    uid: profile.uid,
    displayName: profile.displayName.trim().slice(0, 80) || 'Player',
    defaultIgn: profile.defaultIgn.trim().slice(0, VALIDATION.IGN_MAX),
    defaultFfUid: profile.defaultFfUid.trim(),
    defaultGuild: profile.defaultGuild.trim().slice(0, VALIDATION.GUILD_MAX),
    defaultWhatsapp: profile.defaultWhatsapp.trim().slice(0, 16),
    defaultDevice: profile.defaultDevice,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', profile.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function exportRegistrationsToCsv(registrations: Registration[], filename: string): void {
  const headers = [
    'Slot',
    'Tournament',
    'Mode',
    'Status',
    'Team Name',
    'Team Tag',
    'Squad Size',
    'Region',
    'Guild',
    'Captain Name',
    'Captain IGN',
    'Captain FF UID',
    'WhatsApp',
    'Email',
    'Device',
    'Teammates (Role: IGN [UID])',
    'Entry Fee (INR)',
    'Payment Method',
    'UTR / Ref',
    'Organizer Note',
  ];

  const escapeCsv = (value: string | number) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = registrations.map((r) => [
    r.slotNumber,
    r.tournamentTitle,
    r.mode,
    r.status,
    r.teamName,
    r.teamTag ?? '',
    r.squadSize ?? r.teammates.length + 1,
    r.serverRegion ?? 'India',
    r.guildName,
    r.captainName,
    r.captainIgn,
    r.captainUid,
    r.whatsappNumber,
    r.email,
    r.deviceType,
    r.teammates.map((t) => `${t.role}: ${t.ign} (${t.uid})`).join(' | '),
    r.entryFeePaid,
    r.paymentMethod,
    r.paymentRef,
    r.organizerNote,
  ]);

  const csvContent = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
