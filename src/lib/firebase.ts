import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
})();

export function withFirestoreTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  stepLabel: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          `Cloud request timed out while ${stepLabel}. The connection stalled or Firestore's daily free-tier write quota is exhausted — use Save Local for now.`
        )
      );
    }, timeoutMs);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // fallback to Firebase default persistence if storage is restricted
});
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const raw = errInfo.error || 'Unknown Firestore error';
  const lower = raw.toLowerCase();
  if (lower.includes('timed out')) {
    throw new Error(raw);
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota exceeded') || lower.includes('quota limit')) {
    throw new Error('Cloud Firestore daily free-tier quota is exceeded (resets at midnight Pacific). Use Save Local to keep your changes safely.');
  }
  if (auth.currentUser && auth.currentUser.emailVerified === false) {
    throw new Error('Your Google account email is not verified. Verify your email to save to Cloud Firestore.');
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    throw new Error(`Cloud save rejected by permissions (${operationType} ${path || ''}). Verify you are signed in and the record is within size/schema limits.`);
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    throw new Error(`Cloud document was not found (${path || ''}). Try saving again or saving as a new copy.`);
  }
  if (lower.includes('offline') || lower.includes('unavailable')) {
    throw new Error('Cloud Firestore is currently unreachable (offline). Your local browser save still works.');
  }
  throw new Error(`Cloud ${operationType} failed: ${raw}`);
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));
  try {
    await probe();
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Retry once after a brief pause in case the initial handshake stalled
      await new Promise((resolve) => setTimeout(resolve, 2500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await probe();
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration (client is offline).');
        }
      }
    }
  }
}

export async function consumeAuthRedirect(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch (err) {
    console.error('Firebase redirect sign-in error:', err);
    throw err;
  }
}

export function isElectronApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.corpsDesktop?.isDesktop || window.electronAPI?.isDesktop) return true;
  if (typeof navigator !== 'undefined' && navigator.userAgent.toLowerCase().includes('electron')) {
    return true;
  }
  return false;
}

function formatGoogleAuthError(err: unknown): Error {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  if (code === 'auth/popup-blocked') {
    return new Error('Google Sign-In popup was blocked by your browser. Allow popups for this site and try again.');
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'unknown';
    return new Error(`Sign-in blocked: "${host}" is not in Firebase Auth Authorized Domains.`);
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Google Sign-In failed: network request failed. Check your internet connection.');
  }
  const msg = err instanceof Error ? err.message : String(err);
  return new Error(code ? `Google Sign-In failed (${code}): ${msg}` : `Google Sign-In failed: ${msg}`);
}

function generateAuthSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
}

export const AUTH_RELAY_URL = (
  import.meta.env.VITE_AUTH_RELAY_URL || 'https://corpscalculator.ai.studio'
).replace(/\/+$/, '');

export interface DesktopCredentialPayload {
  idToken: string | null;
  accessToken: string | null;
}

export function encodeDesktopLoginToken(payload: DesktopCredentialPayload): string {
  const json = JSON.stringify({
    idToken: payload.idToken ?? null,
    accessToken: payload.accessToken ?? null,
  });
  try {
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return `CORPS1:${btoa(binary)}`;
  } catch {
    return json;
  }
}

export function decodeDesktopLoginToken(rawInput: string): DesktopCredentialPayload {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Paste the Desktop Login Token copied from your browser.');
  }

  let jsonText = trimmed;
  if (!trimmed.startsWith('{')) {
    const b64 = trimmed.startsWith('CORPS1:') ? trimmed.slice('CORPS1:'.length).trim() : trimmed;
    try {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      jsonText = new TextDecoder().decode(bytes);
    } catch {
      throw new Error('Invalid Desktop Login Token format. Copy the full token from your browser and try again.');
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid Desktop Login Token JSON. Copy the full token from your browser and try again.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid Desktop Login Token payload.');
  }
  const obj = parsed as { idToken?: unknown; accessToken?: unknown };
  const idToken = typeof obj.idToken === 'string' && obj.idToken.trim() ? obj.idToken.trim() : null;
  const accessToken =
    typeof obj.accessToken === 'string' && obj.accessToken.trim() ? obj.accessToken.trim() : null;
  if (!idToken && !accessToken) {
    throw new Error('Desktop Login Token does not contain a Google credential.');
  }
  return { idToken, accessToken };
}

let cancelActiveElectronPoll: ((reason: 'cancelled' | 'replaced') => void) | null = null;

export function cancelPendingElectronSignIn(): void {
  if (cancelActiveElectronPoll) {
    cancelActiveElectronPoll('cancelled');
    cancelActiveElectronPoll = null;
  }
}

