# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}/builds/{buildId}` and `/users/{userId}/maps/{mapId}` MUST belong strictly to `userId == request.auth.uid` with `data.ownerId == request.auth.uid`.
2. **Verified Identity**: All authenticated writes require `request.auth.token.email_verified == true`.
3. **Zero PII Exposure**: No collection stores public user emails or profiles; cross-user reads (`get` and `list`) are strictly denied.
4. **Immutable Provenance**: `id`, `ownerId`, and `createdAt` can never change on update.
5. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
6. **Bounded Resource Sizes**: Every string has a strict `.size()` limit, `tokens.size() <= 40`, `terrain.size() <= 250`, `imageData.size() <= 160000`, and all document IDs match `^[a-zA-Z0-9_\-]+$` with `.size() <= 64` (or `<= 128` for UIDs, `6..32` for share codes).
7. **Master Gate on Live Shares**: `/shares/{shareCode}/items/{buildId}` reads check parent `/shares/{shareCode}` via `get()` — pausing (`active: false`) or deleting the share immediately revokes all player access. `/shares` listing is strictly owner-only (`resource.data.ownerId == request.auth.uid`) so share codes cannot be scraped.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `auth = null` attempting `get`, `list`, or `create` on `/users/u1/builds/b1`.
2. **Cross-User Read (IDOR)**: `u2` attempting `get` or `list` on `/users/u1/builds/b1`.
3. **Identity Spoofing on Create**: `u1` creating `/users/u1/builds/b1` or `/shares/CAMP1234` with `ownerId: "u2"`.
4. **Unverified Email Write**: `u1` with `email_verified: false` creating `/users/u1/builds/b1` or `/shares/CAMP1234`.
5. **Shadow Field Injection**: `u1` creating or updating a build or share with extra ghost field `isAdmin: true`.
6. **ID Poisoning**: `u1` creating `/users/u1/builds/bad$id..1500chars` or `/shares/x` failing `isValidDocId()` / `isValidShareCode()`.
7. **Immutable Field Tampering**: `u1` updating `ownerId`, `shareId`, or `createdAt` on an existing build, share, or shared item.
8. **Client-Forged Timestamp**: `u1` creating a build or share with `createdAt` != `request.time`.
9. **Value Poisoning on Update**: `u1` updating `name` or `title` to a 500-char string or a boolean.
10. **Share Enumeration Scrape**: `u2` or `auth = null` attempting `list` on `/shares` to harvest other GMs' share codes.
11. **Paused Share Bypass**: `auth = null` or `u2` reading `/shares/CAMP1234` or `/shares/CAMP1234/items/b1` when parent `active == false`.
12. **Orphaned / Cross-Owner Shared Item Injection**: `u2` writing `/shares/CAMP1234/items/b1` where parent share belongs to `u1` or does not exist.

