# TwoStrangers BD — Firestore Security Specification

## 1. Core Data Invariants
1. Normal, unreported chat rooms (`/rooms/{roomId}` and `/rooms/{roomId}/messages/{msgId}`) are readable and writable strictly by their two assigned `memberIds`. Admins cannot read them.
2. Only reported chats write up to 50 messages into `/reports/{reportId}`. Only admins can read, list, update, or delete reports.
3. Users cannot impersonate another user when creating `matchQueue`, `presence`, `blockedPairs`, `reports`, or chat messages.
4. Message text is strictly a non-empty string between 1 and 500 characters; messages are immutable after creation and deletable by room members after session end.
5. `settings/global` and `bans/{userId}` can only be written by verified admins (either listed in `/admins/{uid}` or possessing verified email `starktommy351@gmail.com`).
6. Every `allow list` rule enforces query boundaries against `resource.data` (`status == 'waiting'` for matchmaking queue, `state in [...]` for anonymous presence, `isAdmin()` for reports/bans/stats).
7. Every ID matches `^[a-zA-Z0-9_\-]+$` and every string and list has an explicit upper size bound.
8. Server timestamps (`request.time`) are enforced on `createdAt` and `updatedAt` fields.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-room eavesdrop**: Anonymous User C calls `get` on `/rooms/room_ab/messages/m1` where `memberIds` is `[A, B]`.
2. **Admin reading unreported room**: Admin user calls `get` or `list` on `/rooms/room_ab/messages`.
3. **UID spoofing in queue**: User A writes `/matchQueue/userA` with `{ uid: "userB", status: "waiting", ... }`.
4. **Shadow field injection on message**: User A creates `/rooms/room_ab/messages/m2` adding `{ slot: "a", text: "hi", clientMsgId: "c1", createdAt: serverTimestamp(), isAdmin: true }`.
5. **Oversized message payload**: User A sends a message with `text` length 501+.
6. **Slot impersonation**: Slot `'a'` member sends a message with `slot: "b"`.
7. **Self-unban / fake ban write**: Non-admin user writes `/bans/{uid}` with `{ active: false }`.
8. **Settings tampering**: Non-admin user writes `/settings/global` disabling `linkFilterEnabled`.
9. **Report scraping**: Non-admin user calls `list` on `/reports`.
10. **Oversized report snapshot**: Reporter submits `/reports/r1` with 51 messages in `messages`.
11. **Unverified admin email spoof**: User with unverified email matching admin attempts to read `/reports`.
12. **Poisoned document ID**: User writes `/matchQueue/` with an ID exceeding 128 characters or containing special characters.
