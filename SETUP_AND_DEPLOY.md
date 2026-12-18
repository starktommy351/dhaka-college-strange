# TwoStrangers BD — Setup, Security & Deployment Guide

## 1. Firebase Services to Enable
Open your Firebase Console (`gen-lang-client-0111700290`):

1. **Authentication → Sign-in method**
   - Enable **Anonymous** (required for regular stranger chats).
   - Enable **Email/Password** (required for `/admin` email/password login).
   - Google Sign-In is pre-enabled for the bootstrapped admin account.
   - *(Optional)* Enable **Phone** if you plan to toggle "Require phone OTP" in Admin Settings.
2. **Firestore Database**
   - Provisioned database ID: `ai-studio-443d1736-edad-4262-8ef5-b2b7bc31df78` (configured in `firebase-applet-config.json`).
   - Deploy `firestore.rules`: already deployed during build, or re-deploy via `firebase deploy --only firestore:rules`.
3. **Realtime Database (Recommended for Production)**
   - Click **Build → Realtime Database → Create Database** (pick closest region, e.g. `asia-southeast1` Singapore for lowest latency in Bangladesh).
   - Copy the database URL (e.g. `https://<project-id>-default-rtdb.asia-southeast1.firebasedatabase.app`) into `.env` as `VITE_FIREBASE_DATABASE_URL`.
   - Deploy `database.rules.json`: `firebase deploy --only database`.
   - *(Note: When `VITE_FIREBASE_DATABASE_URL` is blank, the app automatically runs on real-time Firestore listeners so it works immediately with zero extra setup.)*
4. **App Check (Bot Protection)**
   - Register a **reCAPTCHA v3** site key under **Build → App Check**.
   - Paste the public site key into `VITE_RECAPTCHA_SITE_KEY` in your environment.
   - Enforce App Check on Firestore & Realtime Database once verified.

---

## 2. Create the First Admin Account
Admin access is enforced server-side in `firestore.rules` (never only in UI):

1. Go to **Authentication → Users** and add your admin email + strong password (or sign in with Google using `starktommy351@gmail.com`).
2. Copy the user's **UID**.
3. Go to **Firestore Database → `ai-studio-443d1736-edad-4262-8ef5-b2b7bc31df78` → Start collection `admins`**.
4. Create document with **Document ID = `<ADMIN_UID>`** and fields:
   - `uid` (string): `<ADMIN_UID>`
   - `email` (string): `your-admin@example.com`
   - `role` (string): `"superadmin"`
   - `createdAt` (timestamp): current time
5. Visit `/admin` and sign in.

*(Optional Custom Claim via Firebase Admin SDK)*:
```js
await admin.auth().setCustomUserClaims(uid, { admin: true });
```

---

## 3. Environment Variables
Copy `.env.example` to `.env` (never commit secrets):
- `VITE_FIREBASE_DATABASE_URL` — Enables native RTDB `.info/connected` + `onDisconnect` presence & ephemeral chat.
- `VITE_RECAPTCHA_SITE_KEY` — Enables Firebase App Check (reCAPTCHA v3).
- `VITE_APPCHECK_DEBUG` — Set to `"true"` only for local development.

---

## 4. Optional Auto-Ban Cloud Function
For tamper-proof server-side auto-banning after `N` unique reports (so single malicious clients cannot falsely ban others):
```ts
// functions/src/index.ts (requires Blaze plan)
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
admin.initializeApp();

export const autoBanOnReports = functions.firestore
  .document('reports/{reportId}')
  .onCreate(async (snap) => {
    const { reportedId } = snap.data();
    if (!reportedId || reportedId === 'peer_unknown') return;
    const db = admin.firestore();
    const settings = (await db.doc('settings/global').get()).data();
    const threshold = settings?.autoBanThreshold ?? 3;
    const repSnap = await db.collection('reports').where('reportedId', '==', reportedId).get();
    const uniqueReporters = new Set(repSnap.docs.map((d) => d.data().reporterId));
    if (uniqueReporters.size >= threshold) {
      await db.doc(`bans/${reportedId}`).set({
        userId: reportedId,
        reason: `Auto-restricted after ${uniqueReporters.size} unique reports`,
        severity: 'temp_24h',
        active: true,
        reportCount: uniqueReporters.size,
        createdBy: 'system',
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + 24 * 3600_000),
      }, { merge: true });
    }
  });
```

---

## 5. Deployment
### Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
npm run build
firebase deploy --only hosting,firestore:rules,database
```

### Vercel
1. Connect repository to Vercel.
2. Build command: `npm run build` | Output directory: `dist`.
3. Add SPA rewrite (`/(.*) -> /index.html`) in `vercel.json`.
4. Add `VITE_FIREBASE_DATABASE_URL` and `VITE_RECAPTCHA_SITE_KEY` in Environment Variables.

---

## 6. Two-Browser Test Checklist
- [ ] **Two-browser match**: Open normal window + Incognito window. Accept 18+ checkbox in both, click **Find a Stranger**. Both pair atomically and see only `"Stranger"`.
- [ ] **Real-time messaging**: Send messages in English and Bangla (`কেমন আছেন?`). Confirm Enter sends, Shift+Enter inserts newline, typing dots appear live, links/BD phone numbers are blocked.
- [ ] **Disconnect & cleanup**: Close or click **Leave** in Browser A. Browser B immediately shows `"Stranger has disconnected."` with **Find New Stranger** button. Messages disappear shortly after closing.
- [ ] **Live counters**: Open a second tab in the same browser. Confirm `"X online now"` counts unique users (not tabs) and drops when tabs close.
- [ ] **Report test**: Click **Report**, select reason, submit. Confirm last ≤50 messages appear in `/admin` Reports tab and rematch with that partner is skipped.
- [ ] **Admin security test**: Confirm a regular anonymous user cannot read `/reports`, `/bans`, or write `/settings/global`, and even an admin cannot read unreported `/rooms/{roomId}` messages.
- [ ] **PWA & mobile**: Test on mobile viewport (`375px`), dark/light toggle, `বাংলা / English` toggle, offline banner, and Install App prompt.
