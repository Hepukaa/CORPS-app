import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardList,
  Clock,
  CloudOff,
  Database,
  Eye,
  Gauge,
  HardDrive,
  Lock,
  Megaphone,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  ADMIN_PERM_LABELS,
  ADMIN_PRESETS,
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_CLOUD_LIMITS,
  EMPTY_ADMIN_PERMS,
  SUPER_ADMIN_EMAILS,
  adminDeleteBuildDoc,
  adminDeleteCharacterDoc,
  adminForceSyncCharacterToDiscord,
  adminForceSyncCharacterToSharesAndParties,
  adminListDiscordCharacters,
  adminListUserBuilds,
  adminListUserCharShares,
  adminListUserCharacters,
  adminListUserDiscordLinks,
  adminListUserMaps,
  adminListUserParties,
  adminRecalculateUserStorageUsage,
  adminUpdateBuildDoc,
  adminUpdateCharacterDoc,
  appendAdminAuditLog,
  clearUserRestriction,
  createSystemAnnouncement,
  createUserWarning,
  deleteLegacyAnnouncementConfig,
  deleteSystemAnnouncement,
  deleteUserWarning,
  discoverAllUsersForAdminFull,
  evaluateCloudStorageStatus,
  formatTimeoutRemaining,
  hasAnyActiveRestriction,
  isFeatureTimeoutActive,
  isSuperAdminEmail,
  listAdminAccounts,
  listAdminAuditLogs,
  listAllRestrictions,
  listAllUserStorageUsage,
  listSystemAnnouncements,
  listUserWarnings,
  loadAnnouncementConfig,
  loadCloudLimitsConfig,
  removeAdminAccount,
  saveCloudLimitsConfig,
  subscribeAdminLiveCharacterDoc,
  subscribeAdminUserCharacters,
  subscribeAllAnnouncements,
  updateSystemAnnouncement,
  updateUserWarningStatus,
  upsertAdminAccount,
  upsertUserRestriction,
  utf8Len,
  type AdminAccountRecord,
  type AdminAuditLogRecord,
  type AdminPermissions,
  type AdminPreset,
  type AdminRoleContext,
  type AnnouncementConfig,
  type AnnouncementSeverity,
  type CloudLimitsConfig,
  type InspectedRawDoc,
  type RestrictionFeatureKey,
  type SystemAnnouncementRecord,
  type UserDirectoryEntry,
  type UserRestrictionRecord,
  type UserStorageUsageRecord,
  type UserWarningRecord,
  type WarningSeverity,
  type WarningStatus,
} from '../lib/adminStore';
import { type LivePresenceEntry, type SharedCharacterSnapshot, getPayloadSystem } from '../lib/storage';
import { backdropDismissProps } from '../utils/modalBackdrop';
import { LiveCharacterViewerModal } from './LiveCharacterViewerModal';

interface AdminConsoleModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  userDisplayName: string;
  adminCtx: AdminRoleContext;
  presence?: LivePresenceEntry[];
  onToast: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
  onMyRestrictionChanged?: () => void;
  onConfigChanged?: () => void;
}

type AdminTab = 'users' | 'warnings' | 'files' | 'quotas' | 'comms' | 'admins';
type InspectorSubTab = 'characters' | 'builds' | 'maps' | 'discord' | 'shares' | 'parties';

const TIMEOUT_FEATURES: Array<{
  key: RestrictionFeatureKey;
  label: string;
  field:
    | 'timeoutUntilMs'
    | 'timeoutMessagesUntilMs'
    | 'timeoutDmsUntilMs'
    | 'timeoutPartiesUntilMs'
    | 'timeoutViewSheetsUntilMs'
    | 'timeoutCloudUploadsUntilMs';
}> = [
  { key: 'global', label: 'Global Chat & DMs', field: 'timeoutUntilMs' },
  { key: 'messages', label: 'Party Chat Only', field: 'timeoutMessagesUntilMs' },
  { key: 'dms', label: 'Direct Messages (DMs)', field: 'timeoutDmsUntilMs' },
  { key: 'parties', label: 'Joining / Using Parties', field: 'timeoutPartiesUntilMs' },
  { key: 'viewSheets', label: 'Viewing Other Sheets', field: 'timeoutViewSheetsUntilMs' },
  { key: 'cloudUploads', label: 'Cloud Saves / Uploads', field: 'timeoutCloudUploadsUntilMs' },
];

