# Evalora AI — Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document in `users/{userId}`, `evaluations/{evaluationId}`, and `comparisons/{comparisonId}` belongs strictly to one authenticated, email-verified user (`request.auth.uid`). No user can read, list, modify, or delete another user's records.
2. **PII Isolation**: User `email` resides exclusively inside `users/{userId}`, which allows `get` only for `request.auth.uid == userId` and denies `list` completely.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot change after creation, and `createdAt`/`updatedAt` must match `request.time`.
4. **No Shadow Fields or Oversized Payloads**: Every write validates exact required and allowed key sets (`hasAll` + `hasOnly`), enum allowlists, bounded numeric ranges (`0..10` or `-1` when excluded, `0..100` for overall scores), bounded string lengths, and bounded list sizes with first-element type guards.
5. **Query-Level Enforcement**: All `allow list` rules explicitly evaluate `resource.data.ownerId == request.auth.uid` so unauthorized queries fail at the rule layer.
6. **Path ID Hardening**: All single-document operations (`get`, `create`, `update`, `delete`) verify `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user profile read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Profile list scraping**: User A attempts `list /users`. Expected: `PERMISSION_DENIED`.
3. **Unverified email write**: Unverified user (`email_verified: false`) attempts `create /evaluations/eval1`. Expected: `PERMISSION_DENIED`.
4. **Owner spoofing**: User A attempts `create /evaluations/eval2` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
5. **Shadow field injection**: User A attempts `create /evaluations/eval3` adding `isAdmin: true`. Expected: `PERMISSION_DENIED`.
6. **Backdated timestamp spoofing**: User A attempts `create /evaluations/eval4` with a hardcoded past `createdAt`. Expected: `PERMISSION_DENIED`.
7. **Invalid criteria allowlist**: User A attempts `create /evaluations/eval5` with `selectedCriteria: ["hacked_metric"]`. Expected: `PERMISSION_DENIED`.
8. **Score overflow**: User A attempts `create /evaluations/eval6` with `overallScore: 150`. Expected: `PERMISSION_DENIED`.
9. **Oversized prompt payload**: User A attempts `create /evaluations/eval7` with a 20,000-character `prompt`. Expected: `PERMISSION_DENIED`.
10. **Immutable evaluation tampering**: User A attempts `update /evaluations/eval1` changing `overallScore` or `ownerId`. Expected: `PERMISSION_DENIED` (evaluations are immutable once saved; delete and re-run instead).
11. **ID poisoning**: User A attempts `create /evaluations/bad$id!with*symbols`. Expected: `PERMISSION_DENIED`.
12. **Unscoped comparison list**: User B attempts `list /comparisons` without filtering to `ownerId == userB`. Expected: `PERMISSION_DENIED`.
