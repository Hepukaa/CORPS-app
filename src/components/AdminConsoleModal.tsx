import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CloudOff,
  Database,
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
  adminUpdateBuildDoc,
  adminUpdateCharacterDoc,
  clearUserRestriction,
  createUserWarning,
  deleteUserWarning,
  formatTimeoutRemaining,
  isSuperAdminEmail,
  isTimeoutActive,
  listAdminAccounts,
  listAllRestrictions,
  discoverAllUsersForAdmin,
  listUserWarnings,
  removeAdminAccount,
  updateUserWarningStatus,
  upsertAdminAccount,
  upsertUserRestriction,
  utf8Len,
  type AdminAccountRecord,
  type AdminPermissions,
  type AdminPreset,
  type AdminRoleContext,
  type InspectedRawDoc,
  type UserDirectoryEntry,
  type UserRestrictionRecord,
  type UserWarningRecord,
  type WarningSeverity,
  type WarningStatus,
} from '../lib/adminStore';

interface AdminConsoleModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  userDisplayName: string;
  adminCtx: AdminRoleContext;
  onToast: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
  onMyRestrictionChanged?: () => void;
}

type AdminTab = 'users' | 'warnings' | 'files' | 'admins';
type InspectorSubTab = 'characters' | 'builds' | 'maps' | 'discord' | 'shares' | 'parties';

