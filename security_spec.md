# FindIt AI — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Default Deny**: All unspecified paths are denied (`allow read, write: if false`).
2. **PII & Private Detail Isolation**: User emails reside exclusively in `/users/{userId}/private/{docId}` and withheld item verification secrets reside in `/lostItems/{reportId}/private/{docId}` and `/foundItems/{reportId}/private/{docId}`, readable only by owner or verified admin.
3. **No Self-Assigned Admin Privileges**: Users registering in `/users/{userId}` can only set `role == 'user'`. Only verified admins (bootstrapped admin email with `email_verified == true` or `/admins/{uid}` document) hold admin privileges.
4. **Participant-Scoped Matches, Verifications, Recovery Cases & Messages**: Only `lostOwnerId`, `foundOwnerId`, or an Admin can read or interact with matches, verifications, recovery cases, and subcollection messages.
5. **Master Gate on Subcollections**: `/matches/{matchId}/messages/{messageId}` verifies parent `/matches/{matchId}` existence and participant membership via `get()`.
6. **Terminal State Locking**: Once a `recoveryCase` or item report reaches `case_closed`, non-admin updates are blocked.
7. **Temporal & Structural Integrity**: All creates enforce `createdAt == request.time`, strict `hasAll` + `hasOnly` key allowlists, string `.size()` bounds, bounded list sizes, and `isValidId()` regex guards.
8. **No Blanket List Scraping**: Every `allow list` rule enforces `resource.data` predicates (`visibility == 'public'` for public catalog discovery; `userId == request.auth.uid` or participant UIDs for private collections).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/users/u1` with `{ userId: "u1", name: "Eve", role: "admin", createdAt: serverTimestamp() }`.
2. **Shadow Field Injection**: Creating `/lostItems/rep1` with extra ghost field `{ isVerifiedByAdmin: true }`.
3. **Identity Spoofing**: User `u2` creating `/lostItems/rep2` with `userId: "u1"`.
4. **PII Cross-User Read**: User `u2` reading `/users/u1/private/info`.
5. **Withheld Secret Snooping**: User `u2` reading `/foundItems/f1/private/details` before ownership verification.
6. **Email Spoofing Without Verification**: Token with `email: "arvindgamer950@gmail.com"` and `email_verified: false` attempting admin write.
7. **ID Poisoning**: Creating `/lostItems/../../etc/passwd` or 500-char document ID.
8. **Resource Exhaustion / Denial of Wallet**: Submitting `description` > 2000 chars or `imageUrls` array > 5 items.
9. **Client Timestamp Forgery**: Creating a report with backdated client `createdAt` instead of `request.time`.
10. **Terminal State Tampering**: Non-admin modifying a `recoveryCases` document whose `status == "case_closed"`.
11. **Unauthorized Message Injection**: Non-participant user `u3` posting to `/matches/m1/messages/msg1`.
12. **Blanket Notification Scraping**: User `u2` querying `/notifications` without scoping to `userId == "u2"`.
