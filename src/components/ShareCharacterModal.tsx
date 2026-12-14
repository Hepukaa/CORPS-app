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
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  CharShareCollection,
  CharShareScope,
  SavedCharacterRecord,
  buildCharShareUrl,
  charMatchesCharShare,
  sanitizeCharFolder,
} from '../lib/storage';

interface ShareCharacterModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  characters: SavedCharacterRecord[];
  activeCharId: string | null;
  shares: CharShareCollection[];
  initialScope?: CharShareScope;
  initialFolder?: string;
  onSignIn: () => Promise<void>;
  onCreateShare: (opts: {
    ownerName: string;
    title: string;
    description: string;
    scope: CharShareScope;
    folder: string;
    targetCharId: string;
  }) => Promise<CharShareCollection | null>;
  onToggleShareActive: (share: CharShareCollection) => Promise<void>;
  onResyncShare: (share: CharShareCollection) => Promise<void>;
  onDeleteShare: (share: CharShareCollection) => Promise<void>;
  onPreviewShare: (shareCode: string) => void;
}

export const ShareCharacterModal: React.FC<ShareCharacterModalProps> = ({
  open,
  onClose,
  user,
  characters,
  activeCharId,
  shares,
  initialScope = 'single',
  initialFolder,
  onSignIn,
  onCreateShare,
  onToggleShareActive,
  onResyncShare,
  onDeleteShare,
  onPreviewShare,
}) => {
  const cloudChars = useMemo(
    () => characters.filter((c) => c.storage === 'cloud'),
    [characters]
  );

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const c of cloudChars) set.add(sanitizeCharFolder(c.folder));
    if (initialFolder) set.add(sanitizeCharFolder(initialFolder));
    if (set.size === 0) set.add('General');
    return Array.from(set).sort();
  }, [cloudChars, initialFolder]);

  const defaultTargetId = useMemo(() => {
    if (activeCharId && cloudChars.some((c) => c.id === activeCharId)) return activeCharId;
    return cloudChars[0]?.id || '';
  }, [activeCharId, cloudChars]);

  const [scope, setScope] = useState<CharShareScope>(initialScope);
  const [folder, setFolder] = useState<string>(initialFolder || folders[0] || 'General');
  const [targetCharId, setTargetCharId] = useState<string>(defaultTargetId);
  const [title, setTitle] = useState<string>('');
  const [ownerName, setOwnerName] = useState<string>(
    user?.displayName || user?.email?.split('@')[0] || 'Player'
  );
  const [description, setDescription] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  if (!open) return null;

  const matchingCount = cloudChars.filter((c) =>
    charMatchesCharShare(c, {
      scope,
      folder,
      targetCharId: targetCharId || defaultTargetId,
    })
  ).length;

  const handleCopy = (shareCode: string, mode: 'url' | 'code') => {
    const text = mode === 'url' ? buildCharShareUrl(shareCode) : shareCode;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedId(`${shareCode}:${mode}`);
      window.setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    const resolvedTarget = targetCharId || defaultTargetId;
    if (scope === 'single' && !resolvedTarget) {
      setErrMsg('Save a character to Cloud first before sharing it live.');
      return;
    }
    setBusy(true);
    try {
      const targetChar = cloudChars.find((c) => c.id === resolvedTarget);
      const fallbackTitle =
        scope === 'single'
          ? `${targetChar?.name || 'Character'} (Live Sheet)`
          : scope === 'folder'
            ? `${folder} Characters`
            : 'All Cloud Characters';
      await onCreateShare({
        ownerName: ownerName.trim() || user?.displayName || 'Player',
        title: title.trim() || fallbackTitle,
        description: description.trim(),
        scope,
        folder,
        targetCharId: resolvedTarget,
      });
      setTitle('');
      setDescription('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to create character share.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Share Characters & Folders Live"
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-mono-num uppercase tracking-wider text-[var(--accent)] font-semibold flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>Real-Time Character Sharing</span>
            </div>
            <h2 className="text-base font-bold text-[var(--ink-main)]">
              Share Live Character Sheet or Folder
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Share Character Modal"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4 text-xs">
          {!user ? (
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-4 text-center space-y-3">
              <p className="text-[var(--ink-muted)]">
                Sign in with Google and save your character to Cloud to generate live-updating share links.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" /> Sign in with Google
              </button>
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleCreate(e)}
                className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3.5 space-y-3"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)]">
                  Create New Live Share Link
                </div>

                {cloudChars.length === 0 && (
                  <div className="border border-[var(--warn)] bg-[var(--warn)]/10 p-2 text-[11px] text-[var(--warn)]">
                    You have no Cloud-saved characters yet. Click <strong>Save Cloud</strong> on your sheet first so viewers can receive live updates.
                  </div>
                )}

                <div className="grid grid-cols-3 border border-[var(--border-line)] bg-[var(--bg-well)]">
                  {(
                    [
                      ['single', 'Single Sheet', UserIcon],
                      ['folder', 'Folder', FolderOpen],
                      ['all', 'All Cloud', Globe],
                    ] as const
                  ).map(([val, lbl, Icon]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setScope(val)}
                      className={`py-1.5 px-2 text-xs font-medium flex items-center justify-center gap-1.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        scope === val
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{lbl}</span>
                    </button>
                  ))}
                </div>

                {scope === 'single' && (
                  <div>
                    <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                      Cloud Character
                    </label>
                    <select
                      value={targetCharId || defaultTargetId}
                      onChange={(e) => setTargetCharId(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    >
                      {cloudChars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({sanitizeCharFolder(c.folder)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {scope === 'folder' && (
                  <div>
                    <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                      Character Folder
                    </label>
                    <select
                      value={folder}
                      onChange={(e) => setFolder(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    >
                      {folders.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                      Share Title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={
                        scope === 'single'
                          ? 'e.g. Marcus Vance — Live Dossier'
                          : scope === 'folder'
                            ? `e.g. ${folder} Campaign Roster`
                            : 'e.g. All Operatives'
                      }
                      maxLength={100}
                      className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                      Your Public Alias (shown to viewers)
                    </label>
                    <input
                      type="text"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      maxLength={64}
                      className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                    Notes for GM / Players (optional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Updated automatically whenever I click Update Cloud"
                    maxLength={300}
                    className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                  />
                </div>

                {errMsg && (
                  <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-2 text-[11px] text-[var(--danger)]">
                    {errMsg}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    Mirrors {matchingCount} Cloud character{matchingCount === 1 ? '' : 's'} immediately
                  </span>
                  <button
                    type="submit"
                    disabled={busy || cloudChars.length === 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{busy ? 'Creating…' : 'Create Live Share'}</span>
                  </button>
                </div>
              </form>

              {/* Existing Character Shares */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Your Active &amp; Paused Character Shares ({shares.length})
                </div>
                {shares.length === 0 ? (
                  <p className="text-[11px] text-[var(--ink-muted)] py-3 text-center border border-dashed border-[var(--border-line)]">
                    No character shares created yet.
                  </p>
                ) : (
                  shares.map((sh) => {
                    const count = cloudChars.filter((c) => charMatchesCharShare(c, sh)).length;
                    const confirming = confirmDelId === sh.id;
                    return (
                      <div
                        key={sh.id}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[var(--ink-main)]">{sh.title}</span>
                              <span
                                className={`text-[10px] font-mono-num px-1.5 py-0.5 border ${
                                  sh.active
                                    ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok)]/10'
                                    : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn)]/10'
                                }`}
                              >
                                {sh.active ? 'LIVE' : 'PAUSED'}
                              </span>
                              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                                {sh.scope === 'single'
                                  ? 'Single'
                                  : sh.scope === 'folder'
                                    ? `Folder: ${sh.folder}`
                                    : 'All Cloud'}{' '}
                                · {count} char{count === 1 ? '' : 's'}
                              </span>
                            </div>
                            <div className="font-mono-num text-[11px] text-[var(--accent)] mt-0.5">
                              Code: {sh.id}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopy(sh.id, 'url')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer"
                            >
                              {copiedId === `${sh.id}:url` ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                              <span>{copiedId === `${sh.id}:url` ? 'Copied URL' : 'Copy Link'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(sh.id, 'code')}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                            >
                              {copiedId === `${sh.id}:code` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                              <span>Code</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onPreviewShare(sh.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                              title="Open live viewer"
                            >
                              <ExternalLink className="w-3 h-3" /> Open
                            </button>
                            <button
                              type="button"
                              onClick={() => void onResyncShare(sh)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                              title="Force resync all matching characters"
                            >
                              <RefreshCw className="w-3 h-3" /> Resync
                            </button>
                            <button
                              type="button"
                              onClick={() => void onToggleShareActive(sh)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                            >
                              {sh.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                              <span>{sh.active ? 'Pause' : 'Resume'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!confirming) {
                                  setConfirmDelId(sh.id);
                                  return;
                                }
                                setConfirmDelId(null);
                                void onDeleteShare(sh);
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] border cursor-pointer ${
                                confirming
                                  ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                                  : 'border-[var(--border-line)] text-[var(--danger)]'
                              }`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{confirming ? 'Confirm?' : 'Del'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
