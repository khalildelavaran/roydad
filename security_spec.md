# Firestore Security Specification

## 1. Data Invariants
1. User accounts (`/users/{userId}`) and isolated PII (`/users/{userId}/private/{docId}`) can only be read or written by the authenticated, email-verified owner (`request.auth.uid == userId`).
2. Confirmed ticket documents (`/users/{userId}/tickets/{ticketId}`) require a verified parent user account (`exists(/databases/$(database)/documents/users/$(userId))`), strict owner identity (`userId == request.auth.uid`), valid Iranian mobile (`^09[0-9]{9}$`), bounded seat list (`1..6` items), server timestamp (`createdAt == request.time`), and terminal status locking (`status == 'confirmed'` cannot be updated or deleted by clients).
3. Performance catalog documents (`/performances/{performanceId}`) are strictly read-only for clients (`allow write: if false`).
4. All document ID path variables are validated with `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, max 128 chars).

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/user123/private/profile` -> `PERMISSION_DENIED`.
2. Unverified email user writing `/users/user123` -> `PERMISSION_DENIED`.
3. Cross-user read of `/users/victimUid/tickets/t1` by `attackerUid` -> `PERMISSION_DENIED`.
4. Cross-user list query on `/users/victimUid/tickets` by `attackerUid` -> `PERMISSION_DENIED`.
5. Identity spoofing: creating `/users/attackerUid/tickets/t1` with `userId: "victimUid"` -> `PERMISSION_DENIED`.
6. Shadow field injection: creating ticket with extra `"isAdmin": true` or `"discount": 100` -> `PERMISSION_DENIED`.
7. Oversized string DoS: setting `buyerName` to 5000 characters -> `PERMISSION_DENIED`.
8. Unbounded array attack: creating ticket with `seats` array of 20 items -> `PERMISSION_DENIED`.
9. Malformed ID poisoning: accessing `/users/user123/tickets/bad$id..with/chars` -> `PERMISSION_DENIED`.
10. Client-forged timestamp: creating ticket with `createdAt` in the past instead of `request.time` -> `PERMISSION_DENIED`.
11. Terminal state mutation: updating an existing `confirmed` ticket's `totalAmount` or `seats` -> `PERMISSION_DENIED`.
12. Client tampering with catalog: writing to `/performances/symphony-1` -> `PERMISSION_DENIED`.
