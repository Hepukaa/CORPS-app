import React, { useEffect, useRef, useState } from 'react';
import { Copy, Lock, Plus, Settings2, Users, X } from 'lucide-react';
import {
  AGING_PRESETS,
  CharAgingConfig,
  CorpsCharacter,
  DEFAULT_AGING_CONFIG,
  PresencePrivacy,
  TraitCostMod,
  TraitCostModValue,
  formatTraitCostModLabel,
  normalizeTraitCostMod,
  resolveAgingConfig,
} from '../engine/characterMath';
import { signed } from '../engine/weaponMath';
import { LivePresenceEntry, filterFreshPresence } from '../lib/storage';

export interface SharedTabSource {
  sourceType: 'char_share' | 'party';
  code: string;
  charId: string;
  ownerId: string;
  ownerName: string;
  presencePrivacy: PresencePrivacy;
  livePresence?: LivePresenceEntry[];
  connectionError?: string | null;
}

export interface CharacterTabSession {
  tabId: string;
  kind: 'own' | 'shared';
  character: CorpsCharacter;
  recordId: string | null;
  storage: 'local' | 'cloud' | null;
  dirty: boolean;
  locked: boolean;
  shareSource?: SharedTabSource;
}

const COST_PRESETS: { label: string; mod: TraitCostMod }[] = [
  { label: '1×', mod: { kind: 'normal', factor: 1 } },
  { label: '÷2', mod: { kind: 'divide', factor: 2 } },
  { label: '÷4', mod: { kind: 'divide', factor: 4 } },
  { label: '÷8', mod: { kind: 'divide', factor: 8 } },
  { label: '×2', mod: { kind: 'multiply', factor: 2 } },
  { label: '×4', mod: { kind: 'multiply', factor: 4 } },
];

