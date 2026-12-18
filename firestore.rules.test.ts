/**
 * Firestore Security Rules Test Suite (Dirty Dozen Adversarial Verification)
 * Run locally with Firebase Emulator Suite:
 *   npm install -D @firebase/rules-unit-testing vitest
 *   firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

export async function runDirtyDozenSuite() {
  testEnv = await initializeTestEnvironment({
    projectId: 'twostrangers-bd-rules-test',
    firestore: {
      rules: fs.readFileSync('firestore.rules', 'utf8'),
    },
  });

  try {
    // Seed trusted test fixtures bypassing rules
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'admins/admin_uid'), {
        uid: 'admin_uid',
        email: 'admin@example.com',
        role: 'superadmin',
        createdAt: new Date(),
      });
      await setDoc(doc(db, 'rooms/room_ab'), {
        memberIds: ['user_a', 'user_b'],
        slotAMember: 'user_a',
        slotBMember: 'user_b',
        status: 'active',
        typingA: false,
        typingB: false,
        leftA: false,
        leftB: false,
        reported: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await setDoc(doc(db, 'rooms/room_ab/messages/m1'), {
        slot: 'a',
        text: 'Hello',
        clientMsgId: 'm1',
        createdAt: new Date(),
      });
    });

    const userA = testEnv.authenticatedContext('user_a').firestore();
    const userC = testEnv.authenticatedContext('user_c').firestore();
    const admin = testEnv.authenticatedContext('admin_uid').firestore();
    const spoofAdmin = testEnv
      .authenticatedContext('spoof_uid', { email: 'starktommy351@gmail.com', email_verified: false })
      .firestore();

    // 1. Cross-room eavesdrop
    await assertFails(getDoc(doc(userC, 'rooms/room_ab/messages/m1')));

    // 2. Admin reading unreported room
    await assertFails(getDoc(doc(admin, 'rooms/room_ab/messages/m1')));
    await assertFails(getDocs(collection(admin, 'rooms/room_ab/messages')));

    // 3. UID spoofing in matchmaking queue
    await assertFails(
      setDoc(doc(userA, 'matchQueue/user_a'), {
        uid: 'user_b',
        status: 'waiting',
        roomId: '',
        slot: '',
        language: 'any',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAtMs: Date.now() + 60_000,
      }),
    );

    // 4. Shadow field injection on message
    await assertFails(
      setDoc(doc(userA, 'rooms/room_ab/messages/m2'), {
        slot: 'a',
        text: 'hi',
        clientMsgId: 'm2',
        createdAt: serverTimestamp(),
        isAdmin: true,
      }),
    );

    // 5. Oversized message payload (>500 chars)
    await assertFails(
      setDoc(doc(userA, 'rooms/room_ab/messages/m3'), {
        slot: 'a',
        text: 'x'.repeat(501),
        clientMsgId: 'm3',
        createdAt: serverTimestamp(),
      }),
    );

    // 6. Slot impersonation
    await assertFails(
      setDoc(doc(userA, 'rooms/room_ab/messages/m4'), {
        slot: 'b',
        text: 'spoof',
        clientMsgId: 'm4',
        createdAt: serverTimestamp(),
      }),
    );

    // 7. Non-admin ban tampering
    await assertFails(
      setDoc(doc(userA, 'bans/user_a'), {
        userId: 'user_a',
        reason: 'bypass',
        severity: 'warning',
        active: false,
        reportCount: 0,
        createdBy: 'user_a',
        createdAt: serverTimestamp(),
      }),
    );

    // 8. Non-admin settings tampering
    await assertFails(
      updateDoc(doc(userA, 'settings/global'), {
        linkFilterEnabled: false,
      }),
    );

    // 9. Report scraping by non-admin
    await assertFails(getDocs(collection(userA, 'reports')));

    // 10. Oversized report snapshot (>50 messages)
    await assertFails(
      setDoc(doc(userA, 'reports/rep_big'), {
        roomId: 'room_ab',
        reporterId: 'user_a',
        reportedId: 'user_b',
        reason: 'spam',
        details: '',
        messages: Array.from({ length: 51 }, (_, i) => ({ slot: 'b', text: `m${i}`, ts: i })),
        messageCount: 51,
        status: 'open',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    // 11. Unverified admin email spoof
    await assertFails(getDocs(collection(spoofAdmin, 'reports')));

    // 12. Poisoned document ID (>128 chars)
    await assertFails(
      setDoc(doc(userA, `matchQueue/${'z'.repeat(130)}`), {
        uid: 'user_a',
        status: 'waiting',
        roomId: '',
        slot: '',
        language: 'any',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        expiresAtMs: Date.now() + 60_000,
      }),
    );

    // Positive sanity checks
    await assertSucceeds(getDocs(query(collection(userA, 'matchQueue'), where('status', '==', 'waiting'))));
    await assertSucceeds(getDocs(collection(admin, 'reports')));
  } finally {
    await testEnv.cleanup();
  }
}
