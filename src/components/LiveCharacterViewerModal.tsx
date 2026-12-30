import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Backpack,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  HeartPulse,
  Lock,
  MessageSquare,
  Pencil,
  Shield,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import { useStickyPortraitFitMode } from '../utils/portraitFit';
import { PortraitLightboxModal } from './PortraitLightboxModal';
import {
  CHAR_ATTR_KEYS,
  CorpsCharacter,
  calcCharacter,
  calcContainerContentsMassKg,
  calcContainerContentsSize,
  calcItemAmmoMassKg,
  calcItemFundingSplit,
  calcItemTotalMassKg,
  calcPhysicalLimits,
  computeItemTotalDv,
  evalAttackFormula,
  getItemCoveredLimbs,
  isItemEffectivelyStowed,
  makeDefaultCharacter,
  resolveItemReadiness,
} from '../engine/characterMath';
import { formatPowerPlaySummary, resolveCharPowerEntry } from '../engine/powerMath';
import {
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  SpaceTimeCharacter,
  buildSpaceTimeDebugSnapshot,
  calcSpaceTimeCharacter,
  normalizeSpaceTimeCharacter,
  stMeleeWeaponWithStr,
} from '../engine/spacetimeMath';
import { signed } from '../engine/weaponMath';
import {
  CHAR_DISCORD_MODES,
  CharacterDiscordMode,
  SPACETIME_DISCORD_MODES,
  SpaceTimeDiscordMode,
  formatCharacterDiscord,
  formatSpaceTimeDiscord,
  splitDiscordMessages,
} from '../utils/formatters';
import {
  CloudMediaScope,
  LivePresenceEntry,
  PresencePrivacyMode,
  SharedCharacterSnapshot,
  filterFreshPresence,
  getPayloadSystem,
  resolveCloudMediaThumbnail,
} from '../lib/storage';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  getLocalMediaBlobs,
  isRenderableMediaUrl,
} from '../lib/localMediaStore';
import { extractRawPortraitSrc, useResolvedPortraitUrl } from './CharacterPortrait';

export function parseSharedCharacterPayload(snap: SharedCharacterSnapshot): CorpsCharacter {
  const base = makeDefaultCharacter();
  try {
    const parsed = JSON.parse(snap.payloadJson || '{}') as Partial<CorpsCharacter>;
    const hitLocs = { ...base.hitLocs };
    if (parsed.hitLocs) {
      for (const k of Object.keys(base.hitLocs) as (keyof typeof base.hitLocs)[]) {
        const rawLoc = parsed.hitLocs[k];
        if (rawLoc) {
          hitLocs[k] = {
            ...base.hitLocs[k],
            ...rawLoc,
            modSoak: rawLoc.modSoak !== undefined ? rawLoc.modSoak : rawLoc.manualArmor || 0,
            modBt: rawLoc.modBt !== undefined ? rawLoc.modBt : 0,
          };
        }
      }
    }
    return {
      ...base,
      ...parsed,
      id: snap.id,
      name: parsed.name || snap.name,
      occupation: parsed.occupation ?? snap.occupation,
      age: Number.isFinite(Number(parsed.age)) ? Number(parsed.age) : snap.age,
      folder: snap.folder || parsed.folder || 'General',
      presencePrivacy: snap.presencePrivacy || parsed.presencePrivacy || 'public',
      attrs: { ...base.attrs, ...(parsed.attrs || {}) },
      attrCostMods: { ...base.attrCostMods, ...(parsed.attrCostMods || {}) },
      hitLocs,
      advDisads: Array.isArray(parsed.advDisads) ? parsed.advDisads : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
      equipment: Array.isArray(parsed.equipment) ? parsed.equipment : [],
      bleedingWounds: Array.isArray(parsed.bleedingWounds) ? parsed.bleedingWounds : [],
      companions: Array.isArray(parsed.companions) ? parsed.companions : [],
      powers: Array.isArray(parsed.powers) ? parsed.powers : [],
      photos: Array.isArray(parsed.photos) ? parsed.photos : [],
      activePhotoIdx:
        Number.isFinite(Number(parsed.activePhotoIdx)) && Array.isArray(parsed.photos) && parsed.photos.length > 0
          ? Math.max(0, Math.min(Math.round(Number(parsed.activePhotoIdx)), parsed.photos.length - 1))
          : 0,
    };
  } catch {
    return {
      ...base,
      id: snap.id,
      name: snap.name,
      occupation: snap.occupation,
      age: snap.age,
      folder: snap.folder || 'General',
      presencePrivacy: snap.presencePrivacy || 'public',
    };
  }
}

export function getCharacterPortraitSrc(ch: { photos?: Array<{ imageData?: string }>; activePhotoIdx?: number }): string {
  if (!ch.photos || ch.photos.length === 0) return '';
  const idx = Math.max(0, Math.min(ch.activePhotoIdx || 0, ch.photos.length - 1));
  const selected = ch.photos[idx]?.imageData;
  if (isRenderableMediaUrl(selected)) return selected;
  const fallback = ch.photos.find((p) => isRenderableMediaUrl(p?.imageData));
  return fallback?.imageData || '';
}

