# KISSUU Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Unique Owner Isolation**: Every private record under `/users/{userId}/records/{recordId}` MUST have `ownerId == userId == request.auth.uid`. No other user — **including the Main Admin** — may read, list, create, update, or delete another user's private records.
2. **Single Main Admin Protection**: Only the verified owner email (`heyyyitskrisha@gmail.com` with `email_verified == true`) can create the single `/admins/{uid}` marker doc and act as Admin. Public registration with `role: 'admin'` is rejected.
3. **Immutable Role & Identity**: Regular users cannot modify `role`, `status`, `uid`, `email`, or `createdAt` on `/users/{userId}`.
4. **Verified Identity Required**: All writes and private reads require `request.auth != null && request.auth.token.email_verified == true`.
5. **Disabled Account Block**: Users whose profile has `status == 'disabled'` are blocked from accessing or mutating private records.
6. **Temporal & Schema Integrity**: `createdAt` equals `request.time` on create and stays immutable; `updatedAt` equals `request.time` on create and update; shadow/extra fields are rejected by `hasAll`/`hasOnly` and `affectedKeys().hasOnly(...)`.
7. **ID & Size Hardening**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). Strings carry explicit `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Registration**: Signup creates `/users/{uid}` with `{ role: 'admin', status: 'active', ... }` -> **DENIED**.
2. **Self-Promotion Update**: Existing user updates `/users/{uid}` with `{ role: 'admin' }` -> **DENIED**.
3. **Admin Reading Private Diary**: Verified Main Admin calls `get`/`list` on `/users/{victimUid}/records` -> **DENIED**.
4. **Cross-User Profile Scraping**: Regular user A calls `get`/`list` on `/users` or `/users/{userB}` -> **DENIED**.
5. **Unverified Admin Email Spoof**: Caller with `email: 'heyyyitskrisha@gmail.com'` and `email_verified: false` reads `/users` -> **DENIED**.
6. **Shadow Field Injection**: User creates `/users/{uid}` with extra field `{ isVerified: true }` -> **DENIED**.
7. **Owner ID Spoofing**: User A creates `/users/{uidA}/records/{id}` with `ownerId: uidB` -> **DENIED**.
8. **Disabled User Write**: User with `status: 'disabled'` tries to create/update a diary record -> **DENIED**.
9. **Immutable Timestamp Forgery**: User creates a record with client-supplied `createdAt: '2020-01-01'` instead of `request.time` -> **DENIED**.
10. **ID Poisoning**: User writes to `/users/{uid}/records/${'a'.repeat(500)}` or path with invalid chars -> **DENIED**.
11. **Value Poisoning on Update**: User updates `title` on a record with a boolean `true` or 5,000-character string -> **DENIED**.
12. **Fake Admin Marker Creation**: Regular user tries to create `/admins/{uid}` -> **DENIED**.
