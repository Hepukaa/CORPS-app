import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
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

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user ?? null;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const isDesktop = typeof window !== 'undefined' && Boolean(window.corpsDesktop?.isDesktop);

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }

    if (
      isDesktop &&
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }

    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'unknown';
      throw new Error(`Sign-in blocked: "${host}" is not in Firebase Auth Authorized Domains.`);
    }

    if (code === 'auth/network-request-failed') {
      throw new Error('Google Sign-In failed: network request failed. Check your internet connection.');
    }

    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(code ? `Google Sign-In failed (${code}): ${msg}` : `Google Sign-In failed: ${msg}`);
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export { type User };
