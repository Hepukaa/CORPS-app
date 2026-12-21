import React, { useEffect, useMemo, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  ArrowLeft,
  BookmarkPlus,
  Bug,
  Check,
  Cloud,
  Copy,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  LogIn,
  LogOut,
  MapPin,
  Monitor,
  Pencil,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BuildCategory,
  SavedBuild,
  SavedSubscription,
  SharedCollection,
  buildShareUrl,
  makeSubscriptionId,
  normalizeShareCode,
  subscribeToSharedCollection,
} from '../lib/storage';
import { AttachedBug } from '../engine/systemsMath';
import { findDuplicatePowerBuilds } from '../engine/powerMath';
import { User } from '../lib/firebase';

interface LibraryViewProps {
  builds: SavedBuild[];
  user: User | null;
  cloudLoading: boolean;
  myShares: SharedCollection[];
  activeShareCode: string | null;
  savedArmorySubscriptions?: SavedSubscription[];
  onSaveArmorySubscription?: (sub: {
    kind: 'armory';
    code: string;
    title: string;
    ownerName?: string;
  }) => Promise<void>;
  onRemoveArmorySubscription?: (subId: string) => Promise<void>;
  onOpenShareCode: (code: string | null) => void;
  onOpenShareModal: (folder?: string) => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onConnectDesktop?: () => void;
  onRefreshCloud: () => Promise<void>;
  onSyncLocalToCloud: () => Promise<void>;
  onLoadBuild: (build: SavedBuild) => void;
  onEditBuildMeta: (build: SavedBuild) => void;
  onDuplicateBuild: (build: SavedBuild) => Promise<void>;
  onSaveSharedCopy: (build: SavedBuild) => Promise<void>;
  onDeleteBuild: (build: SavedBuild) => Promise<void>;
  onBatchDeleteBuilds?: (builds: SavedBuild[]) => Promise<void>;
  onSendToMap: (build: SavedBuild) => void;
  onSendToSpaceTime?: (build: SavedBuild) => void;
  availableParties?: { code: string; name: string }[];
  activePartyCode?: string | null;
  onShareFolderToParty?: (partyCode: string, folder: string, builds: SavedBuild[]) => Promise<void>;
  onExportJson: (subset: SavedBuild[]) => void;
  onImportJson: (file: File) => Promise<void>;
}

type SmartTypeFilter =
  | 'all'
  | 'guns'
  | 'conventional'
  | 'energy'
  | 'armor'
  | 'vehicle'
  | 'melee'
  | 'explosives'
  | 'power'
  | 'ai'
  | 'systems_other';

const SMART_FILTER_OPTS: { key: SmartTypeFilter; label: string }[] = [
  { key: 'all', label: 'All Items' },
  { key: 'guns', label: 'Guns (All)' },
  { key: 'conventional', label: 'Firearms' },
  { key: 'energy', label: 'Energy Weapons' },
  { key: 'armor', label: 'Armor & Suits' },
  { key: 'vehicle', label: 'Vehicles' },
  { key: 'melee', label: 'Melee' },
  { key: 'explosives', label: 'Explosives' },
  { key: 'power', label: 'Powers' },
  { key: 'ai', label: 'AI & Computers' },
  { key: 'systems_other', label: 'Buildings / Power / Other' },
];

const CAT_LABELS: Record<BuildCategory, string> = {
  conventional: 'Firearms',
  energy: 'Energy',
  melee: 'Melee',
  special: 'Special',
  vehicle: 'Vehicle VDS',
  reverse: 'Reverse',
  systems: 'Systems',
  power: 'CORPS Power',
};

const SUBTAB_LABELS: Record<string, string> = {
  armor: 'Armor & Personal',
  explosion: 'Explosives',
  veh_weapon: 'Veh. Weapon',
  crafting: 'Crafting',
  power_plant: 'Power Plant',
  train: 'Train & Rail',
  ai_comp: 'AI & Computer',
  building: 'Building',
};

type SortKey = 'updated' | 'name' | 'folder' | 'tl' | 'mass' | 'cost';

const RECENT_SHARES_KEY = '3g3_corps_recent_shares_v1';
const LIBRARY_VIEW_MODE_KEY = '3g3_corps_library_view_mode_v1';
const LIBRARY_SORT_KEY = '3g3_corps_library_sort_v1';

function loadSavedViewMode(): 'table' | 'cards' {
  try {
    const raw = localStorage.getItem(LIBRARY_VIEW_MODE_KEY);
    return raw === 'cards' || raw === 'table' ? raw : 'table';
  } catch {
    return 'table';
  }
}

function loadSavedSortKey(): SortKey {
  try {
    const raw = localStorage.getItem(LIBRARY_SORT_KEY);
    if (raw === 'updated' || raw === 'name' || raw === 'folder' || raw === 'tl' || raw === 'mass' || raw === 'cost') {
      return raw;
    }
    return 'updated';
  } catch {
    return 'updated';
  }
}

