import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType, withFirestoreTimeout } from './firebase';
import { buildSyncedDiscordCharactersPayload } from './discordFoundation';
import { sanitizeCharDocId } from './discordLinkStore';
import {
  getPayloadSystem,
  toSpaceTimeRecordFromCloud,
  type SavedCharacterRecord,
} from './storage';

export const SUPER_ADMIN_EMAILS: readonly string[] = [
  'taisilvester@gmail.com',
  'vanessa.a.wallon@gmail.com',
];

export type AdminPreset = 'moderator' | 'administrator' | 'custom';

export interface AdminPermissions {
  canViewAccounts: boolean;
  canWarnUsers: boolean;
  canTimeoutMessages: boolean;
  canBanSocial: boolean;
  canBanCloudUploads: boolean;
  canInspectFiles: boolean;
  canEditFiles: boolean;
}

export const EMPTY_ADMIN_PERMS: AdminPermissions = {
  canViewAccounts: false,
  canWarnUsers: false,
  canTimeoutMessages: false,
  canBanSocial: false,
  canBanCloudUploads: false,
  canInspectFiles: false,
  canEditFiles: false,
};

export const ALL_ADMIN_PERMS: AdminPermissions = {
  canViewAccounts: true,
  canWarnUsers: true,
  canTimeoutMessages: true,
  canBanSocial: true,
  canBanCloudUploads: true,
  canInspectFiles: true,
  canEditFiles: true,
};

export const ADMIN_PRESETS: Record<Exclude<AdminPreset, 'custom'>, AdminPermissions> = {
  moderator: {
    canViewAccounts: false,
    canWarnUsers: true,
    canTimeoutMessages: true,
    canBanSocial: false,
    canBanCloudUploads: false,
    canInspectFiles: false,
    canEditFiles: false,
  },
  administrator: { ...ALL_ADMIN_PERMS },
};

export const ADMIN_PERM_LABELS: Array<{ key: keyof AdminPermissions; label: string; desc: string }> = [
  { key: 'canViewAccounts', label: 'View Emails & UIDs', desc: 'Access user directory emails and account identifiers.' },
  { key: 'canWarnUsers', label: 'Flag / Warn Users', desc: 'Submit warning flags visible to administrators.' },
  { key: 'canTimeoutMessages', label: 'Timeout & Mute Chat/DMs', desc: 'Temporarily time out or block party chat and DMs.' },
  { key: 'canBanSocial', label: 'Social Bans (Parties / Sheets / DMs)', desc: 'Ban users from DMs, parties, and viewing other players’ sheets.' },
  { key: 'canBanCloudUploads', label: 'Ban Cloud Uploads', desc: 'Block saving to cloud (all offline/local tools keep working).' },
  { key: 'canInspectFiles', label: 'Inspect Firestore Files', desc: 'Browse user characters, builds, maps, Discord links, shares, and parties.' },
  { key: 'canEditFiles', label: 'Edit / Force-Sync Files', desc: 'Modify/delete Firestore records and force-sync Discord, shares, and parties.' },
];

