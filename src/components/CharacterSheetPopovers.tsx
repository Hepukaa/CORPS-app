import React, { useEffect, useRef, useState } from 'react';
import { Copy, Dices, Lock, Plus, Settings2, Trash2, Users, X } from 'lucide-react';
import {
  AGING_PRESETS,
  AgingRollEntry,
  CharAgingConfig,
  CorpsCharacter,
  DEFAULT_AGING_CONFIG,
  PresencePrivacy,
  TraitCostMod,
  TraitCostModValue,
  buildAgingRollPlan,
  calcAgingRollParams,
  executeAgingRoll,
  formatTraitCostModLabel,
  normalizeTraitCostMod,
  resolveAgingConfig,
} from '../engine/characterMath';
import { signed } from '../engine/weaponMath';
import { LivePresenceEntry, filterFreshPresence } from '../lib/storage';
import { CompactNumInput } from './FormFields';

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
  checkDiffPenalty?: boolean;
  onToggleCheckDiffPenalty?: (next: boolean) => void;
}> = ({
  value,
  onChange,
  labelContext,
  locked = false,
  checkDiffPenalty = false,
  onToggleCheckDiffPenalty,
}) => {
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
    if (norm.kind === 'normal' && !checkDiffPenalty) return null;
    return (
      <span className="inline-flex items-center gap-0.5 shrink-0">
        {norm.kind !== 'normal' && (
          <span
            className={`text-[10px] font-mono-num font-semibold ${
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
        )}
        {checkDiffPenalty && (
          <span
            className="px-1 text-[9.5px] font-mono-num font-bold border border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
            title="CORPS p. 23 Natural Debility: All checks using this skill suffer +4 difficulty (learning SP cost unchanged)."
          >
            +4 Diff
          </span>
        )}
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

  const buttonText =
    checkDiffPenalty && norm.kind === 'normal'
      ? '+4D'
      : checkDiffPenalty
        ? `${label}·+4D`
        : label;

  return (
    <div ref={boxRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={`${labelContext} cost multiplier: ${label}${checkDiffPenalty ? ', +4 check difficulty' : ''}`}
        title={`CORPS p. 23 Natural Aptitude / Debility (${label}${checkDiffPenalty ? ', +4 Diff on checks' : ''}) — click to configure`}
        className={`px-1 py-0.5 text-[10px] leading-tight font-mono-num border cursor-pointer transition-colors ${
          norm.kind === 'divide' && !checkDiffPenalty
            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
            : norm.kind === 'multiply' || checkDiffPenalty
              ? 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)] font-bold'
              : 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
        }`}
      >
        {buttonText}
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-1 z-40 w-60 max-w-[calc(100vw-2rem)] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl p-2 space-y-2 text-[11px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
            <span className="font-bold text-[var(--ink-main)] truncate">
              {labelContext} Apt / Deb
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

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
            {COST_PRESETS.map((p) => {
              const active = norm.kind === p.mod.kind && norm.factor === p.mod.factor;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    onChange(p.mod);
                    if (!onToggleCheckDiffPenalty) setOpen(false);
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
                type="text"
                inputMode="decimal"
                value={draftFactor}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^\d*\.?\d*$/.test(v)) setDraftFactor(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyCustom();
                  }
                }}
                placeholder="e.g. 2"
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
              CORPS p. 23: Natural Aptitude divides SP cost (rounded up); Debility multiplies SP cost.
            </div>
          </div>

          {onToggleCheckDiffPenalty && (
            <div className="pt-1.5 border-t border-[var(--border-line)] space-y-1">
              <label className="flex items-start gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(checkDiffPenalty)}
                  onChange={(e) => onToggleCheckDiffPenalty(e.target.checked)}
                  className="mt-0.5 accent-[var(--danger)]"
                />
                <span className="text-[10.5px] leading-tight text-[var(--ink-main)]">
                  <strong className="text-[var(--danger)]">+4 Difficulty on all checks</strong> (Natural Debility)
                </span>
              </label>
              <div className="text-[9.5px] text-[var(--ink-muted)] leading-tight">
                Applies +4 difficulty to rolls made with this skill without increasing its SP learning cost.
              </div>
            </div>
          )}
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
  hlt?: number;
  hasLongevity?: boolean;
  shortLifespanLvls?: number;
  isImmortal?: boolean;
  agingRolls?: AgingRollEntry[];
  onUpdateAgingRolls?: (next: AgingRollEntry[]) => void;
}> = ({
  actualAge,
  mechanicalAge,
  apparentAge,
  ageBonusAp,
  ageBonusSp,
  config,
  onChange,
  locked = false,
  hlt = 4,
  hasLongevity = false,
  shortLifespanLvls = 0,
  isImmortal = false,
  agingRolls = [],
  onUpdateAgingRolls,
}) => {
  const [open, setOpen] = useState(false);
  const [blockYears, setBlockYears] = useState<1 | 5>(1);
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
    config.countAgeForPoints !== DEFAULT_AGING_CONFIG.countAgeForPoints ||
    config.maturityAge !== DEFAULT_AGING_CONFIG.maturityAge ||
    config.maxBonusAge !== DEFAULT_AGING_CONFIG.maxBonusAge ||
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

  const rollCheckAge = apparentAge ?? actualAge;
  const agingParams = calcAgingRollParams({
    age: rollCheckAge,
    hlt,
    blockYears,
    hasLongevity,
    shortLifespanLvls,
    isImmortal,
  });

  const missingYearlyPlan = isImmortal
    ? []
    : buildAgingRollPlan({
        age: rollCheckAge,
        agingStartAge: agingParams.agingStartAge,
        mode: 1,
        existingRolls: agingRolls,
      });
  const missingFiveYrPlan = isImmortal
    ? []
    : buildAgingRollPlan({
        age: rollCheckAge,
        agingStartAge: agingParams.agingStartAge,
        mode: 5,
        existingRolls: agingRolls,
      });

  const totalApPenalty = agingRolls.reduce(
    (s, r) => s + (r.passed || r.offsetWithFrailness ? 0 : Math.max(0, Math.round(Number(r.apSpLost) || 0))),
    0
  );
  const totalSpPenalty = agingRolls.reduce(
    (s, r) => s + (r.passed ? 0 : Math.max(0, Math.round(Number(r.apSpLost) || 0))),
    0
  );
  const totalFrailnessOffsetAp = agingRolls.reduce(
    (s, r) => s + (!r.passed && r.offsetWithFrailness ? Math.max(0, Math.round(Number(r.apSpLost) || 0)) : 0),
    0
  );

  const handleRollAging = () => {
    if (!onUpdateAgingRolls || isImmortal) return;
    const entry = executeAgingRoll({
      ageRolled: rollCheckAge,
      blockYears,
      hlt,
      hasLongevity,
      shortLifespanLvls,
      isImmortal,
    });
    onUpdateAgingRolls([entry, ...agingRolls]);
  };

  const handleBatchRoll = (mode: 1 | 5) => {
    if (!onUpdateAgingRolls || isImmortal) return;
    const plan = mode === 1 ? missingYearlyPlan : missingFiveYrPlan;
    if (plan.length === 0) return;
    const rolled: AgingRollEntry[] = plan.map((slot) =>
      executeAgingRoll({
        ageRolled: slot.ageRolled,
        blockYears: slot.blockYears,
        hlt,
        hasLongevity,
        shortLifespanLvls,
        isImmortal,
      })
    );
    // Display newest/highest age first
    onUpdateAgingRolls([...rolled.reverse(), ...agingRolls]);
  };

  return (
    <div ref={boxRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        title="Configure Species Maturity Age, AP/SP per year, Mechanical Age Scaling & CORPS p. 16 Aging Rolls"
        className={`inline-flex items-center gap-0.5 px-1 py-0 text-[10px] border cursor-pointer transition-colors ${
          isCustom || agingRolls.length > 0 || agingParams.needsRoll
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
        }`}
      >
        <Settings2 className="w-2.5 h-2.5" />
        <span>Age Rules{agingRolls.length > 0 ? ` (${agingRolls.length})` : ''}</span>
      </button>

      {open && (
        <div
          className="absolute right-0 sm:left-0 top-full mt-1 z-40 w-[340px] max-w-[94vw] max-h-[80vh] overflow-y-auto border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl p-2.5 space-y-2 text-[11px] font-normal normal-case"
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

          {/* Explicit Count Age for AP/SP ON/OFF Switch (CORPS v1.0 p. 16) */}
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)]">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[var(--ink-main)]">
                Count Age for AP/SP
              </div>
              <div className="text-[9.5px] text-[var(--ink-muted)] leading-tight">
                {config.countAgeForPoints
                  ? `ON — +${config.apPerYearOver} AP / +${config.spPerYearOver} SP per yr > ${config.maturityAge}${config.maxBonusAge ? ` (cap ${config.maxBonusAge})` : ''}; −${config.apLossPerYearUnder}/−${config.spLossPerYearUnder} under.`
                  : 'OFF — Age contributes 0 AP and 0 SP.'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.countAgeForPoints}
              onClick={() => patchCfg({ countAgeForPoints: !config.countAgeForPoints })}
              className={`shrink-0 px-2.5 py-1 text-[10px] font-bold uppercase border cursor-pointer transition-colors ${
                config.countAgeForPoints
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
            >
              {config.countAgeForPoints ? 'ON' : 'OFF'}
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

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Maturity (+0)</span>
              <CompactNumInput
                min={0}
                value={config.maturityAge}
                onChange={(n) => patchCfg({ maturityAge: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]" title="Max age for positive AP/SP bonus (0 = uncapped)">
                Bonus Cap (0=∞)
              </span>
              <CompactNumInput
                min={0}
                value={config.maxBonusAge ?? 0}
                onChange={(n) =>
                  patchCfg({
                    maxBonusAge: n > 0 ? n : null,
                    maxBonusAgeExplicit: n > 0 ? true : undefined,
                  })
                }
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Start</span>
              <CompactNumInput
                min={0}
                value={config.ageScaleStart}
                onChange={(n) => patchCfg({ ageScaleStart: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+AP / yr Over</span>
              <CompactNumInput
                allowFloat
                min={0}
                value={config.apPerYearOver}
                onChange={(n) => patchCfg({ apPerYearOver: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+SP / yr Over</span>
              <CompactNumInput
                allowFloat
                min={0}
                value={config.spPerYearOver}
                onChange={(n) => patchCfg({ spPerYearOver: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">−AP / yr Under</span>
              <CompactNumInput
                allowFloat
                min={0}
                value={config.apLossPerYearUnder}
                onChange={(n) => patchCfg({ apLossPerYearUnder: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">−SP / yr Under</span>
              <CompactNumInput
                allowFloat
                min={0}
                value={config.spLossPerYearUnder}
                onChange={(n) => patchCfg({ spLossPerYearUnder: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Num</span>
              <CompactNumInput
                allowFloat
                min={0}
                value={config.ageScaleNum}
                onChange={(n) => patchCfg({ ageScaleNum: n })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Scale Den</span>
              <CompactNumInput
                allowFloat
                min={1}
                fallback={1}
                value={config.ageScaleDen}
                onChange={(n) => patchCfg({ ageScaleDen: Math.max(1, n || 1) })}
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
            <span className={config.countAgeForPoints ? 'text-[var(--accent)] font-bold' : 'text-[var(--ink-muted)] font-semibold'}>
              {config.countAgeForPoints
                ? `${signed(ageBonusAp)} AP / ${signed(ageBonusSp)} SP`
                : 'Pts OFF (0/0)'}
            </span>
          </div>

          {/* CORPS p. 16 & Expansion pp. 3, 6 Aging Roll Tracker */}
          {onUpdateAgingRolls && (
            <div className="pt-2 border-t border-[var(--border-strong)] space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] uppercase font-bold text-[var(--ink-main)]">
                  Aging Rolls (p. 16 · Exp. pp. 3, 6)
                </span>
                <div className="inline-flex border border-[var(--border-line)] text-[10px]">
                  <button
                    type="button"
                    onClick={() => setBlockYears(1)}
                    className={`px-1.5 py-0.5 cursor-pointer ${
                      blockYears === 1
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                        : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    1 Yr
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlockYears(5)}
                    className={`px-1.5 py-0.5 border-l border-[var(--border-line)] cursor-pointer ${
                      blockYears === 5
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                        : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    5-Yr Block
                  </button>
                </div>
              </div>

              <div className="bg-[var(--bg-canvas)] border border-[var(--border-line)] p-1.5 space-y-1 text-[10px]">
                <div className="flex flex-wrap items-center justify-between gap-1 font-mono-num">
                  <span>
                    HLT <strong>{hlt}</strong> vs Diff <strong>{agingParams.diff}</strong>
                  </span>
                  <span className="font-bold text-[var(--accent)]">
                    {isImmortal
                      ? 'Immortal (None)'
                      : agingParams.roll.diffDelta <= 0
                        ? 'Auto-Pass'
                        : agingParams.roll.diffDelta >= 6
                          ? `Long Shot (1, ${agingParams.roll.oddsPct}%)`
                          : `Target ${agingParams.roll.target}- (${agingParams.roll.oddsPct}%)`}
                  </span>
                </div>
                <div className="text-[var(--ink-muted)] leading-snug">{agingParams.note}</div>
                {(hasLongevity || shortLifespanLvls > 0 || isImmortal) && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {isImmortal && (
                      <span className="px-1 py-0 bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                        Immortal
                      </span>
                    )}
                    {hasLongevity && (
                      <span className="px-1 py-0 bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                        Longevity (Start 60, ½ rate)
                      </span>
                    )}
                    {shortLifespanLvls > 0 && (
                      <span className="px-1 py-0 bg-[var(--danger-soft)] text-[var(--danger)] font-semibold">
                        Short Lifespan ×{shortLifespanLvls} (Start {agingParams.agingStartAge})
                      </span>
                    )}
                  </div>
                )}
                {!isImmortal && agingParams.needsRoll && (
                  <div className="grid grid-cols-2 gap-1 pt-1">
                    <button
                      type="button"
                      disabled={missingYearlyPlan.length === 0}
                      onClick={() => handleBatchRoll(1)}
                      title="Roll every unrolled year over the aging start age once (CORPS p. 16 standard) and apply penalties automatically"
                      className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[10px] font-semibold border transition-opacity ${
                        missingYearlyPlan.length > 0
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <Dices className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {missingYearlyPlan.length > 0
                          ? `Roll All (${missingYearlyPlan.length} × 1yr)`
                          : '1/yr Complete'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={missingFiveYrPlan.length === 0}
                      onClick={() => handleBatchRoll(5)}
                      title="Roll 1 streamlined check per 5-year bracket (×5 AP/SP loss on fail) plus any remaining years, and apply penalties automatically"
                      className={`inline-flex items-center justify-center gap-1 px-1.5 py-1 text-[10px] font-semibold border transition-opacity ${
                        missingFiveYrPlan.length > 0
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90 cursor-pointer'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <Dices className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {missingFiveYrPlan.length > 0
                          ? `Roll 5-Yr (${missingFiveYrPlan.length} rolls)`
                          : '5-Yr Complete'}
                      </span>
                    </button>
                  </div>
                )}
                {!isImmortal && (
                  <button
                    type="button"
                    onClick={handleRollAging}
                    className="w-full mt-1 inline-flex items-center justify-center gap-1 px-2 py-1 text-[10px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <Dices className="w-3 h-3" />
                    <span>
                      Roll Single Check (Age {rollCheckAge} · {blockYears}yr)
                    </span>
                  </button>
                )}
              </div>

              {agingRolls.length > 0 && (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--ink-muted)]">
                    <span>
                      Log ({agingRolls.length}) · Auto-Applied:{' '}
                      <strong className={`font-mono-num ${totalApPenalty > 0 || totalSpPenalty > 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}>
                        −{totalApPenalty} AP / −{totalSpPenalty} SP
                      </strong>
                      {totalFrailnessOffsetAp > 0 && (
                        <span className="ml-1 font-mono-num text-[var(--accent)]">
                          (Frailness offset {totalFrailnessOffsetAp} AP)
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateAgingRolls([])}
                      className="text-[var(--danger)] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  {agingRolls.map((entry) => {
                    const isAutoPass = entry.roll === 0 && Boolean(entry.note?.startsWith('Auto-Pass'));
                    return (
                      <div
                        key={entry.id}
                        className="border border-[var(--border-line)] bg-[var(--bg-well)]/60 px-1.5 py-1 flex items-center justify-between gap-1 text-[10px]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num flex flex-wrap items-center gap-1">
                            <span className="font-semibold">
                              {entry.blockYears === 5
                                ? `Age ${entry.ageRolled - 4}–${entry.ageRolled}`
                                : `Age ${entry.ageRolled}`}
                            </span>
                            <span className="text-[var(--ink-muted)]">
                              ({entry.blockYears}y · HLT {entry.hltUsed} vs D{entry.diff})
                            </span>
                            <span>
                              {isAutoPass ? <strong>Auto</strong> : <>d10=<strong>{entry.roll}</strong></>}
                            </span>
                            <span
                              className={`font-bold ${
                                entry.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--danger)]'
                              }`}
                            >
                              {entry.passed
                                ? 'PASS'
                                : `FAIL (−${entry.offsetWithFrailness ? 0 : entry.apSpLost} AP / −${entry.apSpLost} SP)`}
                            </span>
                          </div>
                          {entry.note && !isAutoPass && (
                            <div className="text-[9.5px] text-[var(--ink-muted)] leading-tight">
                              {entry.note}
                            </div>
                          )}
                          {!entry.passed && (
                            <label className="inline-flex items-center gap-1 text-[9.5px] text-[var(--ink-muted)] cursor-pointer mt-0.5">
                              <input
                                type="checkbox"
                                checked={Boolean(entry.offsetWithFrailness)}
                                onChange={(e) =>
                                  onUpdateAgingRolls(
                                    agingRolls.map((r) =>
                                      r.id === entry.id ? { ...r, offsetWithFrailness: e.target.checked } : r
                                    )
                                  )
                                }
                                className="accent-[var(--accent)]"
                              />
                              <span>Offset AP loss via Frailness (−5 AP/lvl, max ×1.3 — add trait)</span>
                            </label>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onUpdateAgingRolls(agingRolls.filter((r) => r.id !== entry.id))}
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0 p-0.5"
                          title="Delete aging roll entry"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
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
  onReorderTabs?: (fromTabId: string, toTabId: string, position: 'before' | 'after') => void;
}> = ({ tabs, activeTabId, onSelectTab, onDoubleClickTab, onCloseTab, onNewTab, onReorderTabs }) => {
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{ tabId: string; position: 'before' | 'after' } | null>(null);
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
    <div
      className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 flex items-center gap-1 overflow-x-auto"
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDropIndicator(null);
        }
      }}
    >
      {tabs.map((tab) => {
        const isActive = tab.tabId === activeTabId;
        const displayName = tab.character.name.trim() || 'Untitled Operative';
        const isConfirming = confirmCloseId === tab.tabId;
        const sharedInfo = tab.kind === 'shared' ? tab.shareSource : undefined;
        const presenceStatus = sharedInfo ? resolveSharedTabPresenceStatus(sharedInfo, nowTick) : null;
        const isDragging = dragTabId === tab.tabId;
        const isDropBefore = dropIndicator?.tabId === tab.tabId && dropIndicator.position === 'before';
        const isDropAfter = dropIndicator?.tabId === tab.tabId && dropIndicator.position === 'after';

        return (
          <div
            key={tab.tabId}
            draggable={Boolean(onReorderTabs && tabs.length > 1)}
            onDragStart={(e) => {
              if (!onReorderTabs || tabs.length <= 1) return;
              setDragTabId(tab.tabId);
              e.dataTransfer.effectAllowed = 'move';
              try {
                e.dataTransfer.setData('text/plain', tab.tabId);
              } catch {
                // ignore
              }
            }}
            onDragOver={(e) => {
              if (!onReorderTabs || !dragTabId || dragTabId === tab.tabId) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              const rect = e.currentTarget.getBoundingClientRect();
              const pos: 'before' | 'after' = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
              setDropIndicator((prev) =>
                prev && prev.tabId === tab.tabId && prev.position === pos ? prev : { tabId: tab.tabId, position: pos }
              );
            }}
            onDrop={(e) => {
              e.preventDefault();
              const fromId = dragTabId || e.dataTransfer.getData('text/plain');
              if (onReorderTabs && fromId && fromId !== tab.tabId) {
                const rect = e.currentTarget.getBoundingClientRect();
                const pos: 'before' | 'after' = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
                onReorderTabs(fromId, tab.tabId, pos);
              }
              setDragTabId(null);
              setDropIndicator(null);
            }}
            onDragEnd={() => {
              setDragTabId(null);
              setDropIndicator(null);
            }}
            className={`group relative flex items-center gap-1.5 px-2.5 py-1 text-xs border shrink-0 max-w-[260px] transition-colors ${
              isActive
                ? tab.kind === 'shared'
                  ? 'border-[var(--accent-sec)] bg-[var(--bg-surface)] text-[var(--ink-main)] font-semibold border-b-2'
                  : 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--ink-main)] font-semibold border-b-2'
                : 'border-[var(--border-line)] bg-[var(--bg-canvas)]/70 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)]'
            } ${isDragging ? 'opacity-45' : ''} ${onReorderTabs && tabs.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''} ${
              isDropBefore ? 'border-l-[3px] border-l-[var(--accent)]' : ''
            } ${isDropAfter ? 'border-r-[3px] border-r-[var(--accent)]' : ''}`}
          >
            <button
              type="button"
              onClick={() => handleTabClick(tab.tabId)}
              className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
              title={
                sharedInfo
                  ? `${sharedInfo.sourceType === 'party' ? 'Live Party Member' : 'Live Shared Operative'} (${sharedInfo.code})${
                      sharedInfo.presencePrivacy !== 'hidden' ? ` · Player: ${sharedInfo.ownerName}` : ''
                    } — Drag to reorder · Double-click to open Dossier`
                  : `${displayName}${tab.dirty ? ' (Unsaved changes)' : ''} — Drag to reorder · Double-click to open Dossier`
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
