# CleanTrack AI Firestore Security Specification

## 1. Data Invariants

1. **Identity Integrity**: Every user profile `/users/{userId}` must have `uid == request.auth.uid` on creation and immutable `uid` and `createdAt` on update.
2. **No Self-Role Escalation**: Non-admin users may only create their own `/users/{userId}` profile with `role == 'citizen'` and may never modify `role`.
3. **PII & Profile Isolation**: `/users/{userId}` is only readable (`get`) by the document owner or a verified admin; `list` is restricted to verified admins.
4. **Citizen Report Integrity**: Citizens may only create `/reports/{reportId}` with `userId == request.auth.uid`, `status == 'reported'`, `verificationStatus == 'pending'`, `cleanPoints == 0`, `pointsAwarded == false`, and `createdAt == request.time`.
5. **Verification-Gated CleanPoints**: Only verified municipal staff or admins may transition a report to `collected` or `verified` and award `+10` CleanPoints.
6. **Terminal State Lock**: Once a report reaches `status == 'verified'`, non-admin users cannot modify it.
7. **Driver Presence Ownership**: Only verified municipal staff (for their own `driverId == request.auth.uid`) or admins may create/update `/driver_locations/{driverId}`.
8. **Strict Key & Size Enforcement**: Every collection enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, `isValidId()` on single-doc paths, `.size()` bounds on all strings, and `request.time` on server timestamps.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)

1. Unauthenticated read of `/reports/CT-2026-ABC123`.
2. Citizen creating `/users/{uid}` with `role: "admin"` (privilege escalation).
3. Citizen updating own `/users/{uid}` to change `role` from `"citizen"` to `"municipal"`.
4. Citizen reading another user's `/users/{otherUid}` document (PII isolation breach).
5. Unverified email account (`email_verified: false`) matching admin email attempting admin read/write (email spoofing).
6. Citizen creating `/reports/CT-2026-FAKE1` with `userId: "other-user-uid"` (identity spoofing).
7. Citizen creating `/reports/CT-2026-FAKE2` with `status: "verified"`, `cleanPoints: 100`, `pointsAwarded: true` (reward fraud).
8. Citizen creating `/reports/CT-2026-FAKE3` with an extra shadow field `isSuperAdmin: true` (shadow field injection).
9. Citizen updating their own report to `status: "verified"` and `cleanPoints: 10` (unauthorized verification).
10. Municipal staff modifying an already `verified` report (terminal state violation).
11. Attacker writing a 1.5KB junk string as document ID or `description` > 1000 chars (resource poisoning).
12. Citizen creating/updating `/driver_locations/{uid}` or spoofing another driver's GPS location.