export interface AdminAccountRecord extends AdminPermissions {
  uid: string;
  email: string;
  displayName: string;
  preset: AdminPreset;
  active: boolean;
  notes: string;
  grantedByUid: string;
  grantedByEmail: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminRoleContext {
  isSuperAdmin: boolean;
  isStaff: boolean;
  roleLabel: 'Super Admin' | 'Administrator' | 'Moderator' | 'Custom Staff' | 'User';
  perms: AdminPermissions;
  account: AdminAccountRecord | null;
}

export interface UserDirectoryEntry {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  lastSeenAtMs: number;
  updatedAtMs: number;
  discordUsername?: string;
  sources?: string[];
}

export interface UserRestrictionRecord {
  uid: string;
  email: string;
  displayName: string;
  blockMessages: boolean;
  blockDms: boolean;
  blockParties: boolean;
  blockViewSheets: boolean;
  blockCloudUploads: boolean;
  timeoutUntilMs: number;
  reason: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

export type WarningSeverity = 'info' | 'warning' | 'urgent';
export type WarningStatus = 'open' | 'reviewed' | 'dismissed';

export interface UserWarningRecord {
  id: string;
  targetUid: string;
  targetName: string;
  targetEmail: string;
  authorUid: string;
  authorName: string;
  authorRole: string;
  severity: WarningSeverity;
  reason: string;
  status: WarningStatus;
  reviewedByUid: string;
  reviewedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InspectedRawDoc {
  id: string;
  path: string;
  data: Record<string, unknown>;
}

const UTF8_ENCODER = new TextEncoder();

export function utf8Len(s: string): number {
  return UTF8_ENCODER.encode(s).byteLength;
}

function clampStr(raw: unknown, maxLen: number): string {
  const s = String(raw ?? '').trim();
  return s.length <= maxLen ? s : s.slice(0, maxLen);
}

function tsToMs(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isTimeoutActive(r: UserRestrictionRecord | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(r && r.timeoutUntilMs > nowMs);
}

export function isMessagesBlocked(r: UserRestrictionRecord | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(r && (r.blockMessages || r.timeoutUntilMs > nowMs));
}

export function isDmsBlocked(r: UserRestrictionRecord | null | undefined, nowMs = Date.now()): boolean {
  return Boolean(r && (r.blockDms || r.timeoutUntilMs > nowMs));
}

export function hasAnyActiveRestriction(r: UserRestrictionRecord | null | undefined, nowMs = Date.now()): boolean {
  if (!r) return false;
  return (
    r.blockMessages ||
    r.blockDms ||
    r.blockParties ||
    r.blockViewSheets ||
    r.blockCloudUploads ||
    r.timeoutUntilMs > nowMs
  );
}

export function formatTimeoutRemaining(timeoutUntilMs: number, nowMs = Date.now()): string {
  const diff = timeoutUntilMs - nowMs;
  if (diff <= 0) return '';
  const totalMin = Math.ceil(diff / 60_000);
  if (totalMin < 60) return `${totalMin}m left`;
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  return remH > 0 ? `${days}d ${remH}h left` : `${days}d left`;
}

export function emptyAdminContext(): AdminRoleContext {
  return {
    isSuperAdmin: false,
    isStaff: false,
    roleLabel: 'User',
    perms: { ...EMPTY_ADMIN_PERMS },
    account: null,
  };
}

export async function syncMyDirectoryEntry(user: User): Promise<void> {
  if (!user || !user.uid || !user.emailVerified) return;
  const sessionKey = `corps_dir_synced_${user.uid}`;
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionKey) === '1') {
      return;
    }
  } catch {
    // ignore storage errors
  }

  const path = `user_directory/${user.uid}`;
  try {
    const email = clampStr(user.email || '', 160);
    const displayName = clampStr(user.displayName || email.split('@')[0] || 'Player', 80) || 'Player';
    const photoUrl =
      user.photoURL && /^https:\/\//i.test(user.photoURL) && user.photoURL.length <= 512
        ? user.photoURL
        : '';
    await withFirestoreTimeout(
      setDoc(
        doc(db, 'user_directory', user.uid),
        {
          uid: user.uid,
          email,
          displayName,
          photoUrl,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      ),
      10_000,
      'updating directory entry',
    );
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(sessionKey, '1');
      }
    } catch {
      // ignore
    }
  } catch (err) {
    // Best-effort so quota exhaustion or offline never breaks sign-in
    console.warn('[user_directory] skipped:', err);
  }
}

export async function loadMyAdminContext(user: User | null): Promise<AdminRoleContext> {
  if (!user) return emptyAdminContext();
  if (user.emailVerified && isSuperAdminEmail(user.email)) {
    return {
      isSuperAdmin: true,
      isStaff: true,
      roleLabel: 'Super Admin',
      perms: { ...ALL_ADMIN_PERMS },
      account: null,
    };
  }
  const path = `admin_accounts/${user.uid}`;
  try {
    const snap = await withFirestoreTimeout(
      getDoc(doc(db, 'admin_accounts', user.uid)),
      10_000,
      'checking staff permissions',
    );
    if (!snap.exists()) return emptyAdminContext();
    const d = snap.data();
    if (d.active !== true) return emptyAdminContext();
    const account: AdminAccountRecord = {
      uid: String(d.uid || user.uid),
      email: String(d.email || ''),
      displayName: String(d.displayName || 'Staff'),
      preset: (d.preset === 'moderator' || d.preset === 'administrator' ? d.preset : 'custom'),
      active: true,
      canViewAccounts: d.canViewAccounts === true,
      canWarnUsers: d.canWarnUsers === true,
      canTimeoutMessages: d.canTimeoutMessages === true,
      canBanSocial: d.canBanSocial === true,
      canBanCloudUploads: d.canBanCloudUploads === true,
      canInspectFiles: d.canInspectFiles === true,
      canEditFiles: d.canEditFiles === true,
      notes: String(d.notes || ''),
      grantedByUid: String(d.grantedByUid || ''),
      grantedByEmail: String(d.grantedByEmail || ''),
      createdAtMs: tsToMs(d.createdAt),
      updatedAtMs: tsToMs(d.updatedAt),
    };
    const roleLabel: AdminRoleContext['roleLabel'] =
      account.preset === 'administrator'
        ? 'Administrator'
        : account.preset === 'moderator'
          ? 'Moderator'
          : 'Custom Staff';
    return {
      isSuperAdmin: false,
      isStaff: true,
      roleLabel,
      perms: {
        canViewAccounts: account.canViewAccounts,
        canWarnUsers: account.canWarnUsers,
        canTimeoutMessages: account.canTimeoutMessages,
        canBanSocial: account.canBanSocial,
        canBanCloudUploads: account.canBanCloudUploads,
        canInspectFiles: account.canInspectFiles,
        canEditFiles: account.canEditFiles,
      },
      account,
    };
  } catch (err) {
    console.warn(`[${path}] lookup failed:`, err);
    return emptyAdminContext();
  }
}