export const AdminConsoleModal: React.FC<AdminConsoleModalProps> = ({
  open,
  onClose,
  user,
  userDisplayName,
  adminCtx,
  onToast,
  onMyRestrictionChanged,
}) => {
  const canViewAccounts = adminCtx.isSuperAdmin || adminCtx.perms.canViewAccounts;
  const canWarn = adminCtx.isSuperAdmin || adminCtx.perms.canWarnUsers;
  const canTimeout = adminCtx.isSuperAdmin || adminCtx.perms.canTimeoutMessages;
  const canBanSocial = adminCtx.isSuperAdmin || adminCtx.perms.canBanSocial;
  const canBanCloud = adminCtx.isSuperAdmin || adminCtx.perms.canBanCloudUploads;
  const canInspectFiles = adminCtx.isSuperAdmin || adminCtx.perms.canInspectFiles;
  const canEditFiles = adminCtx.isSuperAdmin || adminCtx.perms.canEditFiles;
  const canReviewWarnings =
    adminCtx.isSuperAdmin || canInspectFiles || canBanSocial || canBanCloud;
  const canFullClearRestriction =
    adminCtx.isSuperAdmin || (canBanSocial && canBanCloud);

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);

  const [directory, setDirectory] = useState<UserDirectoryEntry[]>([]);
  const [restrictions, setRestrictions] = useState<UserRestrictionRecord[]>([]);
  const [warnings, setWarnings] = useState<UserWarningRecord[]>([]);
  const [admins, setAdmins] = useState<AdminAccountRecord[]>([]);

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'staff' | 'restricted' | 'flagged' | 'directory'>('all');
  const [manualUid, setManualUid] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [warnSeverity, setWarnSeverity] = useState<WarningSeverity>('warning');
  const [warnReason, setWarnReason] = useState('');
  const [restrictReason, setRestrictReason] = useState('');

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
      const tasks: Array<Promise<void>> = [];
      if (canViewAccounts) {
        tasks.push(discoverAllUsersForAdmin(canInspectFiles).then(setDirectory).catch(() => {}));
      }
      tasks.push(listAllRestrictions().then(setRestrictions).catch(() => {}));
      tasks.push(listUserWarnings().then(setWarnings).catch(() => {}));
      // All active staff may read admin_accounts so mods/admins can identify and protect peers
      tasks.push(listAdminAccounts().then(setAdmins).catch(() => {}));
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
  }, [open, adminCtx.isStaff, adminCtx.isSuperAdmin, canViewAccounts, canInspectFiles]);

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
      map.set(entry.uid, {
        uid: entry.uid,
        email: canViewAccounts ? prev?.email || entry.email || '' : '',
        displayName:
          prev?.displayName && prev.displayName !== 'Player' && prev.displayName !== entry.uid
            ? prev.displayName
            : entry.displayName || prev?.displayName || 'Player',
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
  }, [directory, admins, restrictions, warnings, canViewAccounts]);

  const userFilterCounts = useMemo(() => {
    let staff = 0;
    let restricted = 0;
    let flagged = 0;
    let inDirectory = 0;
    for (const u of allKnownUsers) {
      if (isSuperAdminEmail(u.email) || staffByUid.has(u.uid)) staff += 1;
      if (restrictionByUid.has(u.uid)) restricted += 1;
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
      if (userFilter === 'restricted' && !restrictionByUid.has(u.uid)) {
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
        (canViewAccounts && u.email.toLowerCase().includes(q))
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
    canViewAccounts,
  ]);

  const selectedTarget = useMemo(() => {
    if (!selectedUid) return null;
    const d = directoryByUid.get(selectedUid);
    const a = staffByUid.get(selectedUid);
    const r = restrictionByUid.get(selectedUid);
    const w = warnings.find((x) => x.targetUid === selectedUid);
    const email = d?.email || a?.email || r?.email || w?.targetEmail || '';
    const displayName =
      d?.displayName || a?.displayName || r?.displayName || w?.targetName || selectedUid;
    return {
      uid: selectedUid,
      email,
      displayName,
      discordUsername: d?.discordUsername || '',
      sources: d?.sources || [],
      restriction: r || null,
      staffRecord: a || null,
      protectionReason: getTargetProtectionReason(selectedUid, email),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUid, directoryByUid, staffByUid, restrictionByUid, warnings, adminCtx.isSuperAdmin, user.uid]);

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

  const loadInspectorCollection = async (uid: string, sub: InspectorSubTab) => {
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
    field: 'blockMessages' | 'blockDms' | 'blockParties' | 'blockViewSheets' | 'blockCloudUploads',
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
      setRestrictions(await listAllRestrictions());
      onMyRestrictionChanged?.();
      onToast(`${field} ${nextVal ? 'enabled' : 'lifted'} for ${selectedTarget.displayName}.`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update restriction.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleSetTimeout = async (durationMs: number) => {
    if (!selectedTarget) return;
    const protection = getTargetProtectionReason(selectedTarget.uid, selectedTarget.email);
    if (protection) {
      onToast(protection, 'err');
      return;
    }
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
          timeoutUntilMs: durationMs > 0 ? Date.now() + durationMs : 0,
          reason: restrictReason.trim() || selectedTarget.restriction?.reason || '',
        },
      });
      setRestrictions(await listAllRestrictions());
      onToast(durationMs > 0 ? `Timeout applied to ${selectedTarget.displayName}.` : `Timeout cleared.`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update timeout.', 'err');
    } finally {
      setBusyMsg(null);
    }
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
      setRestrictions(await listAllRestrictions());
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
      onToast(`Updated ${res.sharesUpdated} share(s) and ${res.partiesUpdated} party sheet(s).`, 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Force-sync failed.', 'err');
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
      setConfirmRemoveAdminUid(null);
      setAdmins(await listAdminAccounts());
      onToast('Staff access removed.', 'ok');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove staff account.', 'err');
    } finally {
      setBusyMsg(null);
    }
  };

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
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Admin and Moderation Console"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Shield className="h-5 w-5 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide">Admin &amp; Moderation Console</h2>
                <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                  {adminCtx.roleLabel}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--ink-muted)]">
                {userDisplayName} · Server-enforced permissions · Offline local saves always stay available
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {busyMsg && (
              <span className="hidden text-[11px] text-[var(--accent)] sm:inline">{busyMsg}</span>
            )}
            <button
              type="button"
              onClick={refreshCoreData}
              disabled={loading}
              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] disabled:opacity-50"
              title="Refresh data"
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
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {/* ===================== TAB 1: USERS & MODERATION ===================== */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left: User list */}
              <div className="flex flex-col gap-2 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                    App Users ({allKnownUsers.length})
                  </span>
                  {canViewAccounts && (
                    <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                      {canInspectFiles ? 'Directory + Profiles + Owners' : 'Directory + Profiles'}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={
                      canViewAccounts ? 'Search by name, email, Discord, or UID…' : 'Search by name or UID…'
                    }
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
                      ...(canViewAccounts
                        ? [{ id: 'directory' as const, label: 'Directory', count: userFilterCounts.directory }]
                        : []),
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
                {!canViewAccounts && (
                  <p className="rounded border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
                    Your role hides account emails. Select a staff/flagged/restricted user below or paste a user UID.
                  </p>
                )}
                <div className="max-h-[48vh] space-y-1.5 overflow-y-auto pr-1">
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
                                <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                                  Super Admin
                                </span>
                              ) : staffRec ? (
                                <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--accent)]">
                                  {staffRec.preset}
                                </span>
                              ) : null}
                              {openFlags > 0 && (
                                <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                  {openFlags} flag{openFlags === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>
                          </div>
                          {canViewAccounts && u.email && (
                            <div className="truncate text-[11px] text-[var(--ink-muted)]">{u.email}</div>
                          )}
                          {canViewAccounts && u.discordUsername && (
                            <div className="truncate text-[11px] text-indigo-800 dark:text-indigo-200">
                              Discord: {u.discordUsername}
                            </div>
                          )}
                          <div className="mt-0.5 truncate font-mono text-[10px] text-[var(--ink-muted)]">
                            UID: {u.uid}
                          </div>
                          {canViewAccounts && u.sources.length > 0 && (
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
                          {r && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {isTimeoutActive(r) && (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-800 dark:text-amber-300">
                                  Timeout · {formatTimeoutRemaining(r.timeoutUntilMs)}
                                </span>
                              )}
                              {r.blockMessages && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Chat
                                </span>
                              )}
                              {r.blockDms && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No DMs
                                </span>
                              )}
                              {r.blockParties && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Parties
                                </span>
                              )}
                              {r.blockViewSheets && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  No Sheet Viewing
                                </span>
                              )}
                              {r.blockCloudUploads && (
                                <span className="rounded bg-red-600/25 px-1.5 py-0.5 text-[10px] text-red-700 dark:text-red-300">
                                  No Cloud Uploads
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

              {/* Right: Moderation actions for selected user */}
              <div className="rounded-lg border border-[var(--border-line)] bg-[var(--bg-well)] p-3.5 lg:col-span-7">
                {!selectedTarget ? (
                  <div className="flex h-full min-h-[220px] items-center justify-center text-xs text-[var(--ink-muted)]">
                    Select an account on the left to warn, time out, ban, or inspect.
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
                            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent)]">
                              Super Admin
                            </span>
                          ) : selectedTarget.staffRecord ? (
                            <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-medium capitalize text-[var(--accent)]">
                              {selectedTarget.staffRecord.preset}
                            </span>
                          ) : null}
                        </div>
                        {canViewAccounts && selectedTarget.email && (
                          <p className="text-xs text-[var(--ink-muted)]">{selectedTarget.email}</p>
                        )}
                        {canViewAccounts && selectedTarget.discordUsername && (
                          <p className="text-xs text-indigo-800 dark:text-indigo-200">
                            Discord: {selectedTarget.discordUsername}
                          </p>
                        )}
                        <p className="font-mono text-[11px] text-[var(--ink-muted)]">UID: {selectedTarget.uid}</p>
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
                            Inspect Files
                          </button>
                        )}
                        {canFullClearRestriction &&
                          selectedTarget.restriction &&
                          !selectedTarget.protectionReason && (
                            <button
                              type="button"
                              onClick={handleClearAllRestrictions}
                              className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/25"
                            >
                              Clear All Restrictions
                            </button>
                          )}
                      </div>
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
                              placeholder="e.g., Spamming party chat, repeated guideline violation…"
                              className="w-full rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        )}

                        {/* Timeouts */}
                        {(canTimeout || canBanSocial) && (
                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
                              <span>Temporary Timeout (mutes Party Chat &amp; DMs)</span>
                              {isTimeoutActive(selectedTarget.restriction) && (
                                <span className="text-[11px] text-amber-800 dark:text-amber-300">
                                  Active: {formatTimeoutRemaining(selectedTarget.restriction!.timeoutUntilMs)}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {[
                                { label: '15m', ms: 15 * 60_000 },
                                { label: '1h', ms: 60 * 60_000 },
                                { label: '24h', ms: 24 * 60 * 60_000 },
                                { label: '7d', ms: 7 * 24 * 60 * 60_000 },
                              ].map((t) => (
                                <button
                                  key={t.label}
                                  type="button"
                                  onClick={() => handleSetTimeout(t.ms)}
                                  className="rounded border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-500/25"
                                >
                                  Timeout {t.label}
                                </button>
                              ))}
                              {isTimeoutActive(selectedTarget.restriction) && (
                                <button
                                  type="button"
                                  onClick={() => handleSetTimeout(0)}
                                  className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-3 py-1 text-xs hover:border-[var(--accent)]"
                                >
                                  Lift Timeout
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Granular bans/blocks */}
                        <div>
                          <div className="mb-1.5 text-xs font-medium">Server-Enforced Feature Blocks</div>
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
                              ] as const
                            ).map((item) => {
                              const Icon = item.icon;
                              const checked = Boolean(selectedTarget.restriction?.[item.key]);
                              return (
                                <label
                                  key={item.key}
                                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs transition ${
                                    checked
                                      ? 'border-rose-500/60 bg-rose-500/15'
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
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-line)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  {filteredWarnings.length} flag(s)
                </span>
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
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                w.severity === 'urgent'
                                  ? 'bg-red-600/25 text-red-700 dark:text-red-300'
                                  : w.severity === 'warning'
                                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                    : 'bg-sky-500/20 text-sky-800 dark:text-sky-300'
                              }`}
                            >
                              {w.severity}
                            </span>
                            <span className="font-semibold">{w.targetName || w.targetUid}</span>
                            {canViewAccounts && w.targetEmail && (
                              <span className="text-[11px] text-[var(--ink-muted)]">{w.targetEmail}</span>
                            )}
                            <span className="rounded border border-[var(--border-line)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--ink-muted)]">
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
                            className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px] hover:border-[var(--accent)]"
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
                              className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] text-emerald-800 dark:text-emerald-300"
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
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px] text-[var(--ink-muted)]"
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
                              className="rounded border border-rose-500/40 bg-rose-500/15 p-1 text-rose-700 dark:text-rose-300"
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
                {canViewAccounts && allKnownUsers.length > 0 && (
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
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-line)] text-[var(--ink-muted)]'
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
                          {inspectorSub === 'characters' && canEditFiles && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleForceSyncDiscord(docItem)}
                                disabled={Boolean(busyMsg)}
                                className="rounded border border-indigo-400/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] text-indigo-800 dark:text-indigo-200 hover:bg-indigo-500/25"
                              >
                                Force-Sync Discord
                              </button>
                              <button
                                type="button"
                                onClick={() => handleForceSyncSharesParties(docItem)}
                                disabled={Boolean(busyMsg)}
                                className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25"
                              >
                                Force-Sync Shares/Parties
                              </button>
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
                              ? 'text-rose-400'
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
                                  className="rounded border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs text-indigo-800 dark:text-indigo-200"
                                >
                                  Sync Discord
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleForceSyncSharesParties(selectedDoc)}
                                  disabled={Boolean(busyMsg)}
                                  className="rounded border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs text-emerald-800 dark:text-emerald-200"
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
                                className="rounded border border-[var(--border-line)] px-2 py-1 text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(selectedDoc.id)}
                              className="rounded border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs text-rose-700 dark:text-rose-300"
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

          {/* ===================== TAB 4: ADMINS & ROLES (SUPER ADMIN ONLY) ===================== */}
          {activeTab === 'admins' && adminCtx.isSuperAdmin && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--bg-hover)] p-3">
                  <div className="mb-1.5 text-xs font-semibold text-[var(--accent)]">
                    Hardcoded Super Admins (Permanent)
                  </div>
                  <div className="space-y-1">
                    {SUPER_ADMIN_EMAILS.map((em) => (
                      <div key={em} className="flex items-center justify-between text-xs">
                        <span className="font-mono">{em}</span>
                        <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]">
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
                              <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--accent)]">
                                {a.preset}
                              </span>
                              {!a.active && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-700 dark:text-rose-300">
                                  Disabled
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-[var(--ink-muted)]">{a.email}</div>
                            <div className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                              UID: {a.uid}
                            </div>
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
                              className="rounded border border-[var(--border-line)] bg-[var(--bg-card)] px-2 py-1 text-[11px] hover:border-[var(--accent)]"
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
                                className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] text-rose-700 dark:text-rose-300"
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
    </div>
  );
};
