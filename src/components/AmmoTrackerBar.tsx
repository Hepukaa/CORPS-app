import React, { useState } from 'react';
import {
  CharEquipmentItem,
  WeaponAmmoState,
  WeaponMag,
  calcItemAmmoMassKg,
  parseClipToAmmoState,
} from '../engine/characterMath';
import { makeSafeId } from '../lib/storage';
import { CompactNumInput } from './FormFields';

interface AmmoTrackerBarProps {
  item: CharEquipmentItem;
  onUpdateAmmo: (ammo: WeaponAmmoState | undefined) => void;
  compact?: boolean;
}

const FEED_LABELS: Record<WeaponAmmoState['feedType'], string> = {
  clip: 'Mag / Clip',
  internal: 'Internal',
  revolver: 'Cylinder',
  belt: 'Belt',
  single: 'Single',
};

const AMMO_TYPE_PRESETS = ['Ball', 'HP', 'AP', 'Subsonic', 'Buckshot', 'Slug', 'Tracer', 'Energy'];

export const AmmoTrackerBar: React.FC<AmmoTrackerBarProps> = ({
  item,
  onUpdateAmmo,
  compact = false,
}) => {
  const [magsOpen, setMagsOpen] = useState(false);
  const ammo = item.ammo;

  const enableTracker = () => {
    const parsed = parseClipToAmmoState(item.clip, undefined, 'Ball', undefined, item.massKg);
    if (parsed) {
      onUpdateAmmo(parsed);
      return;
    }
    const estClipKg = item.massKg > 0 ? Math.round(item.massKg * 0.25 * 100) / 100 : 0.25;
    const estRoundG = Math.round(((estClipKg * 1000 * 0.85) / 15) * 10) / 10;
    onUpdateAmmo({
      enabled: true,
      feedType: 'clip',
      capacity: 15,
      loaded: 15,
      activeMagLabel: 'Mag 1',
      ammoType: 'Ball',
      extraMags: [
        { id: makeSafeId('mag'), label: 'Mag 2', loaded: 15, capacity: 15, ammoType: 'Ball' },
      ],
      looseRounds: 0,
      extraClipMassKg: estClipKg,
      roundMassG: estRoundG,
    });
  };

  if (!ammo || !ammo.enabled) {
    if (compact) return null;
    const looksLikeWeapon = Boolean(item.dvSummary || item.clip || item.rof || item.slot === 'weapon_hand');
    if (!looksLikeWeapon) return null;
    return (
      <div className="pt-1 border-t border-[var(--border-line)] flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--ink-muted)]">Ammo tracking off</span>
        <button
          type="button"
          onClick={enableTracker}
          className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] cursor-pointer hover:border-[var(--accent)]"
        >
          + Track Ammo &amp; Mags
        </button>
      </div>
    );
  }

  const rofNum = Number((item.rof || '').replace(/[^0-9]/g, '')) || 0;
  const showBurst = rofNum >= 3 || ammo.capacity >= 12;
  const spareRounds = ammo.extraMags.reduce((s, m) => s + Math.max(0, m.loaded), 0);
  const totalReserve = spareRounds + Math.max(0, ammo.looseRounds);
  const pct = ammo.capacity > 0 ? Math.min(100, Math.round((ammo.loaded / ammo.capacity) * 100)) : 0;

  const fire = (shots: number) => {
    const nextLoaded = Math.max(0, ammo.loaded - shots);
    onUpdateAmmo({ ...ammo, loaded: nextLoaded });
  };

  const loadOneRound = () => {
    if (ammo.loaded >= ammo.capacity) return;
    const nextLoose = ammo.looseRounds > 0 ? ammo.looseRounds - 1 : 0;
    onUpdateAmmo({
      ...ammo,
      loaded: Math.min(ammo.capacity, ammo.loaded + 1),
      looseRounds: nextLoose,
    });
  };

  const fullReloadActiveMag = () => {
    if (ammo.loaded >= ammo.capacity) return;
    const needed = Math.max(0, ammo.capacity - ammo.loaded);
    const nextLoose = ammo.looseRounds > 0 ? Math.max(0, ammo.looseRounds - needed) : 0;
    onUpdateAmmo({
      ...ammo,
      loaded: ammo.capacity,
      looseRounds: nextLoose,
    });
  };

  const setLoadedExact = (val: number) => {
    const clamped = Math.max(0, Math.min(ammo.capacity, Math.round(val)));
    onUpdateAmmo({ ...ammo, loaded: clamped });
  };

  const swapToFullestMag = () => {
    if (ammo.extraMags.length === 0) return;
    let bestIdx = 0;
    for (let i = 1; i < ammo.extraMags.length; i++) {
      if (ammo.extraMags[i].loaded > ammo.extraMags[bestIdx].loaded) {
        bestIdx = i;
      }
    }
    const incoming = ammo.extraMags[bestIdx];
    const ejected: WeaponMag = {
      id: makeSafeId('mag'),
      label: ammo.activeMagLabel || 'Spent Mag',
      loaded: ammo.loaded,
      capacity: ammo.capacity,
      ammoType: ammo.ammoType || 'Ball',
    };
    const nextExtra = ammo.extraMags.map((m, i) => (i === bestIdx ? ejected : m));
    onUpdateAmmo({
      ...ammo,
      loaded: incoming.loaded,
      capacity: incoming.capacity,
      activeMagLabel: incoming.label,
      ammoType: incoming.ammoType || ammo.ammoType,
      extraMags: nextExtra,
    });
  };

  const loadSpecificMag = (magId: string) => {
    const idx = ammo.extraMags.findIndex((m) => m.id === magId);
    if (idx < 0) return;
    const incoming = ammo.extraMags[idx];
    const ejected: WeaponMag = {
      id: makeSafeId('mag'),
      label: ammo.activeMagLabel || 'Active Mag',
      loaded: ammo.loaded,
      capacity: ammo.capacity,
      ammoType: ammo.ammoType || 'Ball',
    };
    const nextExtra = ammo.extraMags.map((m, i) => (i === idx ? ejected : m));
    onUpdateAmmo({
      ...ammo,
      loaded: incoming.loaded,
      capacity: incoming.capacity,
      activeMagLabel: incoming.label,
      ammoType: incoming.ammoType || ammo.ammoType,
      extraMags: nextExtra,
    });
  };

  const topUpFromLoose = () => {
    if (ammo.looseRounds <= 0) return;
    let pool = ammo.looseRounds;
    let nextLoaded = ammo.loaded;
    const needActive = Math.max(0, ammo.capacity - nextLoaded);
    const takeActive = Math.min(pool, needActive);
    nextLoaded += takeActive;
    pool -= takeActive;

    const nextMags = ammo.extraMags.map((m) => {
      if (pool <= 0) return m;
      const need = Math.max(0, m.capacity - m.loaded);
      const take = Math.min(pool, need);
      pool -= take;
      return { ...m, loaded: m.loaded + take };
    });

    onUpdateAmmo({
      ...ammo,
      loaded: nextLoaded,
      extraMags: nextMags,
      looseRounds: pool,
    });
  };

  const addSpareMag = () => {
    const nextNum = ammo.extraMags.length + 2;
    const labelPrefix =
      ammo.feedType === 'revolver'
        ? 'Loader'
        : ammo.feedType === 'belt'
          ? 'Belt'
          : 'Mag';
    const nextMag: WeaponMag = {
      id: makeSafeId('mag'),
      label: `${labelPrefix} ${nextNum}`,
      loaded: ammo.capacity,
      capacity: ammo.capacity,
      ammoType: ammo.ammoType || 'Ball',
    };
    onUpdateAmmo({ ...ammo, extraMags: [...ammo.extraMags, nextMag] });
  };

  const updateSpareMag = (id: string, patch: Partial<WeaponMag>) => {
    onUpdateAmmo({
      ...ammo,
      extraMags: ammo.extraMags.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    });
  };

  const removeSpareMag = (id: string) => {
    onUpdateAmmo({
      ...ammo,
      extraMags: ammo.extraMags.filter((m) => m.id !== id),
    });
  };

  const anyMagNeedsTopUp =
    ammo.looseRounds > 0 &&
    (ammo.loaded < ammo.capacity || ammo.extraMags.some((m) => m.loaded < m.capacity));

  return (
    <div
      className={`${
        compact ? 'mt-1.5 pt-1.5 border-t border-[var(--border-line)]' : 'pt-1.5 border-t border-[var(--border-line)]'
      } space-y-1.5 text-[11px]`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Status Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap items-center gap-1.5 font-mono-num">
          <span
            className={`font-bold ${
              ammo.loaded === 0
                ? 'text-[var(--danger)]'
                : ammo.loaded <= Math.max(1, Math.floor(ammo.capacity * 0.25))
                  ? 'text-[var(--warn)]'
                  : 'text-[var(--accent)]'
            }`}
          >
            {ammo.loaded}/{ammo.capacity}
          </span>
          <span className="text-[var(--ink-main)] font-semibold">
            {ammo.activeMagLabel || FEED_LABELS[ammo.feedType]}
          </span>
          {ammo.ammoType && (
            <span className="px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] text-[11px]">
              {ammo.ammoType}
            </span>
          )}
        </div>
        <span className="font-mono-num text-[var(--ink-muted)]">
          {ammo.extraMags.length > 0 ? `${ammo.extraMags.length} spare (${spareRounds})` : '0 spare'}
          {ammo.looseRounds > 0 ? ` · ${ammo.looseRounds} loose` : ''}
          {totalReserve === 0 && ammo.loaded === 0 ? ' · DRY' : ''}
        </span>
      </div>

      {/* Bullet Pips (<=20) */}
      {ammo.capacity <= 20 && ammo.capacity > 0 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={`Loaded rounds for ${item.name}`}>
          {Array.from({ length: ammo.capacity }).map((_, idx) => {
            const filled = idx < ammo.loaded;
            return (
              <button
                key={idx}
                type="button"
                aria-label={`Set ${item.name} loaded rounds to ${filled && idx === ammo.loaded - 1 ? idx : idx + 1}`}
                title={filled ? `Round ${idx + 1} loaded (click to set)` : `Empty slot ${idx + 1} (click to load)`}
                onClick={() => {
                  const next = filled && idx === ammo.loaded - 1 ? idx : idx + 1;
                  onUpdateAmmo({ ...ammo, loaded: next });
                }}
                className={`w-3.5 h-4 border cursor-pointer transition-colors ${
                  filled
                    ? 'bg-[var(--accent)] border-[var(--accent)] hover:opacity-80'
                    : 'bg-[var(--bg-surface)] border-[var(--border-line)] hover:border-[var(--accent)]'
                }`}
              />
            );
          })}
        </div>
      )}

      {/* Draggable Magazine Round Slider + Direct Numeric Setter */}
      {ammo.capacity > 0 && (
        <div
          draggable
          onDragStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="flex items-center gap-2"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            type="range"
            min={0}
            max={ammo.capacity}
            step={1}
            value={ammo.loaded}
            aria-label={`Drag to set loaded rounds for ${item.name}`}
            title={`Drag slider to set loaded rounds (${ammo.loaded}/${ammo.capacity})`}
            onChange={(e) => setLoadedExact(Number(e.target.value))}
            className="flex-1 h-2 accent-[var(--accent)] cursor-pointer"
          />
          <div className="flex items-center gap-1 shrink-0 font-mono-num">
            <CompactNumInput
              value={ammo.loaded}
              min={0}
              max={ammo.capacity}
              fallback={0}
              onChange={(v) => setLoadedExact(v)}
              aria-label={`Exact loaded rounds for ${item.name}`}
              title="Set exact number of rounds in magazine"
              className="w-12 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-center text-[11px]"
            />
            <span className="text-[11px] text-[var(--ink-muted)]">/{ammo.capacity} ({pct}%)</span>
          </div>
        </div>
      )}

      {/* Quick Action Strip */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          disabled={ammo.loaded <= 0}
          onClick={() => fire(1)}
          aria-label={`Fire 1 shot from ${item.name}`}
          className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40"
        >
          -1 Shot
        </button>
        {showBurst && (
          <button
            type="button"
            disabled={ammo.loaded <= 0}
            onClick={() => fire(3)}
            aria-label={`Fire 3-round burst from ${item.name}`}
            className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40"
          >
            -3 Burst
          </button>
        )}
        <button
          type="button"
          disabled={ammo.loaded >= ammo.capacity}
          onClick={loadOneRound}
          aria-label={`Load 1 round into ${item.name}`}
          title={ammo.looseRounds > 0 ? 'Load 1 round from loose ammo pool' : 'Add 1 round to chamber/mag'}
          className="px-2 py-0.5 min-h-[28px] font-mono-num font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40"
        >
          +1 Rd
        </button>
        <button
          type="button"
          disabled={ammo.loaded >= ammo.capacity}
          onClick={fullReloadActiveMag}
          aria-label={`Fully reload active magazine for ${item.name}`}
          title={
            ammo.looseRounds > 0
              ? 'Refill active magazine to full capacity (deducts available loose rounds)'
              : 'Refill active magazine back to full capacity'
          }
          className="px-2 py-0.5 min-h-[28px] font-semibold border border-[var(--ok)]/60 bg-[var(--bg-well)] text-[var(--ok)] cursor-pointer hover:border-[var(--ok)] disabled:opacity-40"
        >
          Full Reload
        </button>
        {ammo.extraMags.length > 0 && (
          <button
            type="button"
            onClick={swapToFullestMag}
            aria-label={`Swap magazine on ${item.name}`}
            title="Load fullest spare mag and stow current partial/empty mag"
            className="px-2 py-0.5 min-h-[28px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
          >
            Swap Mag
          </button>
        )}
        {anyMagNeedsTopUp && (
          <button
            type="button"
            onClick={topUpFromLoose}
            aria-label={`Top up magazines for ${item.name} from loose rounds`}
            className="px-2 py-0.5 min-h-[28px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ok)] cursor-pointer hover:border-[var(--ok)]"
          >
            Top Up
          </button>
        )}
        <button
          type="button"
          onClick={() => setMagsOpen((o) => !o)}
          aria-expanded={magsOpen}
          aria-label={`Manage magazines and loose ammo for ${item.name}`}
          className={`px-2 py-0.5 min-h-[28px] border cursor-pointer ml-auto ${
            magsOpen
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
              : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
          }`}
        >
          {magsOpen ? 'Hide Mags' : `Mags (${ammo.extraMags.length})`}
        </button>
      </div>

      {/* Expanded Magazine & Loose Ammo Manager */}
      {magsOpen && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-2">
          {/* Active Mag Config */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            <label className="block">
              <span className="text-[11px] text-[var(--ink-muted)] block">Feed</span>
              <select
                value={ammo.feedType}
                onChange={(e) =>
                  onUpdateAmmo({ ...ammo, feedType: e.target.value as WeaponAmmoState['feedType'] })
                }
                className="w-full px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              >
                {Object.entries(FEED_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--ink-muted)] block">Ammo Type</span>
              <input
                type="text"
                list={`ammo-types-${item.id}`}
                value={ammo.ammoType}
                onChange={(e) => onUpdateAmmo({ ...ammo, ammoType: e.target.value })}
                placeholder="Ball / HP / AP..."
                className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              />
              <datalist id={`ammo-types-${item.id}`}>
                {AMMO_TYPE_PRESETS.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--ink-muted)] block">Capacity</span>
              <CompactNumInput
                value={ammo.capacity}
                min={1}
                max={9999}
                fallback={1}
                showZero={false}
                onChange={(v) =>
                  onUpdateAmmo({ ...ammo, capacity: Math.max(1, v), loaded: Math.min(ammo.loaded, Math.max(1, v)) })
                }
                className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right text-[11px]"
              />
            </label>
            <label className="block" title="Full weight of one spare magazine/clip in kg (NOT full gun mass)">
              <span className="text-[11px] text-[var(--ink-muted)] block">Full Mag (kg)</span>
              <CompactNumInput
                value={ammo.extraClipMassKg ?? 0}
                min={0}
                allowFloat
                fallback={0}
                onChange={(v) => onUpdateAmmo({ ...ammo, extraClipMassKg: Math.max(0, v) })}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right text-[11px]"
              />
            </label>
            <label className="block" title="Single cartridge weight in grams (used for partially spent mags & loose bullets)">
              <span className="text-[11px] text-[var(--ink-muted)] block">Round (g)</span>
              <CompactNumInput
                value={ammo.roundMassG ?? 0}
                min={0}
                allowFloat
                fallback={0}
                onChange={(v) => onUpdateAmmo({ ...ammo, roundMassG: Math.max(0, v) })}
                className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right text-[11px]"
              />
            </label>
          </div>

          {/* Spare Magazines List */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--ink-main)]">
                Spare Magazines / Loaders ({ammo.extraMags.length})
                {calcItemAmmoMassKg(ammo) > 0 && (
                  <span className="ml-1.5 font-mono-num font-normal text-[var(--ink-muted)]">
                    · Ammo Load: {Math.round(calcItemAmmoMassKg(ammo) * 100) / 100} kg
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={addSpareMag}
                className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] font-semibold cursor-pointer hover:border-[var(--accent)]"
              >
                + Add Mag
              </button>
            </div>
            {ammo.extraMags.length === 0 ? (
              <div className="text-[var(--ink-muted)] italic">No spare magazines carried.</div>
            ) : (
              <div className="space-y-1">
                {ammo.extraMags.map((mag) => (
                  <div
                    key={mag.id}
                    className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 sm:gap-1 items-center border border-[var(--border-line)] bg-[var(--bg-canvas)] px-1.5 py-1.5 sm:py-1"
                  >
                    <input
                      type="text"
                      value={mag.label}
                      aria-label="Spare magazine label"
                      onChange={(e) => updateSpareMag(mag.id, { label: e.target.value })}
                      className="col-span-1 sm:col-span-3 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] min-w-0"
                    />
                    <input
                      type="text"
                      value={mag.ammoType}
                      aria-label="Spare magazine ammo type"
                      placeholder="Ball"
                      onChange={(e) => updateSpareMag(mag.id, { ammoType: e.target.value })}
                      className="col-span-1 sm:col-span-3 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] min-w-0"
                    />
                    <div className="col-span-1 sm:col-span-3 flex items-center gap-0.5 font-mono-num min-w-0">
                      <CompactNumInput
                        value={mag.loaded}
                        min={0}
                        max={mag.capacity}
                        fallback={0}
                        onChange={(v) =>
                          updateSpareMag(mag.id, { loaded: Math.max(0, Math.min(mag.capacity, v)) })
                        }
                        className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-center text-[11px]"
                      />
                      <span className="text-[var(--ink-muted)] shrink-0">/{mag.capacity}</span>
                    </div>
                    <div className="col-span-1 sm:col-span-3 flex items-center justify-end gap-1">
                      <button
                        type="button"
                        disabled={mag.loaded >= mag.capacity}
                        onClick={() => updateSpareMag(mag.id, { loaded: mag.capacity })}
                        title="Refill this spare magazine to full capacity"
                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ok)] font-semibold cursor-pointer hover:border-[var(--ok)] disabled:opacity-35"
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        onClick={() => loadSpecificMag(mag.id)}
                        title="Swap this mag into the weapon"
                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] font-semibold cursor-pointer hover:border-[var(--accent)]"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSpareMag(mag.id)}
                        aria-label={`Remove ${mag.label}`}
                        title="Remove spare mag"
                        className="px-1 text-[var(--danger)] font-bold cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Loose Rounds & Disable */}
          <div className="pt-1.5 border-t border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[var(--ink-muted)] font-semibold">Loose Rounds:</span>
              <button
                type="button"
                onClick={() => onUpdateAmmo({ ...ammo, looseRounds: Math.max(0, ammo.looseRounds - 5) })}
                aria-label="Remove 5 loose rounds"
                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num cursor-pointer"
              >
                -5
              </button>
              <CompactNumInput
                value={ammo.looseRounds}
                min={0}
                fallback={0}
                onChange={(v) => onUpdateAmmo({ ...ammo, looseRounds: Math.max(0, v) })}
                className="w-14 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
              />
              <button
                type="button"
                onClick={() => onUpdateAmmo({ ...ammo, looseRounds: ammo.looseRounds + 10 })}
                aria-label="Add 10 loose rounds"
                className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num cursor-pointer"
              >
                +10
              </button>
            </div>
            <button
              type="button"
              onClick={() => onUpdateAmmo({ ...ammo, enabled: false })}
              className="text-[var(--ink-muted)] hover:text-[var(--danger)] underline cursor-pointer"
            >
              Turn Off Tracker
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