function redactImages(obj: unknown): unknown {
  if (typeof obj === 'string') {
    if (obj.startsWith('data:image/')) {
      return `[base64 image: ${(obj.length / 1024).toFixed(1)} KB]`;
    }
    return obj;
  }
  if (Array.isArray(obj)) return obj.map(redactImages);
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      out[k] = redactImages(v);
    }
    return out;
  }
  return obj;
}

export const PresenceStatusBadge: React.FC<{
  charId: string;
  ownerId: string;
  privacy: PresencePrivacyMode;
  presence: LivePresenceEntry[];
  nowMs?: number;
}> = ({ charId, ownerId, privacy, presence, nowMs }) => {
  const fresh = filterFreshPresence(presence, nowMs);
  const matching = fresh.filter((p) => p.charId === charId);
  const ownerSheetEntry = matching.find(
    (p) => p.uid === ownerId && (p.state === 'editing' || p.state === 'viewing'),
  );
  const ownerAnyEntry = fresh.find((p) => p.uid === ownerId);
  const otherViewers = matching.filter(
    (p) => p.uid !== ownerId && (p.state === 'editing' || p.state === 'viewing'),
  );

  if (privacy === 'hidden') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
        <Lock className="w-2.5 h-2.5" />
        Invisible / Offline
      </span>
    );
  }

  if (ownerSheetEntry && ownerSheetEntry.state === 'editing' && privacy === 'public') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]">
        <Pencil className="w-2.5 h-2.5" />
        Editing Sheet
        {otherViewers.length > 0 ? ` · ${otherViewers.length} Viewing` : ''}
      </span>
    );
  }

  if (ownerSheetEntry && ownerSheetEntry.state === 'viewing') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)]">
        <Eye className="w-2.5 h-2.5" />
        Viewing Sheet
        {otherViewers.length > 0 ? ` · +${otherViewers.length}` : ''}
      </span>
    );
  }

  if (ownerAnyEntry && ownerAnyEntry.state === 'idle') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border border-amber-500/60 bg-amber-500/12 text-amber-500">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        Idle
        {otherViewers.length > 0 ? ` · ${otherViewers.length} Viewing` : ''}
      </span>
    );
  }

  if (ownerAnyEntry) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border border-emerald-500/60 bg-emerald-500/12 text-emerald-500">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Online (In App)
        {otherViewers.length > 0 ? ` · ${otherViewers.length} Viewing` : ''}
      </span>
    );
  }

  if (otherViewers.length > 0) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold border border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)]">
        <Eye className="w-2.5 h-2.5" />
        {otherViewers.length} Viewing
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
      Offline
    </span>
  );
};

export interface AdminViewerMeta {
  ownerUid: string;
  ownerName?: string;
  ownerEmail?: string;
  roleLabel: string;
  canOpenFirestoreInspector?: boolean;
  onOpenFirestoreInspector?: () => void;
  onNotify?: (msg: string, tone?: 'ok' | 'err' | 'info') => void;
}

interface LiveCharacterViewerModalProps {
  snapshot: SharedCharacterSnapshot | null;
  presence: LivePresenceEntry[];
  cloudScope?: CloudMediaScope | null;
  fallbackScope?: CloudMediaScope | null;
  onClose: () => void;
  adminView?: AdminViewerMeta;
}