interface RecentShareEntry {
  code: string;
  title: string;
}

function loadRecentShares(): RecentShareEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_SHARES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function rememberRecentShare(code: string, title: string): RecentShareEntry[] {
  const prev = loadRecentShares().filter((e) => e.code !== code);
  const next = [{ code, title }, ...prev].slice(0, 6);
  try {
    localStorage.setItem(RECENT_SHARES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function matchesSmartFilter(b: SavedBuild, f: SmartTypeFilter): boolean {
  if (f === 'all') return true;
  if (f === 'guns') {
    return (
      b.category === 'conventional' ||
      b.category === 'energy' ||
      b.category === 'special' ||
      b.category === 'reverse' ||
      (b.category === 'systems' && b.subTab === 'veh_weapon')
    );
  }
  if (f === 'conventional') return b.category === 'conventional' || b.category === 'reverse';
  if (f === 'energy') return b.category === 'energy';
  if (f === 'armor') return b.category === 'systems' && b.subTab === 'armor';
  if (f === 'vehicle') return b.category === 'vehicle' || (b.category === 'systems' && b.subTab === 'train');
  if (f === 'melee') return b.category === 'melee';
  if (f === 'explosives') return b.category === 'systems' && b.subTab === 'explosion';
  if (f === 'power') return b.category === 'power';
  if (f === 'ai') return b.category === 'systems' && b.subTab === 'ai_comp';
  if (f === 'systems_other') {
    return (
      b.category === 'systems' &&
      b.subTab !== 'armor' &&
      b.subTab !== 'explosion' &&
      b.subTab !== 'ai_comp' &&
      b.subTab !== 'veh_weapon' &&
      b.subTab !== 'train'
    );
  }
  return true;
}

function getAttachedBugs(b: SavedBuild): AttachedBug[] {
  const raw = b.payload?.attachedBugs;
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is AttachedBug => Boolean(x && typeof x === 'object' && typeof (x as AttachedBug).text === 'string'));
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  builds,
  user,
  cloudLoading,
  myShares,
  activeShareCode,
  savedArmorySubscriptions = [],
  onSaveArmorySubscription,
  onRemoveArmorySubscription,
  onOpenShareCode,
  onOpenShareModal,
  onSignIn,
  onSignOut,
  onConnectDesktop,
  onRefreshCloud,
  onSyncLocalToCloud,
  onLoadBuild,
  onEditBuildMeta,
  onDuplicateBuild,
  onSaveSharedCopy,
  onDeleteBuild,
  onBatchDeleteBuilds,
  onSendToMap,
  onSendToSpaceTime,
  availableParties = [],
  activePartyCode = null,
  onShareFolderToParty,
  onExportJson,
  onImportJson,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<SmartTypeFilter>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [storageFilter, setStorageFilter] = useState<'all' | 'cloud' | 'local'>('all');
  const [sortBy, setSortBy] = useState<SortKey>(() => loadSavedSortKey());
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => loadSavedViewMode());
  const [partyShareTarget, setPartyShareTarget] = useState<string>(
    () => activePartyCode || availableParties[0]?.code || ''
  );
  const [partyFolderPicker, setPartyFolderPicker] = useState<string>('General');
  const [sharingToPartyBusy, setSharingToPartyBusy] = useState(false);

  const handleChangeViewMode = (mode: 'table' | 'cards') => {
    setViewMode(mode);
    try {
      localStorage.setItem(LIBRARY_VIEW_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const handleChangeSortBy = (nextSort: SortKey) => {
    setSortBy(nextSort);
    try {
      localStorage.setItem(LIBRARY_SORT_KEY, nextSort);
    } catch {
      // ignore storage errors
    }
  };
  const [previewBuild, setPreviewBuild] = useState<SavedBuild | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Live Shared Library / Folder viewer state
  const [codeInput, setCodeInput] = useState('');
  const [recentShares, setRecentShares] = useState<RecentShareEntry[]>(() => loadRecentShares());
  const [sharedMeta, setSharedMeta] = useState<SharedCollection | null>(null);
  const [sharedItems, setSharedItems] = useState<SavedBuild[]>([]);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [sharedError, setSharedError] = useState<string | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [savedCopyId, setSavedCopyId] = useState<string | null>(null);

  // Subscribe in real time whenever activeShareCode changes
  useEffect(() => {
    if (!activeShareCode) {
      setSharedMeta(null);
      setSharedItems([]);
      setSharedError(null);
      setSharedLoading(false);
      return;
    }
    setSharedLoading(true);
    setSharedError(null);
    const unsub = subscribeToSharedCollection(
      activeShareCode,
      (meta) => {
        setSharedMeta(meta);
        setSharedLoading(false);
        if (meta) {
          setSharedError(null);
          setRecentShares(rememberRecentShare(meta.id, meta.title));
        }
      },
      (items) => {
        setSharedItems(items);
        setSharedLoading(false);
      },
      (errMsg) => {
        setSharedError(errMsg);
        setSharedLoading(false);
      }
    );
    return () => unsub();
  }, [activeShareCode]);

  const isSharedView = Boolean(activeShareCode);
  const sourceBuilds = isSharedView ? sharedItems : builds;

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const b of sourceBuilds) set.add(b.folder || 'General');
    return Array.from(set).sort();
  }, [sourceBuilds]);

  const localCount = useMemo(() => builds.filter((b) => b.storage === 'local').length, [builds]);
  const cloudCount = useMemo(() => builds.filter((b) => b.storage === 'cloud').length, [builds]);
  const duplicatePowerInfo = useMemo(
    () => (isSharedView ? { keepers: [], duplicates: [], groupCount: 0 } : findDuplicatePowerBuilds(builds)),
    [builds, isSharedView]
  );
  const [cleaningPowerDups, setCleaningPowerDups] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sourceBuilds.filter((b) => {
      if (!matchesSmartFilter(b, typeFilter)) return false;
      if (folderFilter !== 'all' && (b.folder || 'General') !== folderFilter) return false;
      if (!isSharedView && storageFilter !== 'all' && b.storage !== storageFilter) return false;
      if (q) {
        const hay = `${b.name} ${b.folder} ${b.notes} ${b.category} ${b.subTab} ${b.summary.primaryStat} ${b.summary.secondaryStat} ${b.summary.dvSummary} ${b.summary.avSummary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'folder') {
        const fa = (a.folder || 'General').toLowerCase();
        const fb = (b.folder || 'General').toLowerCase();
        if (fa !== fb) return fa.localeCompare(fb);
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'tl') return b.tl - a.tl;
      if (sortBy === 'mass') return (b.summary.massKg || 0) - (a.summary.massKg || 0);
      if (sortBy === 'cost') return (b.summary.costCr || 0) - (a.summary.costCr || 0);
      return b.updatedAtMs - a.updatedAtMs;
    });
  }, [sourceBuilds, search, typeFilter, folderFilter, storageFilter, sortBy, isSharedView]);

  const activeFolderShare = useMemo(() => {
    if (isSharedView || folderFilter === 'all') return null;
    return myShares.find((s) => s.scope === 'folder' && s.folder === folderFilter && s.active) || null;
  }, [isSharedView, folderFilter, myShares]);

  function fmtMass(kg: number): string {
    if (!kg || kg <= 0) return '—';
    if (kg >= 1000) return `${(kg / 1000).toFixed(2)} t`;
    if (kg < 1) return `${Math.round(kg * 1000)} g`;
    return `${kg.toFixed(kg < 10 ? 2 : 1)} kg`;
  }

  function fmtCost(cr: number): string {
    if (!cr || cr <= 0) return '—';
    if (cr >= 1_000_000) return `${(cr / 1_000_000).toFixed(2)} MCr`;
    return `${Math.round(cr).toLocaleString()} Cr`;
  }

  function fmtCat(b: SavedBuild): string {
    if (b.category === 'systems' && b.subTab && SUBTAB_LABELS[b.subTab]) {
      return SUBTAB_LABELS[b.subTab];
    }
    return CAT_LABELS[b.category] || b.category;
  }

  const handleOpenCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeShareCode(codeInput);
    if (!cleaned) return;
    setFolderFilter('all');
    setTypeFilter('all');
    onOpenShareCode(cleaned);
    setCodeInput('');
  };

  const handleCopyCurrentShareLink = async () => {
    if (!activeShareCode) return;
    try {
      await navigator.clipboard.writeText(buildShareUrl(activeShareCode));
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSaveCopyClick = async (b: SavedBuild) => {
    await onSaveSharedCopy(b);
    setSavedCopyId(b.id);
    setTimeout(() => setSavedCopyId((prev) => (prev === b.id ? null : prev)), 2000);
  };

  return (
    <div className="space-y-4">
      {/* TOP BANNER: Either Live Shared Campaign Armory OR Personal Account & Sharing Bar */}
      {isSharedView ? (
        <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setFolderFilter('all');
                    onOpenShareCode(null);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> My Library
                </button>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ok)]">
                  <Radio className="w-3.5 h-3.5 animate-pulse" />
                  Live Real-Time Sync
                </span>
                <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  Code: <strong className="text-[var(--ink-main)]">{activeShareCode}</strong>
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold font-display text-[var(--ink-main)]">
                {sharedMeta ? sharedMeta.title : sharedLoading ? 'Connecting to Shared Campaign…' : 'Shared Campaign Armory'}
              </h2>
              {sharedMeta && (
                <div className="text-xs text-[var(--ink-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>Shared by <strong className="text-[var(--ink-main)]">{sharedMeta.ownerName}</strong></span>
                  <span>·</span>
                  <span>{sharedMeta.scope === 'all' ? 'Full Campaign Library' : `Folder: ${sharedMeta.folder}`}</span>
                  <span>·</span>
                  <span>{sharedItems.length} available item{sharedItems.length === 1 ? '' : 's'}</span>
                </div>
              )}
              {sharedMeta?.description && (
                <p className="text-xs text-[var(--ink-main)] pt-1">
                  {sharedMeta.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {onSaveArmorySubscription && activeShareCode && (() => {
                const subId = makeSubscriptionId('armory', activeShareCode);
                const isPinned = savedArmorySubscriptions.some((s) => s.id === subId);
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (isPinned && onRemoveArmorySubscription) {
                        void onRemoveArmorySubscription(subId);
                      } else {
                        void onSaveArmorySubscription({
                          kind: 'armory',
                          code: activeShareCode,
                          title: sharedMeta?.title || activeShareCode,
                          ownerName: sharedMeta?.ownerName || '',
                        });
                      }
                    }}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border cursor-pointer ${
                      isPinned
                        ? 'border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ok)]'
                        : 'border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white'
                    }`}
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    {isPinned ? 'Saved to Account' : 'Save Bookmark'}
                  </button>
                );
              })()}
              <button
                type="button"
                onClick={() => void handleCopyCurrentShareLink()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedShareLink ? 'Copied Link!' : 'Copy Share Link'}
              </button>
              <button
                type="button"
                onClick={() => onExportJson(filtered)}
                disabled={filtered.length === 0}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export JSON
              </button>
            </div>
          </div>

          {sharedError && (
            <div className="p-3 text-xs bg-[var(--bg-well)] border border-[var(--danger)] text-[var(--danger)]">
              {sharedError}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Account & Cloud Sync Banner */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
                {user?.photoURL ? (
                  <img src={user.photoURL} alt="" className="w-9 h-9 object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <Cloud className="w-4 h-4 text-[var(--ink-muted)]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink-main)] truncate">
                  {user ? `Signed in as ${user.email}` : 'Local Browser Storage (Sign in to Sync & Share Live Campaign Folders)'}
                </div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  {cloudCount} Cloud · {localCount} Local · {builds.length} Total Builds
                  {myShares.length > 0 ? ` · ${myShares.filter((s) => s.active).length} Live Share${myShares.filter((s) => s.active).length === 1 ? '' : 's'}` : ''}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenShareModal(folderFilter !== 'all' ? folderFilter : undefined)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                {folderFilter !== 'all' ? `Share "${folderFilter}"` : 'Share Folder / Library'}
                {myShares.filter((s) => s.active).length > 0 && (
                  <span className="font-mono-num text-[10px] opacity-90">({myShares.filter((s) => s.active).length})</span>
                )}
              </button>

              {duplicatePowerInfo.duplicates.length > 0 && (
                <button
                  type="button"
                  disabled={cleaningPowerDups}
                  onClick={async () => {
                    setCleaningPowerDups(true);
                    try {
                      if (onBatchDeleteBuilds) {
                        await onBatchDeleteBuilds(duplicatePowerInfo.duplicates);
                      } else {
                        for (const dup of duplicatePowerInfo.duplicates) {
                          await onDeleteBuild(dup);
                        }
                      }
                    } finally {
                      setCleaningPowerDups(false);
                    }
                  }}
                  title={`Clean ${duplicatePowerInfo.duplicates.length} duplicate power(s) (keeps cloud-synced / newest copy in each group)`}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {cleaningPowerDups
                    ? 'Cleaning...'
                    : `Clean Duplicate Powers (${duplicatePowerInfo.duplicates.length})`}
                </button>
              )}

              {onShareFolderToParty && availableParties.length > 0 && builds.length > 0 && (() => {
                const uniqueFolders = Array.from(new Set(builds.map((b) => b.folder || 'General'))).sort();
                const effectiveFolder =
                  folderFilter !== 'all'
                    ? folderFilter
                    : uniqueFolders.includes(partyFolderPicker)
                      ? partyFolderPicker
                      : uniqueFolders[0] || 'General';
                const effectiveParty =
                  partyShareTarget && availableParties.some((p) => p.code === partyShareTarget)
                    ? partyShareTarget
                    : activePartyCode || availableParties[0]?.code || '';
                const folderCount = builds.filter((b) => (b.folder || 'General') === effectiveFolder).length;
                return (
                  <div className="inline-flex flex-wrap items-center gap-1 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] px-2 py-1">
                    {folderFilter === 'all' && (
                      <select
                        aria-label="Pick folder to share with Party"
                        value={effectiveFolder}
                        onChange={(e) => setPartyFolderPicker(e.target.value)}
                        className="px-1.5 py-0.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] max-w-[130px]"
                      >
                        {uniqueFolders.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    )}
                    <select
                      aria-label="Select Party to share folder into"
                      value={effectiveParty}
                      onChange={(e) => setPartyShareTarget(e.target.value)}
                      className="px-1.5 py-0.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] max-w-[140px]"
                    >
                      {availableParties.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={sharingToPartyBusy || !effectiveParty || folderCount === 0}
                      onClick={async () => {
                        const targetBuilds = builds.filter((b) => (b.folder || 'General') === effectiveFolder);
                        if (!effectiveParty || targetBuilds.length === 0) return;
                        setSharingToPartyBusy(true);
                        try {
                          await onShareFolderToParty(effectiveParty, effectiveFolder, targetBuilds);
                        } finally {
                          setSharingToPartyBusy(false);
                        }
                      }}
                      title={`Publish all ${folderCount} item(s)/power(s) in "${effectiveFolder}" into this Party`}
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold bg-[var(--accent-sec)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>{sharingToPartyBusy ? 'Sharing...' : `Share "${effectiveFolder}" (${folderCount}) → Party`}</span>
                    </button>
                  </div>
                );
              })()}

              {user ? (
                <>
                  {localCount > 0 && (
                    <button
                      type="button"
                      onClick={onSyncLocalToCloud}
                      disabled={cloudLoading}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-[var(--ok)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Cloud className="w-3.5 h-3.5" /> Sync Local → Cloud ({localCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRefreshCloud}
                    disabled={cloudLoading}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--border-strong)] text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" /> Sign in with Google
                </button>
              )}

              {onConnectDesktop && (
                <button
                  type="button"
                  onClick={onConnectDesktop}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
                  title="Connect your local PC Desktop App to your Google account"
                >
                  <Monitor className="w-3.5 h-3.5 text-[var(--accent)]" /> Connect Desktop
                </button>
              )}

              <button
                type="button"
                onClick={() => onExportJson(filtered)}
                disabled={filtered.length === 0}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                title="Export filtered builds as a JSON backup file"
              >
                <Download className="w-3.5 h-3.5" /> Export JSON
              </button>
              <label className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Import JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onImportJson(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Open a GM's Shared Campaign Code / Link Bar */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <form onSubmit={handleOpenCodeSubmit} className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-main)] shrink-0">
                <Globe className="w-4 h-4 text-[var(--accent)]" />
                <span>Open Shared Campaign:</span>
              </div>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Paste GM share code or link (e.g. ARMORY-7K4M9X)…"
                className="flex-1 min-w-[200px] h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={!codeInput.trim()}
                className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-[var(--accent-sec)] text-white hover:opacity-90 disabled:opacity-40 shrink-0 cursor-pointer"
              >
                Open Live Armory
              </button>
            </form>

            {(savedArmorySubscriptions.length > 0 || recentShares.length > 0) && (
              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-[var(--ink-muted)]">
                  {savedArmorySubscriptions.length > 0 ? 'Saved:' : 'Recent:'}
                </span>
                {savedArmorySubscriptions.slice(0, 6).map((sub) => (
                  <div key={sub.id} className="inline-flex items-center border border-[var(--accent-sec)] bg-[var(--bg-surface)]">
                    <button
                      type="button"
                      onClick={() => onOpenShareCode(sub.code)}
                      className="px-2 py-1 hover:bg-[var(--bg-hover)] text-[var(--ink-main)] truncate max-w-[160px] cursor-pointer"
                      title={`Open saved live armory ${sub.title} (${sub.code})`}
                    >
                      {sub.title}
                    </button>
                    {onRemoveArmorySubscription && (
                      <button
                        type="button"
                        onClick={() => void onRemoveArmorySubscription(sub.id)}
                        title="Remove saved bookmark"
                        className="px-1 py-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer border-l border-[var(--border-line)]"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
                {recentShares
                  .filter((rs) => !savedArmorySubscriptions.some((s) => s.code === rs.code))
                  .slice(0, 3)
                  .map((rs) => (
                    <button
                      key={rs.code}
                      type="button"
                      onClick={() => onOpenShareCode(rs.code)}
                      className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] truncate max-w-[160px] cursor-pointer"
                      title={`Open live shared armory ${rs.title} (${rs.code})`}
                    >
                      {rs.title}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Item-Type Filter Bar (Guns, Armor, Vehicles, Melee, Explosives, AI, etc.) */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {SMART_FILTER_OPTS.map((opt) => {
            const active = typeFilter === opt.key;
            const count = sourceBuilds.filter((b) => matchesSmartFilter(b, opt.key)).length;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={`min-h-[34px] px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {opt.label}{' '}
                <span className="font-mono-num text-[10px] opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 justify-between pt-2 border-t border-[var(--border-line)]">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search weapons, armor, vehicles, stats..."
                className="w-full h-9 pl-8 pr-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            {folders.length > 1 && (
              <select
                aria-label="Filter by folder"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="h-9 px-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="all">All Folders</option>
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            )}

            {activeFolderShare && (
              <span className="text-[11px] font-mono-num text-[var(--ok)] inline-flex items-center gap-1">
                <Radio className="w-3 h-3" /> Shared ({activeFolderShare.id})
              </span>
            )}

            {!isSharedView && (
              <select
                aria-label="Filter by storage"
                value={storageFilter}
                onChange={(e) => setStorageFilter(e.target.value as 'all' | 'cloud' | 'local')}
                className="h-9 px-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="all">Local + Cloud</option>
                <option value="cloud">Cloud Only</option>
                <option value="local">Local Only</option>
              </select>
            )}

            <select
              aria-label="Sort builds"
              value={sortBy}
              onChange={(e) => handleChangeSortBy(e.target.value as SortKey)}
              className="h-9 px-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            >
              <option value="updated">Sort: Recent</option>
              <option value="folder">Sort: Folder</option>
              <option value="name">Sort: Name</option>
              <option value="tl">Sort: Tech Level</option>
              <option value="mass">Sort: Mass</option>
              <option value="cost">Sort: Cost</option>
            </select>
          </div>

          <div className="flex items-center gap-1 self-end lg:self-auto">
            <button
              type="button"
              onClick={() => handleChangeViewMode('table')}
              className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border cursor-pointer ${
                viewMode === 'table'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" /> Reference Table
            </button>
            <button
              type="button"
              onClick={() => handleChangeViewMode('cards')}
              className={`min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border cursor-pointer ${
                viewMode === 'cards'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Gallery
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <FolderOpen className="w-8 h-8 mx-auto text-[var(--ink-muted)]" />
          <div className="text-sm font-semibold">
            {sharedLoading
              ? 'Loading live campaign armory…'
              : sourceBuilds.length === 0
                ? isSharedView
                  ? 'No items in this shared campaign yet'
                  : 'No saved builds yet'
                : 'No builds match your filters'}
          </div>
          <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
            {isSharedView
              ? 'As soon as the GM saves a Cloud weapon, armor, or vehicle into this folder, it will pop in here automatically in real time.'
              : sourceBuilds.length === 0
                ? 'Design any gun, armor, vehicle, grenade, AI, or building in the calculator tabs and click "Save Build" (or Ctrl+S) to organize it into campaign folders and share live with players.'
                : 'Try clearing your search or switching to "All Items" / "All Folders".'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* Organized Quick-Reference Table */
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-line)] bg-[var(--bg-well)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                <th className="py-2 px-2.5 w-12">Img</th>
                <th className="py-2 px-2.5">Name &amp; Folder</th>
                <th className="py-2 px-2.5">Type</th>
                <th className="py-2 px-2.5 text-center">TL</th>
                <th className="py-2 px-2.5">DV / AV</th>
                <th className="py-2 px-2.5">Range / Speed / Blast</th>
                <th className="py-2 px-2.5 text-right">Mass</th>
                <th className="py-2 px-2.5 text-right">Cost</th>
                <th className="py-2 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-line)]">
              {filtered.map((b) => {
                const bugs = getAttachedBugs(b);
                const activeBugs = bugs.filter((bg) => !bg.fixed).length;
                return (
                  <tr key={`${b.storage}-${b.id}`} className="hover:bg-[var(--bg-well)]/60">
                    <td className="py-2 px-2.5">
                      {b.imageData ? (
                        <button
                          type="button"
                          onClick={() => setPreviewBuild(b)}
                          className="w-12 h-9 flex items-center justify-center bg-[var(--bg-canvas)] overflow-hidden border border-[var(--border-line)] hover:border-[var(--accent)] cursor-pointer"
                          title="Click to inspect full reference card"
                        >
                          <img src={b.imageData} alt={b.name} className="max-w-full max-h-full object-contain" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPreviewBuild(b)}
                          className="w-12 h-9 flex items-center justify-center border border-dashed border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                          title="Open reference card"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                    <td className="py-2 px-2.5">
                      <div className="font-semibold text-[var(--ink-main)] flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setPreviewBuild(b)}
                          className="text-left hover:underline cursor-pointer"
                        >
                          {b.name}
                        </button>
                        {!isSharedView && (
                          b.storage === 'cloud' ? (
                            <span title="Saved in Cloud Account">
                              <Cloud className="w-3 h-3 text-[var(--accent-sec)] shrink-0" />
                            </span>
                          ) : (
                            <span title="Saved Locally in Browser">
                              <HardDrive className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                            </span>
                          )
                        )}
                        {activeBugs > 0 && (
                          <span
                            title={`${activeBugs} active design bug(s) attached`}
                            className="inline-flex items-center gap-0.5 text-[10px] font-mono-num text-[var(--warn)]"
                          >
                            <Bug className="w-3 h-3" /> {activeBugs}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {b.folder || 'General'}
                        {b.notes ? ` · ${b.notes.slice(0, 60)}${b.notes.length > 60 ? '…' : ''}` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-2.5 whitespace-nowrap text-[var(--ink-main)]">
                      {fmtCat(b)}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono-num font-semibold">{b.tl}</td>
                    <td className="py-2 px-2.5 font-mono-num text-[11px]">
                      {b.summary.dvSummary || b.summary.avSummary || b.summary.primaryStat || '—'}
                      {b.summary.dvSummary && b.summary.avSummary ? (
                        <div className="text-[var(--ink-muted)]">{b.summary.avSummary}</div>
                      ) : null}
                    </td>
                    <td className="py-2 px-2.5 font-mono-num text-[11px]">
                      {b.summary.speedSummary ||
                        (b.summary.rangeM > 0 ? `Eff ${b.summary.rangeM}m` : '') ||
                        (b.summary.blastM > 0 ? `Blast ${b.summary.blastM}m` : '') ||
                        b.summary.secondaryStat ||
                        '—'}
                      {b.summary.blastM > 0 && b.summary.rangeM > 0 ? (
                        <div className="text-[var(--warn)]">Blast {b.summary.blastM}m</div>
                      ) : null}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono-num whitespace-nowrap">{fmtMass(b.summary.massKg)}</td>
                    <td className="py-2 px-2.5 text-right font-mono-num whitespace-nowrap">{fmtCost(b.summary.costCr)}</td>
                    <td className="py-2 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onLoadBuild(b)}
                          className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                          title="Load stats into calculator"
                        >
                          {isSharedView ? 'Inspect' : 'Load'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToMap(b)}
                          className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          title="Place on Tactical Hex Map"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[var(--accent-sec)]" />
                        </button>
                        {onSendToSpaceTime && b.category !== 'power' && (
                          <button
                            type="button"
                            onClick={() => onSendToSpaceTime(b)}
                            className="px-1.5 py-1 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                            title="Convert via 3G3 → TimeLords and add to SpaceTime Sheet"
                          >
                            → ST/TL
                          </button>
                        )}
                        {isSharedView ? (
                          <button
                            type="button"
                            onClick={() => void handleSaveCopyClick(b)}
                            className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                            title="Save a personal copy into your own library"
                          >
                            {savedCopyId === b.id ? (
                              <>
                                <Check className="w-3 h-3 text-[var(--ok)]" /> Saved
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3 h-3" /> Save Copy
                              </>
                            )}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onEditBuildMeta(b)}
                              className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              title="Edit name, folder, notes, or image"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDuplicateBuild(b)}
                              className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
                              title="Duplicate build"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === b.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  void onDeleteBuild(b);
                                }}
                                className="px-1.5 py-1 text-[10px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                              >
                                Confirm?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(b.id)}
                                className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                title="Delete build"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Card Gallery View */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((b) => {
            const bugs = getAttachedBugs(b);
            const activeBugs = bugs.filter((bg) => !bg.fixed).length;
            return (
              <div
                key={`${b.storage}-${b.id}`}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] flex flex-col overflow-hidden"
              >
                {b.imageData ? (
                  <button
                    type="button"
                    onClick={() => setPreviewBuild(b)}
                    className="h-44 w-full p-2 flex items-center justify-center bg-[var(--bg-canvas)] border-b border-[var(--border-line)] overflow-hidden cursor-pointer"
                    title="Click to inspect full reference card"
                  >
                    <img src={b.imageData} alt={b.name} className="max-w-full max-h-full w-auto h-auto object-contain" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPreviewBuild(b)}
                    className="h-24 w-full bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-center text-[var(--ink-muted)] text-xs gap-1.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" /> {fmtCat(b)} · TL{b.tl}
                  </button>
                )}

                <div className="p-3 flex-1 flex flex-col justify-between space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold leading-tight text-[var(--ink-main)]">{b.name}</h3>
                      <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
                        TL{b.tl}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-1.5 flex-wrap">
                      <span>{fmtCat(b)}</span>
                      <span>·</span>
                      <span>{b.folder || 'General'}</span>
                      {!isSharedView && (
                        <>
                          <span>·</span>
                          <span>{b.storage === 'cloud' ? 'Cloud' : 'Local'}</span>
                        </>
                      )}
                      {activeBugs > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[var(--warn)] font-mono-num">
                          · <Bug className="w-3 h-3" /> {activeBugs} bug{activeBugs === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono-num text-[var(--accent)] font-semibold pt-1">
                      {b.summary.primaryStat}
                    </div>
                    {b.summary.secondaryStat && (
                      <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                        {b.summary.secondaryStat}
                      </div>
                    )}
                    <div className="text-[11px] font-mono-num text-[var(--ink-muted)] flex gap-3 pt-0.5">
                      <span>Mass: {fmtMass(b.summary.massKg)}</span>
                      <span>Cost: {fmtCost(b.summary.costCr)}</span>
                    </div>
                    {b.notes && (
                      <p className="text-[11px] text-[var(--ink-muted)] pt-1 line-clamp-2">{b.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--border-line)]">
                    <button
                      type="button"
                      onClick={() => onLoadBuild(b)}
                      className="flex-1 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                    >
                      {isSharedView ? 'Inspect' : 'Load'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToMap(b)}
                      className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                      title="Send to Hex Map"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[var(--accent-sec)]" /> Map
                    </button>
                    {onSendToSpaceTime && b.category !== 'power' && (
                      <button
                        type="button"
                        onClick={() => onSendToSpaceTime(b)}
                        className="px-2 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                        title="Convert via 3G3 → TimeLords and add to SpaceTime Sheet"
                      >
                        → ST/TL
                      </button>
                    )}
                    {isSharedView ? (
                      <button
                        type="button"
                        onClick={() => void handleSaveCopyClick(b)}
                        className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                        title="Save a copy to your own library"
                      >
                        {savedCopyId === b.id ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditBuildMeta(b)}
                          className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          title="Edit details & image"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteBuild(b)}
                          className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Reference Lightbox Modal */}
      {previewBuild && (() => {
        const previewBugs = getAttachedBugs(previewBuild);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={previewBuild.name}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            {...backdropDismissProps(() => setPreviewBuild(null))}
          >
            <div className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] overflow-hidden shadow-2xl max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
                <div className="font-bold font-display text-sm truncate">{previewBuild.name}</div>
                <button type="button" onClick={() => setPreviewBuild(null)} aria-label="Close preview" className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto">
                {previewBuild.imageData && (
                  <img
                    src={previewBuild.imageData}
                    alt={previewBuild.name}
                    className="w-full max-h-64 object-contain bg-[var(--bg-canvas)] border-b border-[var(--border-line)]"
                  />
                )}
                <div className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono-num text-[var(--ink-muted)]">
                    <span>{fmtCat(previewBuild)}</span>
                    <span>· TL{previewBuild.tl}</span>
                    <span>· {previewBuild.folder || 'General'}</span>
                  </div>
                  <div className="font-mono-num font-semibold text-[var(--accent)]">
                    {previewBuild.summary.primaryStat}
                  </div>
                  {previewBuild.summary.secondaryStat && (
                    <div className="font-mono-num text-[var(--ink-muted)]">
                      {previewBuild.summary.secondaryStat}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num text-[11px]">
                    <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)]">
                      <div className="text-[var(--ink-muted)]">Mass</div>
                      <div>{fmtMass(previewBuild.summary.massKg)}</div>
                    </div>
                    <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)]">
                      <div className="text-[var(--ink-muted)]">Cost</div>
                      <div>{fmtCost(previewBuild.summary.costCr)}</div>
                    </div>
                    {previewBuild.summary.rangeM > 0 && (
                      <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)]">
                        <div className="text-[var(--ink-muted)]">Eff. Range</div>
                        <div>{previewBuild.summary.rangeM} m ({Math.ceil(previewBuild.summary.rangeM / 2)} hex)</div>
                      </div>
                    )}
                    {previewBuild.summary.blastM > 0 && (
                      <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)]">
                        <div className="text-[var(--ink-muted)]">Blast Radius</div>
                        <div>{previewBuild.summary.blastM} m</div>
                      </div>
                    )}
                  </div>
                  {previewBuild.notes && (
                    <p className="text-[var(--ink-main)] pt-1 whitespace-pre-wrap">{previewBuild.notes}</p>
                  )}
                  {previewBugs.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-line)] space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--warn)] flex items-center gap-1">
                        <Bug className="w-3.5 h-3.5" /> Attached Design Bugs ({previewBugs.length})
                      </div>
                      <ul className="space-y-1 text-[11px]">
                        {previewBugs.map((bg) => (
                          <li key={bg.id} className={bg.fixed ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-main)]'}>
                            <span className="font-mono-num uppercase text-[10px] mr-1">[{bg.fixed ? 'FIXED' : bg.severity}]</span>
                            {bg.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadBuild(previewBuild);
                        setPreviewBuild(null);
                      }}
                      className="flex-1 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer"
                    >
                      {isSharedView ? 'Inspect in Calculator' : 'Load into Calculator'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSendToMap(previewBuild);
                        setPreviewBuild(null);
                      }}
                      className="px-3 py-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-medium cursor-pointer"
                    >
                      Place on Map
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
