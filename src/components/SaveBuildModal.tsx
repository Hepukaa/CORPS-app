import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Cloud, FolderPlus, HardDrive, Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { BuildCategory, BuildSummary, SavedBuild, compressImageFile, makeSafeId, sanitizeImageInput } from '../lib/storage';
import { User } from '../lib/firebase';
import { backdropDismissProps } from '../utils/modalBackdrop';

interface SaveBuildModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  defaultName: string;
  category: BuildCategory;
  subTab: string;
  tl: number;
  summary: BuildSummary;
  payload: Record<string, unknown>;
  existingFolders: string[];
  editingBuild?: SavedBuild | null;
  loadedBuild?: SavedBuild | null;
  onSave: (build: SavedBuild, target: 'local' | 'cloud', isUpdate: boolean) => Promise<void>;
  onSignIn: () => Promise<void>;
}

export const SaveBuildModal: React.FC<SaveBuildModalProps> = ({
  open,
  onClose,
  user,
  defaultName,
  category,
  subTab,
  tl,
  summary,
  payload,
  existingFolders,
  editingBuild,
  loadedBuild,
  onSave,
  onSignIn,
}) => {
  const activeRefBuild = editingBuild || loadedBuild || null;
  const [saveMode, setSaveMode] = useState<'update' | 'new'>('update');
  const [name, setName] = useState(defaultName);
  const [folder, setFolder] = useState('General');
  const [notes, setNotes] = useState('');
  const [imageData, setImageData] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [storage, setStorage] = useState<'local' | 'cloud'>(user ? 'cloud' : 'local');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const [folderFilterActive, setFolderFilterActive] = useState(false);
  const folderBoxRef = useRef<HTMLDivElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setBusy(false);
    setFolderMenuOpen(false);
    setFolderFilterActive(false);
    const refBuild = editingBuild || loadedBuild || null;
    if (refBuild) {
      setSaveMode('update');
      setName(refBuild.name);
      setFolder(refBuild.folder || 'General');
      setNotes(refBuild.notes || '');
      setImageData(refBuild.imageData || '');
      setImageUrlInput(refBuild.imageData.startsWith('http') ? refBuild.imageData : '');
      setStorage(refBuild.storage === 'cloud' && user ? 'cloud' : 'local');
    } else {
      setSaveMode('new');
      setName(defaultName.slice(0, 100));
      setFolder('General');
      setNotes('');
      setImageData('');
      setImageUrlInput('');
      setStorage(user ? 'cloud' : 'local');
    }
  }, [open, defaultName, editingBuild, loadedBuild, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (folderMenuOpen) {
          setFolderMenuOpen(false);
        } else {
          onClose();
        }
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (folderBoxRef.current && !folderBoxRef.current.contains(e.target as Node)) {
        setFolderMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, onClose, folderMenuOpen]);

  const folderSuggestions = useMemo(() => {
    const custom = existingFolders
      .map((f) => f.trim())
      .filter((f) => f && !['General', 'Vehicles', 'Firearms', 'Armor', 'Sci-Fi', 'Explosives'].includes(f))
      .sort((a, b) => a.localeCompare(b));
    return Array.from(new Set([...custom, 'General', 'Firearms', 'Vehicles', 'Armor', 'Sci-Fi', 'Explosives']));
  }, [existingFolders]);

  const visibleFolders = useMemo(() => {
    const q = folder.trim().toLowerCase();
    if (!folderFilterActive || !q) return folderSuggestions;
    return folderSuggestions.filter((f) => f.toLowerCase().includes(q));
  }, [folder, folderFilterActive, folderSuggestions]);

  const hasExactFolderMatch = folderSuggestions.some(
    (f) => f.toLowerCase() === folder.trim().toLowerCase()
  );

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const compressed = await compressImageFile(file);
      setImageData(compressed);
      setImageUrlInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a name for this build.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const finalImg = sanitizeImageInput(imageData || imageUrlInput);
      const wantsUpdate = Boolean(activeRefBuild && (editingBuild || saveMode === 'update'));
      const isUpdate = Boolean(wantsUpdate && activeRefBuild && activeRefBuild.storage === storage);
      const now = Date.now();
      const build: SavedBuild = {
        id: isUpdate && activeRefBuild ? activeRefBuild.id : makeSafeId(category.slice(0, 3)),
        ownerId: storage === 'cloud' && user ? user.uid : 'local',
        name: cleanName.slice(0, 100),
        category,
        subTab,
        folder: (folder.trim() || 'General').slice(0, 48),
        notes: notes.trim().slice(0, 500),
        tl: Math.max(1, Math.min(20, Math.round(tl || 10))),
        summary,
        payload,
        imageData: finalImg,
        storage,
        createdAtMs: isUpdate && activeRefBuild ? activeRefBuild.createdAtMs : now,
        updatedAtMs: now,
      };
      await onSave(build, storage, isUpdate);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save build.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-build-title"
      {...backdropDismissProps(onClose)}
    >
      <div className="w-full max-w-lg border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)]">
          <div>
            <h2 id="save-build-title" className="text-sm font-bold font-display tracking-tight">
              {editingBuild
                ? 'Edit Saved Build Details'
                : loadedBuild
                ? saveMode === 'update'
                  ? 'Update Loaded Build'
                  : 'Save as New Copy'
                : 'Save Current Build'}
            </h2>
            <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">
              {category.toUpperCase()} {subTab ? `· ${subTab}` : ''} · TL{tl} · {summary.primaryStat}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save dialog"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-xs">
          {error && (
            <div className="p-2.5 border border-[var(--danger)] bg-[var(--bg-well)] text-[var(--danger)] text-xs font-medium">
              {error}
            </div>
          )}

          {!editingBuild && loadedBuild && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 space-y-2">
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                Loaded from <span className="text-[var(--ink-main)] font-semibold">{loadedBuild.name}</span> ({loadedBuild.storage === 'cloud' ? 'Cloud Account' : 'Local'})
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('update');
                    setName(loadedBuild.name);
                    setStorage(loadedBuild.storage === 'cloud' && user ? 'cloud' : 'local');
                  }}
                  className={`px-2.5 py-2 border text-xs font-semibold text-center cursor-pointer ${
                    saveMode === 'update'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                  }`}
                >
                  Overwrite Existing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaveMode('new');
                    if (name.trim() === loadedBuild.name) {
                      setName(`${loadedBuild.name} (Copy)`.slice(0, 100));
                    }
                  }}
                  className={`px-2.5 py-2 border text-xs font-semibold text-center cursor-pointer ${
                    saveMode === 'new'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                  }`}
                >
                  Save as New Copy
                </button>
              </div>
              {saveMode === 'update' && loadedBuild.storage !== storage && (
                <p className="text-[10px] text-[var(--warn)]">
                  Switching location from {loadedBuild.storage === 'cloud' ? 'Cloud' : 'Local'} to {storage === 'cloud' ? 'Cloud' : 'Local'} will save a copy there while keeping the original.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              Build Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
              autoFocus
              className="w-full px-2.5 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              placeholder="e.g. M1A2 Abrams, MK-14 Rail Rifle, Frag Grenade"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div ref={folderBoxRef} className="relative">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Folder / Campaign Tag
              </label>
              <div className="relative flex items-center">
                <input
                  ref={folderInputRef}
                  type="text"
                  value={folder}
                  onFocus={() => {
                    setFolderMenuOpen(true);
                    setFolderFilterActive(false);
                  }}
                  onChange={(e) => {
                    setFolder(e.target.value);
                    setFolderMenuOpen(true);
                    setFolderFilterActive(true);
                  }}
                  maxLength={48}
                  autoComplete="off"
                  className="w-full pl-2.5 pr-14 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                  placeholder="Type a new campaign or pick…"
                />
                <div className="absolute right-1 flex items-center">
                  {folder && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => {
                        setFolder('');
                        setFolderFilterActive(false);
                        setFolderMenuOpen(true);
                        folderInputRef.current?.focus();
                      }}
                      aria-label="Clear folder"
                      title="Clear folder to type a new one"
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => {
                      setFolderFilterActive(false);
                      setFolderMenuOpen((prev) => !prev);
                    }}
                    aria-label="Toggle folder list"
                    title="Show all folders"
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)]"
                  >
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${folderMenuOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              {folderMenuOpen && (
                <div
                  data-prevent-scroll-chain="true"
                  className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg"
                >
                  {folder.trim() && !hasExactFolderMatch && (
                    <button
                      type="button"
                      onClick={() => {
                        setFolder(folder.trim());
                        setFolderMenuOpen(false);
                      }}
                      className="w-full px-2.5 py-2 text-left text-xs flex items-center gap-1.5 text-[var(--accent)] bg-[var(--accent-soft)] hover:bg-[var(--bg-hover)] border-b border-[var(--border-line)]"
                    >
                      <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Use new folder &ldquo;{folder.trim()}&rdquo;</span>
                    </button>
                  )}
                  {visibleFolders.length > 0 ? (
                    visibleFolders.map((f) => {
                      const selected = f.toLowerCase() === folder.trim().toLowerCase();
                      return (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            setFolder(f);
                            setFolderMenuOpen(false);
                            setFolderFilterActive(false);
                          }}
                          className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-hover)] ${
                            selected ? 'font-semibold text-[var(--accent)] bg-[var(--bg-well)]' : 'text-[var(--ink-main)]'
                          }`}
                        >
                          <span className="truncate">{f}</span>
                          {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })
                  ) : (
                    <div className="px-2.5 py-2 text-[11px] text-[var(--ink-muted)]">
                      Press Enter or click above to create this folder.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Save Location
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setStorage('local')}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 border text-xs font-semibold cursor-pointer ${
                    storage === 'local'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" /> Local
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!user) {
                      try {
                        await onSignIn();
                        setStorage('cloud');
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Google sign-in canceled.');
                      }
                    } else {
                      setStorage('cloud');
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 px-2 py-2 border text-xs font-semibold cursor-pointer ${
                    storage === 'cloud'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" /> {user ? 'Account' : 'Sign In'}
                </button>
              </div>
              {storage === 'cloud' && user && (
                <p className="mt-1 text-[10px] text-[var(--ink-muted)] truncate">
                  Syncing to {user.email}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">
              Notes / Campaign Reference (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              rows={2}
              className="w-full px-2.5 py-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              placeholder="Role, faction, loadout notes, or GM comments..."
            />
          </div>

          {/* Image Attachment */}
          <div className="border border-[var(--border-line)] p-3 bg-[var(--bg-well)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-main)]">
                <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" /> Reference Image (optional)
              </span>
              {(imageData || imageUrlInput) && (
                <button
                  type="button"
                  onClick={() => {
                    setImageData('');
                    setImageUrlInput('');
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> Remove
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer text-xs shrink-0">
                <Upload className="w-3.5 h-3.5" /> Upload Image
                <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              </label>
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => {
                  setImageUrlInput(e.target.value);
                  if (e.target.value.trim()) setImageData('');
                }}
                placeholder="...or paste an https:// image URL"
                className="flex-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <p className="text-[10px] text-[var(--ink-muted)]">
              Uploaded images are automatically resized and compressed for fast local and cloud storage.
            </p>

            {(imageData || imageUrlInput) && (
              <div className="mt-1.5 flex items-center gap-3 p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <img
                  src={imageData || imageUrlInput}
                  alt="Attached build preview"
                  className="w-24 h-16 object-contain bg-[var(--bg-canvas)] border border-[var(--border-line)] shrink-0"
                  onError={() => setError('Could not load image from URL.')}
                />
                <div className="text-[11px] text-[var(--ink-muted)]">
                  <div className="font-semibold text-[var(--ink-main)]">Image attached</div>
                  <div>Displayed in your Library reference table, cards, Character gear, and Hex Map inspector.</div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-line)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {busy
                ? 'Saving...'
                : activeRefBuild && (editingBuild || saveMode === 'update') && activeRefBuild.storage === storage
                ? 'Update Build'
                : saveMode === 'new' && loadedBuild
                ? 'Save as New Copy'
                : 'Save Build'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
