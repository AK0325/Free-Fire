# Security Specification — Booyah Circuit (Free Fire Tournament Registration)

## 1. Data Invariants

1. **Public Catalog vs. Private PII Isolation**: `tournaments/{tournamentId}` and `tournaments/{tournamentId}/roster/{registrationId}` contain zero PII (no phone numbers, emails, legal names, or UPI transaction references). All PII lives exclusively in `registrations/{registrationId}` and `users/{userId}`, readable only by the document owner or a verified admin.
2. **Deterministic Registration Identity**: Each registration document ID is strictly `${tournamentId}_${userId}`, enforcing one active entry per account per tournament and enabling O(1) verification for room credential access.
3. **Atomic Slot Accounting**: Creating a registration must atomically create its matching public roster entry (`existsAfter`) and increment `tournaments/{tournamentId}.registeredSlots` by exactly 1 (`getAfter`). Cancelling must atomically update the roster entry and decrement `registeredSlots` by 1.
4. **No Self-Confirmation on Paid Matches**: For tournaments where `entryFee > 0`, players may only create registrations with `status == 'pending'`. Only verified admins may transition paid registrations to `'confirmed'` or `'rejected'`.
5. **Protected Custom Room Access**: `tournaments/{tournamentId}/roomCredentials/info` is readable exclusively by admins or authenticated users whose `registrations/${tournamentId}_${uid}` document exists with `status == 'confirmed'`.
6. **Verified Admin & Role Protection**: Admin checks require either `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrap email (`request.auth.token.email == 'ankitkumar048123@gmail.com' && request.auth.token.email_verified == true`). Non-admins cannot write to `admins/{userId}`.
7. **Temporal & Schema Integrity**: Every `create` requires `createdAt == request.time` and `updatedAt == request.time`, and every `update` requires `updatedAt == request.time` while keeping `createdAt`, `userId`, and `tournamentId` immutable.
8. **Terminal State Lock**: Registrations in terminal states (`rejected`, `cancelled`) and tournaments in terminal states (`completed`, `cancelled`) cannot be modified by non-admins.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing**: User A attempts to create `registrations/tour1_userB` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Self-Confirmed Paid Entry**: User A creates a registration for a ₹100 entry-fee tournament with `status: "confirmed"`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User A adds `"isVip": true` to a registration or user profile payload. Expected: `PERMISSION_DENIED`.
4. **Cross-User PII Read**: User B attempts `get()` on `registrations/tour1_userA` or `users/userA`. Expected: `PERMISSION_DENIED`.
5. **Unscoped Registration List**: User B attempts `list` on `/registrations` without `where('userId', '==', 'userB')`. Expected: `PERMISSION_DENIED`.
6. **Room Credential Sniping**: Unregistered or `'pending'` User C attempts `get()` on `tournaments/tour1/roomCredentials/info`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Registration (Bypassing Atomic Slot Increment)**: User A creates `registrations/tour1_userA` without incrementing `tournaments/tour1.registeredSlots` or creating the roster entry. Expected: `PERMISSION_DENIED`.
8. **Slot Overflow Manipulation**: User A tries to increment `registeredSlots` beyond `maxSlots`, or modifies `prizePool` during a slot-increment batch. Expected: `PERMISSION_DENIED`.
9. **ID Poisoning**: User A writes to a document ID containing invalid characters or >128 chars (`tour1/../../evil`). Expected: `PERMISSION_DENIED`.
10. **Value & Array Poisoning**: User A submits a `teammates` array with 10 entries or a 10KB `teamName` or non-numeric Free Fire UID (`"HACKED"`). Expected: `PERMISSION_DENIED`.
11. **Terminal State Tampering**: User A tries to change a `'rejected'` or `'cancelled'` registration back to `'confirmed'`. Expected: `PERMISSION_DENIED`.
12. **Unverified Admin Email Spoof & Privilege Escalation**: An attacker with `email_verified: false` (matching admin email) or a regular user attempts to write to `admins/{uid}` or create a tournament. Expected: `PERMISSION_DENIED`.