export const TraitCostModPopover: React.FC<{
  value?: TraitCostModValue | null;
  onChange: (next: TraitCostMod) => void;
  labelContext: string;
  locked?: boolean;
}> = ({ value, onChange, labelContext, locked = false }) => {
  const norm = normalizeTraitCostMod(value);
  const label = formatTraitCostModLabel(norm);
  const [open, setOpen] = useState(false);
  const [draftKind, setDraftKind] = useState<'divide' | 'multiply'>(
    norm.kind === 'multiply' ? 'multiply' : 'divide'
  );
  const [draftFactor, setDraftFactor] = useState<string>(
    norm.kind === 'normal' ? '2' : String(norm.factor)
  );
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftKind(norm.kind === 'multiply' ? 'multiply' : 'divide');
    setDraftFactor(norm.kind === 'normal' ? '2' : String(norm.factor));
  }, [open, norm.kind, norm.factor]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (locked) {
    if (norm.kind === 'normal') return null;
    return (
      <span
        className={`shrink-0 text-[10px] font-mono-num font-semibold ${
          norm.kind === 'divide' ? 'text-[var(--accent)]' : 'text-[var(--danger)]'
        }`}
        title={
          norm.kind === 'divide'
            ? `Natural Aptitude (${label} cost, rounded up)`
            : `Natural Debility (${label} cost)`
        }
      >
        {label}
      </span>
    );
  }

  const applyCustom = () => {
    const parsed = Number(draftFactor);
    if (!Number.isFinite(parsed) || parsed <= 1) {
      onChange({ kind: 'normal', factor: 1 });
    } else {
      onChange({ kind: draftKind, factor: Math.round(parsed * 100) / 100 });
    }
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${labelContext} cost multiplier: ${label}`}
        title={`CORPS p. 23 Natural Aptitude / Debility (${label}) — click to pick preset or enter any custom multiplier`}
        className={`px-1 py-0.5 text-[10px] leading-tight font-mono-num border cursor-pointer transition-colors ${
          norm.kind === 'divide'
            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
            : norm.kind === 'multiply'
              ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)] font-bold'
              : 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
        }`}
      >
        {label}
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-1 z-40 w-56 border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl p-2 space-y-2 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
            <span className="font-bold text-[var(--ink-main)] truncate">
              {labelContext} Cost Mod
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              aria-label="Close multiplier popover"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {COST_PRESETS.map((p) => {
              const active = norm.kind === p.mod.kind && norm.factor === p.mod.factor;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    onChange(p.mod);
                    setOpen(false);
                  }}
                  className={`py-1 font-mono-num text-[10px] border cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                      : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 pt-1 border-t border-[var(--border-line)]">
            <div className="grid grid-cols-2 border border-[var(--border-line)] text-[10px]">
              <button
                type="button"
                onClick={() => setDraftKind('divide')}
                className={`py-1 font-semibold cursor-pointer ${
                  draftKind === 'divide'
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                Divide (Apt)
              </button>
              <button
                type="button"
                onClick={() => setDraftKind('multiply')}
                className={`py-1 font-semibold border-l border-[var(--border-line)] cursor-pointer ${
                  draftKind === 'multiply'
                    ? 'bg-[var(--danger)] text-white'
                    : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                }`}
              >
                Multiply (Deb)
              </button>
            </div>

            <div className="flex items-center gap-1">
              <span className="font-mono-num font-bold text-[var(--ink-muted)]">
                {draftKind === 'divide' ? '÷' : '×'}
              </span>
              <input
                type="number"
                min={1}
                step="any"
                value={draftFactor}
                onChange={(e) => setDraftFactor(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyCustom();
                  }
                }}
                placeholder="e.g. 2000"
                className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px] text-[var(--ink-main)]"
              />
              <button
                type="button"
                onClick={applyCustom}
                className="px-2 py-1 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer shrink-0"
              >
                Apply
              </button>
            </div>
            <div className="text-[10px] text-[var(--ink-muted)] leading-tight">
              CORPS p. 23: Apt divides cost (rounded up); Deb multiplies cost.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AgingRulesPopover: React.FC<{
  actualAge: number;
  mechanicalAge: number;
  apparentAge?: number;
  ageBonusAp: number;
  ageBonusSp: number;
  config: CharAgingConfig;
  onChange: (next: CharAgingConfig) => void;
  locked?: boolean;
}> = ({ actualAge, mechanicalAge, apparentAge, ageBonusAp, ageBonusSp, config, onChange, locked = false }) => {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (locked) return null;

  const isCustom =
    config.maturityAge !== DEFAULT_AGING_CONFIG.maturityAge ||
    config.apPerYearOver !== DEFAULT_AGING_CONFIG.apPerYearOver ||
    config.spPerYearOver !== DEFAULT_AGING_CONFIG.spPerYearOver ||
    config.apLossPerYearUnder !== DEFAULT_AGING_CONFIG.apLossPerYearUnder ||
    config.spLossPerYearUnder !== DEFAULT_AGING_CONFIG.spLossPerYearUnder ||
    config.ageScaleStart !== DEFAULT_AGING_CONFIG.ageScaleStart ||
    config.ageScaleNum !== DEFAULT_AGING_CONFIG.ageScaleNum ||
    config.ageScaleDen !== DEFAULT_AGING_CONFIG.ageScaleDen ||
    config.ageScaleRounding !== DEFAULT_AGING_CONFIG.ageScaleRounding;

  const patchCfg = (patch: Partial<CharAgingConfig>) =>
    onChange(resolveAgingConfig({ ...config, ...patch }));

  return (
    <div ref={boxRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        title="Configure Species Maturity Age, AP/SP per year, and Mechanical Age Scaling (CORPS p. 16)"
        className={`inline-flex items-center gap-0.5 px-1 py-0 text-[10px] border cursor-pointer transition-colors ${
          isCustom
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
        }`}
      >
        <Settings2 className="w-2.5 h-2.5" />
        <span>Age Rules</span>
      </button>

      {open && (
        <div
          className="absolute right-0 sm:left-0 top-full mt-1 z-40 w-80 max-w-[92vw] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl p-2.5 space-y-2 text-[11px] font-normal normal-case"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1.5">
            <span className="font-bold text-[var(--ink-main)]">
              Species &amp; Mechanical Aging Rules
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              aria-label="Close aging rules"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              Presets
            </div>
            <div className="flex flex-wrap gap-1">
              {AGING_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...p.config })}
                  title={p.desc}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Maturity Age (+0)</span>
              <input
                type="number"
                min={0}
                value={config.maturityAge}
                onChange={(e) => patchCfg({ maturityAge: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Start Age</span>
              <input
                type="number"
                min={0}
                value={config.ageScaleStart}
                onChange={(e) => patchCfg({ ageScaleStart: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+AP / yr Over</span>
              <input
                type="number"
                min={0}
                step="any"
                value={config.apPerYearOver}
                onChange={(e) => patchCfg({ apPerYearOver: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+SP / yr Over</span>
              <input
                type="number"
                min={0}
                step="any"
                value={config.spPerYearOver}
                onChange={(e) => patchCfg({ spPerYearOver: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">−AP / yr Under</span>
              <input
                type="number"
                min={0}
                step="any"
                value={config.apLossPerYearUnder}
                onChange={(e) => patchCfg({ apLossPerYearUnder: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">−SP / yr Under</span>
              <input
                type="number"
                min={0}
                step="any"
                value={config.spLossPerYearUnder}
                onChange={(e) => patchCfg({ spLossPerYearUnder: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Num</span>
              <input
                type="number"
                min={0}
                step="any"
                value={config.ageScaleNum}
                onChange={(e) => patchCfg({ ageScaleNum: Number(e.target.value) || 0 })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Den</span>
              <input
                type="number"
                min={1}
                step="any"
                value={config.ageScaleDen}
                onChange={(e) => patchCfg({ ageScaleDen: Math.max(1, Number(e.target.value) || 1) })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Rounding</span>
              <select
                value={config.ageScaleRounding}
                onChange={(e) =>
                  patchCfg({
                    ageScaleRounding: e.target.value as CharAgingConfig['ageScaleRounding'],
                  })
                }
                className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
              >
                <option value="round">Nearest</option>
                <option value="floor">Floor</option>
                <option value="ceil">Ceil</option>
                <option value="exact">Exact</option>
              </select>
            </label>
          </div>

          <div className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1.5 font-mono-num text-[10.5px] flex items-center justify-between gap-2">
            <span>
              Age (Mech) <strong>{mechanicalAge}</strong> → Physical <strong>{apparentAge ?? actualAge}</strong>
            </span>
            <span className="text-[var(--accent)] font-bold">
              {signed(ageBonusAp)} AP / {signed(ageBonusSp)} SP
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export function resolveSharedTabPresenceStatus(
  shareSource: SharedTabSource,
  nowMs: number
): { label: 'Editing' | 'Viewing' | 'Online' | 'Idle' | 'Offline' | 'Private'; dotClass: string } {
  if (shareSource.presencePrivacy === 'hidden') {
    return { label: 'Private', dotClass: 'bg-[var(--ink-muted)]/50' };
  }
  const fresh = filterFreshPresence(shareSource.livePresence || [], nowMs);
  const ownerSheetEntry = fresh.find(
    (p) =>
      p.uid === shareSource.ownerId &&
      (p.state === 'editing' || p.state === 'viewing') &&
      (!p.charId || p.charId === shareSource.charId)
  );
  if (ownerSheetEntry) {
    if (ownerSheetEntry.state === 'editing' && shareSource.presencePrivacy === 'public') {
      return { label: 'Editing', dotClass: 'bg-amber-500 animate-pulse' };
    }
    return { label: 'Viewing', dotClass: 'bg-sky-500' };
  }
  const ownerEntry = fresh.find((p) => p.uid === shareSource.ownerId);
  if (ownerEntry) {
    if (ownerEntry.state === 'idle') {
      return { label: 'Idle', dotClass: 'bg-amber-400' };
    }
    return { label: 'Online', dotClass: 'bg-emerald-500' };
  }
  return { label: 'Offline', dotClass: 'bg-[var(--ink-muted)]/40' };
}

export const CharacterTabStrip: React.FC<{
  tabs: CharacterTabSession[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onDoubleClickTab?: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
}> = ({ tabs, activeTabId, onSelectTab, onDoubleClickTab, onCloseTab, onNewTab }) => {
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const lastTabClickRef = useRef<{ id: string; ts: number }>({ id: '', ts: 0 });

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!confirmCloseId) return;
    const t = window.setTimeout(() => setConfirmCloseId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmCloseId]);

  const handleTabClick = (tabId: string) => {
    const now = Date.now();
    const isDouble =
      lastTabClickRef.current.id === tabId && now - lastTabClickRef.current.ts <= 280;
    lastTabClickRef.current = { id: tabId, ts: isDouble ? 0 : now };
    onSelectTab(tabId);
    if (isDouble) {
      onDoubleClickTab?.(tabId);
    }
  };

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 flex items-center gap-1 overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = tab.tabId === activeTabId;
        const displayName = tab.character.name.trim() || 'Untitled Operative';
        const isConfirming = confirmCloseId === tab.tabId;
        const sharedInfo = tab.kind === 'shared' ? tab.shareSource : undefined;
        const presenceStatus = sharedInfo ? resolveSharedTabPresenceStatus(sharedInfo, nowTick) : null;

        return (
          <div
            key={tab.tabId}
            className={`group flex items-center gap-1.5 px-2.5 py-1 text-xs border shrink-0 max-w-[260px] transition-colors ${
              isActive
                ? tab.kind === 'shared'
                  ? 'border-[var(--accent-sec)] bg-[var(--bg-surface)] text-[var(--ink-main)] font-semibold border-b-2'
                  : 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--ink-main)] font-semibold border-b-2'
                : 'border-[var(--border-line)] bg-[var(--bg-canvas)]/70 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <button
              type="button"
              onClick={() => handleTabClick(tab.tabId)}
              className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
              title={
                sharedInfo
                  ? `${sharedInfo.sourceType === 'party' ? 'Live Party Member' : 'Live Shared Operative'} (${sharedInfo.code})${
                      sharedInfo.presencePrivacy !== 'hidden' ? ` · Player: ${sharedInfo.ownerName}` : ''
                    } — Double-click to open Dossier`
                  : `${displayName}${tab.dirty ? ' (Unsaved changes)' : ''} — Double-click to open Dossier`
              }
            >
              {sharedInfo ? (
                <>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${presenceStatus?.dotClass || ''}`}
                    title={`Live Status: ${presenceStatus?.label || 'Offline'}`}
                  />
                  <span className="text-[9px] font-mono-num uppercase px-1 py-0 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] shrink-0">
                    {sharedInfo.sourceType === 'party' ? 'PARTY' : 'LIVE'}
                  </span>
                </>
              ) : (
                tab.locked && <Lock className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
              )}

              <span className="truncate">{displayName}</span>

              {tab.kind === 'own' && tab.dirty && (
                <span
                  className="text-[var(--accent)] font-bold shrink-0"
                  title="Unsaved changes in this tab"
                >
                  *
                </span>
              )}

              {sharedInfo && sharedInfo.presencePrivacy !== 'hidden' && (
                <span className="hidden sm:inline text-[10px] text-[var(--ink-muted)] truncate max-w-[72px]">
                  ({sharedInfo.ownerName})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (tab.kind === 'own' && tab.dirty && !isConfirming) {
                  setConfirmCloseId(tab.tabId);
                  return;
                }
                setConfirmCloseId(null);
                onCloseTab(tab.tabId);
              }}
              aria-label={`Close tab ${displayName}`}
              title={
                isConfirming
                  ? 'Click again to discard unsaved changes and close tab'
                  : 'Close tab'
              }
              className={`ml-0.5 px-1 text-[10px] cursor-pointer shrink-0 transition-colors ${
                isConfirming
                  ? 'bg-[var(--danger)] text-white font-semibold'
                  : 'text-[var(--ink-muted)] hover:text-[var(--danger)]'
              }`}
            >
              {isConfirming ? 'Close?' : '×'}
            </button>
          </div>
        );
      })}

      <button
        type="button"
        onClick={onNewTab}
        title="Open a new blank operative tab"
        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer shrink-0"
      >
        <Plus className="w-3 h-3" />
        <span>New</span>
      </button>
    </div>
  );
};

export const SharedCharacterBanner: React.FC<{
  shareSource: SharedTabSource;
  characterName: string;
  onSavePersonalCopy: () => void;
}> = ({ shareSource, characterName, onSavePersonalCopy }) => {
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const status = resolveSharedTabPresenceStatus(shareSource, nowTick);
  const ownerVisible = shareSource.presencePrivacy !== 'hidden';

  return (
    <div className="border-2 border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono-num font-bold uppercase bg-[var(--accent-sec)] text-white shrink-0">
          <Users className="w-3 h-3" />
          {shareSource.sourceType === 'party' ? 'Live Party Sheet' : 'Live Shared Sheet'}
        </span>
        <span className="font-mono-num text-[11px] px-1.5 py-0.5 border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)]">
          {shareSource.code}
        </span>
        <span className="text-[var(--ink-main)] font-semibold truncate">
          {characterName || 'Unnamed Operative'}
        </span>
        {ownerVisible ? (
          <span className="text-[11px] text-[var(--ink-muted)]">
            Player: <strong className="text-[var(--ink-main)]">{shareSource.ownerName}</strong>
          </span>
        ) : (
          <span className="text-[11px] text-[var(--ink-muted)] italic">
            Owner presence hidden
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-[11px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <span className={`w-2 h-2 rounded-full ${status.dotClass}`} />
          <span>{status.label}</span>
        </span>
        {shareSource.connectionError && (
          <span className="text-[11px] text-[var(--danger)] font-semibold">
            {shareSource.connectionError}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] text-[var(--ink-muted)] hidden md:inline">
          Read-only live view — auto-updates when owner saves to Cloud
        </span>
        <button
          type="button"
          onClick={onSavePersonalCopy}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Save Personal Copy</span>
        </button>
      </div>
    </div>
  );
};
