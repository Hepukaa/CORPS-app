import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client is offline).');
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

let cancelActiveElectronPoll: (() => void) | null = null;

async function pollElectronAuthHandoff(
  sessionId: string,
  timeoutMs = 180_000
): Promise<{ idToken: string | null; accessToken: string | null }> {
  if (cancelActiveElectronPoll) {
    cancelActiveElectronPoll();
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

    const abortPoll = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Previous desktop sign-in attempt was replaced by a new one.'));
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

export async function signInWithGooglePopupRaw(): Promise<{
  user: User | null;
  idToken: string | null;
  accessToken: string | null;
}> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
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

const DEFAULT_AUTH_RELAY_URL = 'https://ais-pre-kyp6rptus5knyskrh4xehs-293963305593.us-west2.run.app';

export function getAuthRelayOrigin(fallbackOrigin: string): string {
  const rawEnv = import.meta.env.VITE_AUTH_RELAY_URL;
  if (typeof rawEnv === 'string') {
    const trimmed = rawEnv.trim().replace(/\/+$/, '');
    if (!trimmed) return fallbackOrigin;
    if (trimmed.includes('YOUR-PUBLISHED-URL')) return DEFAULT_AUTH_RELAY_URL || fallbackOrigin;
    return trimmed;
  }
  return DEFAULT_AUTH_RELAY_URL || fallbackOrigin;
}

export async function signInWithGoogle(opts?: {
  onBrowserOpened?: () => void;
}): Promise<User | null> {
  if (isElectronApp()) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const localPort = typeof window !== 'undefined' ? window.location.port : '';
    if (!origin.startsWith('http://localhost:') && !origin.startsWith('http://127.0.0.1:')) {
      throw new Error(
        `Desktop sign-in requires the local localhost server (current origin: ${origin || 'unknown'}).`
      );
    }
    if (!/^\d{1,5}$/.test(localPort)) {
      throw new Error('Could not determine local desktop server port for Google Sign-In handoff.');
    }

    const sessionId = generateAuthSessionId();
    const relayOrigin = getAuthRelayOrigin(origin);
    const params = new URLSearchParams({
      electronAuth: sessionId,
      electronPort: localPort,
    });
    const authUrl = `${relayOrigin}/?${params.toString()}`;
    const bridge = window.corpsDesktop || window.electronAPI;

    if (bridge?.openExternal) {
      const opened = await bridge.openExternal(authUrl);
      if (!opened) {
        throw new Error('Could not open your default web browser for Google Sign-In.');
      }
    } else {
      const openResp = await fetch(`/__electron-open-external?url=${encodeURIComponent(authUrl)}`, {
        cache: 'no-store',
      });
      if (!openResp.ok) {
        throw new Error('Could not open your default web browser for Google Sign-In.');
      }
    }

    opts?.onBrowserOpened?.();

    const { idToken, accessToken } = await pollElectronAuthHandoff(sessionId, 180_000);
    if (!idToken && !accessToken) {
      throw new Error('Browser sign-in returned no Google credential token. Please try again.');
    }

    try {
      const credential = GoogleAuthProvider.credential(idToken ?? null, accessToken ?? null);
      const res = await signInWithCredential(auth, credential);
      void (window.corpsDesktop?.focusWindow?.() ?? window.electronAPI?.focusWindow?.());
      return res.user ?? null;
    } catch (err: unknown) {
      throw formatGoogleAuthError(err);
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