export const AdminConsoleModal: React.FC<AdminConsoleModalProps> = ({
  open,
  onClose,
  user,
  userDisplayName,
  adminCtx,
  presence = [],
  onToast,
  onMyRestrictionChanged,
  onConfigChanged,
}) => {
  // All active staff (Moderators, Administrators, Super Admins) can see emails & UIDs
  const canViewAccounts = adminCtx.isStaff;
  const canWarn = adminCtx.isSuperAdmin || adminCtx.perms.canWarnUsers;
  const canTimeout = adminCtx.isSuperAdmin || adminCtx.perms.canTimeoutMessages;
  const canBanSocial = adminCtx.isSuperAdmin || adminCtx.perms.canBanSocial;
  const canBanCloud = adminCtx.isSuperAdmin || adminCtx.perms.canBanCloudUploads;
  const canInspectFiles = adminCtx.isSuperAdmin || adminCtx.perms.canInspectFiles;
  const canEditFiles = adminCtx.isSuperAdmin || adminCtx.perms.canEditFiles;
  const canManageQuotas = adminCtx.isSuperAdmin || canBanCloud || canEditFiles;
  const canManageAnnouncement = adminCtx.isStaff;
  const canReviewWarnings =
    adminCtx.isSuperAdmin || canInspectFiles || canBanSocial || canBanCloud;
  const canFullClearRestriction =
    adminCtx.isSuperAdmin || (canBanSocial && canBanCloud);

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([]);
  const [authUsersCount, setAuthUsersCount] = useState(0);
  const [authUsersSynced, setAuthUsersSynced] = useState(false);
  const [iamNotice, setIamNotice] = useState<string | null>(null);

  const [restrictions, setRestrictions] = useState<UserRestrictionRecord[]>([]);
  const [warnings, setWarnings] = useState<UserWarningRecord[]>([]);
  const [admins, setAdmins] = useState<AdminAccountRecord[]>([]);
  const [storageUsages, setStorageUsages] = useState<UserStorageUsageRecord[]>([]);
  const [cloudLimits, setCloudLimits] = useState<CloudLimitsConfig>({ ...DEFAULT_CLOUD_LIMITS });
  const [announcement, setAnnouncement] = useState<AnnouncementConfig>({ ...DEFAULT_ANNOUNCEMENT });
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([]);

  // Users & Moderation tab state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'staff' | 'restricted' | 'flagged' | 'directory'>('all');
  const [manualUid, setManualUid] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [warnSeverity, setWarnSeverity] = useState<WarningSeverity>('warning');
  const [warnReason, setWarnReason] = useState('');
  const [restrictReason, setRestrictReason] = useState('');
  const [timeoutFeature, setTimeoutFeature] = useState<RestrictionFeatureKey>('global');
  const [customTimeoutVal, setCustomTimeoutVal] = useState('2');
  const [customTimeoutUnit, setCustomTimeoutUnit] = useState<'m' | 'h' | 'd'>('h');

  // Selected user's live character list + live modal state
  const [userLiveChars, setUserLiveChars] = useState<InspectedRawDoc[]>([]);
  const [liveCharTarget, setLiveCharTarget] = useState<{
    uid: string;
    charId: string;
    ownerName: string;
    ownerEmail: string;
  } | null>(null);
  const [liveCharSnapshot, setLiveCharSnapshot] = useState<SharedCharacterSnapshot | null>(null);

  // Warnings tab state
  const [warningFilter, setWarningFilter] = useState<'all' | WarningStatus>('open');

  // File inspector state
  const [inspectorUid, setInspectorUid] = useState('');
  const [inspectorSub, setInspectorSub] = useState<InspectorSubTab>('characters');
  const [inspectorDocs, setInspectorDocs] = useState<InspectedRawDoc[]>([]);
  const [discordCharsByLink, setDiscordCharsByLink] = useState<Record<string, InspectedRawDoc[]>>({});
  const [selectedDoc, setSelectedDoc] = useState<InspectedRawDoc | null>(null);
  const [editName, setEditName] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editOccupation, setEditOccupation] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPayloadText, setEditPayloadText] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);

  // Quotas form state
  const [softLimitInput, setSoftLimitInput] = useState('0');
  const [hardLimitInput, setHardLimitInput] = useState('0');
  const [enforceHardLockInput, setEnforceHardLockInput] = useState(false);
  const [quotaAlertMsgInput, setQuotaAlertMsgInput] = useState(DEFAULT_CLOUD_LIMITS.alertMessage);
  const [quotaResetNoteInput, setQuotaResetNoteInput] = useState(DEFAULT_CLOUD_LIMITS.resetNote);
  const [quotaUserSearch, setQuotaUserSearch] = useState('');

  // Announcements & Audit tab state
  const [announcementsList, setAnnouncementsList] = useState<SystemAnnouncementRecord[]>([]);
  const [annSeverityInput, setAnnSeverityInput] = useState<AnnouncementSeverity>('info');
  const [annTitleInput, setAnnTitleInput] = useState('');
  const [annMessageInput, setAnnMessageInput] = useState('');
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [editAnnSeverity, setEditAnnSeverity] = useState<AnnouncementSeverity>('info');
  const [editAnnTitle, setEditAnnTitle] = useState('');
  const [editAnnMessage, setEditAnnMessage] = useState('');
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');

  // Admins tab state (Super Admin only)
  const [adminUidInput, setAdminUidInput] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminNameInput, setAdminNameInput] = useState('');
  const [adminPreset, setAdminPreset] = useState<AdminPreset>('moderator');
  const [adminActive, setAdminActive] = useState(true);
  const [adminNotesInput, setAdminNotesInput] = useState('');
  const [adminPermsInput, setAdminPermsInput] = useState<AdminPermissions>({ ...ADMIN_PRESETS.moderator });
  const [confirmRemoveAdminUid, setConfirmRemoveAdminUid] = useState<string | null>(null);

  const restrictionByUid = useMemo(() => {
    const map = new Map<string, UserRestrictionRecord>();
    for (const r of restrictions) map.set(r.uid, r);
    return map;
  }, [restrictions]);

  const directoryByUid = useMemo(() => {
    const map = new Map<string, UserDirectoryEntry>();
    for (const d of directory) map.set(d.uid, d);
    return map;
  }, [directory]);

  const staffByUid = useMemo(() => {
    const map = new Map<string, AdminAccountRecord>();
    for (const a of admins) {
      if (a.active) map.set(a.uid, a);
    }
    return map;
  }, [admins]);

  const usageByUid = useMemo(() => {
    const map = new Map<string, UserStorageUsageRecord>();
    for (const u of storageUsages) map.set(u.uid, u);
    return map;
  }, [storageUsages]);

  const openWarningCountByUid = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of warnings) {
      if (w.status === 'open' && w.targetUid) {
        map.set(w.targetUid, (map.get(w.targetUid) || 0) + 1);
      }
    }
    return map;
  }, [warnings]);

  const getTargetProtectionReason = (targetUid: string, targetEmail: string): string | null => {
    if (!targetUid) return null;
    if (targetUid === user.uid) {
      return 'You cannot flag, time out, or restrict your own account.';
    }
    const resolvedEmail = targetEmail || directoryByUid.get(targetUid)?.email || '';
    if (isSuperAdminEmail(resolvedEmail)) {
      return 'Protected Super Admin account — flagging, timeouts, and restrictions are disabled.';
    }
    if (!adminCtx.isSuperAdmin && staffByUid.has(targetUid)) {
      return 'Protected staff account — Admins and Moderators cannot flag, time out, or restrict each other.';
    }
    return null;
  };

  const refreshCoreData = async () => {
    if (!open || !adminCtx.isStaff) return;
    setLoading(true);
    try {
      const tasks: Array<Promise<void>> = [
        discoverAllUsersForAdminFull()
          .then((res) => {
            setDirectory(res.users);
            setAuthUsersCount(res.authUsersCount);
            setAuthUsersSynced(res.authUsersSynced);
            setIamNotice(res.iamNotice);
          })
          .catch(() => {}),
        listAllRestrictions().then(setRestrictions).catch(() => {}),
        listUserWarnings().then(setWarnings).catch(() => {}),
        listAdminAccounts().then(setAdmins).catch(() => {}),
        listAllUserStorageUsage().then(setStorageUsages).catch(() => {}),
        loadCloudLimitsConfig()
          .then((cfg) => {
            setCloudLimits(cfg);
            setSoftLimitInput(String(cfg.softLimitKb || 0));
            setHardLimitInput(String(cfg.hardLimitKb || 0));
            setEnforceHardLockInput(Boolean(cfg.enforceHardLock));
            setQuotaAlertMsgInput(cfg.alertMessage || DEFAULT_CLOUD_LIMITS.alertMessage);
            setQuotaResetNoteInput(cfg.resetNote || DEFAULT_CLOUD_LIMITS.resetNote);
          })
          .catch(() => {}),
        loadAnnouncementConfig()
          .then((ann) => {
            setAnnouncement(ann);
          })
          .catch(() => {}),
        listSystemAnnouncements(false).then(setAnnouncementsList).catch(() => {}),
        listAdminAuditLogs(150).then(setAuditLogs).catch(() => {}),
      ];
      await Promise.all(tasks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      refreshCoreData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, adminCtx.isStaff, adminCtx.isSuperAdmin]);

  useEffect(() => {
    if (!open || !adminCtx.isStaff) return;
    const unsub = subscribeAllAnnouncements(setAnnouncementsList);
    return unsub;
  }, [open, adminCtx.isStaff]);

  // Real-time subscription to selected user's characters when moderating
  useEffect(() => {
    if (!open || !adminCtx.isStaff || !selectedUid) {
      setUserLiveChars([]);
      return;
    }
    const unsub = subscribeAdminUserCharacters(
      selectedUid,
      (docs) => setUserLiveChars(docs),
      () => setUserLiveChars([]),
    );
    return () => unsub();
  }, [open, adminCtx.isStaff, selectedUid]);

  // Real-time subscription to currently inspected live character sheet
  useEffect(() => {
    if (!open || !liveCharTarget) {
      setLiveCharSnapshot(null);
      return;
    }
    const unsub = subscribeAdminLiveCharacterDoc(
      liveCharTarget.uid,
      liveCharTarget.charId,
      liveCharTarget.ownerName,
      (snap) => {
        if (!snap) {
          onToast('Character document was deleted or no longer exists.', 'info');
          setLiveCharTarget(null);
          setLiveCharSnapshot(null);
          return;
        }
        setLiveCharSnapshot(snap);
      },
      (err) => {
        onToast(`Live sheet stream error: ${err.message}`, 'err');
      },
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, liveCharTarget?.uid, liveCharTarget?.charId]);

  const allKnownUsers = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        email: string;
        displayName: string;
        discordUsername: string;
        lastSeenAtMs: number;
        sources: string[];
      }
    >();
    const mergeUser = (entry: {
      uid: string;
      email?: string;
      displayName?: string;
      discordUsername?: string;
      lastSeenAtMs?: number;
      sources?: string[];
    }) => {
      if (!entry.uid) return;
      const prev = map.get(entry.uid);
      const srcSet = new Set<string>(prev?.sources || []);
      for (const s of entry.sources || []) srcSet.add(s);
      const isGenericName = (val: string | undefined, uidStr: string) => {
        const t = String(val || '').trim();
        return (
          !t ||
          t === uidStr ||
          /^(player|gm|operative|staff|discorduser|anonymous|user|unknown)$/i.test(t)
        );
      };
      const resolvedEmail = prev?.email || entry.email || '';
      const nextRaw = String(entry.displayName || '').trim();
      const prevRaw = String(prev?.displayName || '').trim();
      const resolvedName =
        (!isGenericName(prevRaw, entry.uid) ? prevRaw : '') ||
        (!isGenericName(nextRaw, entry.uid) ? nextRaw : '') ||
        (resolvedEmail ? resolvedEmail.split('@')[0] : '') ||
        prev?.discordUsername ||
        entry.discordUsername ||
        prevRaw ||
        nextRaw ||
        'Player';
      map.set(entry.uid, {
        uid: entry.uid,
        email: resolvedEmail,
        displayName: resolvedName,
        discordUsername: prev?.discordUsername || entry.discordUsername || '',
        lastSeenAtMs: Math.max(prev?.lastSeenAtMs || 0, entry.lastSeenAtMs || 0),
        sources: Array.from(srcSet),
      });
    };

    for (const d of directory) {
      mergeUser({
        uid: d.uid,
        email: d.email,
        displayName: d.displayName || 'Player',
        discordUsername: d.discordUsername || '',
        lastSeenAtMs: d.lastSeenAtMs,
        sources: d.sources && d.sources.length > 0 ? d.sources : ['directory'],
      });
    }
    for (const a of admins) {
      mergeUser({
        uid: a.uid,
        email: a.email,
        displayName: a.displayName || a.email || a.uid,
        lastSeenAtMs: a.updatedAtMs,
        sources: ['staff'],
      });
    }
    for (const r of restrictions) {
      mergeUser({
        uid: r.uid,
        email: r.email,
        displayName: r.displayName || r.uid,
        lastSeenAtMs: r.updatedAtMs,
        sources: ['restricted'],
      });
    }
    for (const w of warnings) {
      if (!w.targetUid) continue;
      mergeUser({
        uid: w.targetUid,
        email: w.targetEmail,
        displayName: w.targetName || w.targetUid,
        lastSeenAtMs: w.createdAtMs,
        sources: ['flagged'],
      });
    }
    return Array.from(map.values()).sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs);
  }, [directory, admins, restrictions, warnings]);

  const userFilterCounts = useMemo(() => {
    let staff = 0;
    let restricted = 0;
    let flagged = 0;
    let inDirectory = 0;
    for (const u of allKnownUsers) {
      if (isSuperAdminEmail(u.email) || staffByUid.has(u.uid)) staff += 1;
      if (hasAnyActiveRestriction(restrictionByUid.get(u.uid))) restricted += 1;
      if ((openWarningCountByUid.get(u.uid) || 0) > 0) flagged += 1;
      if (directoryByUid.has(u.uid)) inDirectory += 1;
    }
    return {
      all: allKnownUsers.length,
      staff,
      restricted,
      flagged,
      directory: inDirectory,
    };
  }, [allKnownUsers, staffByUid, restrictionByUid, openWarningCountByUid, directoryByUid]);

  const knownUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return allKnownUsers.filter((u) => {
      if (userFilter === 'staff' && !(isSuperAdminEmail(u.email) || staffByUid.has(u.uid))) {
        return false;
      }
      if (userFilter === 'restricted' && !hasAnyActiveRestriction(restrictionByUid.get(u.uid))) {
        return false;
      }
      if (userFilter === 'flagged' && (openWarningCountByUid.get(u.uid) || 0) === 0) {
        return false;
      }
      if (userFilter === 'directory' && !directoryByUid.has(u.uid)) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.discordUsername.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [
    allKnownUsers,
    userFilter,
    userSearch,
    staffByUid,
    restrictionByUid,
    openWarningCountByUid,
    directoryByUid,
  ]);

  const selectedTarget = useMemo(() => {
    if (!selectedUid) return null;
    const d = directoryByUid.get(selectedUid);
    const a = staffByUid.get(selectedUid);
    const r = restrictionByUid.get(selectedUid);
    const w = warnings.find((x) => x.targetUid === selectedUid);
    const email = d?.email || a?.email || r?.email || w?.targetEmail || '';
    const isGeneric = (val: string | undefined) =>
      !val ||
      val === selectedUid ||
      /^(player|gm|operative|staff|discorduser|anonymous|user|unknown)$/i.test(val.trim());
    const displayName =
      (!isGeneric(d?.displayName) ? d?.displayName : '') ||
      (!isGeneric(a?.displayName) ? a?.displayName : '') ||
      (!isGeneric(r?.displayName) ? r?.displayName : '') ||
      (!isGeneric(w?.targetName) ? w?.targetName : '') ||
      (email ? email.split('@')[0] : '') ||
      selectedUid;
    return {
      uid: selectedUid,
      email,
      displayName,
      discordUsername: d?.discordUsername || '',
      sources: d?.sources || [],
      restriction: r || null,
      staffRecord: a || null,
      usage: usageByUid.get(selectedUid) || null,
      protectionReason: getTargetProtectionReason(selectedUid, email),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUid, directoryByUid, staffByUid, restrictionByUid, warnings, usageByUid, adminCtx.isSuperAdmin, user.uid]);

  useEffect(() => {
    setRestrictReason(selectedTarget?.restriction?.reason || '');
  }, [selectedTarget?.uid, selectedTarget?.restriction?.reason]);

  const openWarningsCount = useMemo(
    () => warnings.filter((w) => w.status === 'open').length,
    [warnings],
  );

  const filteredWarnings = useMemo(() => {
    if (warningFilter === 'all') return warnings;
    return warnings.filter((w) => w.status === warningFilter);
  }, [warnings, warningFilter]);

  const openLiveSheet = (uid: string, charId: string, ownerName: string, ownerEmail: string, charName: string) => {
    setLiveCharTarget({ uid, charId, ownerName, ownerEmail });
    void appendAdminAuditLog({
      actor: user,
      actorName: userDisplayName,
      actorRole: adminCtx.roleLabel,
      action: 'inspect_live_sheet',
      targetUid: uid,
      targetName: ownerName,
      summary: `Opened live read-only view for sheet "${charName}" (${charId})`,
    });
  };

  const loadInspectorCollection = async (uid: string, sub: InspectorSubTab, autoSelectCharId?: string) => {
    const cleanUid = uid.trim();
    if (!cleanUid) {
      onToast('Pick a user or paste a UID first.', 'err');
      return;
    }
    setLoading(true);
    setSelectedDoc(null);
    setConfirmDeleteDocId(null);
    try {
      let docs: InspectedRawDoc[] = [];
      if (sub === 'characters') docs = await adminListUserCharacters(cleanUid);
      else if (sub === 'builds') docs = await adminListUserBuilds(cleanUid);
      else if (sub === 'maps') docs = await adminListUserMaps(cleanUid);
      else if (sub === 'discord') {
        docs = await adminListUserDiscordLinks(cleanUid);
        const charMap: Record<string, InspectedRawDoc[]> = {};
        for (const link of docs) {
          charMap[link.id] = await adminListDiscordCharacters(link.id).catch(() => []);
        }
        setDiscordCharsByLink(charMap);
      } else if (sub === 'shares') docs = await adminListUserCharShares(cleanUid);
      else if (sub === 'parties') docs = await adminListUserParties(cleanUid);
      setInspectorDocs(docs);
      if (autoSelectCharId) {
        const match = docs.find((d) => d.id === autoSelectCharId);
        if (match) selectDocForEdit(match);
      }
      if (docs.length === 0) onToast(`No ${sub} found for this user.`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load Firestore docs.', 'err');
      setInspectorDocs([]);
    } finally {
      setLoading(false);
    }
  };

  const selectDocForEdit = (docItem: InspectedRawDoc) => {
    setSelectedDoc(docItem);
    setConfirmDeleteDocId(null);
    const d = docItem.data;
    setEditName(String(d.name || d.title || ''));
    setEditFolder(String(d.folder || ''));
    setEditOccupation(String(d.occupation || ''));
    setEditNotes(String(d.notes || ''));
    if (typeof d.payloadJson === 'string') {
      try {
        setEditPayloadText(JSON.stringify(JSON.parse(d.payloadJson), null, 2));
      } catch {
        setEditPayloadText(d.payloadJson);
      }
    } else if (d.payload && typeof d.payload === 'object') {
      setEditPayloadText(JSON.stringify(d.payload, null, 2));
    } else {
      setEditPayloadText(JSON.stringify(d, null, 2));
    }
  };

  const handleWarnSubmit = async () => {
    if (!selectedTarget) return;
    const protection = getTargetProtectionReason(selectedTarget.uid, selectedTarget.email);
    if (protection) {
      onToast(protection, 'err');
      return;
    }
    if (!warnReason.trim()) {
      onToast('Enter a reason for the warning flag.', 'err');
      return;
    }
    setBusyMsg('Submitting warning…');
    try {
      await createUserWarning({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        targetUid: selectedTarget.uid,
        targetName: selectedTarget.displayName,
        targetEmail: selectedTarget.email,
        severity: warnSeverity,
        reason: warnReason.trim(),
      });
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'flag_user',
        targetUid: selectedTarget.uid,
        targetName: selectedTarget.displayName,
        summary: `Flagged (${warnSeverity}): ${warnReason.trim()}`,
      });
      setWarnReason('');
      onToast(`Flagged ${selectedTarget.displayName} for admin review.`, 'ok');
      setWarnings(await listUserWarnings());
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create warning.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleToggleRestriction = async (
    field:
      | 'blockMessages'
      | 'blockDms'
      | 'blockParties'
      | 'blockViewSheets'
      | 'blockCloudUploads'
      | 'forceCloudLock',
    nextVal: boolean,
  ) => {
    if (!selectedTarget) return;
    const protection = getTargetProtectionReason(selectedTarget.uid, selectedTarget.email);
    if (protection) {
      onToast(protection, 'err');
      return;
    }
    setBusyMsg('Updating restriction…');
    try {
      await upsertUserRestriction({
        actor: user,
        actorName: userDisplayName,
        actorCtx: adminCtx,
        targetUid: selectedTarget.uid,
        targetEmail: selectedTarget.email,
        targetName: selectedTarget.displayName,
        existing: selectedTarget.restriction,
        patch: {
          [field]: nextVal,
          reason: restrictReason.trim() || selectedTarget.restriction?.reason || '',
        },
      });
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'update_restriction',
        targetUid: selectedTarget.uid,
        targetName: selectedTarget.displayName,
        summary: `${field} = ${nextVal ? 'ENABLED' : 'LIFTED'}${restrictReason.trim() ? ` (${restrictReason.trim()})` : ''}`,
      });
      setRestrictions(await listAllRestrictions());
      onMyRestrictionChanged?.();
      onToast(`${field} ${nextVal ? 'enabled' : 'lifted'} for ${selectedTarget.displayName}.`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update restriction.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSetFeatureTimeout = async (feature: RestrictionFeatureKey, durationMs: number) => {
    if (!selectedTarget) return;
    const protection = getTargetProtectionReason(selectedTarget.uid, selectedTarget.email);
    if (protection) {
      onToast(protection, 'err');
      return;
    }
    const meta = TIMEOUT_FEATURES.find((f) => f.key === feature) || TIMEOUT_FEATURES[0];
    setBusyMsg(durationMs > 0 ? 'Applying timeout…' : 'Clearing timeout…');
    try {
      await upsertUserRestriction({
        actor: user,
        actorName: userDisplayName,
        actorCtx: adminCtx,
        targetUid: selectedTarget.uid,
        targetEmail: selectedTarget.email,
        targetName: selectedTarget.displayName,
        existing: selectedTarget.restriction,
        patch: {
          [meta.field]: durationMs > 0 ? Date.now() + durationMs : 0,
          reason: restrictReason.trim() || selectedTarget.restriction?.reason || '',
        },
      });
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'set_timeout',
        targetUid: selectedTarget.uid,
        targetName: selectedTarget.displayName,
        summary:
          durationMs > 0
            ? `${meta.label} timed out for ${Math.round(durationMs / 60_000)}m`
            : `Cleared ${meta.label} timeout`,
      });
      setRestrictions(await listAllRestrictions());
      onMyRestrictionChanged?.();
      onToast(
        durationMs > 0
          ? `${meta.label} timeout applied to ${selectedTarget.displayName}.`
          : `${meta.label} timeout cleared.`,
        'ok',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update timeout.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleApplyCustomTimeout = () => {
    const val = Number(customTimeoutVal);
    if (!Number.isFinite(val) || val <= 0) {
      onToast('Enter a positive duration number.', 'err');
      return;
    }
    const mult = customTimeoutUnit === 'm' ? 60_000 : customTimeoutUnit === 'h' ? 3_600_000 : 86_400_000;
    const ms = Math.min(365 * 86_400_000, Math.round(val * mult));
    void handleSetFeatureTimeout(timeoutFeature, ms);
  };

  const handleClearAllRestrictions = async () => {
    if (!selectedTarget) return;
    const protection = getTargetProtectionReason(selectedTarget.uid, selectedTarget.email);
    if (protection) {
      onToast(protection, 'err');
      return;
    }
    setBusyMsg('Clearing restrictions…');
    try {
      await clearUserRestriction(selectedTarget.uid);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'clear_all_restrictions',
        targetUid: selectedTarget.uid,
        targetName: selectedTarget.displayName,
        summary: 'Cleared all timeouts and blocks',
      });
      setRestrictions(await listAllRestrictions());
      onMyRestrictionChanged?.();
      onToast(`Cleared all restrictions for ${selectedTarget.displayName}.`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to clear restrictions.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSaveDocChanges = async () => {
    if (!selectedDoc || !canEditFiles) return;
    setBusyMsg('Saving Firestore document…');
    try {
      if (inspectorSub === 'characters') {
        const parsed = JSON.parse(editPayloadText);
        const compacted = JSON.stringify(parsed);
        await adminUpdateCharacterDoc(inspectorUid.trim(), selectedDoc.id, {
          name: editName,
          occupation: editOccupation,
          folder: editFolder,
          payloadJson: compacted,
        });
      } else if (inspectorSub === 'builds') {
        const parsed = JSON.parse(editPayloadText);
        await adminUpdateBuildDoc(inspectorUid.trim(), selectedDoc.id, {
          name: editName,
          folder: editFolder,
          notes: editNotes,
          payload: parsed,
        });
      } else {
        onToast('Direct editing is enabled for Characters and Builds.', 'info');
        return;
      }
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'edit_firestore_doc',
        targetUid: inspectorUid.trim(),
        targetName: editName || selectedDoc.id,
        summary: `Edited ${selectedDoc.path}`,
      });
      onToast('Firestore document updated.', 'ok');
      await loadInspectorCollection(inspectorUid, inspectorSub);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save document.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDeleteSelectedDoc = async () => {
    if (!selectedDoc || !canEditFiles) return;
    setBusyMsg('Deleting document…');
    try {
      if (inspectorSub === 'characters') {
        await adminDeleteCharacterDoc(inspectorUid.trim(), selectedDoc.id);
      } else if (inspectorSub === 'builds') {
        await adminDeleteBuildDoc(inspectorUid.trim(), selectedDoc.id);
      } else {
        onToast('Delete is supported for Characters and Builds here.', 'info');
        return;
      }
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'delete_firestore_doc',
        targetUid: inspectorUid.trim(),
        targetName: String(selectedDoc.data.name || selectedDoc.id),
        summary: `Deleted ${selectedDoc.path}`,
      });
      setConfirmDeleteDocId(null);
      setSelectedDoc(null);
      onToast('Document deleted.', 'ok');
      await loadInspectorCollection(inspectorUid, inspectorSub);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete document.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleForceSyncDiscord = async (docItem: InspectedRawDoc) => {
    setBusyMsg('Force-syncing to Discord…');
    try {
      const res = await adminForceSyncCharacterToDiscord(inspectorUid.trim(), docItem.data);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'force_sync_discord',
        targetUid: inspectorUid.trim(),
        targetName: String(docItem.data.name || docItem.id),
        summary: `Force-synced to ${res.syncedLinks} Discord link(s)`,
      });
      onToast(`Synced "${String(docItem.data.name || docItem.id)}" to ${res.syncedLinks} Discord link(s).`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Force-sync to Discord failed.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleForceSyncSharesParties = async (docItem: InspectedRawDoc) => {
    setBusyMsg('Force-syncing shares & parties…');
    try {
      const res = await adminForceSyncCharacterToSharesAndParties(inspectorUid.trim(), docItem.data);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'force_sync_shares_parties',
        targetUid: inspectorUid.trim(),
        targetName: String(docItem.data.name || docItem.id),
        summary: `Updated ${res.sharesUpdated} share(s) and ${res.partiesUpdated} party sheet(s)`,
      });
      onToast(`Updated ${res.sharesUpdated} share(s) and ${res.partiesUpdated} party sheet(s).`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Force-sync failed.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSaveCloudLimits = async () => {
    if (!canManageQuotas) return;
    const soft = Math.max(0, Math.round(Number(softLimitInput) || 0));
    const hard = Math.max(0, Math.round(Number(hardLimitInput) || 0));
    if (hard > 0 && soft > hard) {
      onToast('Soft Limit (KB) should not exceed Hard Limit (KB).', 'err');
      return;
    }
    setBusyMsg('Saving global cloud limits…');
    try {
      const saved = await saveCloudLimitsConfig(user, userDisplayName, {
        softLimitKb: soft,
        hardLimitKb: hard,
        enforceHardLock: enforceHardLockInput,
        alertMessage: quotaAlertMsgInput,
        resetNote: quotaResetNoteInput,
      });
      setCloudLimits(saved);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'update_cloud_limits',
        summary: `Soft=${saved.softLimitKb} KB, Hard=${saved.hardLimitKb} KB, EnforceLock=${saved.enforceHardLock}`,
      });
      onConfigChanged?.();
      onToast('Global cloud storage limits saved.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save cloud limits.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRecalculateUserStorage = async (uid: string, displayName: string) => {
    if (!canInspectFiles) {
      onToast('File inspection permission required to scan cloud usage.', 'err');
      return;
    }
    setBusyMsg(`Calculating cloud bytes for ${displayName}…`);
    try {
      const updated = await adminRecalculateUserStorageUsage(uid);
      setStorageUsages((prev) => {
        const rest = prev.filter((x) => x.uid !== uid);
        return [updated, ...rest].sort((a, b) => b.totalBytes - a.totalBytes);
      });
      onToast(
        `${displayName}: ${(updated.totalBytes / 1024).toFixed(1)} KB across ${updated.docCount} doc(s).`,
        'ok',
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Usage scan failed.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleCreateAnnouncement = async () => {
    if (!canManageAnnouncement) return;
    const cleanMsg = annMessageInput.trim();
    const cleanTitle = annTitleInput.trim();
    if (!cleanMsg && !cleanTitle) {
      onToast('Enter an announcement title or message first.', 'err');
      return;
    }
    setBusyMsg('Publishing announcement…');
    try {
      const created = await createSystemAnnouncement({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        severity: annSeverityInput,
        title: cleanTitle,
        message: cleanMsg || cleanTitle,
        active: true,
      });
      setAnnouncementsList((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      setAnnTitleInput('');
      setAnnMessageInput('');
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'create_announcement',
        summary: `[${created.severity.toUpperCase()}] ${created.title ? `${created.title}: ` : ''}${created.message}`,
      });
      onConfigChanged?.();
      onToast('Announcement published live to all users.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to publish announcement.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleStartEditAnnouncement = (item: SystemAnnouncementRecord) => {
    if (!canManageAnnouncement) return;
    setConfirmDeleteAnnId(null);
    setEditingAnnId(item.id);
    setEditAnnSeverity(item.severity);
    setEditAnnTitle(item.title || '');
    setEditAnnMessage(item.message || '');
  };

  const handleCancelEditAnnouncement = () => {
    setEditingAnnId(null);
    setEditAnnTitle('');
    setEditAnnMessage('');
  };

  const handleSaveEditAnnouncement = async (item: SystemAnnouncementRecord) => {
    if (!canManageAnnouncement) return;
    const cleanTitle = editAnnTitle.trim().slice(0, 120);
    const cleanMsg = editAnnMessage.trim().slice(0, 1200);
    if (!cleanMsg && !cleanTitle) {
      onToast('Enter an announcement title or message first.', 'err');
      return;
    }
    const finalMessage = cleanMsg || cleanTitle;
    setBusyMsg('Saving announcement changes…');
    try {
      await updateSystemAnnouncement(item.id, {
        severity: editAnnSeverity,
        title: cleanTitle,
        message: finalMessage,
      });
      setAnnouncementsList((prev) =>
        prev.map((a) =>
          a.id === item.id
            ? {
                ...a,
                severity: editAnnSeverity,
                title: cleanTitle,
                message: finalMessage,
                updatedAtMs: Date.now(),
              }
            : a,
        ),
      );
      setEditingAnnId(null);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'edit_announcement',
        summary: `Edited (${editAnnSeverity.toUpperCase()}): ${cleanTitle ? `${cleanTitle}: ` : ''}${finalMessage.slice(0, 100)}`,
      });
      onConfigChanged?.();
      onToast('Announcement updated live.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save announcement edits.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleToggleAnnouncementActive = async (item: SystemAnnouncementRecord) => {
    if (!canManageAnnouncement) return;
    setBusyMsg(item.active ? 'Hiding announcement…' : 'Showing announcement…');
    try {
      const nextActive = !item.active;
      await updateSystemAnnouncement(item.id, { active: nextActive });
      setAnnouncementsList((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, active: nextActive, updatedAtMs: Date.now() } : a)),
      );
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: nextActive ? 'show_announcement' : 'hide_announcement',
        summary: `${nextActive ? 'Shown' : 'Hidden'}: ${item.title || item.message.slice(0, 80)}`,
      });
      onConfigChanged?.();
      onToast(nextActive ? 'Announcement is now visible to all users.' : 'Announcement hidden.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update announcement.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDeleteAnnouncement = async (item: SystemAnnouncementRecord) => {
    if (!canManageAnnouncement) return;
    setBusyMsg('Deleting announcement…');
    try {
      await deleteSystemAnnouncement(item.id);
      setAnnouncementsList((prev) => prev.filter((a) => a.id !== item.id));
      setConfirmDeleteAnnId(null);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'delete_announcement',
        summary: `Deleted (${item.severity}): ${item.title || item.message.slice(0, 100)}`,
      });
      onConfigChanged?.();
      onToast('Announcement deleted.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete announcement.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDeleteLegacyAnnouncement = async () => {
    if (!canManageAnnouncement) return;
    setBusyMsg('Removing legacy announcement banner…');
    try {
      await deleteLegacyAnnouncementConfig();
      setAnnouncement({ ...DEFAULT_ANNOUNCEMENT });
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'delete_legacy_announcement',
        summary: `Deleted legacy banner: ${announcement.title || announcement.message || '(empty)'}`,
      });
      onConfigChanged?.();
      onToast('Legacy announcement banner removed.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete legacy banner.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSaveAdmin = async () => {
    if (!adminCtx.isSuperAdmin) return;
    const uid = adminUidInput.trim();
    if (!uid) {
      onToast('Select a user or enter a Firebase UID.', 'err');
      return;
    }
    if (isSuperAdminEmail(adminEmailInput)) {
      onToast('That email is already a hardcoded Super Admin.', 'info');
      return;
    }
    setBusyMsg('Saving staff account…');
    try {
      await upsertAdminAccount({
        actor: user,
        uid,
        email: adminEmailInput.trim(),
        displayName: adminNameInput.trim() || adminEmailInput.trim() || uid,
        preset: adminPreset,
        active: adminActive,
        perms: adminPermsInput,
        notes: adminNotesInput.trim(),
      });
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'save_staff_account',
        targetUid: uid,
        targetName: adminNameInput.trim() || adminEmailInput.trim() || uid,
        summary: `Preset=${adminPreset}, Active=${adminActive}`,
      });
      setAdmins(await listAdminAccounts());
      onToast('Staff account saved.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save staff account.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    if (!adminCtx.isSuperAdmin) return;
    setBusyMsg('Removing staff access…');
    try {
      await removeAdminAccount(uid);
      void appendAdminAuditLog({
        actor: user,
        actorName: userDisplayName,
        actorRole: adminCtx.roleLabel,
        action: 'remove_staff_account',
        targetUid: uid,
        summary: `Removed staff access for UID ${uid}`,
      });
      setConfirmRemoveAdminUid(null);
      setAdmins(await listAdminAccounts());
      onToast('Staff access removed.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove staff account.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const quotaUserRows = useMemo(() => {
    const q = quotaUserSearch.trim().toLowerCase();
    return allKnownUsers
      .map((u) => ({
        user: u,
        usage: usageByUid.get(u.uid) || null,
        restriction: restrictionByUid.get(u.uid) || null,
      }))
      .filter(({ user: u }) => {
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.usage?.totalBytes || 0) - (a.usage?.totalBytes || 0));
  }, [allKnownUsers, usageByUid, restrictionByUid, quotaUserSearch]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.targetName.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q),
    );
  }, [auditLogs, auditSearch]);

  if (!open || !adminCtx.isStaff) return null;

  const payloadBytes = utf8Len(editPayloadText);
  let jsonValid = true;
  if (selectedDoc && (inspectorSub === 'characters' || inspectorSub === 'builds')) {
    try {
      JSON.parse(editPayloadText);
    } catch {
      jsonValid = false;
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Admin and Moderation Console"
      {...backdropDismissProps(onClose)}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Shield className="h-5 w-5 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide">Admin &amp; Moderation Console</h2>
                <span className="rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                  {adminCtx.roleLabel}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--ink-muted)]">
                {userDisplayName} · {allKnownUsers.length} account(s) discovered
                {authUsersSynced ? ` · Firebase Auth Synced (${authUsersCount})` : ''} · Offline local saves always stay available
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {busyMsg && <span className="hidden text-[11px] text-[var(--accent)] sm:inline">{busyMsg}</span>}
            <button
              type="button"
              onClick={refreshCoreData}
              disabled={loading}
              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] disabled:opacity-50"
              title="Refresh all admin data"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)]"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-line)] bg-[var(--bg-well)] px-3 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'users'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Users &amp; Moderation
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('warnings')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'warnings'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Warnings
            {openWarningsCount > 0 && (
              <span className="rounded-full bg-amber-400 px-1.5 py-0 text-[10px] font-bold text-slate-950">
                {openWarningsCount}
              </span>
            )}
          </button>
          {canInspectFiles && (
            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'files'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Firestore Inspector
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('quotas')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'quotas'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
            }`}
          >
            <Gauge className="h-3.5 w-3.5" />
            Cloud Limits &amp; Usage
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('comms')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === 'comms'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
            }`}
          >
            <Megaphone className="h-3.5 w-3.5" />
            Announcements &amp; Audit
            {announcementsList.filter((a) => a.active).length > 0 && (
              <span className="rounded-full bg-[var(--accent-fg)]/20 px-1.5 py-0 text-[10px] font-bold">
                {announcementsList.filter((a) => a.active).length}
              </span>
            )}
          </button>
          {adminCtx.isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admins')}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'admins'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
              }`}
            >
              <UserCog className="h-3.5 w-3.5" />
              Admins &amp; Roles
            </button>
          )}
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--bg-surface)] p-3 sm:p-4">
          {iamNotice && (
            <div className="mb-3 rounded-lg border border-amber-500 bg-[var(--bg-well)] px-3 py-2 text-[11px] text-[var(--ink-main)]">
              <strong className="text-amber-700 dark:text-amber-300">Firebase Auth Server Sync Note:</strong>{' '}
              {iamNotice} Firestore user collections are still fully scanned below.
            </div>
          )}

          {/* ===================== TAB 1: USERS & MODERATION ===================== */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: User list */}
              <div className="flex flex-col gap-2 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    All Accounts ({allKnownUsers.length})
                  </span>
                  <span className="rounded border border-[var(--accent)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                    {authUsersSynced ? 'Auth + Firestore' : 'All Firestore Sources'}
                  </span>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by name, email, Discord, or UID…"
                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-1.5 pl-8 pr-2 text-xs outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'all', label: 'All', count: userFilterCounts.all },
                      { id: 'staff', label: 'Staff', count: userFilterCounts.staff },
                      { id: 'restricted', label: 'Restricted', count: userFilterCounts.restricted },
                      { id: 'flagged', label: 'Flagged', count: userFilterCounts.flagged },
                      { id: 'directory', label: 'Directory', count: userFilterCounts.directory },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserFilter(f.id)}
                      className={`rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                        userFilter === f.id
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      {f.label} ({f.count})
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={manualUid}
                    onChange={(e) => setManualUid(e.target.value)}
                    placeholder="Or paste Firebase UID directly…"
                    className="min-w-0 flex-1 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = manualUid.trim();
                      if (clean) setSelectedUid(clean);
                    }}
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
                  >
                    Select
                  </button>
                </div>
                <div className="max-h-[52vh] space-y-1.5 overflow-y-auto pr-1">
                  {knownUsers.length === 0 ? (
                    <p className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-6 text-center text-xs text-[var(--ink-muted)]">
                      No matching accounts found for this filter.
                    </p>
                  ) : (
                    knownUsers.map((u) => {
                      const r = restrictionByUid.get(u.uid);
                      const isSelf = u.uid === user.uid;
                      const isSA = isSuperAdminEmail(u.email);
                      const staffRec = staffByUid.get(u.uid);
                      const openFlags = openWarningCountByUid.get(u.uid) || 0;
                      const isActive = selectedUid === u.uid;
                      const activeTimeouts = TIMEOUT_FEATURES.filter(
                        (tf) => isFeatureTimeoutActive(r, tf.key) > 0,
                      );
                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => setSelectedUid(u.uid)}
                          className={`w-full rounded-lg border p-2.5 text-left transition ${
                            isActive
                              ? 'border-[var(--accent)] bg-[var(--bg-hover)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:bg-[var(--bg-well)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="truncate text-xs font-semibold">{u.displayName}</span>
                            <div className="flex flex-wrap items-center gap-1">
                              {isSelf && (
                                <span className="shrink-0 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-main)]">
                                  You
                                </span>
                              )}
                              {isSA ? (
                                <span className="shrink-0 rounded border border-[var(--accent)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                  Super Admin
                                </span>
                              ) : staffRec ? (
                                <span className="shrink-0 rounded border border-[var(--accent)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--accent)]">
                                  {staffRec.preset}
                                </span>
                              ) : null}
                              {openFlags > 0 && (
                                <span className="shrink-0 rounded border border-amber-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                                  {openFlags} flag{openFlags === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                          </div>
                          {canViewAccounts && u.email && (
                            <div className="truncate text-[11px] font-medium text-[var(--ink-main)]">{u.email}</div>
                          )}
                          {canViewAccounts && u.discordUsername && (
                            <div className="truncate text-[11px] text-indigo-700 dark:text-indigo-300">
                              Discord: {u.discordUsername}
                            </div>
                          )}
                          <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--ink-muted)]">
                            UID: {u.uid}
                          </div>
                          {u.sources.length > 0 && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {u.sources.map((src) => (
                                <span
                                  key={src}
                                  className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0 text-[9px] uppercase tracking-wide text-[var(--ink-muted)]"
                                >
                                  {src}
                                </span>
                              ))}
                            </div>
                          )}
                          {r && (hasAnyActiveRestriction(r) || activeTimeouts.length > 0) && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {activeTimeouts.map((tf) => {
                                const until = isFeatureTimeoutActive(r, tf.key);
                                return (
                                  <span
                                    key={tf.key}
                                    className="rounded border border-amber-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-amber-700 dark:text-amber-300"
                                  >
                                    {tf.label}: {formatTimeoutRemaining(until)}
                                  </span>
                                );
                              })}
                              {r.blockMessages && (
                                <span className="rounded border border-rose-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Chat
                                </span>
                              )}
                              {r.blockDms && (
                                <span className="rounded border border-rose-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No DMs
                                </span>
                              )}
                              {r.blockParties && (
                                <span className="rounded border border-rose-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Parties
                                </span>
                              )}
                              {r.blockViewSheets && (
                                <span className="rounded border border-rose-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Sheet Viewing
                                </span>
                              )}
                              {(r.blockCloudUploads || r.forceCloudLock) && (
                                <span className="rounded border border-red-600 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-red-700 dark:text-red-300">
                                  {r.forceCloudLock ? 'Cloud Locked' : 'No Cloud Uploads'}
                                </span>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Moderation + Real-Time Sheet Watcher for selected user */}
              <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 lg:col-span-7">
                {!selectedTarget ? (
                  <div className="flex h-full min-h-[240px] items-center justify-center text-xs text-[var(--ink-muted)]">
                    Select an account on the left to inspect their live sheets, view usage, warn, time out, or restrict.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-line)] pb-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold">{selectedTarget.displayName}</h3>
                          {selectedTarget.uid === user.uid && (
                            <span className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-medium">
                              You
                            </span>
                          )}
                          {isSuperAdminEmail(selectedTarget.email) ? (
                            <span className="rounded border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                              Super Admin
                            </span>
                          ) : selectedTarget.staffRecord ? (
                            <span className="rounded border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--accent)]">
                              {selectedTarget.staffRecord.preset}
                            </span>
                          ) : null}
                        </div>
                        {canViewAccounts && selectedTarget.email && (
                          <p className="text-xs font-medium text-[var(--ink-main)]">{selectedTarget.email}</p>
                        )}
                        {canViewAccounts && selectedTarget.discordUsername && (
                          <p className="text-xs text-indigo-700 dark:text-indigo-300">
                            Discord: {selectedTarget.discordUsername}
                          </p>
                        )}
                        <p className="font-mono text-[11px] text-[var(--ink-muted)]">UID: {selectedTarget.uid}</p>
                        {selectedTarget.usage && (
                          <p className="mt-1 font-mono text-[11px] text-[var(--ink-muted)]">
                            Cloud Usage: {(selectedTarget.usage.totalBytes / 1024).toFixed(1)} KB (
                            {selectedTarget.usage.docCount} docs)
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {canInspectFiles && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectorUid(selectedTarget.uid);
                              setActiveTab('files');
                              loadInspectorCollection(selectedTarget.uid, 'characters');
                            }}
                            className="flex items-center gap-1 rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1 text-xs hover:border-[var(--accent)]"
                          >
                            <Database className="h-3.5 w-3.5" />
                            Firestore Inspector
                          </button>
                        )}
                        {canFullClearRestriction &&
                          selectedTarget.restriction &&
                          !selectedTarget.protectionReason && (
                            <button
                              type="button"
                              onClick={handleClearAllRestrictions}
                              className="rounded border border-emerald-500 bg-[var(--bg-card)] px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300 hover:bg-[var(--bg-hover)]"
                            >
                              Clear All Restrictions
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Real-Time Read-Only Character Sheets Section (Mods, Admins, Super Admins) */}
                    <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-3">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                          <Eye className="h-3.5 w-3.5" />
                          Real-Time Read-Only Character Sheets ({userLiveChars.length})
                        </div>
                        <span className="text-[10px] text-[var(--ink-muted)]">
                          {canEditFiles
                            ? 'View live or jump to Firestore Inspector to edit'
                            : 'Read-only live view (Copy Discord / Debug / JSON)'}
                        </span>
                      </div>
                      {userLiveChars.length === 0 ? (
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          No cloud character sheets found for this account.
                        </p>
                      ) : (
                        <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                          {userLiveChars.map((chDoc) => {
                            const charName = String(chDoc.data.name || 'Unnamed');
                            const folder = String(chDoc.data.folder || 'General');
                            const sys = getPayloadSystem(String(chDoc.data.payloadJson || '{}'));
                            return (
                              <button
                                key={chDoc.id}
                                type="button"
                                onClick={() =>
                                  openLiveSheet(
                                    selectedTarget.uid,
                                    chDoc.id,
                                    selectedTarget.displayName,
                                    selectedTarget.email,
                                    charName,
                                  )
                                }
                                className="flex items-center justify-between gap-2 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-left text-xs hover:border-[var(--accent)]"
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-semibold">{charName}</div>
                                  <div className="truncate text-[10px] text-[var(--ink-muted)]">
                                    {sys === 'spacetime' ? 'SpaceTime' : 'CORPS'} · {folder}
                                  </div>
                                </div>
                                <span className="shrink-0 rounded border border-[var(--accent)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                  Watch Live
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {selectedTarget.protectionReason ? (
                      <div className="rounded-lg border border-[var(--accent)] bg-[var(--bg-card)] px-3 py-2.5 text-xs text-[var(--ink-main)]">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                          <Shield className="h-4 w-4 shrink-0" />
                          Protected Account
                        </div>
                        <p className="mt-1 text-[var(--ink-muted)]">{selectedTarget.protectionReason}</p>
                      </div>
                    ) : (
                      <>
                        {/* Reason input */}
                        {(canTimeout || canBanSocial || canBanCloud) && (
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                              Restriction / Timeout Reason (shown to user if restricted)
                            </label>
                            <input
                              type="text"
                              value={restrictReason}
                              onChange={(e) => setRestrictReason(e.target.value)}
                              placeholder="e.g., Spamming party chat, abusive DMs, oversized cloud saves…"
                              className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        )}

                        {/* Granular Per-Feature Timeouts */}
                        {(canTimeout || canBanSocial || canBanCloud) && (
                          <div className="space-y-2 rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold">
                                <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                Per-Feature Timeouts
                              </div>
                              <select
                                value={timeoutFeature}
                                onChange={(e) => setTimeoutFeature(e.target.value as RestrictionFeatureKey)}
                                className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-xs"
                              >
                                {TIMEOUT_FEATURES.filter((tf) => {
                                  if (tf.key === 'cloudUploads') return canBanCloud || canTimeout || canBanSocial;
                                  return canTimeout || canBanSocial;
                                }).map((tf) => (
                                  <option key={tf.key} value={tf.key}>
                                    {tf.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { label: '15m', ms: 15 * 60_000 },
                                { label: '1h', ms: 60 * 60_000 },
                                { label: '6h', ms: 6 * 60 * 60_000 },
                                { label: '24h', ms: 24 * 60 * 60_000 },
                                { label: '7d', ms: 7 * 24 * 60 * 60_000 },
                                { label: '30d', ms: 30 * 24 * 60 * 60_000 },
                              ].map((t) => (
                                <button
                                  key={t.label}
                                  type="button"
                                  onClick={() => handleSetFeatureTimeout(timeoutFeature, t.ms)}
                                  className="rounded border border-amber-500 bg-[var(--bg-well)] px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-[var(--bg-hover)]"
                                >
                                  {t.label}
                                </button>
                              ))}
                              {isFeatureTimeoutActive(selectedTarget.restriction, timeoutFeature) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleSetFeatureTimeout(timeoutFeature, 0)}
                                  className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1 text-xs hover:border-[var(--accent)]"
                                >
                                  Lift Selected
                                </button>
                              )}
                            </div>

                            {/* Custom duration */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-[11px] text-[var(--ink-muted)]">Custom:</span>
                              <input
                                type="number"
                                min={1}
                                value={customTimeoutVal}
                                onChange={(e) => setCustomTimeoutVal(e.target.value)}
                                className="w-20 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 font-mono text-xs"
                              />
                              <select
                                value={customTimeoutUnit}
                                onChange={(e) => setCustomTimeoutUnit(e.target.value as 'm' | 'h' | 'd')}
                                className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-xs"
                              >
                                <option value="m">Minutes</option>
                                <option value="h">Hours</option>
                                <option value="d">Days</option>
                              </select>
                              <button
                                type="button"
                                onClick={handleApplyCustomTimeout}
                                className="rounded bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-fg)]"
                              >
                                Apply Custom
                              </button>
                            </div>

                            {/* Active timeouts list */}
                            {TIMEOUT_FEATURES.some(
                              (tf) => isFeatureTimeoutActive(selectedTarget.restriction, tf.key) > 0,
                            ) && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {TIMEOUT_FEATURES.map((tf) => {
                                  const until = isFeatureTimeoutActive(selectedTarget.restriction, tf.key);
                                  if (!until) return null;
                                  return (
                                    <span
                                      key={tf.key}
                                      className="inline-flex items-center gap-1.5 rounded border border-amber-500 bg-[var(--bg-well)] px-2 py-0.5 text-[11px] text-amber-800 dark:text-amber-300"
                                    >
                                      {tf.label}: {formatTimeoutRemaining(until)}
                                      <button
                                        type="button"
                                        onClick={() => handleSetFeatureTimeout(tf.key, 0)}
                                        className="font-bold hover:text-rose-500"
                                        title={`Lift ${tf.label} timeout`}
                                      >
                                        ×
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Granular permanent bans/locks */}
                        <div>
                          <div className="mb-1.5 text-xs font-medium">Server-Enforced Feature Blocks &amp; Cloud Lock</div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {(
                              [
                                {
                                  key: 'blockMessages',
                                  label: 'Block Party Chat Messages',
                                  desc: 'Blocks sending new messages in party chat.',
                                  allowed: canTimeout || canBanSocial,
                                  icon: Ban,
                                },
                                {
                                  key: 'blockDms',
                                  label: 'Block Direct Messages (DMs)',
                                  desc: 'Blocks starting threads and sending DMs.',
                                  allowed: canTimeout || canBanSocial,
                                  icon: Ban,
                                },
                                {
                                  key: 'blockParties',
                                  label: 'Ban from Parties',
                                  desc: 'Blocks creating, joining, or syncing inside parties.',
                                  allowed: canBanSocial,
                                  icon: ShieldAlert,
                                },
                                {
                                  key: 'blockViewSheets',
                                  label: 'Block Viewing Other Sheets',
                                  desc: 'Blocks reading other players’ shared or party sheets.',
                                  allowed: canBanSocial,
                                  icon: ShieldAlert,
                                },
                                {
                                  key: 'blockCloudUploads',
                                  label: 'Ban Cloud Uploads',
                                  desc: 'Blocks uploading characters, builds, or maps. Offline/local saves keep working 100%.',
                                  allowed: canBanCloud,
                                  icon: CloudOff,
                                },
                                {
                                  key: 'forceCloudLock',
                                  label: 'Force Hard Cloud Lock',
                                  desc: 'Immediately locks account cloud saves until lifted or reset. Local saves stay 100% intact.',
                                  allowed: canBanCloud,
                                  icon: Lock,
                                },
                              ] as const
                            ).map((item) => {
                              const Icon = item.icon;
                              const checked = Boolean(selectedTarget.restriction?.[item.key]);
                              return (
                                <label
                                  key={item.key}
                                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs transition ${
                                    checked
                                      ? 'border-rose-500 bg-[var(--bg-surface)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-card)]'
                                  } ${item.allowed ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!item.allowed || Boolean(busyMsg)}
                                    onChange={(e) => handleToggleRestriction(item.key, e.target.checked)}
                                    className="mt-0.5 accent-rose-500"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1 font-medium">
                                      <Icon className="h-3.5 w-3.5 shrink-0" />
                                      {item.label}
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{item.desc}</p>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        </div>

                        {/* Flag / Warning form */}
                        {canWarn && (
                          <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-3">
                            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              Flag User with Warning (visible to Administrators)
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <select
                                value={warnSeverity}
                                onChange={(e) => setWarnSeverity(e.target.value as WarningSeverity)}
                                className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1.5 text-xs"
                              >
                                <option value="info">Info</option>
                                <option value="warning">Warning</option>
                                <option value="urgent">Urgent</option>
                              </select>
                              <input
                                type="text"
                                value={warnReason}
                                onChange={(e) => setWarnReason(e.target.value)}
                                placeholder="Describe the incident or reason for flagging…"
                                className="min-w-0 flex-1 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                              />
                              <button
                                type="button"
                                onClick={handleWarnSubmit}
                                disabled={Boolean(busyMsg)}
                                className="rounded bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                              >
                                Send Flag
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== TAB 2: WARNINGS ===================== */}
          {activeTab === 'warnings' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1">
                  {(['open', 'reviewed', 'dismissed', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setWarningFilter(f)}
                      className={`rounded border px-2.5 py-1 text-xs capitalize ${
                        warningFilter === f
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-[var(--ink-muted)]">{filteredWarnings.length} flag(s)</span>
              </div>

              {filteredWarnings.length === 0 ? (
                <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] py-10 text-center text-xs text-[var(--ink-muted)]">
                  No warnings in this filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredWarnings.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                w.severity === 'urgent'
                                  ? 'border-red-600 bg-[var(--bg-well)] text-red-700 dark:text-red-300'
                                  : w.severity === 'warning'
                                    ? 'border-amber-500 bg-[var(--bg-well)] text-amber-800 dark:text-amber-300'
                                    : 'border-sky-500 bg-[var(--bg-well)] text-sky-800 dark:text-sky-300'
                              }`}
                            >
                              {w.severity}
                            </span>
                            <span className="font-semibold">{w.targetName || w.targetUid}</span>
                            {canViewAccounts && w.targetEmail && (
                              <span className="text-[11px] text-[var(--ink-muted)]">{w.targetEmail}</span>
                            )}
                            <span className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--ink-muted)]">
                              {w.status}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[var(--ink-main)]">{w.reason}</p>
                          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                            Flagged by {w.authorName} ({w.authorRole})
                            {w.targetUid ? ` · UID: ${w.targetUid}` : ''}
                            {w.reviewedByName ? ` · Reviewed by ${w.reviewedByName}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUid(w.targetUid);
                              setActiveTab('users');
                            }}
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[11px] hover:border-[var(--accent)]"
                          >
                            Moderate
                          </button>
                          {canReviewWarnings && w.status !== 'reviewed' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateUserWarningStatus({
                                  warningId: w.id,
                                  status: 'reviewed',
                                  reviewer: user,
                                  reviewerName: userDisplayName,
                                });
                                setWarnings(await listUserWarnings());
                                onToast('Warning marked reviewed.', 'ok');
                              }}
                              className="flex items-center gap-1 rounded border border-emerald-500 bg-[var(--bg-well)] px-2 py-1 text-[11px] text-emerald-700 dark:text-emerald-300"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Review
                            </button>
                          )}
                          {canReviewWarnings && w.status !== 'dismissed' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await updateUserWarningStatus({
                                  warningId: w.id,
                                  status: 'dismissed',
                                  reviewer: user,
                                  reviewerName: userDisplayName,
                                });
                                setWarnings(await listUserWarnings());
                                onToast('Warning dismissed.', 'ok');
                              }}
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[11px] text-[var(--ink-muted)]"
                            >
                              Dismiss
                            </button>
                          )}
                          {adminCtx.isSuperAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteUserWarning(w.id);
                                setWarnings(await listUserWarnings());
                                onToast('Warning deleted.', 'ok');
                              }}
                              className="rounded border border-rose-500 bg-[var(--bg-well)] p-1 text-rose-700 dark:text-rose-300"
                              title="Delete warning"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 3: FIRESTORE INSPECTOR ===================== */}
          {activeTab === 'files' && canInspectFiles && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {allKnownUsers.length > 0 && (
                  <select
                    value={inspectorUid}
                    onChange={(e) => {
                      const next = e.target.value;
                      setInspectorUid(next);
                      if (next) loadInspectorCollection(next, inspectorSub);
                    }}
                    className="max-w-[260px] rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1.5 text-xs"
                  >
                    <option value="">Pick user from discovered accounts…</option>
                    {allKnownUsers.map((d) => (
                      <option key={d.uid} value={d.uid}>
                        {d.displayName} ({d.email || d.discordUsername || d.uid})
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={inspectorUid}
                  onChange={(e) => setInspectorUid(e.target.value)}
                  placeholder="User Firebase UID…"
                  className="min-w-[200px] flex-1 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => loadInspectorCollection(inspectorUid, inspectorSub)}
                  disabled={loading}
                  className="rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                >
                  Load Files
                </button>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['characters', 'builds', 'maps', 'discord', 'shares', 'parties'] as InspectorSubTab[]).map(
                  (sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setInspectorSub(sub);
                        if (inspectorUid.trim()) loadInspectorCollection(inspectorUid, sub);
                      }}
                      className={`rounded border px-2.5 py-1 text-xs capitalize ${
                        inspectorSub === sub
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {sub}
                    </button>
                  ),
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                {/* Left: Docs list */}
                <div className="max-h-[48vh] space-y-1.5 overflow-y-auto pr-1 lg:col-span-5">
                  {inspectorDocs.length === 0 ? (
                    <div className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-8 text-center text-xs text-[var(--ink-muted)]">
                      Load a user UID to browse Firestore documents.
                    </div>
                  ) : (
                    inspectorDocs.map((docItem) => {
                      const d = docItem.data;
                      const active = selectedDoc?.id === docItem.id;
                      const ownerRec = directoryByUid.get(inspectorUid.trim());
                      return (
                        <div
                          key={docItem.id}
                          className={`rounded-lg border p-2.5 text-xs transition ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--bg-hover)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-card)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => selectDocForEdit(docItem)}
                            className="w-full text-left"
                          >
                            <div className="truncate font-semibold">
                              {String(d.name || d.title || d.discordUsername || docItem.id)}
                            </div>
                            <div className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                              {docItem.path}
                            </div>
                            {inspectorSub === 'discord' && discordCharsByLink[docItem.id] && (
                              <div className="mt-1 text-[10px] text-[var(--accent)]">
                                {discordCharsByLink[docItem.id].length} synced Discord character(s)
                              </div>
                            )}
                          </button>
                          {inspectorSub === 'characters' && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openLiveSheet(
                                    inspectorUid.trim(),
                                    docItem.id,
                                    ownerRec?.displayName || 'Player',
                                    ownerRec?.email || '',
                                    String(d.name || docItem.id),
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded border border-[var(--accent)] bg-[var(--bg-well)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)]"
                              >
                                <Eye className="h-3 w-3" />
                                Watch Live Sheet
                              </button>
                              {canEditFiles && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleForceSyncDiscord(docItem)}
                                    disabled={Boolean(busyMsg)}
                                    className="rounded border border-indigo-500 bg-[var(--bg-well)] px-2 py-0.5 text-[10px] text-indigo-700 dark:text-indigo-300"
                                  >
                                    Force-Sync Discord
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleForceSyncSharesParties(docItem)}
                                    disabled={Boolean(busyMsg)}
                                    className="rounded border border-emerald-500 bg-[var(--bg-well)] px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300"
                                  >
                                    Force-Sync Shares/Parties
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Right: Inspector / Editor */}
                <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3 lg:col-span-7">
                  {!selectedDoc ? (
                    <div className="flex h-full min-h-[200px] items-center justify-center text-xs text-[var(--ink-muted)]">
                      Select a document to inspect or troubleshoot its JSON payload.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="truncate font-mono text-[11px] text-[var(--accent)]">
                          {selectedDoc.path}
                        </span>
                        <span
                          className={`text-[11px] ${
                            !jsonValid || payloadBytes > 790_000
                              ? 'text-rose-500'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {(payloadBytes / 1024).toFixed(1)} KB · {jsonValid ? 'Valid JSON' : 'Invalid JSON'}
                        </span>
                      </div>

                      {(inspectorSub === 'characters' || inspectorSub === 'builds') && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editName}
                            disabled={!canEditFiles}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Name"
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-xs disabled:opacity-60"
                          />
                          <input
                            type="text"
                            value={editFolder}
                            disabled={!canEditFiles}
                            onChange={(e) => setEditFolder(e.target.value)}
                            placeholder="Folder"
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-xs disabled:opacity-60"
                          />
                          {inspectorSub === 'characters' && (
                            <input
                              type="text"
                              value={editOccupation}
                              disabled={!canEditFiles}
                              onChange={(e) => setEditOccupation(e.target.value)}
                              placeholder="Occupation"
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-xs disabled:opacity-60 sm:col-span-2"
                            />
                          )}
                          {inspectorSub === 'builds' && (
                            <input
                              type="text"
                              value={editNotes}
                              disabled={!canEditFiles}
                              onChange={(e) => setEditNotes(e.target.value)}
                              placeholder="Notes"
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-xs disabled:opacity-60 sm:col-span-2"
                            />
                          )}
                        </div>
                      )}

                      <textarea
                        value={editPayloadText}
                        onChange={(e) => setEditPayloadText(e.target.value)}
                        readOnly={!canEditFiles || (inspectorSub !== 'characters' && inspectorSub !== 'builds')}
                        rows={13}
                        className="w-full rounded border border-[var(--border-line)] bg-[#0b0e14] p-2 font-mono text-[11px] leading-relaxed text-emerald-100 outline-none focus:border-[var(--accent)]"
                      />

                      {canEditFiles && (inspectorSub === 'characters' || inspectorSub === 'builds') && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleSaveDocChanges}
                              disabled={!jsonValid || Boolean(busyMsg)}
                              className="rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                            >
                              Save Changes
                            </button>
                            {inspectorSub === 'characters' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleForceSyncDiscord(selectedDoc)}
                                  disabled={Boolean(busyMsg)}
                                  className="rounded border border-indigo-500 bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-indigo-700 dark:text-indigo-300"
                                >
                                  Sync Discord
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleForceSyncSharesParties(selectedDoc)}
                                  disabled={Boolean(busyMsg)}
                                  className="rounded border border-emerald-500 bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-emerald-700 dark:text-emerald-300"
                                >
                                  Sync Shares/Parties
                                </button>
                              </>
                            )}
                          </div>
                          {confirmDeleteDocId === selectedDoc.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleDeleteSelectedDoc}
                                className="rounded bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDocId(null)}
                                className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(selectedDoc.id)}
                              className="rounded border border-rose-500 bg-[var(--bg-card)] px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300"
                            >
                              Delete Doc
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 4: CLOUD LIMITS & USAGE ===================== */}
          {activeTab === 'quotas' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Global Soft/Hard Limit Config */}
              <div className="space-y-3 rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 lg:col-span-5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                  <HardDrive className="h-4 w-4" />
                  Global Per-Account Cloud Limits
                </div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Soft limits warn users when approaching high cloud usage. Hard limits stop cloud saves and notify
                  users that cloud uploads are hard-locked until usage drops or the Firestore free budget resets.
                  Local/offline saves always keep working 100%.
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                      Soft Limit (KB, 0 = off)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canManageQuotas}
                      value={softLimitInput}
                      onChange={(e) => setSoftLimitInput(e.target.value)}
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-xs disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                      Hard Limit (KB, 0 = off)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canManageQuotas}
                      value={hardLimitInput}
                      onChange={(e) => setHardLimitInput(e.target.value)}
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-xs disabled:opacity-60"
                    />
                  </div>
                </div>

                <label className="flex cursor-pointer items-start gap-2 rounded border border-[var(--border-line)] bg-[var(--bg-card)] p-2.5 text-xs">
                  <input
                    type="checkbox"
                    disabled={!canManageQuotas}
                    checked={enforceHardLockInput}
                    onChange={(e) => setEnforceHardLockInput(e.target.checked)}
                    className="mt-0.5 accent-rose-600"
                  />
                  <div>
                    <div className="font-semibold">Enforce Hard Lock on Cloud Saves</div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      When enabled, accounts at or above Hard Limit (KB) are blocked from cloud writes server-side &amp;
                      client-side until usage is freed or the daily free budget resets.
                    </div>
                  </div>
                </label>

                <div className="text-xs">
                  <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                    Hard-Lock User Alert Message
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canManageQuotas}
                    value={quotaAlertMsgInput}
                    onChange={(e) => setQuotaAlertMsgInput(e.target.value)}
                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs disabled:opacity-60"
                  />
                </div>

                <div className="text-xs">
                  <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                    Reset Window Note
                  </label>
                  <input
                    type="text"
                    disabled={!canManageQuotas}
                    value={quotaResetNoteInput}
                    onChange={(e) => setQuotaResetNoteInput(e.target.value)}
                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs disabled:opacity-60"
                  />
                </div>

                {canManageQuotas && (
                  <button
                    type="button"
                    onClick={handleSaveCloudLimits}
                    disabled={Boolean(busyMsg)}
                    className="w-full rounded bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                  >
                    Save Global Cloud Limits
                  </button>
                )}

                {cloudLimits.updatedByName && (
                  <p className="text-[10px] text-[var(--ink-muted)]">
                    Last saved by {cloudLimits.updatedByName}
                  </p>
                )}
              </div>

              {/* Right: Per-Account Storage Leaderboard */}
              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Per-Account Cloud Data ({quotaUserRows.length})
                  </span>
                  <div className="relative w-56">
                    <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={quotaUserSearch}
                      onChange={(e) => setQuotaUserSearch(e.target.value)}
                      placeholder="Filter account usage…"
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-1 pl-7 pr-2 text-xs"
                    />
                  </div>
                </div>

                <div className="max-h-[54vh] space-y-2 overflow-y-auto pr-1">
                  {quotaUserRows.map(({ user: u, usage, restriction }) => {
                    const bytes = usage?.totalBytes || 0;
                    const kb = bytes / 1024;
                    const evalStatus = evaluateCloudStorageStatus(bytes, cloudLimits, restriction);
                    const pct =
                      cloudLimits.hardLimitKb > 0
                        ? Math.min(100, Math.round((kb / cloudLimits.hardLimitKb) * 100))
                        : cloudLimits.softLimitKb > 0
                          ? Math.min(100, Math.round((kb / cloudLimits.softLimitKb) * 100))
                          : 0;
                    return (
                      <div
                        key={u.uid}
                        className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">{u.displayName}</span>
                              {evalStatus.hardLocked ? (
                                <span className="rounded border border-rose-600 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  HARD LOCKED
                                </span>
                              ) : evalStatus.softExceeded ? (
                                <span className="rounded border border-amber-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                  SOFT LIMIT
                                </span>
                              ) : null}
                            </div>
                            <div className="truncate text-[11px] text-[var(--ink-muted)]">
                              {u.email || u.uid}
                            </div>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-xs font-bold">{kb.toFixed(1)} KB</div>
                            <div className="text-[10px] text-[var(--ink-muted)]">
                              {usage ? `${usage.docCount} docs` : 'Not scanned yet'}
                            </div>
                          </div>
                        </div>

                        {(cloudLimits.softLimitKb > 0 || cloudLimits.hardLimitKb > 0) && (
                          <div className="mt-2 h-2 w-full overflow-hidden rounded border border-[var(--border-line)] bg-[var(--bg-well)]">
                            <div
                              className={`h-full ${
                                evalStatus.hardLocked
                                  ? 'bg-rose-600'
                                  : evalStatus.softExceeded
                                    ? 'bg-amber-500'
                                    : 'bg-[var(--accent)]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}

                        {usage && (
                          <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[10px] text-[var(--ink-muted)]">
                            <span>Chars: {(usage.charactersBytes / 1024).toFixed(1)} KB</span>
                            <span>Builds: {(usage.buildsBytes / 1024).toFixed(1)} KB</span>
                            <span>Maps: {(usage.mapsBytes / 1024).toFixed(1)} KB</span>
                          </div>
                        )}

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {canInspectFiles && (
                            <button
                              type="button"
                              onClick={() => handleRecalculateUserStorage(u.uid, u.displayName)}
                              disabled={Boolean(busyMsg)}
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-0.5 text-[11px] hover:border-[var(--accent)]"
                            >
                              Recalculate Usage
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedUid(u.uid);
                              setActiveTab('users');
                            }}
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-0.5 text-[11px] hover:border-[var(--accent)]"
                          >
                            Moderate
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 5: BANNERS & AUDIT LOG ===================== */}
          {activeTab === 'comms' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: Global Announcements Manager (Admins & Mods) */}
              <div className="space-y-3 rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                    <Megaphone className="h-4 w-4" />
                    Global App Announcements
                  </div>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    {announcementsList.filter((a) => a.active).length} live
                  </span>
                </div>

                {/* New Announcement Composer */}
                <div className="space-y-2.5 rounded-md border border-[var(--border-line)] bg-[var(--bg-card)] p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Post New Announcement
                  </div>
                  <div className="text-xs">
                    <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">Severity</label>
                    <select
                      disabled={!canManageAnnouncement}
                      value={annSeverityInput}
                      onChange={(e) => setAnnSeverityInput(e.target.value as AnnouncementSeverity)}
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1.5 text-xs"
                    >
                      <option value="info">Info / Notice (Azure)</option>
                      <option value="warn">Warning (Amber)</option>
                      <option value="alert">Urgent Alert (Red)</option>
                    </select>
                  </div>
                  <div className="text-xs">
                    <label className="mb-1 block text-[11px] font-medium text-[var(--ink-muted)]">
                      Title <span className="opacity-70">(optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      disabled={!canManageAnnouncement}
                      value={annTitleInput}
                      onChange={(e) => setAnnTitleInput(e.target.value)}
                      placeholder="e.g., Scheduled Maintenance or Patch Notes"
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="text-xs">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                      <label className="font-medium">Message</label>
                      <span className="font-mono text-[10px]">{annMessageInput.length}/1200</span>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={1200}
                      disabled={!canManageAnnouncement}
                      value={annMessageInput}
                      onChange={(e) => setAnnMessageInput(e.target.value)}
                      placeholder="Write the announcement shown live across the top of the app for all users…"
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  {canManageAnnouncement && (
                    <button
                      type="button"
                      onClick={handleCreateAnnouncement}
                      disabled={Boolean(busyMsg) || (!annMessageInput.trim() && !annTitleInput.trim())}
                      className="flex w-full items-center justify-center gap-1.5 rounded bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      Publish Announcement
                    </button>
                  )}
                </div>

                {/* Published Announcements List */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    Posted Announcements ({announcementsList.length})
                  </div>
                  {announcementsList.length === 0 ? (
                    <div className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-3 py-5 text-center text-xs text-[var(--ink-muted)]">
                      No announcements posted yet.
                    </div>
                  ) : (
                    <div className="max-h-[36vh] space-y-2 overflow-y-auto pr-1">
                      {announcementsList.map((item) => (
                        <div
                          key={item.id}
                          className={`rounded-md border p-2.5 text-xs ${
                            !item.active
                              ? 'border-[var(--border-line)] bg-[var(--bg-card)] opacity-75'
                              : item.severity === 'alert'
                                ? 'border-rose-500/70 bg-rose-500/10'
                                : item.severity === 'warn'
                                  ? 'border-amber-500/70 bg-amber-500/10'
                                  : 'border-[var(--accent)] bg-[var(--bg-card)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  item.severity === 'alert'
                                    ? 'bg-rose-600 text-white'
                                    : item.severity === 'warn'
                                      ? 'bg-amber-500 text-slate-950'
                                      : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                }`}
                              >
                                {item.severity === 'alert' ? 'Alert' : item.severity === 'warn' ? 'Warning' : 'Notice'}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                                  item.active
                                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {item.active ? 'Visible' : 'Hidden'}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                              {item.createdAtMs ? new Date(item.createdAtMs).toLocaleString() : 'Just now'}
                            </span>
                          </div>

                          {editingAnnId === item.id ? (
                            <div className="mt-2 space-y-2 rounded border border-[var(--border-line)] bg-[var(--bg-well)] p-2">
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                                <div>
                                  <label className="mb-0.5 block text-[10px] font-medium text-[var(--ink-muted)]">
                                    Severity
                                  </label>
                                  <select
                                    value={editAnnSeverity}
                                    onChange={(e) => setEditAnnSeverity(e.target.value as AnnouncementSeverity)}
                                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                                  >
                                    <option value="info">Info / Notice</option>
                                    <option value="warn">Warning</option>
                                    <option value="alert">Urgent Alert</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="mb-0.5 block text-[10px] font-medium text-[var(--ink-muted)]">
                                    Title (optional)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={120}
                                    value={editAnnTitle}
                                    onChange={(e) => setEditAnnTitle(e.target.value)}
                                    placeholder="Announcement title"
                                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                                  />
                                </div>
                              </div>
                              <div>
                                <div className="mb-0.5 flex items-center justify-between text-[10px] text-[var(--ink-muted)]">
                                  <label className="font-medium">Message</label>
                                  <span className="font-mono">{editAnnMessage.length}/1200</span>
                                </div>
                                <textarea
                                  rows={3}
                                  maxLength={1200}
                                  value={editAnnMessage}
                                  onChange={(e) => setEditAnnMessage(e.target.value)}
                                  className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px]"
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={Boolean(busyMsg)}
                                  onClick={handleCancelEditAnnouncement}
                                  className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1 text-[10px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-main)]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyMsg) || (!editAnnMessage.trim() && !editAnnTitle.trim())}
                                  onClick={() => handleSaveEditAnnouncement(item)}
                                  className="rounded bg-[var(--accent)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                                >
                                  Save Changes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {item.title && <div className="mt-1.5 font-semibold text-[var(--ink-main)]">{item.title}</div>}
                              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--ink-main)]">
                                {item.message}
                              </p>
                            </>
                          )}

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-line)] pt-2">
                            <span className="text-[10px] text-[var(--ink-muted)]">
                              By <strong>{item.authorName}</strong> ({item.authorRole})
                            </span>
                            {canManageAnnouncement && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {editingAnnId !== item.id && (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyMsg)}
                                    onClick={() => handleStartEditAnnouncement(item)}
                                    className="inline-flex items-center gap-1 rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[10px] font-medium hover:border-[var(--accent)] disabled:opacity-50"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={Boolean(busyMsg)}
                                  onClick={() => handleToggleAnnouncementActive(item)}
                                  className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[10px] font-medium hover:border-[var(--accent)] disabled:opacity-50"
                                >
                                  {item.active ? 'Hide' : 'Show'}
                                </button>
                                {confirmDeleteAnnId === item.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={Boolean(busyMsg)}
                                      onClick={() => handleDeleteAnnouncement(item)}
                                      className="rounded border border-rose-500 bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                                    >
                                      Confirm Delete
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(busyMsg)}
                                      onClick={() => setConfirmDeleteAnnId(null)}
                                      className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[10px] text-[var(--ink-muted)]"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyMsg)}
                                    onClick={() => setConfirmDeleteAnnId(item.id)}
                                    className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-500/10 px-2 py-1 text-[10px] font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    Delete
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Legacy Single-Banner Cleanup (if an older singleton banner exists) */}
                {(announcement.enabled || announcement.title || announcement.message) && (
                  <div className="space-y-1.5 rounded-md border border-amber-500/50 bg-[var(--bg-card)] p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        Legacy Top Banner {announcement.enabled ? '(Active)' : '(Disabled)'}
                      </span>
                      {canManageAnnouncement && (
                        <button
                          type="button"
                          disabled={Boolean(busyMsg)}
                          onClick={handleDeleteLegacyAnnouncement}
                          className="inline-flex items-center gap-1 rounded border border-rose-500/50 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete Legacy Banner
                        </button>
                      )}
                    </div>
                    {(announcement.title || announcement.message) && (
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {announcement.title ? <strong>{announcement.title}: </strong> : null}
                        {announcement.message}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Immutable Staff Audit Log */}
              <div className="space-y-2.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    <ClipboardList className="h-4 w-4 text-[var(--accent)]" />
                    Staff Audit Log ({filteredAuditLogs.length})
                  </span>
                  <div className="relative w-56">
                    <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter logs…"
                      className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-1 pl-7 pr-2 text-xs"
                    />
                  </div>
                </div>
                <div className="max-h-[54vh] space-y-1.5 overflow-y-auto pr-1">
                  {filteredAuditLogs.length === 0 ? (
                    <div className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] py-8 text-center text-xs text-[var(--ink-muted)]">
                      No staff audit log entries recorded yet.
                    </div>
                  ) : (
                    filteredAuditLogs.map((l) => (
                      <div
                        key={l.id}
                        className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold">
                            {l.actorName}{' '}
                            <span className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0 text-[10px] font-normal text-[var(--accent)]">
                              {l.actorRole}
                            </span>
                          </span>
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            {l.createdAtMs ? new Date(l.createdAtMs).toLocaleString() : 'Just now'}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px]">
                          <span className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0 font-mono text-[10px]">
                            {l.action}
                          </span>{' '}
                          {l.targetName && <strong className="ml-1">{l.targetName}:</strong>} {l.summary}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 6: ADMINS & ROLES (SUPER ADMIN ONLY) ===================== */}
          {activeTab === 'admins' && adminCtx.isSuperAdmin && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="rounded-lg border border-[var(--accent)] bg-[var(--bg-well)] p-3">
                  <div className="mb-1.5 text-xs font-semibold text-[var(--accent)]">
                    Hardcoded Super Admins (Permanent)
                  </div>
                  <div className="space-y-1">
                    {SUPER_ADMIN_EMAILS.map((em) => (
                      <div key={em} className="flex items-center justify-between text-xs">
                        <span className="font-mono">{em}</span>
                        <span className="rounded border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">
                          Protected
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold">Delegated Staff ({admins.length})</div>
                  {admins.length === 0 ? (
                    <p className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] p-4 text-center text-xs text-[var(--ink-muted)]">
                      No delegated admins or moderators added yet.
                    </p>
                  ) : (
                    admins.map((a) => (
                      <div
                        key={a.uid}
                        className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">{a.displayName}</span>
                              <span className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--accent)]">
                                {a.preset}
                              </span>
                              {!a.active && (
                                <span className="rounded border border-rose-500 bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  Disabled
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-[var(--ink-muted)]">{a.email}</div>
                            <div className="truncate font-mono text-[10px] text-[var(--ink-muted)]">UID: {a.uid}</div>
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setAdminUidInput(a.uid);
                                setAdminEmailInput(a.email);
                                setAdminNameInput(a.displayName);
                                setAdminPreset(a.preset);
                                setAdminActive(a.active);
                                setAdminNotesInput(a.notes);
                                setAdminPermsInput({
                                  canViewAccounts: a.canViewAccounts,
                                  canWarnUsers: a.canWarnUsers,
                                  canTimeoutMessages: a.canTimeoutMessages,
                                  canBanSocial: a.canBanSocial,
                                  canBanCloudUploads: a.canBanCloudUploads,
                                  canInspectFiles: a.canInspectFiles,
                                  canEditFiles: a.canEditFiles,
                                });
                              }}
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 text-[11px] hover:border-[var(--accent)]"
                            >
                              Edit
                            </button>
                            {confirmRemoveAdminUid === a.uid ? (
                              <button
                                type="button"
                                onClick={() => handleRemoveAdmin(a.uid)}
                                className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveAdminUid(a.uid)}
                                className="rounded border border-rose-500 bg-[var(--bg-well)] px-2 py-1 text-[11px] text-rose-700 dark:text-rose-300"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Add / Edit staff form */}
              <div className="space-y-3 rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 lg:col-span-7">
                <div className="text-xs font-semibold">Add or Edit Staff Permissions</div>
                {allKnownUsers.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => {
                      const pick = allKnownUsers.find((d) => d.uid === e.target.value);
                      if (!pick) return;
                      setAdminUidInput(pick.uid);
                      setAdminEmailInput(pick.email);
                      setAdminNameInput(pick.displayName);
                    }}
                    className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1.5 text-xs"
                  >
                    <option value="">Quick-fill from discovered users…</option>
                    {allKnownUsers
                      .filter((d) => !isSuperAdminEmail(d.email))
                      .map((d) => (
                        <option key={d.uid} value={d.uid}>
                          {d.displayName} ({d.email || d.discordUsername || d.uid})
                        </option>
                      ))}
                  </select>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={adminUidInput}
                    onChange={(e) => setAdminUidInput(e.target.value)}
                    placeholder="Firebase UID (required)"
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-xs"
                  />
                  <input
                    type="email"
                    value={adminEmailInput}
                    onChange={(e) => setAdminEmailInput(e.target.value)}
                    placeholder="Gmail / Email"
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={adminNameInput}
                    onChange={(e) => setAdminNameInput(e.target.value)}
                    placeholder="Display Name"
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={adminNotesInput}
                    onChange={(e) => setAdminNotesInput(e.target.value)}
                    placeholder="Optional notes"
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs"
                  />
                </div>

                {/* Presets */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">Preset:</span>
                  {(
                    [
                      { id: 'moderator', label: 'Moderator' },
                      { id: 'administrator', label: 'Administrator' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setAdminPreset(p.id);
                        if (p.id === 'moderator') setAdminPermsInput({ ...ADMIN_PRESETS.moderator });
                        else if (p.id === 'administrator')
                          setAdminPermsInput({ ...ADMIN_PRESETS.administrator });
                      }}
                      className={`rounded border px-3 py-1 text-xs font-medium ${
                        adminPreset === p.id
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <label className="ml-auto flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={adminActive}
                      onChange={(e) => setAdminActive(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    Active
                  </label>
                </div>

                {/* 7 granular checkboxes */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ADMIN_PERM_LABELS.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--border-line)] bg-[var(--bg-card)] p-2 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={adminPermsInput[item.key]}
                        onChange={(e) => {
                          setAdminPreset('custom');
                          setAdminPermsInput((prev) => ({
                            ...prev,
                            [item.key]: e.target.checked,
                          }));
                        }}
                        className="mt-0.5 accent-[var(--accent)]"
                      />
                      <div className="min-w-0">
                        <div className="font-medium">{item.label}</div>
                        <div className="text-[11px] text-[var(--ink-muted)]">{item.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveAdmin}
                    disabled={Boolean(busyMsg)}
                    className="rounded bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-50"
                  >
                    Save Staff Account
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminUidInput('');
                      setAdminEmailInput('');
                      setAdminNameInput('');
                      setAdminNotesInput('');
                      setAdminPreset('moderator');
                      setAdminActive(true);
                      setAdminPermsInput({ ...EMPTY_ADMIN_PERMS, ...ADMIN_PRESETS.moderator });
                    }}
                    className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                  >
                    Reset Form
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Read-Only Sheet Viewer Modal (launched by Mod / Admin / Super Admin) */}
      <LiveCharacterViewerModal
        snapshot={liveCharSnapshot}
        presence={presence}
        onClose={() => {
          setLiveCharTarget(null);
          setLiveCharSnapshot(null);
        }}
        adminView={
          liveCharTarget
            ? {
                ownerUid: liveCharTarget.uid,
                ownerName: liveCharTarget.ownerName,
                ownerEmail: liveCharTarget.ownerEmail,
                roleLabel: adminCtx.roleLabel,
                canOpenFirestoreInspector: canInspectFiles,
                onNotify: onToast,
                onOpenFirestoreInspector: canInspectFiles
                  ? () => {
                      const targetUid = liveCharTarget.uid;
                      const targetCharId = liveCharTarget.charId;
                      setLiveCharTarget(null);
                      setLiveCharSnapshot(null);
                      setInspectorUid(targetUid);
                      setInspectorSub('characters');
                      setActiveTab('files');
                      void loadInspectorCollection(targetUid, 'characters', targetCharId);
                    }
                  : undefined,
              }
            : undefined
        }
      />
    </div>
  );
};
