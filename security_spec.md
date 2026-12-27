# Vaarta Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Identity & PII Isolation**: `/users/{userId}` stores only public directory fields (`displayName`, `handle`, `about`, `photoUrl`, `avatarColor`, `publicKeyJwk`, `keyFingerprint`, `isOnline`, `lastSeen`). PII (`email`, preferences) resides strictly in `/users/{userId}/private/info` readable only by `request.auth.uid == userId`.
2. **Membership Master Gate**: Every chat subcollection (`members`, `messages`, `media`, `typing`) verifies membership against the parent `/chats/{chatId}` document's `memberUids` array (`<= 20` bounded).
3. **Immutable Ownership & Timestamps**: `uid`, `createdBy`, `senderUid`, `authorUid`, `callerUid`, and `createdAt` cannot change after creation. Server time (`request.time`) is strictly required on `createdAt` and `updatedAt`.
4. **End-to-End Encryption Payload Bounds**: All message content lives in `ciphertext` (`<= 20,000` chars) with GCM `iv` (`<= 64` chars). Encrypted media blobs are strictly capped (`<= 650,000` chars) to remain under Firestore's 1 MiB document ceiling.
5. **Terminal Call States**: Once a call transitions to `ended`, `declined`, or `missed`, no further updates are permitted.
6. **Admin-Only Group Messaging**: When `adminsOnlyMessaging == true`, only UIDs in `adminUids` may create new messages or update last-message preview metadata.
7. **Status Privacy**: A status with `privacy == 'only_me'` is readable exclusively by its `authorUid`. Public statuses allow authenticated peers only to append their UID to `viewedBy`.

## 2. The "Dirty Dozen" Attack Payloads
1. **PII Snooping**: User B reads `/users/userA/private/info` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Profile**: User B creates `/users/userA` with `uid: "userB"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: User A writes `{ ...validProfile, isAdmin: true }` -> `PERMISSION_DENIED`.
4. **ID Poisoning on Chat**: User A creates `/chats/${'x'.repeat(200)}` -> `PERMISSION_DENIED`.
5. **Unauthenticated Message Read**: Unauthenticated client reads `/chats/c1/messages/m1` -> `PERMISSION_DENIED`.
6. **Non-Member Message Injection**: User C creates a message inside a chat whose `memberUids` is `['userA', 'userB']` -> `PERMISSION_DENIED`.
7. **Sender Spoofing**: User B sends a message with `senderUid: "userA"` -> `PERMISSION_DENIED`.
8. **Value Poisoning on Message Edit**: User A updates `ciphertext` to a 50,000-character string -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A creates a message with `createdAt: Timestamp(2099-01-01)` -> `PERMISSION_DENIED`.
10. **Non-Admin Group Hijack**: Regular member updates `adminsOnlyMessaging` or `adminUids` on `/chats/group1` -> `PERMISSION_DENIED`.
11. **Terminal Call State Tampering**: User A tries to change a call with `status: 'ended'` back to `'active'` -> `PERMISSION_DENIED`.
12. **Private Status Leak / Mutation**: User B reads or edits a status with `authorUid: 'userA', privacy: 'only_me'` -> `PERMISSION_DENIED`.
