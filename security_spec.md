# Security Specification — Surj Gym Fitness Tracker

## 1. Data Invariants
1. **Coach Verification Invariant**: Coach access codes (`name_yearofjoining@nameofthegym`, lowercase, no spaces) are stored exclusively server-side (`COACH_ACCESS_CODE` secret) and verified via `POST /api/coach/verify-code` with constant-time comparison and rate limiting—never embedded in client bundles or Firestore rules. At the database layer, a user can only create `/coaches/{uid}` if `request.auth.uid == uid`, `request.auth.token.email_verified == true`, and they are either the verified Head Coach or explicitly allowlisted by the Head Coach in `/coachAllowlist/{emailHash}` (SHA-256 of lowercase email). Coach documents are strictly immutable and readable only by their owner.
2. **Goal Authority Invariant**: Only a verified Coach (`exists(/databases/$(database)/documents/coaches/$(request.auth.uid))` or verified Head Coach) may create, update, or delete `/clients/{clientId}/goals/{goalId}`. Clients have read-only access to their own goals and can never self-assign or modify goals.
3. **PII Isolation Invariant**: Client profile documents (`/clients/{clientId}`) contain email and demographic PII and are readable strictly by the owning client (`request.auth.uid == clientId`) or a verified Coach. No client can read or list another client's profile, daily logs, measurements, or goals.
4. **Master Gate Relational Invariant**: Daily logs (`/clients/{clientId}/dailyLogs/{dateId}`) and bi-weekly measurements (`/clients/{clientId}/measurements/{measurementId}`) cannot be created unless the parent `/clients/{clientId}` profile exists (or is being created atomically in the same batch via `existsAfter`).
5. **Temporal & Immutability Invariant**: `createdAt` must equal `request.time` on creation and remain immutable on updates. `updatedAt` must equal `request.time` on every write. Ownership IDs (`uid`, `clientId`) are strictly immutable.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Fake Coach Escalation**: Non-allowlisted client attempts to create `/coaches/clientUid` or write `/coachAllowlist/{hash}` directly. -> MUST FAIL (`PERMISSION_DENIED`).
2. **Client Self-Setting Goals**: Client attempts to create `/clients/clientUid/goals/current` with `proteinTargetG: 150`. -> MUST FAIL (`PERMISSION_DENIED`).
3. **Client Modifying Coach Goals**: Client attempts to update `proteinTargetG` on `/clients/clientUid/goals/current`. -> MUST FAIL (`PERMISSION_DENIED`).
4. **Cross-Client PII Read**: Client A attempts `get` on `/clients/clientB`. -> MUST FAIL (`PERMISSION_DENIED`).
5. **Cross-Client Roster Scrape**: Client A attempts `list` on `/clients`. -> MUST FAIL (`PERMISSION_DENIED`).
6. **Shadow Field Injection on Profile**: Client attempts to create `/clients/clientUid` with extra ghost field `isCoach: true`. -> MUST FAIL (`PERMISSION_DENIED`).
7. **Privilege Flag Tampering**: Client attempts to update `hasGoalsAssigned: true` on `/clients/clientUid`. -> MUST FAIL (`PERMISSION_DENIED`).
8. **Cross-Client Log Spoofing**: Client A attempts to create `/clients/clientB/dailyLogs/2026-11-28`. -> MUST FAIL (`PERMISSION_DENIED`).
9. **ID Poisoning Attack**: Client attempts to create `/clients/clientUid/dailyLogs/invalid!@#id_longer_than_128_chars...`. -> MUST FAIL (`PERMISSION_DENIED`).
10. **Unverified Email Spoofing**: User with `email_verified: false` attempts to write to `/clients/uid` or `/coaches/uid`. -> MUST FAIL (`PERMISSION_DENIED`).
11. **Timestamp Forgery**: Client attempts to create a `DailyLog` with backdated `createdAt` instead of `request.time`. -> MUST FAIL (`PERMISSION_DENIED`).
12. **Value Poisoning / Denial of Wallet**: Client attempts to update `notes` on a `DailyLog` with a 2,000-character string or non-numeric `proteinG: "100g"`. -> MUST FAIL (`PERMISSION_DENIED`).