export async function loadMyRestriction(uid: string | null | undefined): Promise<UserRestrictionRecord | null> {
  if (!uid) return null;
  try {
    const snap = await withFirestoreTimeout(
      getDoc(doc(db, 'user_restrictions', uid)),
      10_000,
      'checking account restrictions',
    );
    if (!snap.exists()) return null;
    return mapRestrictionDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

function mapRestrictionDoc(id: string, d: Record<string, unknown>): UserRestrictionRecord {
  return {
    uid: String(d.uid || id),
    email: String(d.email || ''),
    displayName: String(d.displayName || ''),
    blockMessages: d.blockMessages === true,
    blockDms: d.blockDms === true,
    blockParties: d.blockParties === true,
    blockViewSheets: d.blockViewSheets === true,
    blockCloudUploads: d.blockCloudUploads === true,
    timeoutUntilMs: Number(d.timeoutUntilMs || 0),
    reason: String(d.reason || ''),
    updatedByUid: String(d.updatedByUid || ''),
    updatedByName: String(d.updatedByName || ''),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function listUserDirectory(): Promise<UserDirectoryEntry[]> {
  const path = 'user_directory';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'user_directory'), limit(300))),
      15_000,
      'loading user directory',
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          displayName: String(data.displayName || 'Player'),
          photoUrl: String(data.photoUrl || ''),
          lastSeenAtMs: tsToMs(data.lastSeenAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function discoverAllUsersForAdmin(includeFileOwners: boolean): Promise<UserDirectoryEntry[]> {
  const byUid = new Map<string, UserDirectoryEntry>();
  const touch = (uid: string, patch: Partial<UserDirectoryEntry>, source: string) => {
    const cleanUid = clampStr(uid, 128);
    if (!cleanUid) return;
    const prev = byUid.get(cleanUid);
    const sources = new Set(prev?.sources || []);
    sources.add(source);
    byUid.set(cleanUid, {
      uid: cleanUid,
      email: patch.email || prev?.email || '',
      displayName:
        (patch.displayName && patch.displayName !== 'Player' ? patch.displayName : '') ||
        prev?.displayName ||
        patch.displayName ||
        'Player',
      photoUrl: patch.photoUrl || prev?.photoUrl || '',
      discordUsername: patch.discordUsername || prev?.discordUsername || '',
      lastSeenAtMs: Math.max(prev?.lastSeenAtMs || 0, patch.lastSeenAtMs || 0),
      updatedAtMs: Math.max(prev?.updatedAtMs || 0, patch.updatedAtMs || 0),
      sources: Array.from(sources),
    });
  };

  const tasks: Array<Promise<void>> = [
    listUserDirectory()
      .then((rows) => {
        for (const r of rows) touch(r.uid, r, 'directory');
      })
      .catch(() => {}),
    withFirestoreTimeout(
      getDocs(query(collection(db, 'user_profiles'), limit(500))),
      15_000,
      'listing user profiles',
    )
      .then((snap) => {
        for (const d of snap.docs) {
          const data = d.data();
          touch(
            String(data.id || d.id),
            {
              displayName: String(data.displayName || 'Player'),
              photoUrl: String(data.avatarData || '').startsWith('https://') ? String(data.avatarData) : '',
              discordUsername: String(data.discordUsername || ''),
              updatedAtMs: tsToMs(data.updatedAt),
            },
            'profile',
          );
        }
      })
      .catch(() => {}),
  ];

  if (includeFileOwners) {
    tasks.push(
      withFirestoreTimeout(
        getDocs(query(collection(db, 'parties'), limit(300))),
        15_000,
        'scanning party owners',
      )
        .then((snap) => {
          for (const d of snap.docs) {
            const data = d.data();
            touch(
              String(data.ownerId || ''),
              {
                displayName: String(data.ownerName || 'Player'),
                updatedAtMs: tsToMs(data.updatedAt),
              },
              'party',
            );
          }
        })
        .catch(() => {}),
      withFirestoreTimeout(
        getDocs(query(collection(db, 'char_shares'), limit(300))),
        15_000,
        'scanning share owners',
      )
        .then((snap) => {
          for (const d of snap.docs) {
            const data = d.data();
            touch(
              String(data.ownerId || ''),
              {
                displayName: String(data.ownerName || 'Player'),
                updatedAtMs: tsToMs(data.updatedAt),
              },
              'share',
            );
          }
        })
        .catch(() => {}),
      withFirestoreTimeout(
        getDocs(query(collection(db, 'discord_links'), limit(300))),
        15_000,
        'scanning Discord link owners',
      )
        .then((snap) => {
          for (const d of snap.docs) {
            const data = d.data();
            touch(
              String(data.ownerId || ''),
              {
                discordUsername: String(data.discordUsername || ''),
                updatedAtMs: tsToMs(data.updatedAt),
              },
              'discord',
            );
          }
        })
        .catch(() => {}),
    );
  }

  await Promise.all(tasks);
  return Array.from(byUid.values()).sort(
    (a, b) => Math.max(b.lastSeenAtMs, b.updatedAtMs) - Math.max(a.lastSeenAtMs, a.updatedAtMs),
  );
}

export async function listAdminAccounts(): Promise<AdminAccountRecord[]> {
  const path = 'admin_accounts';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'admin_accounts'), limit(100))),
      15_000,
      'loading admin accounts',
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          email: String(data.email || ''),
          displayName: String(data.displayName || 'Staff'),
          preset: (data.preset === 'moderator' || data.preset === 'administrator' ? data.preset : 'custom') as AdminPreset,
          active: data.active === true,
          canViewAccounts: data.canViewAccounts === true,
          canWarnUsers: data.canWarnUsers === true,
          canTimeoutMessages: data.canTimeoutMessages === true,
          canBanSocial: data.canBanSocial === true,
          canBanCloudUploads: data.canBanCloudUploads === true,
          canInspectFiles: data.canInspectFiles === true,
          canEditFiles: data.canEditFiles === true,
          notes: String(data.notes || ''),
          grantedByUid: String(data.grantedByUid || ''),
          grantedByEmail: String(data.grantedByEmail || ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function upsertAdminAccount(params: {
  actor: User;
  uid: string;
  email: string;
  displayName: string;
  preset: AdminPreset;
  active: boolean;
  perms: AdminPermissions;
  notes: string;
}): Promise<void> {
  const uid = clampStr(params.uid, 128);
  if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
    throw new Error('Invalid user UID format.');
  }
  const path = `admin_accounts/${uid}`;
  try {
    const ref = doc(db, 'admin_accounts', uid);
    const existing = await getDoc(ref);
    await withFirestoreTimeout(
      setDoc(ref, {
        uid,
        email: clampStr(params.email, 160),
        displayName: clampStr(params.displayName || params.email || uid, 80) || 'Staff',
        preset: params.preset,
        active: Boolean(params.active),
        canViewAccounts: Boolean(params.perms.canViewAccounts),
        canWarnUsers: Boolean(params.perms.canWarnUsers),
        canTimeoutMessages: Boolean(params.perms.canTimeoutMessages),
        canBanSocial: Boolean(params.perms.canBanSocial),
        canBanCloudUploads: Boolean(params.perms.canBanCloudUploads),
        canInspectFiles: Boolean(params.perms.canInspectFiles),
        canEditFiles: Boolean(params.perms.canEditFiles),
        notes: clampStr(params.notes, 300),
        grantedByUid: params.actor.uid,
        grantedByEmail: clampStr(params.actor.email || '', 160),
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      15_000,
      'saving admin account',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function removeAdminAccount(uid: string): Promise<void> {
  const path = `admin_accounts/${uid}`;
  try {
    await withFirestoreTimeout(deleteDoc(doc(db, 'admin_accounts', uid)), 15_000, 'removing admin account');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function listAllRestrictions(): Promise<UserRestrictionRecord[]> {
  const path = 'user_restrictions';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'user_restrictions'), limit(200))),
      15_000,
      'loading restrictions',
    );
    return snap.docs.map((d) => mapRestrictionDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function upsertUserRestriction(params: {
  actor: User;
  actorName: string;
  actorCtx: AdminRoleContext;
  targetUid: string;
  targetEmail: string;
  targetName: string;
  existing?: UserRestrictionRecord | null;
  patch: Partial<{
    blockMessages: boolean;
    blockDms: boolean;
    blockParties: boolean;
    blockViewSheets: boolean;
    blockCloudUploads: boolean;
    timeoutUntilMs: number;
    reason: string;
  }>;
}): Promise<void> {
  const uid = clampStr(params.targetUid, 128);
  if (!uid || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
    throw new Error('Invalid target UID.');
  }
  if (uid === params.actor.uid) {
    throw new Error('You cannot restrict yourself.');
  }
  if (isSuperAdminEmail(params.targetEmail)) {
    throw new Error('Super Admins cannot be restricted.');
  }
  if (!params.actorCtx.isSuperAdmin && params.targetUid) {
    // Server rules also block non-super-admins from restricting any active staff member
  }
  const path = `user_restrictions/${uid}`;
  const ref = doc(db, 'user_restrictions', uid);
  const canFull =
    params.actorCtx.isSuperAdmin ||
    (params.actorCtx.perms.canBanSocial && params.actorCtx.perms.canBanCloudUploads);

  try {
    if (params.existing && !canFull) {
      // Narrow updateDoc strictly to keys the actor's role is permitted to change in firestore.rules
      const updates: Record<string, unknown> = {
        reason: clampStr(params.patch.reason ?? params.existing.reason, 500),
        updatedByUid: params.actor.uid,
        updatedByName: clampStr(params.actorName, 80),
        updatedAt: serverTimestamp(),
      };
      if (params.actorCtx.perms.canBanSocial) {
        updates.email = clampStr(params.targetEmail || params.existing.email, 160);
        updates.displayName = clampStr(params.targetName || params.existing.displayName, 80);
        if (params.patch.blockMessages !== undefined) updates.blockMessages = Boolean(params.patch.blockMessages);
        if (params.patch.blockDms !== undefined) updates.blockDms = Boolean(params.patch.blockDms);
        if (params.patch.blockParties !== undefined) updates.blockParties = Boolean(params.patch.blockParties);
        if (params.patch.blockViewSheets !== undefined) updates.blockViewSheets = Boolean(params.patch.blockViewSheets);
        if (params.patch.timeoutUntilMs !== undefined) updates.timeoutUntilMs = Math.max(0, Math.min(4102444800000, Number(params.patch.timeoutUntilMs) || 0));
      } else if (params.actorCtx.perms.canBanCloudUploads) {
        updates.email = clampStr(params.targetEmail || params.existing.email, 160);
        updates.displayName = clampStr(params.targetName || params.existing.displayName, 80);
        if (params.patch.blockCloudUploads !== undefined) updates.blockCloudUploads = Boolean(params.patch.blockCloudUploads);
      } else if (params.actorCtx.perms.canTimeoutMessages) {
        if (params.patch.blockMessages !== undefined) updates.blockMessages = Boolean(params.patch.blockMessages);
        if (params.patch.blockDms !== undefined) updates.blockDms = Boolean(params.patch.blockDms);
        if (params.patch.timeoutUntilMs !== undefined) updates.timeoutUntilMs = Math.max(0, Math.min(4102444800000, Number(params.patch.timeoutUntilMs) || 0));
      }
      await withFirestoreTimeout(updateDoc(ref, updates), 15_000, 'updating user restriction');
      return;
    }

    const prev = params.existing;
    const payload = {
      uid,
      email: clampStr(params.targetEmail || prev?.email || '', 160),
      displayName: clampStr(params.targetName || prev?.displayName || '', 80),
      blockMessages: Boolean(params.patch.blockMessages ?? prev?.blockMessages ?? false),
      blockDms: Boolean(params.patch.blockDms ?? prev?.blockDms ?? false),
      blockParties: Boolean(params.patch.blockParties ?? prev?.blockParties ?? false),
      blockViewSheets: Boolean(params.patch.blockViewSheets ?? prev?.blockViewSheets ?? false),
      blockCloudUploads: Boolean(params.patch.blockCloudUploads ?? prev?.blockCloudUploads ?? false),
      timeoutUntilMs: Math.max(0, Math.min(4102444800000, Number(params.patch.timeoutUntilMs ?? prev?.timeoutUntilMs ?? 0) || 0)),
      reason: clampStr(params.patch.reason ?? prev?.reason ?? '', 500),
      updatedByUid: params.actor.uid,
      updatedByName: clampStr(params.actorName, 80),
      updatedAt: serverTimestamp(),
    };
    await withFirestoreTimeout(setDoc(ref, payload), 15_000, 'saving user restriction');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function clearUserRestriction(uid: string): Promise<void> {
  const path = `user_restrictions/${uid}`;
  try {
    await withFirestoreTimeout(deleteDoc(doc(db, 'user_restrictions', uid)), 15_000, 'clearing restriction');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function listUserWarnings(): Promise<UserWarningRecord[]> {
  const path = 'user_warnings';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'user_warnings'), limit(200))),
      15_000,
      'loading warnings',
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          targetUid: String(data.targetUid || ''),
          targetName: String(data.targetName || ''),
          targetEmail: String(data.targetEmail || ''),
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || ''),
          authorRole: String(data.authorRole || ''),
          severity: (data.severity === 'info' || data.severity === 'urgent' ? data.severity : 'warning') as WarningSeverity,
          reason: String(data.reason || ''),
          status: (data.status === 'reviewed' || data.status === 'dismissed' ? data.status : 'open') as WarningStatus,
          reviewedByUid: String(data.reviewedByUid || ''),
          reviewedByName: String(data.reviewedByName || ''),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function createUserWarning(params: {
  actor: User;
  actorName: string;
  actorRole: string;
  targetUid: string;
  targetName: string;
  targetEmail: string;
  severity: WarningSeverity;
  reason: string;
}): Promise<string> {
  const targetUid = clampStr(params.targetUid, 128);
  const reason = clampStr(params.reason, 500);
  if (!targetUid || !/^[a-zA-Z0-9_-]+$/.test(targetUid)) {
    throw new Error('Invalid target UID.');
  }
  if (targetUid === params.actor.uid) {
    throw new Error('You cannot flag yourself.');
  }
  if (isSuperAdminEmail(params.targetEmail)) {
    throw new Error('Super Admins cannot be flagged.');
  }
  if (!reason) {
    throw new Error('Please enter a warning reason.');
  }
  const id = `warn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `user_warnings/${id}`;
  try {
    await withFirestoreTimeout(
      setDoc(doc(db, 'user_warnings', id), {
        id,
        targetUid,
        targetName: clampStr(params.targetName, 80),
        targetEmail: clampStr(params.targetEmail, 160),
        authorUid: params.actor.uid,
        authorName: clampStr(params.actorName, 80),
        authorRole: clampStr(params.actorRole, 32),
        severity: params.severity,
        reason,
        status: 'open',
        reviewedByUid: '',
        reviewedByName: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      15_000,
      'creating warning',
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function updateUserWarningStatus(params: {
  warningId: string;
  status: WarningStatus;
  reviewer: User;
  reviewerName: string;
}): Promise<void> {
  const path = `user_warnings/${params.warningId}`;
  try {
    await withFirestoreTimeout(
      updateDoc(doc(db, 'user_warnings', params.warningId), {
        status: params.status,
        reviewedByUid: params.reviewer.uid,
        reviewedByName: clampStr(params.reviewerName, 80),
        updatedAt: serverTimestamp(),
      }),
      15_000,
      'updating warning status',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteUserWarning(warningId: string): Promise<void> {
  const path = `user_warnings/${warningId}`;
  try {
    await withFirestoreTimeout(deleteDoc(doc(db, 'user_warnings', warningId)), 15_000, 'deleting warning');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// =============================================================================
// Firestore File Inspector, Repair & Force-Sync (Admin / Super-Admin)
// =============================================================================

export async function adminListUserCharacters(uid: string): Promise<InspectedRawDoc[]> {
  const path = `users/${uid}/characters`;
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'users', uid, 'characters'), limit(150))),
      15_000,
      'listing user characters',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListUserBuilds(uid: string): Promise<InspectedRawDoc[]> {
  const path = `users/${uid}/builds`;
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'users', uid, 'builds'), limit(150))),
      15_000,
      'listing user builds',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListUserMaps(uid: string): Promise<InspectedRawDoc[]> {
  const path = `users/${uid}/maps`;
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'users', uid, 'maps'), limit(100))),
      15_000,
      'listing user maps',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListUserDiscordLinks(uid: string): Promise<InspectedRawDoc[]> {
  const path = 'discord_links';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'discord_links'), where('ownerId', '==', uid), limit(20))),
      15_000,
      'listing user Discord links',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListDiscordCharacters(linkKey: string): Promise<InspectedRawDoc[]> {
  const path = `discord_links/${linkKey}/characters`;
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'discord_links', linkKey, 'characters'), limit(200))),
      15_000,
      'listing Discord characters',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListUserCharShares(uid: string): Promise<InspectedRawDoc[]> {
  const path = 'char_shares';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'char_shares'), where('ownerId', '==', uid), limit(50))),
      15_000,
      'listing user char shares',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminListUserParties(uid: string): Promise<InspectedRawDoc[]> {
  const path = 'parties';
  try {
    const snap = await withFirestoreTimeout(
      getDocs(query(collection(db, 'parties'), where('ownerId', '==', uid), limit(50))),
      15_000,
      'listing user parties',
    );
    return snap.docs.map((d) => ({
      id: d.id,
      path: `${path}/${d.id}`,
      data: d.data(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    throw err;
  }
}

export async function adminUpdateCharacterDoc(
  uid: string,
  charId: string,
  patch: {
    name?: string;
    occupation?: string;
    age?: number;
    folder?: string;
    presencePrivacy?: 'public' | 'viewing_only' | 'hidden';
    payloadJson?: string;
  },
): Promise<void> {
  if (patch.payloadJson !== undefined) {
    JSON.parse(patch.payloadJson); // throws clear SyntaxError if invalid
    if (utf8Len(patch.payloadJson) > 790_000) {
      throw new Error('payloadJson exceeds Firestore character limit (790 KB).');
    }
  }
  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) updates.name = clampStr(patch.name, 100) || 'Unnamed';
  if (patch.occupation !== undefined) updates.occupation = clampStr(patch.occupation, 80);
  if (patch.age !== undefined) updates.age = Math.max(0, Math.min(1_000_000_000, Number(patch.age) || 0));
  if (patch.folder !== undefined) updates.folder = clampStr(patch.folder, 48);
  if (patch.presencePrivacy !== undefined) updates.presencePrivacy = patch.presencePrivacy;
  if (patch.payloadJson !== undefined) updates.payloadJson = patch.payloadJson;

  const path = `users/${uid}/characters/${charId}`;
  try {
    await withFirestoreTimeout(updateDoc(doc(db, 'users', uid, 'characters', charId), updates), 20_000, 'updating character document');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function adminDeleteCharacterDoc(uid: string, charId: string): Promise<void> {
  const path = `users/${uid}/characters/${charId}`;
  try {
    await withFirestoreTimeout(deleteDoc(doc(db, 'users', uid, 'characters', charId)), 15_000, 'deleting character document');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function adminUpdateBuildDoc(
  uid: string,
  buildId: string,
  patch: { name?: string; folder?: string; notes?: string; tl?: number; payload?: Record<string, unknown> },
): Promise<void> {
  const updates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) updates.name = clampStr(patch.name, 100) || 'Build';
  if (patch.folder !== undefined) updates.folder = clampStr(patch.folder, 48);
  if (patch.notes !== undefined) updates.notes = clampStr(patch.notes, 500);
  if (patch.tl !== undefined) updates.tl = Math.max(1, Math.min(20, Number(patch.tl) || 1));
  if (patch.payload !== undefined) updates.payload = patch.payload;
  const path = `users/${uid}/builds/${buildId}`;
  try {
    await withFirestoreTimeout(updateDoc(doc(db, 'users', uid, 'builds', buildId), updates), 20_000, 'updating build document');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function adminDeleteBuildDoc(uid: string, buildId: string): Promise<void> {
  const path = `users/${uid}/builds/${buildId}`;
  try {
    await withFirestoreTimeout(deleteDoc(doc(db, 'users', uid, 'builds', buildId)), 15_000, 'deleting build document');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function adminForceSyncCharacterToDiscord(
  uid: string,
  rawCharDoc: Record<string, unknown>,
): Promise<{ syncedLinks: number; docId: string }> {
  const links = await adminListUserDiscordLinks(uid);
  if (links.length === 0) {
    throw new Error('This user has no linked Discord bot records.');
  }
  const charId = String(rawCharDoc.id || '');
  const payloadJson = String(rawCharDoc.payloadJson || '{}');
  const system = getPayloadSystem(payloadJson);
  const rec: SavedCharacterRecord = {
    id: charId,
    ownerId: uid,
    name: String(rawCharDoc.name || 'Unnamed'),
    occupation: String(rawCharDoc.occupation || ''),
    age: Number(rawCharDoc.age || 0),
    folder: String(rawCharDoc.folder || 'General'),
    presencePrivacy: (rawCharDoc.presencePrivacy as SavedCharacterRecord['presencePrivacy']) || 'public',
    payloadJson,
    createdAtMs: tsToMs(rawCharDoc.createdAt) || Date.now(),
    updatedAtMs: tsToMs(rawCharDoc.updatedAt) || Date.now(),
    storage: 'cloud',
  };

  const corpsRecords = system === 'corps' ? [rec] : [];
  const spaceTimeRecords = system === 'spacetime' ? [toSpaceTimeRecordFromCloud(rec)] : [];
  if (corpsRecords.length === 0 && spaceTimeRecords.length === 0) {
    throw new Error('Only CORPS and SpaceTime characters sync to Discord.');
  }

  const items = await buildSyncedDiscordCharactersPayload({
    userUid: uid,
    corpsRecords,
    spaceTimeRecords,
    includeUnsavedActive: false,
  });
  if (items.length === 0) {
    throw new Error('Could not build a Discord sync payload for this character.');
  }
  const item = items[0];
  const docId = sanitizeCharDocId(item.id, 0);
  let syncedLinks = 0;

  for (const link of links) {
    const linkKey = link.id;
    const ref = doc(db, 'discord_links', linkKey, 'characters', docId);
    const existing = await getDoc(ref);
    const body: Record<string, unknown> = {
      id: docId,
      linkKey,
      ownerId: uid,
      name: clampStr(item.name, 100) || 'Unnamed Character',
      system: item.system === 'CORPS' ? 'CORPS' : 'SpaceTime',
      discordText: String(item.discordText || '').slice(0, 1950),
      embed: item.embed || {},
      rollables: Array.isArray(item.rollables) ? item.rollables.slice(0, 250) : [],
      photoDataUrl:
        typeof item.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:image/') && utf8Len(item.photoDataUrl) <= 750_000
          ? item.photoDataUrl
          : '',
      photoUrl: typeof item.photoUrl === 'string' && /^https:\/\//i.test(item.photoUrl) ? item.photoUrl.slice(0, 2048) : '',
      photoCaption: clampStr(item.photoCaption || '', 160),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (item.system === 'CORPS' && typeof item.corpsStateJson === 'string' && utf8Len(item.corpsStateJson) <= 178_000) {
      body.corpsStateJson = item.corpsStateJson;
    }
    await withFirestoreTimeout(setDoc(ref, body), 20_000, 'force-syncing Discord character');
    syncedLinks++;
  }
  return { syncedLinks, docId };
}

export async function adminForceSyncCharacterToSharesAndParties(
  uid: string,
  rawCharDoc: Record<string, unknown>,
): Promise<{ sharesUpdated: number; partiesUpdated: number }> {
  const charId = String(rawCharDoc.id || '');
  if (!charId) throw new Error('Missing character ID.');
  const shares = await adminListUserCharShares(uid);
  let sharesUpdated = 0;
  for (const sh of shares) {
    const scope = String(sh.data.scope || '');
    const folder = String(sh.data.folder || 'General');
    const targetCharId = String(sh.data.targetCharId || '');
    const charFolder = String(rawCharDoc.folder || 'General');
    const matches =
      scope === 'all' ||
      (scope === 'single' && targetCharId === charId) ||
      (scope === 'folder' && folder === charFolder);
    if (!matches) continue;
    const itemRef = doc(db, 'char_shares', sh.id, 'items', charId);
    const existing = await getDoc(itemRef);
    await withFirestoreTimeout(
      setDoc(itemRef, {
        id: charId,
        shareId: sh.id,
        ownerId: uid,
        ownerName: clampStr(sh.data.ownerName || 'Player', 64),
        name: clampStr(rawCharDoc.name || 'Unnamed', 100),
        occupation: clampStr(rawCharDoc.occupation || '', 80),
        age: Number(rawCharDoc.age || 0),
        folder: clampStr(charFolder, 48),
        presencePrivacy: (rawCharDoc.presencePrivacy as string) || 'public',
        payloadJson: String(rawCharDoc.payloadJson || '{}'),
        createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      20_000,
      'force-syncing character share',
    );
    sharesUpdated++;
  }

  const parties = await adminListUserParties(uid);
  let partiesUpdated = 0;
  for (const p of parties) {
    const memberRef = doc(db, 'parties', p.id, 'members', charId);
    const existing = await getDoc(memberRef);
    if (!existing.exists()) continue;
    await withFirestoreTimeout(
      updateDoc(memberRef, {
        name: clampStr(rawCharDoc.name || 'Unnamed', 100),
        occupation: clampStr(rawCharDoc.occupation || '', 80),
        age: Number(rawCharDoc.age || 0),
        folder: clampStr(rawCharDoc.folder || 'General', 48),
        presencePrivacy: (rawCharDoc.presencePrivacy as string) || 'public',
        payloadJson: String(rawCharDoc.payloadJson || '{}'),
        updatedAt: serverTimestamp(),
      }),
      20_000,
      'force-syncing party member',
    );
    partiesUpdated++;
  }

  return { sharesUpdated, partiesUpdated };
}