export const LiveCharacterViewerModal: React.FC<LiveCharacterViewerModalProps> = ({
  snapshot,
  presence,
  cloudScope,
  fallbackScope,
  onClose,
  adminView,
}) => {
  const system = useMemo(
    () => (snapshot ? getPayloadSystem(snapshot.payloadJson) : 'corps'),
    [snapshot],
  );
  const isSpaceTime = system === 'spacetime';

  const ch = useMemo(
    () => (snapshot && !isSpaceTime ? parseSharedCharacterPayload(snapshot) : null),
    [snapshot, isSpaceTime],
  );
  const derived = useMemo(() => (ch ? calcCharacter(ch) : null), [ch]);

  const stChar = useMemo<SpaceTimeCharacter | null>(() => {
    if (!snapshot || !isSpaceTime) return null;
    try {
      const parsed = JSON.parse(snapshot.payloadJson || '{}') as Partial<SpaceTimeCharacter>;
      return normalizeSpaceTimeCharacter({
        ...parsed,
        id: snapshot.id,
        name: parsed.name || snapshot.name,
        folder: snapshot.folder || parsed.folder || 'General',
      });
    } catch {
      return normalizeSpaceTimeCharacter({ id: snapshot.id, name: snapshot.name });
    }
  }, [snapshot, isSpaceTime]);
  const stDerived = useMemo(() => (stChar ? calcSpaceTimeCharacter(stChar) : null), [stChar]);

  const [photoFitMode] = useStickyPortraitFitMode();
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Export / Debug controls
  const [discordOpen, setDiscordOpen] = useState(false);
  const [corpsDiscordMode, setCorpsDiscordMode] = useState<CharacterDiscordMode>('full_pretty');
  const [stDiscordMode, setStDiscordMode] = useState<SpaceTimeDiscordMode>('full_pretty');
  const [copiedFlag, setCopiedFlag] = useState<'debug' | 'json' | 'discord_all' | number | null>(null);

  const discordFormatted = useMemo(() => {
    if (!discordOpen) return '';
    if (isSpaceTime && stChar) return formatSpaceTimeDiscord(stChar, stDiscordMode);
    if (ch && derived) return formatCharacterDiscord(ch, derived, corpsDiscordMode);
    return '';
  }, [discordOpen, isSpaceTime, stChar, stDiscordMode, ch, derived, corpsDiscordMode]);

  const discordParts = useMemo(
    () => (discordFormatted ? splitDiscordMessages(discordFormatted, 1950) : []),
    [discordFormatted],
  );

  const activePhotosRaw = useMemo(
    () => (isSpaceTime ? stChar?.photos || [] : ch?.photos || []),
    [isSpaceTime, stChar, ch]
  );
  const activePhotoIdx = isSpaceTime ? stChar?.activePhotoIdx || 0 : ch?.activePhotoIdx || 0;
  const rawPortraitSrc = useMemo(
    () => extractRawPortraitSrc({ photos: activePhotosRaw, activePhotoIdx }),
    [activePhotosRaw, activePhotoIdx]
  );
  const effectiveFallbackScope = useMemo<CloudMediaScope | null>(() => {
    if (fallbackScope) return fallbackScope;
    if (snapshot?.ownerId && snapshot?.id) {
      return { kind: 'user', uid: snapshot.ownerId, charId: snapshot.id };
    }
    return null;
  }, [fallbackScope, snapshot?.ownerId, snapshot?.id]);
  const portrait = useResolvedPortraitUrl(rawPortraitSrc, cloudScope, effectiveFallbackScope);
  const [resolvedPhotoMap, setResolvedPhotoMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!snapshot || activePhotosRaw.length === 0) {
      setResolvedPhotoMap({});
      return;
    }
    let cancelled = false;
    const run = async () => {
      const next: Record<string, string> = {};
      const idbKeys: string[] = [];
      for (const p of activePhotosRaw) {
        const s = (p.imageData || '').trim();
        if (s.startsWith(IDB_MEDIA_PREFIX)) {
          const k = s.slice(IDB_MEDIA_PREFIX.length);
          if (k) idbKeys.push(k);
        }
      }
      const idbBlobs = idbKeys.length > 0 ? await getLocalMediaBlobs(idbKeys) : {};
      for (const p of activePhotosRaw) {
        const s = (p.imageData || '').trim();
        if (!s) continue;
        if (s.startsWith(IDB_MEDIA_PREFIX)) {
          const k = s.slice(IDB_MEDIA_PREFIX.length);
          if (idbBlobs[k]) next[p.id] = idbBlobs[k];
        } else if (s.startsWith(CLOUD_MEDIA_PREFIX)) {
          const mediaId = s.slice(CLOUD_MEDIA_PREFIX.length);
          if (!mediaId) continue;
          let url = '';
          if (cloudScope) url = await resolveCloudMediaThumbnail(cloudScope, mediaId);
          if (!url && effectiveFallbackScope) {
            url = await resolveCloudMediaThumbnail(effectiveFallbackScope, mediaId);
          }
          if (url) next[p.id] = url;
        } else if (isRenderableMediaUrl(s)) {
          next[p.id] = s;
        }
      }
      if (!cancelled) setResolvedPhotoMap(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [snapshot?.id, activePhotosRaw, cloudScope, effectiveFallbackScope]);

  const activePhotos = useMemo(
    () =>
      activePhotosRaw.map((p) => ({
        ...p,
        imageData: resolvedPhotoMap[p.id] || p.imageData,
      })),
    [activePhotosRaw, resolvedPhotoMap]
  );

  if (!snapshot) return null;
  if (!isSpaceTime && (!ch || !derived)) return null;
  if (isSpaceTime && (!stChar || !stDerived)) return null;

  const activeName = (isSpaceTime ? stChar?.name : ch?.name) || snapshot.name || 'Unnamed Operative';

  const markCopied = (flag: 'debug' | 'json' | 'discord_all' | number, toastMsg: string) => {
    setCopiedFlag(flag);
    adminView?.onNotify?.(toastMsg, 'ok');
    window.setTimeout(() => setCopiedFlag((prev) => (prev === flag ? null : prev)), 1800);
  };

  const handleCopyDebug = () => {
    try {
      let debugPayload: unknown;
      if (isSpaceTime && stChar) {
        debugPayload = redactImages(buildSpaceTimeDebugSnapshot(stChar));
      } else if (ch && derived) {
        const physLimits = calcPhysicalLimits(ch, derived);
        const resolvedPowers = (ch.powers || []).map(resolveCharPowerEntry);
        const customStatEvaluations = (ch.customStats || []).map((label, idx) => {
          const cfg = ch.customStatFormulas?.[idx] || null;
          return {
            index: idx,
            label,
            formula: cfg,
            evaluated: cfg ? evalAttackFormula(cfg, derived.effectiveAttrs, 0, derived.punchDamage) : null,
          };
        });
        const equipmentEvaluations = (ch.equipment || []).map((it) => ({
          id: it.id,
          name: it.name,
          slot: it.slot,
          readiness: resolveItemReadiness(it),
          effectivelyStowed: isItemEffectivelyStowed(it, ch.equipment),
          totalMassKg: calcItemTotalMassKg(it),
          ammoMassKg: calcItemAmmoMassKg(it.ammo),
          fundingSplit: calcItemFundingSplit(it),
          computedDv: it.dvSummary || it.dvFormula ? computeItemTotalDv(it, derived) : null,
          coveredLimbs: getItemCoveredLimbs(it),
          containerContentsSize: it.isContainer ? calcContainerContentsSize(it.id, ch.equipment) : 0,
          containerContentsMassKg: it.isContainer ? calcContainerContentsMassKg(it.id, ch.equipment) : 0,
        }));
        debugPayload = {
          app: '3G3-CORPS-Character-Sheet',
          inspectedViaAdmin: Boolean(adminView),
          timestamp: new Date().toISOString(),
          ownerUid: snapshot.ownerId,
          sheetId: snapshot.id,
          updatedAtMs: snapshot.updatedAtMs,
          character: redactImages(ch),
          derived,
          physicalLimits: physLimits,
          customStatEvaluations,
          resolvedPowers,
          equipmentEvaluations,
        };
      }
      const text = JSON.stringify(debugPayload, null, 2);
      void navigator.clipboard.writeText(text).then(() => {
        markCopied('debug', 'Copied full debug snapshot to clipboard.');
      });
    } catch (err) {
      adminView?.onNotify?.(err instanceof Error ? err.message : 'Failed to build debug snapshot.', 'err');
    }
  };

  const handleCopyJson = () => {
    try {
      const formatted = JSON.stringify(JSON.parse(snapshot.payloadJson || '{}'), null, 2);
      void navigator.clipboard.writeText(formatted).then(() => {
        markCopied('json', 'Copied raw character JSON to clipboard.');
      });
    } catch {
      void navigator.clipboard.writeText(snapshot.payloadJson || '{}').then(() => {
        markCopied('json', 'Copied raw character JSON to clipboard.');
      });
    }
  };

  const handleDownloadJson = () => {
    let body = snapshot.payloadJson || '{}';
    try {
      body = JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      // keep raw
    }
    const blob = new Blob([body], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeName || 'character').replace(/[^a-z0-9_-]+/gi, '_')}_${system}.json`;
    a.click();
    URL.revokeObjectURL(url);
    adminView?.onNotify?.('Downloaded character JSON.', 'ok');
  };

  const activeBleeders = !isSpaceTime && ch ? (ch.bleedingWounds || []).filter((w) => w.status === 'bleeding') : [];
  const weapons =
    !isSpaceTime && ch
      ? (ch.equipment || []).filter((it) => it.slot === 'weapon_hand' || it.dvSummary || it.clip || it.rof)
      : [];
  const gear = !isSpaceTime && ch ? (ch.equipment || []).filter((it) => !weapons.includes(it)) : [];
  const apUsed = !isSpaceTime && derived ? derived.attrApSpent + derived.advApSum : 0;
  const spUsed = !isSpaceTime && derived ? derived.skillCostSum + derived.skillMiscSum + derived.advSpSum : 0;

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Live Character Sheet: ${activeName}`}
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Prominent Admin Inspection Banner */}
        {adminView && (
          <div className="px-4 py-2 border-b-2 border-[var(--accent)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <Shield className="w-4 h-4 shrink-0 text-[var(--accent)] mt-0.5 sm:mt-0" />
              <div className="min-w-0 text-[11px]">
                <div className="font-bold uppercase tracking-wider text-[var(--accent)] flex flex-wrap items-center gap-2">
                  <span>VIEWING VIA {adminView.roleLabel.toUpperCase()} PERMISSIONS · REAL-TIME READ-ONLY</span>
                  <span className="px-1.5 py-0.5 text-[10px] border border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    LIVE SYNC
                  </span>
                </div>
                <div className="text-[10px] text-[var(--ink-muted)] truncate">
                  Account: {adminView.ownerName || snapshot.ownerName || 'Player'}
                  {adminView.ownerEmail ? ` (${adminView.ownerEmail})` : ''} · UID: {adminView.ownerUid} ·
                  Moderators cannot edit sheets; Admins/Super Admins edit via Firestore Inspector.
                </div>
              </div>
            </div>
            {adminView.canOpenFirestoreInspector && adminView.onOpenFirestoreInspector && (
              <button
                type="button"
                onClick={adminView.onOpenFirestoreInspector}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer shrink-0"
              >
                <Database className="w-3.5 h-3.5" />
                Open in Firestore Inspector
              </button>
            )}
          </div>
        )}

        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (portrait) setLightboxOpen(true);
              }}
              disabled={!portrait}
              title={portrait ? 'Click to view fullscreen gallery' : undefined}
              className={`w-12 h-12 border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0 overflow-hidden flex items-center justify-center ${
                portrait ? 'cursor-zoom-in hover:border-[var(--accent)]' : ''
              }`}
            >
              {portrait ? (
                <img
                  src={portrait}
                  alt={activeName}
                  className={`w-full h-full ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} bg-[var(--bg-well)]`}
                />
              ) : (
                <UserIcon className="w-5 h-5 text-[var(--ink-muted)]" />
              )}
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--ink-main)] truncate">{activeName}</h2>
                <span className="text-[10px] font-mono-num uppercase px-1.5 py-0.5 border border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]">
                  {isSpaceTime ? 'SPACETIME · LIVE READ-ONLY' : 'CORPS · LIVE READ-ONLY'}
                </span>
                <PresenceStatusBadge
                  charId={snapshot.id}
                  ownerId={snapshot.ownerId}
                  privacy={snapshot.presencePrivacy}
                  presence={presence}
                />
              </div>
              <div className="text-xs text-[var(--ink-muted)] font-mono-num truncate mt-0.5">
                {isSpaceTime && stChar
                  ? `${stChar.background || 'No background'} · Age ${stChar.age} · Folder: ${snapshot.folder} · Player: ${snapshot.ownerName}`
                  : `${ch?.occupation || 'No occupation'} · Age ${ch?.age ?? snapshot.age} · Folder: ${snapshot.folder} · Player: ${snapshot.ownerName}`}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDiscordOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
              title="Format & Copy for Discord"
            >
              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
              Copy Discord
            </button>
            <button
              type="button"
              onClick={handleCopyDebug}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
              title="Copy Full Derived Debug JSON"
            >
              {copiedFlag === 'debug' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Code2 className="w-3.5 h-3.5 text-[var(--accent)]" />
              )}
              {copiedFlag === 'debug' ? 'Copied Debug' : 'Copy Debug'}
            </button>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
              title="Copy Raw Payload JSON"
            >
              {copiedFlag === 'json' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copiedFlag === 'json' ? 'Copied JSON' : 'Copy JSON'}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
              title="Download Sheet JSON"
            >
              <Download className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Live Character Viewer"
              className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Body */}
        {isSpaceTime && stChar && stDerived ? (
          <div className="p-4 overflow-y-auto space-y-4 text-xs bg-[var(--bg-surface)]">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* SpaceTime Attributes */}
              <div className="lg:col-span-5 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center justify-between">
                  <span>Attributes &amp; Aptitudes</span>
                  <span className="font-mono-num text-[var(--ink-muted)] font-normal">
                    AP {stDerived.apSpentTotal}/{stChar.startingAp + stDerived.ageBonusAp} · SP{' '}
                    {stDerived.spSpentTotal}/{stChar.startingSp + stDerived.ageBonusSp}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {ST_ATTR_KEYS.map((k) => (
                    <div
                      key={k}
                      className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 flex items-center justify-between"
                      title={ST_ATTR_LABELS[k]}
                    >
                      <span className="font-bold text-[var(--ink-main)]">{k}</span>
                      <span className="font-mono-num text-[var(--ink-main)]">
                        <strong>{stDerived.effectiveAttrs[k]}</strong>{' '}
                        <span className="text-[10px] text-[var(--ink-muted)]">
                          (Apt {stDerived.aptitudes[k]})
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* SpaceTime Combat Vitals */}
              <div className="lg:col-span-7 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>Speed, Thresholds &amp; Mobility</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                    <div className="text-[10px] text-[var(--ink-muted)]">PSpd / MSpd</div>
                    <div className="text-sm font-bold">
                      {stDerived.physicalSpeedEff} / {stDerived.mentalSpeed}
                    </div>
                  </div>
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                    <div className="text-[10px] text-[var(--ink-muted)]">BP / BR</div>
                    <div className="text-sm font-bold">
                      {stDerived.bodyPoints} / {stDerived.bruisePoints}
                    </div>
                  </div>
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                    <div className="text-[10px] text-[var(--ink-muted)]">Quick Init / Phases</div>
                    <div className="text-sm font-bold">
                      {stDerived.quickInitValue} ({stDerived.activePhases.join(',') || '—'})
                    </div>
                  </div>
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                    <div className="text-[10px] text-[var(--ink-muted)]">Carry / Max Lift</div>
                    <div className="text-sm font-bold">
                      {stDerived.carriedMassKg} / {stDerived.maxLiftKg} kg
                    </div>
                  </div>
                </div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)] flex flex-wrap gap-3">
                  <span>Height: {stDerived.heightCm} cm</span>
                  <span>Weight: {stDerived.weightKg} kg</span>
                  <span>Run: {stDerived.runningSpeedMs} m/s</span>
                  <span>Credits Remaining: {stDerived.remainingCreditsCr} Cr</span>
                </div>
              </div>
            </div>

            {/* Armor & Impairments */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>Armor Coverage &amp; Impairments</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse font-mono-num text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)]">
                      <th className="py-1 pr-2">Location</th>
                      <th className="py-1 px-2">Total AV / Blunt</th>
                      <th className="py-1 px-2">Coverage Layers</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(stDerived.armorByLocation).map(([loc, info]) => (
                      <tr key={loc} className="border-b border-[var(--border-line)]/50">
                        <td className="py-1 pr-2 font-sans font-medium uppercase text-[var(--ink-main)]">{loc}</td>
                        <td className="py-1 px-2">
                          {info.avTotal}/{info.avBlunt}
                        </td>
                        <td className="py-1 px-2 text-[var(--ink-muted)]">
                          {info.items.join(', ') || 'Unarmored'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Weapons & Gear */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                <Backpack className="w-3.5 h-3.5" />
                <span>
                  Weapons &amp; Equipment ({stChar.rangedWeapons.length} Ranged · {stChar.hthWeapons.length} HTH ·{' '}
                  {stChar.armors.length} Armor · {stChar.equipment.length} Gear)
                </span>
              </div>
              {stChar.rangedWeapons.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {stChar.rangedWeapons.map((w) => (
                    <div key={w.id} className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>{w.name}</span>
                        <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {w.equipped ? 'Equipped' : 'Stowed'}
                        </span>
                      </div>
                      <div className="font-mono-num text-[10px] text-[var(--ink-muted)] mt-0.5">
                        DV {w.dv}
                        {w.dmgClass} · RC {w.aimRc}/{w.dmgRc} · IA {w.ia} · Init {w.init} · {w.loaded}/{w.shots} (
                        {w.act})
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {stChar.hthWeapons.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {stChar.hthWeapons.map((w) => (
                    <div key={w.id} className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>{w.name}</span>
                        <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {w.equipped ? 'Equipped' : 'Stowed'}
                        </span>
                      </div>
                      <div className="font-mono-num text-[10px] text-[var(--ink-muted)] mt-0.5">
                        DV {stMeleeWeaponWithStr(w.dv, stDerived.effectiveAttrs.STR, w.hands, w.useTwoHanded)}
                        {w.dmgClass} w/STR · IA {w.ia} · Init {w.init}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {stChar.equipment.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {stChar.equipment.map((g) => (
                    <span
                      key={g.id}
                      className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                    >
                      <strong>{g.name}</strong>{' '}
                      <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                        ({g.massKg} kg{g.location ? ` · ${g.location}` : ''})
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Skills & Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-7 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2">
                  Skills ({stChar.skills.length})
                </div>
                {stChar.skills.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">No skills listed.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {stChar.skills.map((sk) => {
                      const dSkill = stDerived.skillBreakdown[sk.id];
                      return (
                        <div
                          key={sk.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 flex items-center justify-between gap-2"
                        >
                          <span className="truncate font-medium">
                            {sk.name}{' '}
                            <span className="text-[10px] text-[var(--ink-muted)]">({sk.attr})</span>
                          </span>
                          <span className="font-mono-num font-bold text-[var(--accent)] shrink-0">
                            Lvl {dSkill ? dSkill.effLevel : sk.level}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="lg:col-span-5 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Traits &amp; Notes
                </div>
                {stChar.traits.length > 0 && (
                  <div className="space-y-1">
                    {stChar.traits.map((t) => (
                      <div key={t.id} className="flex justify-between text-[11px] border-b border-[var(--border-line)]/40 pb-0.5">
                        <span>{t.name}</span>
                        <span className="font-mono-num">{t.value} {t.pool}</span>
                      </div>
                    ))}
                  </div>
                )}
                {stChar.notes && <p className="text-[11px] text-[var(--ink-muted)] whitespace-pre-wrap">{stChar.notes}</p>}
              </div>
            </div>
          </div>
        ) : (
          ch &&
          derived && (
            <div className="p-4 overflow-y-auto space-y-4 text-xs bg-[var(--bg-surface)]">
              {/* Top Summary Strip: Attributes + Vitals/Defense */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Attributes */}
                <div className="lg:col-span-5 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center justify-between">
                    <span>Attributes &amp; Aptitudes</span>
                    <span className="font-mono-num text-[var(--ink-muted)] font-normal">
                      AP {apUsed}/{derived.totalApBudget} · SP {spUsed}/{derived.totalSpBudget}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CHAR_ATTR_KEYS.map((k) => (
                      <div
                        key={k}
                        className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 flex items-center justify-between"
                      >
                        <span className="font-bold text-[var(--ink-main)]">{k}</span>
                        <span className="font-mono-num text-[var(--ink-main)]">
                          <strong>{ch.attrs[k]}</strong>{' '}
                          <span className="text-[10px] text-[var(--ink-muted)]">(Apt {derived.attrApt[k]})</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Defense, Exertion & Health */}
                <div className="lg:col-span-7 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Combat Vitals, Defense &amp; Bleeders</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-num">
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Eff. HLT / Base</div>
                      <div className="text-sm font-bold">
                        {derived.currentHlt} / {ch.attrs.HLT}
                      </div>
                    </div>
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Exertion Used</div>
                      <div className="text-sm font-bold">
                        {derived.totalExertionUsed} (
                        {derived.exertionPenalty > 0 ? `-${derived.exertionPenalty} Pen` : '0 Pen'})
                      </div>
                    </div>
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Dodge / Block</div>
                      <div className="text-sm font-bold">
                        {derived.plusDodge} / {derived.plusBlock}
                      </div>
                    </div>
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">Carry / Enc.</div>
                      <div className="text-sm font-bold">
                        {derived.carriedMassKg} kg ({derived.encumbrancePenalty})
                      </div>
                    </div>
                  </div>

                  {derived.attachedCustomStats.length > 0 && (
                    <div className="border-t border-[var(--border-line)] pt-2 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Custom Attacks &amp; Stats ({derived.attachedCustomStats.length})
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono-num text-[11px]">
                        {derived.attachedCustomStats.map((cs) => (
                          <div
                            key={cs.id}
                            className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1"
                          >
                            <div className="min-w-0">
                              <div className="font-sans font-semibold text-[var(--ink-main)] truncate">
                                {cs.label}
                              </div>
                              <div className="text-[9.5px] font-sans text-[var(--ink-muted)] truncate">
                                {cs.sourceName}
                                {cs.formulaLabel ? ` · ${cs.formulaLabel}` : ''}
                              </div>
                            </div>
                            <span
                              className="font-bold shrink-0"
                              style={{ color: cs.color || 'var(--accent)' }}
                            >
                              {cs.kind === 'attack'
                                ? `${cs.value} DV (${cs.damageType || 'NL'})`
                                : `${cs.value}${cs.unit ? ` ${cs.unit}` : ''}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeBleeders.length > 0 && (
                    <div className="border border-[var(--danger)] bg-[var(--danger)]/10 p-2 space-y-1">
                      <div className="text-[11px] font-bold text-[var(--danger)] flex items-center gap-1.5">
                        <HeartPulse className="w-3.5 h-3.5" />
                        Active Bleeding Wounds ({activeBleeders.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeBleeders.map((bw) => (
                          <span
                            key={bw.id}
                            className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)]"
                          >
                            {bw.location}: {bw.nextTickMin}m next tick · -{bw.hltLost} HLT · FA Diff {bw.evFatalTarget}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Armor Soak/BT & Hit Locations */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Armor Soak / BT &amp; Hit Location Damage</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-mono-num text-[11px]">
                    <thead>
                      <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)]">
                        <th className="py-1 pr-2">Location</th>
                        <th className="py-1 px-2">Soak / BT</th>
                        <th className="py-1 px-2">Lethal</th>
                        <th className="py-1 px-2">Non-Lethal</th>
                        <th className="py-1 px-2">Impairment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {derived.hitLocRows.map((row) => (
                        <tr key={row.key} className="border-b border-[var(--border-line)]/50">
                          <td className="py-1 pr-2 font-sans font-medium text-[var(--ink-main)]">{row.label}</td>
                          <td className="py-1 px-2">
                            {row.soak}/{row.bt}
                          </td>
                          <td className={`py-1 px-2 ${row.lt > 0 ? 'text-[var(--danger)] font-bold' : ''}`}>
                            {row.lt}
                          </td>
                          <td className={`py-1 px-2 ${row.nl > 0 ? 'text-[var(--warn)] font-bold' : ''}`}>
                            {row.nl}
                          </td>
                          <td className={`py-1 px-2 ${row.imp > 0 ? 'text-[var(--danger)] font-bold' : ''}`}>
                            {row.imp > 0 ? `-${row.imp}` : '0'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Weapons & Ammo */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                  <Backpack className="w-3.5 h-3.5" />
                  <span>Weapons, Ammo &amp; Equipment ({ch.equipment.length})</span>
                </div>
                {weapons.length === 0 && gear.length === 0 ? (
                  <p className="text-[var(--ink-muted)]">No equipment listed.</p>
                ) : (
                  <div className="space-y-2">
                    {weapons.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {weapons.map((w) => (
                          <div
                            key={w.id}
                            className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[var(--ink-main)] truncate">{w.name}</span>
                              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                                {w.massKg} kg
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1 font-mono-num text-[10px] text-[var(--ink-muted)]">
                              {(w.dvSummary || w.dvFormula) && (
                                <span className="px-1 border border-[var(--border-line)]">
                                  {computeItemTotalDv(w, derived).totalText || w.dvSummary}
                                </span>
                              )}
                              {w.rm !== undefined && (
                                <span className="px-1 border border-[var(--border-line)]">RM {w.rm}</span>
                              )}
                              {w.rof && <span className="px-1 border border-[var(--border-line)]">ROF {w.rof}</span>}
                              {w.initMod !== 0 && (
                                <span className="px-1 border border-[var(--border-line)]">
                                  Init {signed(w.initMod)}
                                </span>
                              )}
                              {w.clip && <span className="px-1 border border-[var(--border-line)]">Clip {w.clip}</span>}
                              {w.ammo && w.ammo.enabled && (
                                <span className="px-1 border border-[var(--accent)] text-[var(--accent)]">
                                  Ammo: {w.ammo.loaded}/{w.ammo.capacity} (+{w.ammo.extraMags.length} mags,{' '}
                                  {w.ammo.looseRounds} loose)
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {gear.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {gear.map((g) => (
                          <span
                            key={g.id}
                            className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                          >
                            <strong>{g.name}</strong>{' '}
                            <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                              ({g.slot}
                              {g.soak || g.av ? ` · AV ${g.soak ?? g.av}/${g.bt ?? 0}` : ''})
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Skills & Traits */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-7 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2">
                    Skills ({derived.skillsComputed.length})
                  </div>
                  {derived.skillsComputed.length === 0 ? (
                    <p className="text-[var(--ink-muted)]">No trained skills.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {derived.skillsComputed.map((sk) => (
                        <div
                          key={sk.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--ink-main)]">
                              {sk.name}{' '}
                              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                                ({sk.attr}
                                {sk.familiarity ? ' · Fam' : ''}
                                {sk.isFree ? ' · Free' : ''})
                              </span>
                            </span>
                            <span className="font-mono-num font-bold text-[var(--accent)]">
                              Lvl {sk.effectiveLevel}
                              {sk.powerSkillBoost !== 0 && (
                                <span className="ml-1 text-[10px] font-normal text-[var(--ink-muted)]">
                                  (base {sk.level} {sk.powerSkillBoost > 0 ? `+${sk.powerSkillBoost}` : sk.powerSkillBoost})
                                </span>
                              )}
                            </span>
                          </div>
                          {sk.secondaryComputed.length > 0 && (
                            <div className="mt-1 pl-3 space-y-0.5 text-[11px]">
                              {sk.secondaryComputed.map((sec) => (
                                <div key={sec.id}>
                                  <span className="text-[var(--ink-main)]">↳ {sec.name}</span>{' '}
                                  <span className="font-mono-num text-[var(--ink-muted)]">
                                    ({sk.effectiveLevel}+{sec.level} = <strong>{sec.totalLevel}</strong>)
                                  </span>
                                  {sec.tertiaryComputed.length > 0 && (
                                    <div className="pl-3 text-[10px] text-[var(--ink-muted)]">
                                      {sec.tertiaryComputed.map((ter) => (
                                        <div key={ter.id}>
                                          ↳ {ter.name} ({sec.totalLevel}+{ter.level} ={' '}
                                          <strong>{ter.totalLevel}</strong>)
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ads &amp; Disads ({ch.advDisads.length})</span>
                    </div>
                    {ch.advDisads.length === 0 ? (
                      <p className="text-[var(--ink-muted)]">None listed.</p>
                    ) : (
                      <div className="space-y-1">
                        {ch.advDisads.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-start justify-between gap-2 border-b border-[var(--border-line)]/50 pb-1"
                          >
                            <div>
                              <div className="font-medium text-[var(--ink-main)]">{a.name}</div>
                              {a.note && <div className="text-[10px] text-[var(--ink-muted)]">{a.note}</div>}
                            </div>
                            <span className="font-mono-num text-[11px] shrink-0">
                              {a.ap > 0 ? `+${a.ap}` : a.ap} AP
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {(ch.powers || []).length > 0 && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2">
                        Powers ({ch.powers!.length})
                      </div>
                      <div className="space-y-1.5">
                        {ch.powers!.map((p) => {
                          const playSummary = formatPowerPlaySummary(p);
                          return (
                            <div
                              key={p.id}
                              className="border-b border-[var(--border-line)]/40 pb-1 text-[11px]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-[var(--ink-main)] truncate">{p.name}</span>
                                <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                                  PL {p.powerLevel ?? 0}
                                </span>
                              </div>
                              {playSummary && (
                                <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5 truncate">
                                  {playSummary}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(ch.companions || []).length > 0 && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] mb-2 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span>Companions ({ch.companions!.length})</span>
                      </div>
                      <div className="space-y-1.5">
                        {ch.companions!.map((comp) => (
                          <div key={comp.id} className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2">
                            <div className="font-semibold text-[var(--ink-main)]">
                              {comp.name}{' '}
                              <span className="text-[10px] text-[var(--ink-muted)]">({comp.species})</span>
                            </div>
                            <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                              STR {comp.str} · AGL {comp.agl} · AWR {comp.awr} · WIL {comp.wil} · HLT {comp.hlt} · AV{' '}
                              {comp.av || '0'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(ch.background || ch.notes) && (
                    <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                        Background &amp; Notes
                      </div>
                      {ch.background && <p className="text-[11px] whitespace-pre-wrap">{ch.background}</p>}
                      {ch.notes && (
                        <p className="text-[11px] text-[var(--ink-muted)] whitespace-pre-wrap">{ch.notes}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )
        )}
      </div>

      {/* Discord Export Sub-Modal */}
      {discordOpen && (
        <div
          className="fixed inset-0 z-[140] bg-black/75 flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Copy Sheet for Discord"
          {...backdropDismissProps(() => setDiscordOpen(false))}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-500" />
                Copy to Discord ({activeName})
              </div>
              <button
                type="button"
                onClick={() => setDiscordOpen(false)}
                className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
                aria-label="Close Discord Copy"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {(isSpaceTime ? SPACETIME_DISCORD_MODES : CHAR_DISCORD_MODES).map((m) => {
                  const selected = isSpaceTime ? stDiscordMode === m.id : corpsDiscordMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (isSpaceTime) setStDiscordMode(m.id as SpaceTimeDiscordMode);
                        else setCorpsDiscordMode(m.id as CharacterDiscordMode);
                      }}
                      className={`px-2.5 py-1 border text-xs font-medium cursor-pointer ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                  {discordFormatted.length.toLocaleString()} chars · {discordParts.length} Discord message part(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(discordFormatted).then(() => {
                      markCopied('discord_all', 'Copied full Discord sheet text.');
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer"
                >
                  {copiedFlag === 'discord_all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedFlag === 'discord_all' ? 'Copied All!' : 'Copy All'}
                </button>
              </div>
              <div className="space-y-2">
                {discordParts.map((part, idx) => (
                  <div key={idx} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--ink-muted)]">
                      <span>
                        Part {idx + 1} / {discordParts.length} ({part.length}/2000 chars)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(part).then(() => {
                            markCopied(idx, `Copied Discord part ${idx + 1}.`);
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                      >
                        {copiedFlag === idx ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copiedFlag === idx ? 'Copied' : `Copy Part ${idx + 1}`}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] p-2 max-h-48 overflow-y-auto">
                      {part}
                    </pre>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <PortraitLightboxModal
        open={lightboxOpen}
        photos={
          activePhotos.length > 0
            ? activePhotos
            : portrait
              ? [{ id: 'portrait', imageData: portrait, caption: activeName }]
              : []
        }
        initialIndex={Math.max(0, Math.min(activePhotoIdx, Math.max(0, activePhotos.length - 1)))}
        characterName={activeName || 'Operative'}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
};
