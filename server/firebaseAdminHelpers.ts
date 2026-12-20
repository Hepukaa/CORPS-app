import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SUPER_ADMIN_EMAILS = new Set([
  'taisilvester@gmail.com',
  'vanessa.a.wallon@gmail.com',
]);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function readFirebaseConfig(): FirebaseAppletConfig {
  const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

let cachedApp: App | null = null;

function getAdminApp(): { app: App; cfg: FirebaseAppletConfig } {
  const cfg = readFirebaseConfig();
  if (!cfg.projectId || cfg.projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not configured.');
  }
  if (!cachedApp) {
    cachedApp = getApps().length ? getApp() : initializeApp({ projectId: cfg.projectId });
  }
  return { app: cachedApp, cfg };
}

export function getAdminFirestore() {
  const { app, cfg } = getAdminApp();
  const dbId = cfg.firestoreDatabaseId?.trim();
  if (dbId && dbId !== '(default)') {
    return getFirestore(app, dbId);
  }
  return getFirestore(app);
}

export interface AdminAuthCaller {
  uid: string;
  email: string;
  isSuperAdmin: boolean;
  isStaff: boolean;
  roleLabel: string;
}

export async function verifyAdminStaffCaller(idToken: string): Promise<AdminAuthCaller | null> {
  const { app } = getAdminApp();
  const auth = getAuth(app);
  const decoded = await auth.verifyIdToken(idToken);
  const email = (decoded.email || '').trim().toLowerCase();
  if (!decoded.email_verified || !email) {
    return null;
  }
  if (SUPER_ADMIN_EMAILS.has(email)) {
    return {
      uid: decoded.uid,
      email,
      isSuperAdmin: true,
      isStaff: true,
      roleLabel: 'Super Admin',
    };
  }
  try {
    const db = getAdminFirestore();
    const snap = await db.collection('admin_accounts').doc(decoded.uid).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};
    if (data.active !== true) return null;
    return {
      uid: decoded.uid,
      email,
      isSuperAdmin: false,
      isStaff: true,
      roleLabel:
        data.preset === 'administrator'
          ? 'Administrator'
          : data.preset === 'moderator'
            ? 'Moderator'
            : 'Custom Staff',
    };
  } catch (err) {
    // If IAM datastore.viewer is missing for verifying non-super-admin staff, bubble up clearly
    throw err;
  }
}

export interface AdminAuthUserSummary {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  emailVerified: boolean;
  disabled: boolean;
  creationTimeMs: number;
  lastSignInTimeMs: number;
}

export function isIamPermissionError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '').toLowerCase();
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '').toLowerCase() : '';
  return (
    code.includes('permission-denied') ||
    code.includes('insufficient-permission') ||
    code.includes('auth/insufficient-permission') ||
    msg.includes('permission_denied') ||
    msg.includes('permission denied') ||
    msg.includes('insufficient permission') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('could not load the default credentials') ||
    msg.includes('http 403') ||
    msg.includes('status code 403')
  );
}

export async function listAllFirebaseAuthUsers(maxPages = 5): Promise<AdminAuthUserSummary[]> {
  const { app } = getAdminApp();
  const auth = getAuth(app);
  const users: AdminAuthUserSummary[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < maxPages; page++) {
    const res = await auth.listUsers(1000, pageToken);
    for (const u of res.users) {
      users.push({
        uid: u.uid,
        email: u.email || '',
        displayName: u.displayName || (u.email ? u.email.split('@')[0] : 'Player'),
        photoUrl: u.photoURL && /^https:\/\//i.test(u.photoURL) ? u.photoURL : '',
        emailVerified: Boolean(u.emailVerified),
        disabled: Boolean(u.disabled),
        creationTimeMs: u.metadata?.creationTime ? Date.parse(u.metadata.creationTime) || 0 : 0,
        lastSignInTimeMs: u.metadata?.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) || 0 : 0,
      });
    }
    if (!res.pageToken) break;
    pageToken = res.pageToken;
  }

  return users.sort((a, b) => Math.max(b.lastSignInTimeMs, b.creationTimeMs) - Math.max(a.lastSignInTimeMs, a.creationTimeMs));
}
