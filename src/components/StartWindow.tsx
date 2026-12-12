import React, { useMemo, useState } from 'react';
import { CharPhoto, CorpsCharacter } from '../engine/characterMath';
import { SavedBuild, SavedCharacterRecord } from '../lib/storage';

interface StartWindowProps {
  onSelectWorkspace: (mode: 'character' | 'forge') => void;
  onOpenLibrary: () => void;
  onLoadCharacter: (rec: SavedCharacterRecord) => void;
  onLoadBuild: (build: SavedBuild) => void;
  characters: SavedCharacterRecord[];
  builds: SavedBuild[];
  activeCharacter?: CorpsCharacter;
  activeRecordId?: string | null;
  activeRecordStorage?: 'local' | 'cloud' | null;
}

function pickSelectedPhoto(photos: unknown, activePhotoIdx: unknown): string | null {
  if (!Array.isArray(photos) || photos.length === 0) return null;
  const list = photos as Partial<CharPhoto>[];
  if (list.length === 1) {
    const src = typeof list[0]?.imageData === 'string' ? list[0].imageData.trim() : '';
    return src || null;
  }
  const rawIdx = Number(activePhotoIdx);
  const clampedIdx = Number.isFinite(rawIdx)
    ? Math.max(0, Math.min(Math.round(rawIdx), list.length - 1))
    : 0;
  const selected = typeof list[clampedIdx]?.imageData === 'string' ? list[clampedIdx].imageData.trim() : '';
  if (selected) return selected;
  const fallback = list.find((p) => typeof p?.imageData === 'string' && p.imageData.trim());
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
}) => {
  const recentChars = useMemo(() => characters.slice(0, 4), [characters]);
  const recentBuilds = builds.slice(0, 4);
  const [brokenPhotoKeys, setBrokenPhotoKeys] = useState<Record<string, boolean>>({});

  const recentCharPhotos = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const ch of recentChars) {
      const recKey = `${ch.storage}:${ch.id}`;
      const isLiveActive =
        Boolean(activeCharacter && activeRecordId) &&
        ch.id === activeRecordId &&
        (!activeRecordStorage || ch.storage === activeRecordStorage);
      if (isLiveActive && activeCharacter) {
        map[recKey] = pickSelectedPhoto(activeCharacter.photos, activeCharacter.activePhotoIdx);
        continue;
      }
      try {
        const parsed = JSON.parse(ch.payloadJson) as Partial<CorpsCharacter>;
        map[recKey] = pickSelectedPhoto(parsed.photos, parsed.activePhotoIdx);
      } catch {
        map[recKey] = null;
      }
    }
    return map;
  }, [recentChars, activeCharacter, activeRecordId, activeRecordStorage]);

  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-8">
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
          <span className="text-xs font-mono-num text-[var(--ink-muted)] border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1">
            {characters.length} Characters · {builds.length} Saved Designs
          </span>
        </div>

        <p className="text-sm text-[var(--ink-muted)] mt-3 max-w-2xl leading-relaxed">
          Select a workspace to begin. You can switch between the CORPS Character Dossier and the
          3G3 / VDS Equipment Forge anytime from the top bar, and drag any saved weapon or armor
          build directly onto a character&apos;s sheet.
        </p>

        {/* Two Primary Launch Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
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
              <h2 className="text-xl font-bold text-[var(--ink-main)] mt-1.5">
                CORPS Character Sheet &amp; Field Kit
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">
                Automated Attributes, Aptitude, AP/SP pools, Carrying Capacity, Hit Locations &amp; Armor Soak,
                Multi-Photo Gallery, Equipment &amp; Owned Items Locker, plus live Field Rules Calculators
                (Ranged Shot, Fall Impact, Exertion, Felt Temperature, Recovery).
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace('character')}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 transition-opacity"
              >
                Open Character Sheet
              </button>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                {characters.length > 0 ? `${characters.length} saved in roster` : 'Blank 150 AP ready'}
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
              <h2 className="text-xl font-bold text-[var(--ink-main)] mt-1.5">
                Item, Gun &amp; Vehicle Maker (Forge)
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-2 leading-relaxed">
                Firearms, Energy, Melee, Explosives, Vehicles (CORPS VDS with 360° 2.5D Iso &amp;
                drag-and-drop Interior Decks), Armor, Reverse Engineering, Crafting &amp; Bugs, Tactical Hex Map, and Campaign Library.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectWorkspace('forge')}
                className="px-4 py-2 text-xs font-semibold bg-[var(--accent-sec)] text-white cursor-pointer hover:opacity-90 transition-opacity"
              >
                Open Item &amp; Vehicle Forge
              </button>
              <button
                type="button"
                onClick={onOpenLibrary}
                className="px-3 py-2 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
              >
                Saved Armory ({builds.length})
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
                              className="w-full h-full object-cover object-top"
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
                {recentBuilds.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onLoadBuild(b)}
                    className="w-full text-left px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent-sec)] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink-main)] truncate">{b.name}</div>
                      <div className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate">
                        TL{b.tl} · {b.summary.primaryStat || b.category}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono-num uppercase text-[var(--accent-sec)] shrink-0">
                      {b.storage}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
