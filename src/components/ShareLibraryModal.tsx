import React, { useMemo, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  ExternalLink,
  FolderOpen,
  Globe,
  Link2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  SavedBuild,
  SharedCollection,
  buildShareUrl,
} from '../lib/storage';
import { User } from '../lib/firebase';

interface ShareLibraryModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  builds: SavedBuild[];
  shares: SharedCollection[];
  initialFolder?: string;
  onSignIn: () => Promise<void>;
  onSyncLocalToCloud: () => Promise<void>;
  onCreateShare: (opts: {
    ownerName: string;
    title: string;
    description: string;
    scope: 'folder' | 'all';
    folder: string;
  }) => Promise<SharedCollection | null>;
  onToggleShareActive: (share: SharedCollection) => Promise<void>;
  onResyncShare: (share: SharedCollection) => Promise<void>;
  onDeleteShare: (share: SharedCollection) => Promise<void>;
  onPreviewShare: (shareCode: string) => void;
}

export const ShareLibraryModal: React.FC<ShareLibraryModalProps> = ({
  open,
  onClose,
  user,
  builds,
  shares,
  initialFolder,
  onSignIn,
  onSyncLocalToCloud,
  onCreateShare,
  onToggleShareActive,
  onResyncShare,
  onDeleteShare,
  onPreviewShare,
}) => {
  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const b of builds) set.add(b.folder || 'General');
    if (initialFolder && initialFolder !== 'all') set.add(initialFolder);
    if (set.size === 0) set.add('General');
    return Array.from(set).sort();
  }, [builds, initialFolder]);

  const defaultScope: 'folder' | 'all' = initialFolder && initialFolder !== 'all' ? 'folder' : 'folder';
  const defaultFolder = initialFolder && initialFolder !== 'all' ? initialFolder : folders[0] || 'General';

  const [scope, setScope] = useState<'folder' | 'all'>(defaultScope);
  const [folder, setFolder] = useState<string>(defaultFolder);
  const [customFolder, setCustomFolder] = useState('');
  const [title, setTitle] = useState(
    initialFolder && initialFolder !== 'all' ? `${initialFolder} Armory` : ''
  );
  const [ownerName, setOwnerName] = useState(
    user?.displayName || user?.email?.split('@')[0] || 'Player'
  );
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!open) return null;

  const effectiveFolder = customFolder.trim() || folder || 'General';
  const matchingCloudCount = builds.filter(
    (b) => b.storage === 'cloud' && (scope === 'all' || (b.folder || 'General') === effectiveFolder)
  ).length;
  const matchingLocalCount = builds.filter(
    (b) => b.storage === 'local' && (scope === 'all' || (b.folder || 'General') === effectiveFolder)
  ).length;

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const created = await onCreateShare({
        ownerName:
          ownerName.trim() || user?.displayName || user?.email?.split('@')[0] || 'Player',
        title: title.trim() || (scope === 'all' ? 'Campaign Library' : `${effectiveFolder} Armory`),
        description: description.trim(),
        scope,
        folder: scope === 'folder' ? effectiveFolder : '',
      });
      if (created) {
        setTitle('');
        setDescription('');
        setCustomFolder('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create share link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Library"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 overflow-y-auto"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full max-w-2xl border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold font-display text-[var(--ink-main)] truncate">
                Share Campaign Folder or Library (Live Real-Time)
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Give players a link or code — updates automatically whenever you add, edit, or delete Cloud items.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-5">
          {!user ? (
            <div className="p-5 border border-[var(--border-line)] bg-[var(--bg-well)] text-center space-y-3">
              <Cloud className="w-8 h-8 mx-auto text-[var(--accent)]" />
              <div className="text-sm font-semibold">Sign in to Create Live Share Links</div>
              <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
                Shared folders sync live through Cloud Storage so players see your weapons, armor, and vehicles from any device. Players viewing your link do NOT need to sign in.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                Sign in with Google
              </button>
            </div>
          ) : (
            <>
              {/* Create New Share Form */}
              <form onSubmit={handleCreate} className="border border-[var(--border-line)] p-3.5 space-y-3 bg-[var(--bg-well)]">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Create a New Live Share Link
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      What to Share
                    </label>
                    <select
                      value={scope}
                      onChange={(e) => setScope(e.target.value as 'folder' | 'all')}
                      className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    >
                      <option value="folder">Specific Campaign Folder</option>
                      <option value="all">Entire Cloud Library (All Folders)</option>
                    </select>
                  </div>

                  {scope === 'folder' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                        Folder to Share
                      </label>
                      <select
                        value={folder}
                        onChange={(e) => {
                          setFolder(e.target.value);
                          setCustomFolder('');
                        }}
                        className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                      >
                        {folders.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {scope === 'folder' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      Or type a brand-new campaign folder name (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={customFolder}
                      onChange={(e) => setCustomFolder(e.target.value)}
                      placeholder="e.g. Cyberpunk 2089 — any future Cloud build saved to this folder appears live!"
                      className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      Display Title for Players
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={scope === 'all' ? 'Full Campaign Armory' : `${effectiveFolder} Armory`}
                      className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                      GM / Creator Name (public, no email)
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="GM"
                      className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                    Campaign Notes for Players (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Approved TL11 gear for Friday night session. Starting budget 5,000 Cr."
                    className="w-full h-9 px-2.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                  <span className="text-[var(--ink-muted)]">
                    Ready to mirror: <strong className="text-[var(--ink-main)]">{matchingCloudCount} Cloud build{matchingCloudCount === 1 ? '' : 's'}</strong>
                    {matchingLocalCount > 0 && (
                      <span className="text-[var(--warn)] ml-1.5">
                        ({matchingLocalCount} local-only —{' '}
                        <button
                          type="button"
                          onClick={() => void onSyncLocalToCloud()}
                          className="underline font-semibold hover:opacity-80 cursor-pointer"
                        >
                          Sync Local → Cloud
                        </button>
                        )
                      </span>
                    )}
                  </span>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[38px] px-4 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {busy ? 'Creating Share…' : 'Create Live Share Link'}
                  </button>
                </div>

                {error && (
                  <div className="p-2 text-xs bg-[var(--bg-surface)] border border-[var(--danger)] text-[var(--danger)]">
                    {error}
                  </div>
                )}
              </form>

              {/* Existing Active Shares */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)]">
                    Your Active Campaign Shares ({shares.length})
                  </h3>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Cloud edits sync automatically in real time
                  </span>
                </div>

                {shares.length === 0 ? (
                  <div className="p-5 border border-dashed border-[var(--border-line)] text-center text-xs text-[var(--ink-muted)]">
                    No shared folders or libraries yet. Create one above to get a shareable link and code for your players.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {shares.map((s) => {
                      const url = buildShareUrl(s.id);
                      const count = builds.filter(
                        (b) => b.storage === 'cloud' && (s.scope === 'all' || (b.folder || 'General') === s.folder)
                      ).length;
                      return (
                        <div
                          key={s.id}
                          className={`border p-3 space-y-2 ${
                            s.active
                              ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-well)] opacity-75'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-[var(--ink-main)]">
                                  {s.title}
                                </span>
                                <span
                                  className={`text-[10px] font-bold uppercase px-1.5 py-0.5 border ${
                                    s.active
                                      ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--bg-surface)]'
                                      : 'border-[var(--border-line)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {s.active ? 'LIVE' : 'PAUSED'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[var(--ink-muted)] flex items-center gap-2 flex-wrap mt-0.5">
                                <span className="inline-flex items-center gap-1">
                                  <FolderOpen className="w-3 h-3" />
                                  {s.scope === 'all' ? 'Entire Cloud Library' : `Folder: ${s.folder}`}
                                </span>
                                <span>·</span>
                                <span>{count} Cloud item{count === 1 ? '' : 's'}</span>
                                <span>·</span>
                                <span className="font-mono-num font-semibold text-[var(--ink-main)]">
                                  Code: {s.id}
                                </span>
                              </div>
                              {s.description && (
                                <p className="text-[11px] text-[var(--ink-muted)] mt-1">
                                  {s.description}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void copyText(url, `url-${s.id}`)}
                                className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedId === `url-${s.id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedId === `url-${s.id}` ? 'Copied Link!' : 'Copy Link'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyText(s.id, `code-${s.id}`)}
                                className="min-h-[34px] px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                                title="Copy short share code"
                              >
                                {copiedId === `code-${s.id}` ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedId === `code-${s.id}` ? 'Copied!' : 'Code'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onPreviewShare(s.id);
                                  onClose();
                                }}
                                className="min-h-[34px] px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                                title="Open live player view"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => void onResyncShare(s)}
                                className="min-h-[34px] p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                title="Force full resync of items in this share"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onToggleShareActive(s)}
                                className="min-h-[34px] p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                title={s.active ? 'Pause public access immediately' : 'Resume public access'}
                              >
                                {s.active ? <Pause className="w-3.5 h-3.5 text-[var(--warn)]" /> : <Play className="w-3.5 h-3.5 text-[var(--ok)]" />}
                              </button>
                              {confirmDeleteId === s.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void onDeleteShare(s);
                                  }}
                                  className="min-h-[34px] px-2 py-1 text-[11px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                                >
                                  Delete?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(s.id)}
                                  className="min-h-[34px] p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:bg-[var(--bg-hover)] cursor-pointer"
                                  title="Delete share link permanently"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
