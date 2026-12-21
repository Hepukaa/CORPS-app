import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Settings2, Check, ExternalLink } from 'lucide-react';
import { CharPhoto, CorpsCharacter } from '../engine/characterMath';
import {
  SavedBuild,
  SavedCharacterRecord,
  resolveCloudCharacterThumbnail,
} from '../lib/storage';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  getLocalMediaBlobs,
  isRenderableMediaUrl,
} from '../lib/localMediaStore';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { PWAInstallButton } from './PWAInstallButton';

interface StartWindowProps {
  onSelectWorkspace: (mode: 'character' | 'spacetime' | 'forge' | 'powers' | 'campaign') => void;
  onOpenLibrary: () => void;
  onLoadCharacter: (rec: SavedCharacterRecord) => void;
  onLoadBuild: (build: SavedBuild) => void;
  characters: SavedCharacterRecord[];
  builds: SavedBuild[];
  activeCharacter?: CorpsCharacter;
  activeRecordId?: string | null;
  activeRecordStorage?: 'local' | 'cloud' | null;
  ownerUid?: string | null;
}

function isUsablePhotoEntry(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const src = raw.trim();
  if (!src) return false;
  return (
    src.startsWith(CLOUD_MEDIA_PREFIX) ||
    src.startsWith(IDB_MEDIA_PREFIX) ||
    isRenderableMediaUrl(src)
  );
}

function pickSelectedPhotoRaw(photos: unknown, activePhotoIdx: unknown): string | null {
  if (!Array.isArray(photos) || photos.length === 0) return null;
  const list = photos as Partial<CharPhoto>[];
  if (list.length === 1) {
    const src = typeof list[0]?.imageData === 'string' ? list[0].imageData.trim() : '';
    return isUsablePhotoEntry(src) ? src : null;
  }
  const rawIdx = Number(activePhotoIdx);
  const clampedIdx = Number.isFinite(rawIdx)
    ? Math.max(0, Math.min(Math.round(rawIdx), list.length - 1))
    : 0;
  const selected = typeof list[clampedIdx]?.imageData === 'string' ? list[clampedIdx].imageData.trim() : '';
  if (isUsablePhotoEntry(selected)) return selected;
  const fallback = list.find((p) => isUsablePhotoEntry(p?.imageData));
  return fallback?.imageData?.trim() || null;
}

function getCharacterInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StartWindow: React.FC<StartWindowProps> = ({
  onSelectWorkspace,
  onOpenLibrary,
  onLoadCharacter,
  onLoadBuild,
  characters,
  builds,
  activeCharacter,
  activeRecordId,
  activeRecordStorage,
  ownerUid,
}) => {
  const recentChars = useMemo(() => characters.slice(0, 4), [characters]);
  const recentBuilds = builds.slice(0, 4);
  const [brokenPhotoKeys, setBrokenPhotoKeys] = useState<Record<string, boolean>>({});
  const [resolvedPointerPhotos, setResolvedPointerPhotos] = useState<Record<string, string>>({});
  const [repoEditorOpen, setRepoEditorOpen] = useState(false);

  const updater = useAppUpdater();
  const [repoDraft, setRepoDraft] = useState(updater.repoSlug);
  const [tokenDraft, setTokenDraft] = useState(updater.githubToken);

  // Clear resolved portrait URLs whenever the signed-in account changes
  useEffect(() => {
    setResolvedPointerPhotos({});
    setBrokenPhotoKeys({});
  }, [ownerUid]);

  const { recentCharPhotos, pendingCloudPhotos, pendingIdbPhotos } = useMemo(() => {
    const map: Record<string, string | null> = {};
    const pendingCloud: Array<{ cacheKey: string; uid: string; charId: string; mediaId: string }> = [];
    const pendingIdb: Array<{ cacheKey: string; idbKey: string }> = [];

    for (const ch of recentChars) {
      const recKey = `${ch.storage}:${ch.id}`;
      const isLiveActive =
        Boolean(activeCharacter && activeRecordId) &&
        ch.id === activeRecordId &&
        (!activeRecordStorage || ch.storage === activeRecordStorage);

      let rawSrc: string | null = null;
      if (isLiveActive && activeCharacter) {
        rawSrc = pickSelectedPhotoRaw(activeCharacter.photos, activeCharacter.activePhotoIdx);
      }
      if (!rawSrc) {
        try {
          const parsed = JSON.parse(ch.payloadJson) as Partial<CorpsCharacter>;
          rawSrc = pickSelectedPhotoRaw(parsed.photos, parsed.activePhotoIdx);
        } catch {
          rawSrc = null;
        }
      }

      if (!rawSrc) {
        map[recKey] = null;
      } else if (rawSrc.startsWith(CLOUD_MEDIA_PREFIX)) {
        const mediaId = rawSrc.slice(CLOUD_MEDIA_PREFIX.length);
        const uid = ch.ownerId || ownerUid || '';
        const cacheKey = `cloud:${uid}:${ch.id}:${mediaId}`;
        if (resolvedPointerPhotos[cacheKey]) {
          map[recKey] = resolvedPointerPhotos[cacheKey];
        } else {
          map[recKey] = null;
          if (ch.storage === 'cloud' && uid && mediaId) {
            pendingCloud.push({ cacheKey, uid, charId: ch.id, mediaId });
          }
        }
      } else if (rawSrc.startsWith(IDB_MEDIA_PREFIX)) {
        const idbKey = rawSrc.slice(IDB_MEDIA_PREFIX.length);
        const cacheKey = `idb:${idbKey}`;
        if (resolvedPointerPhotos[cacheKey]) {
          map[recKey] = resolvedPointerPhotos[cacheKey];
        } else {
          map[recKey] = null;
          if (idbKey) {
            pendingIdb.push({ cacheKey, idbKey });
          }
        }
      } else if (isRenderableMediaUrl(rawSrc)) {
        map[recKey] = rawSrc;
      } else {
        map[recKey] = null;
      }
    }

    return {
      recentCharPhotos: map,
      pendingCloudPhotos: pendingCloud,
      pendingIdbPhotos: pendingIdb,
    };
  }, [recentChars, activeCharacter, activeRecordId, activeRecordStorage, ownerUid, resolvedPointerPhotos]);

  useEffect(() => {
    if (pendingCloudPhotos.length === 0 && pendingIdbPhotos.length === 0) return;
    let cancelled = false;

    for (const item of pendingCloudPhotos) {
      void resolveCloudCharacterThumbnail(item.uid, item.charId, item.mediaId).then((url) => {
        if (cancelled || !url) return;
        setResolvedPointerPhotos((prev) =>
          prev[item.cacheKey] === url ? prev : { ...prev, [item.cacheKey]: url }
        );
      });
    }

    if (pendingIdbPhotos.length > 0) {
      const idbKeys = pendingIdbPhotos.map((p) => p.idbKey);
      void getLocalMediaBlobs(idbKeys).then((blobs) => {
        if (cancelled) return;
        setResolvedPointerPhotos((prev) => {
          let next: Record<string, string> | null = null;
          for (const item of pendingIdbPhotos) {
            const url = blobs[item.idbKey];
            if (url && prev[item.cacheKey] !== url) {
              if (!next) next = { ...prev };
              next[item.cacheKey] = url;
            }
          }
          return next || prev;
        });
      });
    }

    return () => {
      cancelled = true;
    };
  }, [pendingCloudPhotos, pendingIdbPhotos]);

  const handlePrimaryUpdateClick = async () => {
    if (updater.status?.hasUpdate || updater.swUpdateWaiting) {
      await updater.applyUpdate();
      return;
    }
    const res = await updater.checkForUpdates();
    if (!res.ok && (res.mode === 'unconfigured' || res.mode === 'error')) {
      setRepoDraft(updater.repoSlug);
      setTokenDraft(updater.githubToken);
      setRepoEditorOpen(true);
    }
  };

  const handleSaveRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await updater.setRepoConfig(repoDraft, tokenDraft);
    setRepoDraft(saved.repoSlug);
    setTokenDraft(saved.githubToken);
    setRepoEditorOpen(false);
    if (saved.repoSlug) {
      await updater.checkForUpdates(saved.repoSlug, saved.githubToken);
    }
  };

  const hasPendingUpdate = Boolean(updater.status?.hasUpdate || updater.swUpdateWaiting);

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8">
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-7 mb-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[var(--border-line)]">
          <div>
            <div className="text-[11px] font-mono-num uppercase tracking-widest text-[var(--accent)] font-semibold">
              BTRC Field Suite
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-main)] mt-1">
              3G3 &amp; CORPS Design Workbench
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1">
              {characters.length} Characters · {builds.length} Saved Designs
            </span>
            <span className="text-xs font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
              v{updater.currentVersion} · {updater.isDesktop ? 'PC App' : 'Web'}
            </span>
          </div>
        </div>

        {/* App Update & Native Install Bar */}
        <div className="mt-3 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--ink-main)]">App Updates</span>
            {updater.repoSlug ? (
              <span className="font-mono-num text-[11px] text-[var(--ink-muted)] truncate">
                github.com/{updater.repoSlug}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--ink-muted)]">
                {updater.isDesktop ? 'Set GitHub repo or pull from git' : 'Refresh app cache or link GitHub repo'}
              </span>
            )}
            {updater.feedback && (
              <span
                className={`text-[11px] font-medium ${
                  hasPendingUpdate
                    ? 'text-[var(--ok)]'
                    : updater.status && !updater.status.ok
                      ? 'text-[var(--warn)]'
                      : 'text-[var(--accent)]'
                }`}
              >
                — {updater.feedback}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              disabled={updater.checking || updater.updating}
              onClick={() => void handlePrimaryUpdateClick()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                hasPendingUpdate
                  ? 'bg-[var(--ok)] text-white border-[var(--ok)] hover:opacity-90'
                  : 'bg-[var(--bg-surface)] text-[var(--ink-main)] border-[var(--border-strong)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updater.checking || updater.updating ? 'animate-spin' : ''}`} />
              <span>
                {updater.updating
                  ? 'Updating...'
                  : updater.checking
                    ? 'Checking...'
                    : hasPendingUpdate
                      ? 'Update Now'
                      : 'Check for Updates'}
              </span>
            </button>
            {updater.status?.releaseUrl && hasPendingUpdate && (
              <a
                href={updater.status.releaseUrl}
                target="_blank"
                rel="noreferrer"
                title="View release notes on GitHub"
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Notes</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setRepoDraft(updater.repoSlug);
                setTokenDraft(updater.githubToken);
                setRepoEditorOpen((o) => !o);
              }}
              title="Configure GitHub repository (owner/repo)"
              aria-label="Configure GitHub repository"
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs border cursor-pointer ${
                repoEditorOpen
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Repo</span>
            </button>
          </div>
        </div>

        {repoEditorOpen && (
          <form
            onSubmit={(e) => void handleSaveRepo(e)}
            className="mt-2 border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 flex flex-wrap items-center gap-2 text-xs"
          >
            <label htmlFor="gh-repo-input" className="font-semibold text-[var(--ink-main)] whitespace-nowrap">
              GitHub Repo:
            </label>
            <input
              id="gh-repo-input"
              type="text"
              value={repoDraft}
              onChange={(e) => setRepoDraft(e.target.value)}
              placeholder="owner/repo or https://github.com/owner/repo"
              className="flex-1 min-w-[190px] px-2 py-1 text-xs font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
            />
            <label htmlFor="gh-token-input" className="font-semibold text-[var(--ink-main)] whitespace-nowrap">
              Token (private):
            </label>
            <input
              id="gh-token-input"
              type="password"
              value={tokenDraft}
              onChange={(e) => setTokenDraft(e.target.value)}
              placeholder="Optional ghp_... for private repos"
              className="w-44 px-2 py-1 text-xs font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
            >
              <Check className="w-3.5 h-3.5" />
              Save &amp; Check
            </button>
          </form>
        )}

        <p className="text-sm text-[var(--ink-muted)] mt-3 max-w-3xl leading-relaxed">
          Select a workspace to begin. You can switch between the CORPS Character Dossier and the
          3G3 / VDS Equipment Forge anytime from the top bar, and drag any saved weapon or armor
          build directly onto a character&apos;s sheet.
        </p>

        {/* Three Primary Launch Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
          {/* Card 1: CORPS Character Sheet & Field Kit */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-num uppercase tracking-wider font-semibold text-[var(--accent)]">
                  Operative Dossier
                </span>
                <span className="text-[11px] font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-0.5">
                  CORPS Automated
                </span>
              </div>
              <h2 className="text-lg font-bold text-[var(--ink-main)] mt-1.5">
                CORPS Character Sheet &amp; Field Kit
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">
                Automated Attributes, Aptitude, AP/SP pools, Carrying Capacity, Hit Locations &amp; Armor Soak,
                Containers &amp; Backpacks, Trait Modifiers, Custom Formulas, and live Field Rules Calculators.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace('character')}
                className="px-3.5 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 transition-opacity"
              >
                CORPS Sheet
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('spacetime')}
                className="px-3.5 py-2 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors"
              >
                SpaceTime / TL Sheet
              </button>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                {characters.length > 0 ? `${characters.length} CORPS` : 'Ready'}
              </span>
            </div>
          </div>

          {/* Card 2: 3G3 & CORPS Forge */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-num uppercase tracking-wider font-semibold text-[var(--accent-sec)]">
                  Hardware Engineering
                </span>
                <span className="text-[11px] font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-0.5">
                  3G3 / CORPS VDS
                </span>
              </div>
              <h2 className="text-lg font-bold text-[var(--ink-main)] mt-1.5">
                Item, Gun &amp; Vehicle Maker (Forge)
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">
                Firearms, Energy, Melee, Explosives, Vehicles (CORPS VDS with 360° 2.5D Iso &amp;
                drag-and-drop Interior Decks), Armor, Reverse Engineering, Crafting &amp; Saved Armory.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace('forge')}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent-sec)] text-white cursor-pointer hover:opacity-90 transition-opacity"
              >
                Open Forge
              </button>
              <button
                type="button"
                onClick={() => onSelectWorkspace('powers')}
                className="px-3 py-2 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
              >
                Powers Forge
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="px-3 py-2 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
              >
                Armory ({builds.length})
              </button>
            </div>
          </div>

          {/* Card 3: Campaign / GM Hub */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono-num uppercase tracking-wider font-semibold text-emerald-700 dark:text-emerald-400">
                  Multiplayer &amp; GM Tools
                </span>
                <span className="text-[11px] font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-surface)] px-1.5 py-0.5">
                  Live Sync
                </span>
              </div>
              <h2 className="text-lg font-bold text-[var(--ink-main)] mt-1.5">
                Campaign / GM Hub
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">
                Manage Live Parties, Shared Stash, Split Purchases, Live Character Shares, NPCs &amp; Enemies,
                Custom Skill Tree Builder, and the Live Campaign Activity &amp; Dice Log.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace('campaign')}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 text-white cursor-pointer hover:bg-emerald-700 transition-colors"
              >
                Open Campaign / GM
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Jump Row */}
      {(recentChars.length > 0 || recentBuilds.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-line)]">
              <span className="text-xs font-semibold text-[var(--ink-main)]">Recent Characters</span>
              <button
                type="button"
                onClick={() => onSelectWorkspace('character')}
                className="text-[11px] font-medium text-[var(--accent)] cursor-pointer hover:underline"
              >
                Manage All →
              </button>
            </div>
            {recentChars.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-2">
                No saved characters yet. Open Character Sheet to create your first operative.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recentChars.map((ch) => {
                  const recKey = `${ch.storage}:${ch.id}`;
                  const rawPhotoSrc = recentCharPhotos[recKey];
                  const brokenKey = rawPhotoSrc ? `${recKey}:${rawPhotoSrc}` : '';
                  const photoSrc = rawPhotoSrc && !brokenPhotoKeys[brokenKey] ? rawPhotoSrc : null;
                  return (
                    <button
                      key={recKey}
                      type="button"
                      onClick={() => onLoadCharacter(ch)}
                      className="w-full text-left p-1.5 pr-2.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden flex items-center justify-center">
                          {photoSrc ? (
                            <img
                              src={photoSrc}
                              alt={ch.name || 'Operative portrait'}
                              className="w-full h-full object-contain bg-[var(--bg-well)]"
                              onError={() =>
                                setBrokenPhotoKeys((prev) => ({ ...prev, [brokenKey]: true }))
                              }
                            />
                          ) : (
                            <span className="text-sm font-mono-num font-bold text-[var(--ink-muted)] select-none">
                              {getCharacterInitials(ch.name)}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink-main)] truncate">
                            {ch.name || 'Unnamed Operative'}
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                            {ch.occupation || 'No occupation'} · Age {ch.age}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num uppercase text-[var(--accent)] shrink-0">
                        {ch.storage}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3.5">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-line)]">
              <span className="text-xs font-semibold text-[var(--ink-main)]">Recent Forge Designs</span>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="text-[11px] font-medium text-[var(--accent-sec)] cursor-pointer hover:underline"
              >
                Open Library →
              </button>
            </div>
            {recentBuilds.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-2">
                No saved weapons or vehicles yet. Open Forge to build and save gear.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recentBuilds.map((b) => {
                  const buildImgKey = `build:${b.id}:${b.imageData || ''}`;
                  const buildImg = b.imageData && !brokenPhotoKeys[buildImgKey] ? b.imageData : null;
                  const catAbbr =
                    b.category === 'power'
                      ? 'PWR'
                      : b.category === 'vehicle'
                        ? 'VEH'
                        : b.category === 'melee'
                          ? 'MEL'
                          : b.category === 'energy'
                            ? 'ENG'
                            : b.category === 'systems'
                              ? (b.subTab || 'SYS').slice(0, 3).toUpperCase()
                              : 'GUN';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onLoadBuild(b)}
                      className="w-full text-left p-1.5 pr-2.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent-sec)] flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden flex items-center justify-center">
                          {buildImg ? (
                            <img
                              src={buildImg}
                              alt={b.name}
                              className="w-full h-full object-contain bg-[var(--bg-well)]"
                              onError={() =>
                                setBrokenPhotoKeys((prev) => ({ ...prev, [buildImgKey]: true }))
                              }
                            />
                          ) : (
                            <span className="text-xs font-mono-num font-bold text-[var(--ink-muted)] select-none">
                              {catAbbr}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--ink-main)] truncate">{b.name}</div>
                          <div className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate mt-0.5">
                            TL{b.tl} · {b.summary.primaryStat || b.category}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num uppercase text-[var(--accent-sec)] shrink-0">
                        {b.storage}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
