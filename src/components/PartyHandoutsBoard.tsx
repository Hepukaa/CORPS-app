import React, { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Map as MapIcon,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PartyHandoutCategory,
  PartyHandoutRecord,
  compressCharImage,
  deletePartyHandout,
  savePartyHandout,
} from '../lib/storage';
import { MarkdownMessage } from './MarkdownChat';

interface PartyHandoutsBoardProps {
  user: User | null;
  activePartyCode: string | null;
  activePartyOwnerId: string | null;
  handouts: PartyHandoutRecord[];
  onNotify: (msg: string) => void;
}

const CATEGORY_META: Record<
  PartyHandoutCategory,
  { label: string; badge: string; Icon: React.FC<{ className?: string }> }
> = {
  clue: {
    label: 'Clue',
    badge: 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300',
    Icon: Sparkles,
  },
  map: {
    label: 'Map / Visual',
    badge: 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300',
    Icon: MapIcon,
  },
  rules: {
    label: 'House Rules',
    badge: 'border-purple-500/50 bg-purple-500/15 text-purple-700 dark:text-purple-300',
    Icon: BookOpen,
  },
  faction: {
    label: 'Faction / Dossier',
    badge: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    Icon: Shield,
  },
  briefing: {
    label: 'Briefing / Note',
    badge: 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]',
    Icon: FileText,
  },
};

