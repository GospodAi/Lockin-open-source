# LOCKIN Firestore Security Specification

## 1. Data Invariants
1. **User Identity**: A user profile at `/users/{userId}` can only be read or written by the authenticated user whose `request.auth.uid == userId` with a verified email (`email_verified == true`), and stores no PII (no email/phone).
2. **Invite Code Isolation**: `/inviteCodes/{code}` only supports single-document `get` by signed-in users who already possess the 6-character code. Listing all invite codes (`allow list`) is strictly forbidden.
3. **Squad Membership Gate**: Access to any squad subcollection (`/members`, `/weeks`, `/days`, `/activities`) requires verified membership via `/squads/{squadId}/members/$(request.auth.uid)`. Squads are strictly capped at 4 members (`memberIds.size() <= 4`).
4. **Atomic Join & Create**: Creating a squad or joining a squad via invite code must atomically create `/squads/{squadId}/members/{uid}` and update/create `/squads/{squadId}` in the same transaction/batch (`existsAfter` / `getAfter`).
5. **Terminal Session Lock**: Once a day session reaches `status == 'completed'`, no subsequent client updates may mutate or regress that day document.
6. **Temporal & Author Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`. All `actorId` and `lastActionBy` fields must match `request.auth.uid`.
7. **Bounded Arrays & Strings**: Every string has explicit `.size()` bounds; every array (`memberIds <= 4`, `customMuscles <= 20`, `muscles <= 15`, `exercises <= 25`, `confirmedBy <= 4`, `readBy <= 4`) has strict upper bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read**: Attempt `get` on `/squads/squad_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Attempt `create` on `/users/uid_1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field**: Attempt `create` on `/squads/squad_1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **UID Spoofing**: Attempt `create` on `/squads/squad_1/activities/act_1` with `actorId: "other_uid"` -> `PERMISSION_DENIED`.
5. **Non-Member Read Leak**: Authenticated user `uid_outsider` attempts `get` on `/squads/squad_1/weeks/2026-11-09/days/mon` -> `PERMISSION_DENIED`.
6. **Invite Code Scraping**: Attempt `list` on `/inviteCodes` -> `PERMISSION_DENIED`.
7. **Squad Capacity Overflow**: 5th user attempts to join `/squads/squad_1` when `memberIds.size() == 4` -> `PERMISSION_DENIED`.
8. **Orphaned Member Creation**: Attempt `create` on `/squads/squad_1/members/uid_2` without atomically updating `/squads/squad_1.memberIds` -> `PERMISSION_DENIED`.
9. **Terminal State Regression**: Attempt `update` on a `completed` day session back to `proposed` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Attempt `create` on `/squads/squad_1/activities/act_1` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
11. **Denial-of-Wallet String Bomb**: Attempt `update` on `daySession.note` with a 5,000-character string -> `PERMISSION_DENIED`.
12. **Cross-User Profile Hijack**: Attempt `update` on `/users/other_uid` -> `PERMISSION_DENIED`.
