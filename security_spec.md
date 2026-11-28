# Security Specification & Threat Model — Pelagia

## 1. Data Invariants
1. **Profile Ownership & PII Isolation**: Public profile documents (`/users/{userId}`) contain zero PII (`email`, `phone`, `address`). Private metadata (`/users/{userId}/private/{docId}`) is readable and writable strictly by the verified owner (`request.auth.uid == userId`).
2. **Daily Leaderboard Integrity**: A player may submit at most one official Daily Challenge entry per UTC day (`/dailyScores/{dateKey}_{uid}`). Score is strictly bounded `0 <= score <= 700`, `depth == score * 10`, `tiers.size() == 7`, and `createdAt == request.time`. Entries are immutable once created.
3. **Friend Link Integrity**: A `friendLinks/{linkId}` document always lists exactly 2 distinct UIDs in `users`, matches `{sortedUidA}_{sortedUidB}`, and only the `receiverId` may transition `status` from `'pending'` to `'accepted'`.
4. **Challenge Invite Integrity**: Only `creatorId == request.auth.uid` may create a challenge; only `targetId` (or `creatorId`) may mark it `'completed'`; once `'completed'`, it is terminally locked.
5. **Bounded Sizes & Strict Keys**: Every string has `.size()` limits, every list has `.size() <= MAX` limits, and every write enforces `hasAll` + `hasOnly` / `affectedKeys().hasOnly(...)` to block shadow fields.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **UID Spoofing on Profile Create**: Creating `/users/victim_uid` with `uid: "victim_uid"` while authenticated as `attacker_uid`.
2. **Shadow Field Injection on Profile**: Updating `/users/attacker_uid` with an unapproved field `isAdmin: true` or `vip: true`.
3. **Unverified Email Write**: Attempting any write with `request.auth.token.email_verified == false`.
4. **Score Inflation on Daily Leaderboard**: Creating `/dailyScores/2026-11-28_attacker` with `score: 9999, depth: 99990`.
5. **Depth Mismatch Cheat**: Creating `/dailyScores/2026-11-28_attacker` with `score: 100, depth: 7000`.
6. **Daily Score Overwrite/Replay**: Updating an existing `/dailyScores/2026-11-28_attacker` entry to improve score after completion.
7. **ID Poisoning**: Creating `/dailyScores/2026-11-28_attacker` with doc ID not matching `{dateKey}_{uid}` or > 128 chars.
8. **Fake Timestamp**: Sending `createdAt` in the future/past instead of `request.time`.
9. **Self-Accepting Own Friend Request**: Sender tries to update `friendLinks` `status` from `'pending'` to `'accepted'` (only `receiverId` may accept).
10. **Reading Another User's Private Doc**: `get` on `/users/victim_uid/private/info` as `attacker_uid`.
11. **Scraping Private Friend Links**: `list` on `/friendLinks` without constraining to `request.auth.uid in resource.data.users`.
12. **Terminal Challenge Mutation**: Attempting to update a `challenges/{id}` document after `status == 'completed'`.
