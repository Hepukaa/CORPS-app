import React, { useEffect, useRef, useState } from 'react';
import { Dices, Settings2, Trash2, X } from 'lucide-react';
import {
  DEFAULT_ST_AGING_CONFIG,
  ST_AGING_PRESETS,
  STAgingConfig,
  STAgingRollEntry,
  STSkillCostMode,
  makeStId,
  resolveSTAgingConfig,
} from '../engine/spacetimeMath';

interface SpaceTimeAgePopoverProps {
  ageText: string;
  mechanicalAge: number;
  apparentAge: number;
  ageBonusAp: number;
  ageBonusSp: number;
  agingRollApLoss: number;
  agingRollSpLoss: number;
  config: STAgingConfig;
  agingRolls: STAgingRollEntry[];
  skillCostMode: STSkillCostMode;
  locked?: boolean;
  onChangeAgeText: (nextAge: string) => void;
  onChangeConfig: (next: STAgingConfig) => void;
  onUpdateAgingRolls: (rolls: STAgingRollEntry[]) => void;
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export const SpaceTimeAgePopover: React.FC<SpaceTimeAgePopoverProps> = ({
  ageText,
  mechanicalAge,
  apparentAge,
  ageBonusAp,
  ageBonusSp,
  agingRollApLoss,
  agingRollSpLoss,
  config,
  agingRolls,
  skillCostMode,
  locked = false,
  onChangeAgeText,
  onChangeConfig,
  onUpdateAgingRolls,
}) => {
  const [open, setOpen] = useState(false);
  const [rollTargetAge, setRollTargetAge] = useState<number>(Math.max(31, Math.round(mechanicalAge)));
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRollTargetAge(Math.max(31, Math.round(mechanicalAge)));
  }, [mechanicalAge]);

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

  const patchCfg = (patch: Partial<STAgingConfig>) =>
    onChangeConfig(resolveSTAgingConfig({ ...config, ...patch }, skillCostMode));

  const needsAgingRoll = mechanicalAge > 30;
  const hasCustomApparent =
    config.apparentAgeOverride !== null ||
    config.ageScaleNum !== DEFAULT_ST_AGING_CONFIG.ageScaleNum ||
    config.ageScaleDen !== DEFAULT_ST_AGING_CONFIG.ageScaleDen;

  const handleRollAging = (ageForCheck: number) => {
    const checkAge = Math.max(1, Math.round(ageForCheck));
    const d100 = Math.floor(Math.random() * 100) + 1;
    // TimeLords pp. 39, 107: roll 1d% <= age fails -> -10 AP & -40 SP
    const passed = d100 > checkAge;
    const entry: STAgingRollEntry = {
      id: makeStId('stag'),
      ageRolled: checkAge,
      roll: d100,
      passed,
      apLost: passed ? 0 : 10,
      spLost: passed ? 0 : 40,
      note: passed ? `Rolled ${d100}% > ${checkAge}% (Passed)` : `Rolled ${d100}% ≤ ${checkAge}% (−10 AP, −40 SP)`,
    };
    onUpdateAgingRolls([entry, ...agingRolls]);
  };

  const handleRollAllPast30 = () => {
    const target = Math.floor(mechanicalAge);
    if (target <= 30) return;
    const nextEntries: STAgingRollEntry[] = [];
    for (let yr = 31; yr <= target; yr++) {
      const d100 = Math.floor(Math.random() * 100) + 1;
      const passed = d100 > yr;
      nextEntries.unshift({
        id: makeStId('stag'),
        ageRolled: yr,
        roll: d100,
        passed,
        apLost: passed ? 0 : 10,
        spLost: passed ? 0 : 40,
        note: passed ? `Yr ${yr}: ${d100}% > ${yr}% (Pass)` : `Yr ${yr}: ${d100}% ≤ ${yr}% (Fail)`,
      });
    }
    onUpdateAgingRolls([...nextEntries, ...agingRolls]);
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
        title="Configure Mechanical vs. Apparent Age, Count Age for AP/SP switch, and TimeLords Aging Rolls"
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] border cursor-pointer transition-colors ${
          config.countAgeForPoints || hasCustomApparent || agingRolls.length > 0 || needsAgingRoll
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
        }`}
      >
        <Settings2 className="w-2.5 h-2.5" />
        <span>
          Age Rules
          {agingRolls.length > 0 ? ` (${agingRolls.length})` : ''}
        </span>
      </button>

      {open && (
        <div
          className="absolute right-0 sm:left-0 top-full mt-1 z-50 w-[360px] max-w-[94vw] max-h-[82vh] overflow-y-auto border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl p-2.5 space-y-2.5 text-[11px] font-normal normal-case"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1.5">
            <span className="font-bold text-[var(--ink-main)]">
              Age Rules — Mechanical vs. Apparent
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              aria-label="Close age rules"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Explicit Count Age for AP/SP ON/OFF Switch */}
          <div className="flex items-center justify-between gap-2 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-well)]">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-[var(--ink-main)]">
                Count Age for AP/SP
              </div>
              <div className="text-[9.5px] text-[var(--ink-muted)] leading-tight">
                {config.countAgeForPoints
                  ? `ON (TimeLords pp. 39, 134): +${config.apPerYearOver} AP / +${config.spPerYearOver} SP per yr > ${config.maturityAge}${config.maxBonusAge > 0 ? ` (cap ${config.maxBonusAge} → max +${(config.maxBonusAge - config.maturityAge) * config.apPerYearOver} AP / +${(config.maxBonusAge - config.maturityAge) * config.spPerYearOver} SP)` : ''}.`
                  : 'OFF (SpaceTime p. 20): Age grants 0 AP and 0 SP.'}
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

          {/* Presets */}
          <div className="space-y-1">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              Presets
            </div>
            <div className="flex flex-wrap gap-1">
              {ST_AGING_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...p.config })}
                  title={p.desc}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mechanical vs Apparent Age Direct Inputs */}
          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                Mechanical / Chron. Age
              </span>
              <input
                type="number"
                min={0}
                value={ageText}
                onChange={(e) => onChangeAgeText(e.target.value)}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[var(--ink-main)]"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span
                className="text-[10px] font-semibold text-[var(--ink-muted)]"
                title="Direct physical/apparent age override (e.g., cryo, anti-aging, Matrix travel). Leave blank to use scaling below."
              >
                Apparent / Physical Override
              </span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  placeholder={`Auto (${apparentAge})`}
                  value={config.apparentAgeOverride ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    patchCfg({
                      apparentAgeOverride: raw === '' ? null : Math.max(0, Number(raw) || 0),
                    });
                  }}
                  className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[var(--ink-main)]"
                />
                {config.apparentAgeOverride !== null && (
                  <button
                    type="button"
                    onClick={() => patchCfg({ apparentAgeOverride: null })}
                    title="Clear manual apparent age override"
                    className="px-1 py-0.5 text-[9.5px] border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>
            </label>
          </div>

          {/* Point Rate & Cap Config */}
          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[var(--border-line)]">
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Maturity Age (+0)</span>
              <input
                type="number"
                min={0}
                value={config.maturityAge}
                onChange={(e) => patchCfg({ maturityAge: Math.max(0, Number(e.target.value) || 0) })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]" title="Max age granting bonus AP/SP (30 in TimeLords; 0 = uncapped)">
                Bonus Cap Age (0 = ∞)
              </span>
              <input
                type="number"
                min={0}
                value={config.maxBonusAge}
                onChange={(e) => patchCfg({ maxBonusAge: Math.max(0, Number(e.target.value) || 0) })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+AP / yr Over</span>
              <input
                type="number"
                min={0}
                value={config.apPerYearOver}
                onChange={(e) => patchCfg({ apPerYearOver: Math.max(0, Number(e.target.value) || 0) })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">+SP / yr Over</span>
              <input
                type="number"
                min={0}
                value={config.spPerYearOver}
                onChange={(e) => patchCfg({ spPerYearOver: Math.max(0, Number(e.target.value) || 0) })}
                className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
          </div>

          {/* Apparent Age Rate Scaling (when no manual override) */}
          <div className="space-y-1 pt-1 border-t border-[var(--border-line)]">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
              Apparent Age Scaling (Anti-Aging / Cryo / Slow Aging)
            </div>
            <div className="grid grid-cols-4 gap-1">
              <label className="flex flex-col gap-0.5">
                <span className="text-[9.5px] text-[var(--ink-muted)]">Start</span>
                <input
                  type="number"
                  min={0}
                  value={config.ageScaleStart}
                  onChange={(e) => patchCfg({ ageScaleStart: Math.max(0, Number(e.target.value) || 0) })}
                  className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[9.5px] text-[var(--ink-muted)]">Num</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={config.ageScaleNum}
                  onChange={(e) => patchCfg({ ageScaleNum: Math.max(0, Number(e.target.value) || 0) })}
                  className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[9.5px] text-[var(--ink-muted)]">Den</span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={config.ageScaleDen}
                  onChange={(e) => patchCfg({ ageScaleDen: Math.max(1, Number(e.target.value) || 1) })}
                  className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[9.5px] text-[var(--ink-muted)]">Round</span>
                <select
                  value={config.ageScaleRounding}
                  onChange={(e) =>
                    patchCfg({ ageScaleRounding: e.target.value as STAgingConfig['ageScaleRounding'] })
                  }
                  className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[10.5px]"
                >
                  <option value="round">Near</option>
                  <option value="floor">Floor</option>
                  <option value="ceil">Ceil</option>
                  <option value="exact">Exact</option>
                </select>
              </label>
            </div>
          </div>

          {/* Live Summary Banner */}
          <div className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1.5 font-mono-num text-[10.5px] flex items-center justify-between gap-2">
            <span>
              Mech <strong>{mechanicalAge}</strong> → Phys <strong>{apparentAge}</strong>
            </span>
            <span className={config.countAgeForPoints ? 'text-[var(--accent)] font-bold' : 'text-[var(--ink-muted)] font-semibold'}>
              {config.countAgeForPoints
                ? `${signed(ageBonusAp)} AP / ${signed(ageBonusSp)} SP`
                : 'Pts OFF (0/0)'}
            </span>
          </div>

          {/* TimeLords pp. 39, 107 Aging Roll Tracker (Age > 30) */}
          <div className="pt-2 border-t border-[var(--border-strong)] space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-[var(--ink-main)] text-[10.5px] uppercase tracking-wider">
                Aging Checks (TL pp. 39, 107)
              </span>
              {(agingRollApLoss > 0 || agingRollSpLoss > 0) && (
                <span className="font-mono-num text-[10px] font-bold text-red-600">
                  −{agingRollApLoss} AP / −{agingRollSpLoss} SP
                </span>
              )}
            </div>
            <div className="text-[10px] text-[var(--ink-muted)] leading-snug">
              Past age 30, roll <strong>1d%</strong> per year over 30. Rolling <strong>≤ Age</strong> fails and permanently loses <strong>10 AP &amp; 40 SP</strong>.
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <label className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)]">
                <span>Check Age</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={rollTargetAge}
                  onChange={(e) => setRollTargetAge(Math.max(1, Math.min(100, Number(e.target.value) || 31)))}
                  className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[var(--ink-main)]"
                />
              </label>
              <button
                type="button"
                onClick={() => handleRollAging(rollTargetAge)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                <Dices className="w-3 h-3" /> Roll 1d%
              </button>
              {needsAgingRoll && (
                <button
                  type="button"
                  onClick={handleRollAllPast30}
                  title={`Roll 1d% for every year from 31 through ${Math.floor(mechanicalAge)}`}
                  className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Roll 31–{Math.floor(mechanicalAge)}
                </button>
              )}
              {agingRolls.length > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateAgingRolls([])}
                  className="ml-auto text-[10px] text-red-600 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>

            {agingRolls.length > 0 && (
              <div className="max-h-32 overflow-y-auto border border-[var(--border-line)] divide-y divide-[var(--border-line)]">
                {agingRolls.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between gap-1.5 px-1.5 py-1 text-[10px] font-mono-num ${
                      r.passed ? 'bg-[var(--bg-surface)]' : 'bg-red-50/70'
                    }`}
                  >
                    <span className="truncate">
                      Age {r.ageRolled} · d%={r.roll}{' '}
                      <strong className={r.passed ? 'text-emerald-700' : 'text-red-700'}>
                        {r.passed ? 'PASS' : `FAIL (−${r.apLost} AP/−${r.spLost} SP)`}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateAgingRolls(agingRolls.filter((x) => x.id !== r.id))}
                      className="text-[var(--ink-muted)] hover:text-red-600 cursor-pointer shrink-0"
                      title="Remove roll"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
