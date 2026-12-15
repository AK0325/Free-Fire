/**
 * Phase 0 Security Rules Verification Spec — Dirty Dozen Payloads
 * Documents expected PERMISSION_DENIED outcomes for adversarial operations against firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string;
    email: string;
    emailVerified: boolean;
    isAdmin?: boolean;
  };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Registration Create',
    operation: 'create',
    path: 'registrations/ff_bermuda_s14_userB',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { tournamentId: 'ff_bermuda_s14', userId: 'userB' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().userId == request.auth.uid && registrationId == incoming().tournamentId + "_" + request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Confirmed Paid Tournament Entry',
    operation: 'create',
    path: 'registrations/ff_bermuda_s14_userA',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { tournamentId: 'ff_bermuda_s14', userId: 'userA', entryFeePaid: 100, status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'entryFee == 0 ? incoming().status == "confirmed" : incoming().status == "pending"',
  },
  {
    id: 3,
    name: 'Shadow Field Injection',
    operation: 'create',
    path: 'users/userA',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { uid: 'userA', displayName: 'A', isAdmin: true, isVip: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserProfile -> data.keys().hasOnly([...])',
  },
  {
    id: 4,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: 'registrations/ff_bermuda_s14_userA',
    actor: { uid: 'userB', email: 'b@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin() || existing().userId == request.auth.uid',
  },
  {
    id: 5,
    name: 'Unscoped Registration Collection List',
    operation: 'list',
    path: 'registrations',
    actor: { uid: 'userB', email: 'b@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list: if isSignedIn() && (isAdmin() || resource.data.userId == request.auth.uid)',
  },
  {
    id: 6,
    name: 'Custom Room Credential Sniping (Pending Entrant)',
    operation: 'get',
    path: 'tournaments/ff_bermuda_s14/roomCredentials/info',
    actor: { uid: 'pendingUser', email: 'p@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'get(...registrations/$(tournamentId + "_" + request.auth.uid)).data.status == "confirmed"',
  },
  {
    id: 7,
    name: 'Orphaned Registration Without Atomic Roster & Slot Increment',
    operation: 'create',
    path: 'registrations/ff_bermuda_s14_userA',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { tournamentId: 'ff_bermuda_s14', userId: 'userA', status: 'pending' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existsAfter(.../roster/$(registrationId)) && getAfter(.../tournaments/...).data.registeredSlots == prev + 1',
  },
  {
    id: 8,
    name: 'Slot Overflow or Prize Pool Tampering on Tournament Update',
    operation: 'update',
    path: 'tournaments/ff_bermuda_s14',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { registeredSlots: 101, prizePool: 999999 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'affectedKeys().hasOnly(["registeredSlots", "status", "updatedAt"]) && incoming().registeredSlots <= existing().maxSlots',
  },
  {
    id: 9,
    name: 'ID Poisoning With Invalid Characters',
    operation: 'create',
    path: 'users/bad$id..injection',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(userId) -> ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 10,
    name: 'Array & UID Value Poisoning',
    operation: 'create',
    path: 'registrations/ff_bermuda_s14_userA',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { captainUid: 'NOT_A_UID', teammates: Array(10).fill({ ign: 'x', uid: '12345678', role: 'Player 2' }) },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'captainUid.matches("^[0-9]{7,13}$") && isValidTeammatesList (size <= 4)',
  },
  {
    id: 11,
    name: 'Terminal State Tampering on Cancelled Registration',
    operation: 'update',
    path: 'registrations/ff_bermuda_s14_userA',
    actor: { uid: 'userA', email: 'a@example.com', emailVerified: true },
    payload: { status: 'confirmed' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'existing().status == "pending" for edits; terminal states locked to admins',
  },
  {
    id: 12,
    name: 'Unverified Admin Email Spoof & Admin Table Write',
    operation: 'create',
    path: 'admins/attackerUid',
    actor: { uid: 'attackerUid', email: 'ankitkumar048123@gmail.com', emailVerified: false },
    payload: { email: 'ankitkumar048123@gmail.com', addedBy: 'attackerUid' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin() requires request.auth.token.email_verified == true',
  },
];