async function pollElectronAuthHandoff(
  sessionId: string,
  timeoutMs = 180_000
): Promise<DesktopCredentialPayload | null> {
  if (cancelActiveElectronPoll) {
    cancelActiveElectronPoll('replaced');
    cancelActiveElectronPoll = null;
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let inFlight = false;

    const cleanup = () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
      if (cancelActiveElectronPoll === abortPoll) {
        cancelActiveElectronPoll = null;
      }
    };

    const abortPoll = (reason: 'cancelled' | 'replaced') => {
      if (settled) return;
      settled = true;
      cleanup();
      if (reason === 'cancelled') {
        resolve(null);
      } else {
        resolve(null);
      }
    };
    cancelActiveElectronPoll = abortPoll;

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Desktop Google Sign-In timed out after 3 minutes. Please try signing in again.'));
    }, timeoutMs);

    const pollOnce = async () => {
      if (settled || inFlight) return;
      inFlight = true;
      try {
        const resp = await fetch(`/__electron-auth?sessionId=${encodeURIComponent(sessionId)}`, {
          cache: 'no-store',
        });
        if (!resp.ok) {
          throw new Error(`Desktop auth handoff check failed (HTTP ${resp.status}).`);
        }
        const data = (await resp.json()) as {
          ready?: boolean;
          idToken?: string | null;
          accessToken?: string | null;
        };
        if (data.ready) {
          if (settled) return;
          settled = true;
          cleanup();
          resolve({
            idToken: data.idToken ?? null,
            accessToken: data.accessToken ?? null,
          });
        }
      } catch (err) {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err instanceof Error ? err : new Error(String(err)));
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void pollOnce();
    }, 1000);
    void pollOnce();
  });
}

export async function openAuthRelayInBrowser(authUrl: string): Promise<void> {
  const bridge = window.corpsDesktop || window.electronAPI;
  if (bridge?.openExternal) {
    const opened = await bridge.openExternal(authUrl);
    if (!opened) {
      throw new Error('Could not open your default web browser for Google Sign-In.');
    }
    return;
  }
  const openResp = await fetch(`/__electron-open-external?url=${encodeURIComponent(authUrl)}`, {
    cache: 'no-store',
  });
  if (!openResp.ok) {
    throw new Error('Could not open your default web browser for Google Sign-In.');
  }
}

export async function signInWithDesktopToken(rawToken: string): Promise<User | null> {
  const { idToken, accessToken } = decodeDesktopLoginToken(rawToken);
  cancelPendingElectronSignIn();
  try {
    const credential = GoogleAuthProvider.credential(idToken ?? null, accessToken ?? null);
    const res = await signInWithCredential(auth, credential);
    void (window.corpsDesktop?.focusWindow?.() ?? window.electronAPI?.focusWindow?.());
    return res.user ?? null;
  } catch (err: unknown) {
    throw formatGoogleAuthError(err);
  }
}

export async function signInWithGooglePopupRaw(): Promise<{
  user: User | null;
  idToken: string | null;
  accessToken: string | null;
}> {
  try {
    let result;
    if (auth.currentUser) {
      try {
        result = await reauthenticateWithPopup(auth.currentUser, googleProvider);
      } catch (reauthErr: unknown) {
        const reauthCode =
          reauthErr && typeof reauthErr === 'object' && 'code' in reauthErr
            ? String((reauthErr as { code?: unknown }).code || '')
            : '';
        if (
          reauthCode === 'auth/popup-closed-by-user' ||
          reauthCode === 'auth/cancelled-popup-request' ||
          reauthCode === 'auth/popup-blocked'
        ) {
          throw reauthErr;
        }
        // Account mismatch or stale session: fall back to fresh signInWithPopup
        result = await signInWithPopup(auth, googleProvider);
      }
    } else {
      result = await signInWithPopup(auth, googleProvider);
    }

    const cred = GoogleAuthProvider.credentialFromResult(result);
    return {
      user: result.user ?? null,
      idToken: cred?.idToken ?? null,
      accessToken: cred?.accessToken ?? null,
    };
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Sign-in popup was closed before completing. Click the button again to retry.');
    }
    throw formatGoogleAuthError(err);
  }
}

export async function signInWithGoogle(opts?: {
  onBrowserOpened?: () => void;
  onWaitingStart?: (authUrl: string) => void;
  onWaitingEnd?: () => void;
}): Promise<User | null> {
  if (isElectronApp()) {
    const localPort =
      typeof window !== 'undefined' && /^\d{1,5}$/.test(window.location.port)
        ? window.location.port
        : '41735';

    const sessionId = generateAuthSessionId();
    const params = new URLSearchParams({
      electronAuth: sessionId,
      electronPort: localPort,
    });
    const authUrl = `${AUTH_RELAY_URL}/?${params.toString()}`;

    opts?.onWaitingStart?.(authUrl);

    try {
      await openAuthRelayInBrowser(authUrl);
      opts?.onBrowserOpened?.();

      const payload = await pollElectronAuthHandoff(sessionId, 180_000);
      if (!payload) {
        // Cancelled or completed via manual paste token
        return null;
      }

      if (!payload.idToken && !payload.accessToken) {
        throw new Error('Browser sign-in returned no Google credential token. Please try again.');
      }

      try {
        const credential = GoogleAuthProvider.credential(
          payload.idToken ?? null,
          payload.accessToken ?? null
        );
        const res = await signInWithCredential(auth, credential);
        void (window.corpsDesktop?.focusWindow?.() ?? window.electronAPI?.focusWindow?.());
        return res.user ?? null;
      } catch (err: unknown) {
        throw formatGoogleAuthError(err);
      }
    } finally {
      opts?.onWaitingEnd?.();
    }
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user ?? null;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    throw formatGoogleAuthError(err);
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export { type User };