export const PartyHandoutsBoard: React.FC<PartyHandoutsBoardProps> = ({
  user,
  activePartyCode,
  activePartyOwnerId,
  handouts,
  onNotify,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | PartyHandoutCategory>('all');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PartyHandoutCategory>('clue');
  const [body, setBody] = useState('');
  const [imageData, setImageData] = useState('');
  const [pinned, setPinned] = useState(false);
  const [visibility, setVisibility] = useState<'party' | 'gm_only'>('party');
  const [saving, setSaving] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<{ src: string; title: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isPartyOwner = Boolean(user?.uid && activePartyOwnerId && user.uid === activePartyOwnerId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return handouts.filter((h) => {
      if (catFilter !== 'all' && h.category !== catFilter) return false;
      if (!q) return true;
      return (
        h.title.toLowerCase().includes(q) ||
        h.body.toLowerCase().includes(q) ||
        h.authorName.toLowerCase().includes(q)
      );
    });
  }, [handouts, catFilter, search]);

  const openNew = () => {
    setEditingId(null);
    setTitle('');
    setCategory('clue');
    setBody('');
    setImageData('');
    setPinned(false);
    setVisibility('party');
    setEditorOpen(true);
  };

  const openEdit = (h: PartyHandoutRecord) => {
    setEditingId(h.id);
    setTitle(h.title);
    setCategory(h.category);
    setBody(h.body);
    setImageData(h.imageData || '');
    setPinned(h.pinned);
    setVisibility(h.visibility);
    setEditorOpen(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressCharImage(file, 115000, 960);
      setImageData(dataUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to compress image.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartyCode || !user) return;
    if (!title.trim()) {
      onNotify('Please enter a title for the handout.');
      return;
    }
    const existing = editingId ? handouts.find((item) => item.id === editingId) : null;
    setSaving(true);
    try {
      await savePartyHandout(activePartyCode, {
        id: editingId || undefined,
        authorUid: existing ? existing.authorUid : user.uid,
        authorName: existing ? existing.authorName : user.displayName || user.email?.split('@')[0] || 'GM',
        title: title.trim(),
        category,
        body: body.trim(),
        imageData,
        pinned,
        visibility,
        isUpdate: Boolean(editingId),
      });
      setEditorOpen(false);
      onNotify(editingId ? `Updated handout "${title.trim()}".` : `Posted handout "${title.trim()}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save handout.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (h: PartyHandoutRecord, patch: Partial<Pick<PartyHandoutRecord, 'pinned' | 'visibility'>>) => {
    if (!activePartyCode || !user) return;
    try {
      await savePartyHandout(activePartyCode, {
        id: h.id,
        authorUid: h.authorUid,
        authorName: h.authorName,
        title: h.title,
        category: h.category,
        body: h.body,
        imageData: h.imageData,
        pinned: patch.pinned ?? h.pinned,
        visibility: patch.visibility ?? h.visibility,
        isUpdate: true,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update handout.');
    }
  };

  const handleDelete = async (h: PartyHandoutRecord) => {
    if (!activePartyCode) return;
    try {
      await deletePartyHandout(activePartyCode, h.id);
      onNotify(`Deleted handout "${h.title}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete handout.');
    }
  };

  if (!activePartyCode) {
    return (
      <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--ink-muted)]">
        Join or create an active Party in the <strong>Party &amp; Live Shares</strong> tab to post shared campaign handouts, maps, clues, and house rules.
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[var(--ink-main)]">
            Party Handouts &amp; Shared Notes Board
          </h2>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Pin maps, clues, faction dossiers, and house rules separately from scrolling party chat. Supports Markdown (`**bold**`, `||spoiler||`, lists).
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Handout
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(['all', 'clue', 'map', 'rules', 'faction', 'briefing'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-2 py-1 text-[11px] font-semibold border cursor-pointer ${
                catFilter === cat
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {cat === 'all' ? `All (${handouts.length})` : CATEGORY_META[cat].label}
            </button>
          ))}
        </div>
        <div className="relative min-w-[180px]">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search handouts…"
            className="w-full pl-7 pr-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
          />
        </div>
      </div>

      {/* Editor Drawer */}
      {editorOpen && (
        <form
          onSubmit={handleSave}
          className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1.5">
            <span className="font-bold text-sm">
              {editingId ? 'Edit Handout' : 'Create Shared Handout'}
            </span>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Handout title (e.g. Warehouse Blueprint, Red Syndicate Dossier)…"
              maxLength={120}
              required
              className="sm:col-span-2 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PartyHandoutCategory)}
              className="px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            >
              {(Object.keys(CATEGORY_META) as PartyHandoutCategory[]).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_META[k].label}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            placeholder="Write clues, house rules, faction intel, or session briefing… (**bold**, *italic*, ||spoilers||, > quotes, - lists)"
            className="w-full px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleImagePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {imageData ? 'Replace Image' : 'Attach Image / Map'}
              </button>
              {imageData && (
                <button
                  type="button"
                  onClick={() => setImageData('')}
                  className="text-[11px] text-[var(--danger)] hover:underline cursor-pointer"
                >
                  Remove image
                </button>
              )}
              <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Pin to top
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'party' | 'gm_only')}
                className="px-1.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="party">Visible to Party</option>
                <option value="gm_only">Hidden Draft (Only Me / GM)</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="px-3 py-1.5 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Post Handout'}
            </button>
          </div>
          {imageData && (
            <img
              src={imageData}
              alt="Handout preview"
              className="max-h-40 border border-[var(--border-line)] object-contain bg-[var(--bg-well)]"
            />
          )}
        </form>
      )}

      {/* Handouts Grid */}
      {filtered.length === 0 ? (
        <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-surface)] p-6 text-center text-[11px] text-[var(--ink-muted)]">
          No handouts match your filter yet. Click <strong>New Handout</strong> to pin a map, clue, or house-rule card for the table.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((h) => {
            const meta = CATEGORY_META[h.category] || CATEGORY_META.briefing;
            const Icon = meta.Icon;
            const canEdit = Boolean(user?.uid && (user.uid === h.authorUid || isPartyOwner));
            return (
              <article
                key={h.id}
                className={`border bg-[var(--bg-surface)] p-3 space-y-2 flex flex-col ${
                  h.pinned ? 'border-2 border-[var(--accent)]' : 'border-[var(--border-line)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {h.pinned && (
                        <span className="inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)]">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-0.5 px-1.5 py-0 text-[9.5px] font-bold uppercase border ${meta.badge}`}>
                        <Icon className="w-2.5 h-2.5" />
                        {meta.label}
                      </span>
                      {h.visibility === 'gm_only' && (
                        <span className="inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-bold uppercase border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]">
                          <EyeOff className="w-2.5 h-2.5" /> Hidden
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-[var(--ink-main)] break-words">
                      {h.title}
                    </h3>
                    <div className="text-[10px] text-[var(--ink-muted)] font-mono-num">
                      By {h.authorName} · {new Date(h.updatedAtMs || h.createdAtMs).toLocaleDateString()}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleQuickToggle(h, {
                            visibility: h.visibility === 'gm_only' ? 'party' : 'gm_only',
                          })
                        }
                        title={h.visibility === 'gm_only' ? 'Reveal to party' : 'Hide as private draft'}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {h.visibility === 'gm_only' ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickToggle(h, { pinned: !h.pinned })}
                        title={h.pinned ? 'Unpin handout' : 'Pin handout to top'}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        {h.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(h)}
                        title="Edit handout"
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(h)}
                        title="Delete handout"
                        className="p-1 text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {h.imageData && (
                  <button
                    type="button"
                    onClick={() => setLightboxImg({ src: h.imageData, title: h.title })}
                    className="block w-full border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden cursor-zoom-in"
                  >
                    <img
                      src={h.imageData}
                      alt={h.title}
                      className="w-full max-h-56 object-contain"
                    />
                  </button>
                )}

                {h.body && (
                  <div className="text-xs text-[var(--ink-main)] leading-relaxed">
                    <MarkdownMessage text={h.body} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {lightboxImg && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImg(null)}
          className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center p-4 cursor-zoom-out"
        >
          <div className="text-white text-xs font-bold mb-2">{lightboxImg.title} (click outside to close)</div>
          <img
            src={lightboxImg.src}
            alt={lightboxImg.title}
            onClick={(e) => e.stopPropagation()}
            className="max-w-[92vw] max-h-[82vh] object-contain border border-white/30 bg-black cursor-default"
          />
        </div>
      )}
    </div>
  );
};
