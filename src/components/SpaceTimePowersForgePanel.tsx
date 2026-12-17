import React, { useMemo, useState } from 'react';
import {
  Brain,
  Copy,
  Dices,
  Flame,
  Plus,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  ST_ACTIVE_PSIONICS,
  ST_CLAIR_MODIFIERS,
  ST_DISTRACTION_INFO,
  ST_NUM_ABILITIES_TABLE,
  ST_PASSIVE_PSIONICS,
  STAreaScope,
  STDistractionState,
  STPsionicDef,
  TIMELORDS_POWERS,
  TLPowerDef,
  calcSTActivePower,
  calcTLPowerUse,
  rollRandomSTPsionics,
  stPowerLevelFromPow,
  stPowerLevelUpperBound,
  stPsionicDefToSheetItem,
  tlPowerDefToSheetItem,
} from '../engine/stPowersEngine';
import { STPsionicAbility } from '../engine/spacetimeMath';

interface SpaceTimePowersForgePanelProps {
  mode: 'spacetime' | 'timelords';
  characterName: string;
  characterLocked: boolean;
  defaultWil: number;
  defaultPow: number;
  defaultSta: number;
  defaultConcentration: number;
  onAddPsionic: (item: STPsionicAbility) => void;
  onNotify: (msg: string) => void;
}

export const SpaceTimePowersForgePanel: React.FC<SpaceTimePowersForgePanelProps> = ({
  mode,
  characterName,
  characterLocked,
  defaultWil,
  defaultPow,
  defaultSta,
  defaultConcentration,
  onAddPsionic,
  onNotify,
}) => {
  // ── SPACETIME PSIONICS STATE (pp. 96–98) ──────────────────────────────────
  const [stWil, setStWil] = useState<number>(defaultWil || 14);
  const [stPow, setStPow] = useState<number>(defaultPow || 24);
  const [stSta, setStSta] = useState<number>(defaultSta || 12);
  const [distraction, setDistraction] = useState<STDistractionState>('lying_sitting');
  const [simSkillLevel, setSimSkillLevel] = useState<number>(12);
  const [powerSpent, setPowerSpent] = useState<number>(2);
  const [areaScope, setAreaScope] = useState<STAreaScope>('single_target');
  const [stTargetPow, setStTargetPow] = useState<number>(1);
  const [rangeMeters, setRangeMeters] = useState<number>(20);
  const [clairSelected, setClairSelected] = useState<Record<string, boolean>>({});
  const [stWilRoll, setStWilRoll] = useState<number>(8);

  const [lastRollResult, setLastRollResult] = useState<{
    countRoll: number;
    label: string;
    rolledAbilities: { roll: number; ability: STPsionicDef }[];
  } | null>(null);

  // ── TIMELORDS PSIONICS / MAGIC STATE (pp. 99–101) ─────────────────────────
  const [tlWil, setTlWil] = useState<number>(defaultWil || 14);
  const [tlConc, setTlConc] = useState<number>(defaultConcentration || 10);
  const [tlTotalPow, setTlTotalPow] = useState<number>(defaultPow || 20);
  const [tlAvailPow, setTlAvailPow] = useState<number>(defaultPow || 20);
  const [tlPowerUsed, setTlPowerUsed] = useState<number>(5);
  const [tlTargetPow, setTlTargetPow] = useState<number>(1);
  const [tlWilRoll, setTlWilRoll] = useState<number>(10);

  const plInfo = useMemo(() => stPowerLevelFromPow(stPow), [stPow]);

  const clairModTotal = useMemo(
    () =>
      ST_CLAIR_MODIFIERS.reduce(
        (sum, m) => sum + (clairSelected[m.id] ? m.mod : 0),
        0
      ),
    [clairSelected]
  );

  const stCalc = useMemo(
    () =>
      calcSTActivePower({
        currentWil: stWil,
        currentPow: stPow,
        currentSta: stSta,
        distraction,
        simultaneousSkillLevel: simSkillLevel,
        powerSpent,
        areaScope,
        targetPow: stTargetPow,
        rangeMeters,
        clairModTotal,
        wilRoll1d20: stWilRoll,
      }),
    [
      stWil,
      stPow,
      stSta,
      distraction,
      simSkillLevel,
      powerSpent,
      areaScope,
      stTargetPow,
      rangeMeters,
      clairModTotal,
      stWilRoll,
    ]
  );

  const tlCalc = useMemo(
    () =>
      calcTLPowerUse({
        baseWil: tlWil,
        concentrationLevel: tlConc,
        totalPow: tlTotalPow,
        currentPowAvailable: tlAvailPow,
        powerUsed: tlPowerUsed,
        targetPow: tlTargetPow,
        wilRoll1d20: tlWilRoll,
      }),
    [tlWil, tlConc, tlTotalPow, tlAvailPow, tlPowerUsed, tlTargetPow, tlWilRoll]
  );

  const plProgressionRows = useMemo(() => {
    const rows: { pl: number; range: string }[] = [{ pl: 0, range: '0 – 9' }];
    for (let pl = 1; pl <= 7; pl++) {
      const min = stPowerLevelUpperBound(pl - 1) + 1;
      const max = stPowerLevelUpperBound(pl);
      rows.push({ pl, range: `${min} – ${max}` });
    }
    return rows;
  }, []);

  const handleRollRandomPsionics = () => {
    const rolled = rollRandomSTPsionics();
    setLastRollResult({
      countRoll: rolled.countRoll,
      label: rolled.countEntry.label,
      rolledAbilities: rolled.rolledAbilities,
    });
    onNotify(`Rolled ${rolled.countRoll}% → ${rolled.countEntry.label}`);
  };

  const handleAddSTAbility = (def: STPsionicDef) => {
    const item = stPsionicDefToSheetItem(
      def,
      Math.max(10, stWil),
      def.kind === 'passive' ? 0 : Math.max(1, plInfo.powerLevel)
    );
    onAddPsionic(item);
  };

  const handleAddTLPower = (def: TLPowerDef) => {
    const item = tlPowerDefToSheetItem(
      def,
      tlCalc.effectiveWil,
      Math.max(1, tlCalc.powerApt || 1)
    );
    onAddPsionic(item);
  };

  if (mode === 'timelords') {
    return (
      <div className="space-y-4">
        {/* TimeLords Psionics & Magic Header + Live Calculator */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-3">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-main)] flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-[var(--accent)]" />
                TimeLords 2nd Ed. Psionics &amp; Magic Engine (pp. 99–101)
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Concentration (INT)(+0) adds to Willpower · Power Aptitude grants free turn usage · Burned Power recovers 1 pt per half(Total POW) hours · Base Effect = WIL_margin × Power_used · Modified Effect = Base Effect / max(1, Target POW).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTlWil(defaultWil || 14);
                setTlConc(defaultConcentration || 0);
                setTlTotalPow(defaultPow || 20);
                setTlAvailPow(defaultPow || 20);
                onNotify(`Synced stats from "${characterName || 'SpaceTime Sheet'}".`);
              }}
              className="px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              Sync from {characterName || 'Sheet'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Inputs */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Base Willpower (WIL)</label>
                <input
                  type="number"
                  min={1}
                  value={tlWil}
                  onChange={(e) => setTlWil(Number(e.target.value) || 1)}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Concentration (INT)(+0)</label>
                <input
                  type="number"
                  min={0}
                  value={tlConc}
                  onChange={(e) => setTlConc(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Total Power (POW)</label>
                <input
                  type="number"
                  min={0}
                  value={tlTotalPow}
                  onChange={(e) => setTlTotalPow(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Available Power Pool</label>
                <input
                  type="number"
                  min={0}
                  value={tlAvailPow}
                  onChange={(e) => setTlAvailPow(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Power Used</label>
                <input
                  type="number"
                  min={1}
                  value={tlPowerUsed}
                  onChange={(e) => setTlPowerUsed(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Target Power (POW)</label>
                <input
                  type="number"
                  min={0}
                  value={tlTargetPow}
                  onChange={(e) => setTlTargetPow(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">1d20 Willpower Roll</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tlWilRoll}
                    onChange={(e) => setTlWilRoll(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTlWilRoll(Math.floor(Math.random() * 20) + 1)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] flex items-center gap-1 cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  Roll 1d20
                </button>
              </div>
            </div>

            {/* Live Result Grid */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Effective WIL (WIL + Conc)</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  {tlCalc.effectiveWil} <span className="text-xs font-normal text-[var(--ink-muted)]">({tlWil}+{tlConc})</span>
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">WIL Check &amp; Margin</div>
                <div className={`text-base font-bold font-mono-num ${tlCalc.wilSuccess ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
                  {tlCalc.wilSuccess ? `Success (+${tlCalc.wilMargin})` : `Failed (${tlWilRoll} > ${tlCalc.effectiveWil})`}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Power Aptitude (Free/Turn)</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  {tlCalc.powerApt} {tlCalc.freeUsageCovered ? '(Free!)' : `(Burn ${tlCalc.powerBurned})`}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Base Effect (Margin × Pwr)</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  {tlCalc.baseEffect}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--accent)] bg-[var(--accent-soft)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Modified Effect (/ Target POW)</div>
                <div className="text-lg font-bold font-mono-num text-[var(--accent)]">
                  {tlCalc.modifiedEffect}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Burn Recovery Rate</div>
                <div className="text-sm font-bold font-mono-num text-[var(--ink-main)]">
                  1 pt / {tlCalc.recoveryHoursPerPoint} hr
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* All 15 TimeLords Powers */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink-main)]">
            Complete TimeLords 2nd Ed. Powers Catalog (15 Powers · pp. 100–101)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {TIMELORDS_POWERS.map((p) => (
              <div
                key={p.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink-main)]">
                      #{p.num} {p.name}
                    </span>
                    <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                      {p.pageRef}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-main)] mt-1 leading-snug">
                    {p.effectRule}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
                    {p.notes}
                  </p>
                </div>
                <div className="pt-2 border-t border-[var(--border-line)] flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddTLPower(p)}
                    className={`px-2.5 py-1 text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                      characterLocked
                        ? 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)]'
                        : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    Add to {characterName || 'Sheet'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(`**${p.name}** (TimeLords ${p.pageRef}) · ${p.effectRule} · ${p.notes}`)
                        .catch(() => {});
                      onNotify(`Copied "${p.name}" to clipboard.`);
                    }}
                    className="p-1 border border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    title="Copy power text"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── SPACETIME PSIONICS VIEW (pp. 96–98) ───────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Power Level Progression + Random 1d% Ability Roller */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Power Level Table & Sync */}
        <div className="lg:col-span-5 border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
              <Brain className="w-4 h-4 text-[var(--accent)]" />
              SpaceTime Power Level (p. 96)
            </h2>
            <button
              type="button"
              onClick={() => {
                setStWil(defaultWil || 14);
                setStPow(defaultPow || 24);
                setStSta(defaultSta || 12);
                onNotify(`Synced WIL/POW/STA from "${characterName || 'SpaceTime Sheet'}".`);
              }}
              className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              Sync Sheet
            </button>
          </div>

          <div className="p-3 border border-[var(--accent)] bg-[var(--accent-soft)] flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[var(--ink-muted)]">Current POW {stPow}</div>
              <div className="text-xl font-bold font-mono-num text-[var(--accent)]">
                Power Level {plInfo.powerLevel}
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                Range {plInfo.rangeMin}–{plInfo.rangeMax} · Next PL at {plInfo.nextPlAt}
              </div>
            </div>
            <div className="text-right text-xs font-mono-num">
              <div className="text-[var(--ink-muted)]">Max Spend/Phase</div>
              <div className="text-lg font-bold text-[var(--ink-main)]">{plInfo.maxSpendPerPhase}</div>
            </div>
          </div>

          <p className="text-[11px] text-[var(--ink-muted)]">{plInfo.recoveryNote}</p>

          <div className="grid grid-cols-4 gap-1 text-[11px] font-mono-num">
            {plProgressionRows.map((r) => (
              <div
                key={r.pl}
                className={`p-1.5 border text-center ${
                  r.pl === plInfo.powerLevel
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                <div>PL {r.pl}</div>
                <div className="text-[10px]">{r.range}</div>
              </div>
            ))}
          </div>
        </div>

        {/* 1d% Number of Abilities & Random Roller */}
        <div className="lg:col-span-7 border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                Random Psionic Awakening Roller (1d% · p. 96)
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Rolls 1d% on the Number of Abilities table, then draws distinct Active (12) and Passive (5) psionics.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRollRandomPsionics}
              className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
            >
              <Dices className="w-3.5 h-3.5" />
              Roll 1d% Psionics
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
            {ST_NUM_ABILITIES_TABLE.map((row) => (
              <div
                key={row.min}
                className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num"
              >
                <div className="font-bold text-[var(--ink-main)]">
                  {row.min === row.max ? `${row.min}%` : `${row.min}–${row.max}%`}
                </div>
                <div className="text-[10px] text-[var(--ink-muted)]">{row.label}</div>
              </div>
            ))}
          </div>

          {lastRollResult && (
            <div className="border border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[var(--ink-main)]">
                  Roll {lastRollResult.countRoll}% → <span className="text-[var(--accent)]">{lastRollResult.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    for (const entry of lastRollResult.rolledAbilities) {
                      handleAddSTAbility(entry.ability);
                    }
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add All to {characterName || 'Sheet'}
                </button>
              </div>
              <div className="space-y-1.5">
                {lastRollResult.rolledAbilities.map(({ roll, ability }) => (
                  <div
                    key={ability.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 border border-[var(--border-line)] bg-[var(--bg-card)]"
                  >
                    <div>
                      <span className="font-mono-num text-[10px] px-1 py-0.5 mr-1.5 border border-[var(--border-line)] text-[var(--accent)]">
                        {ability.kind.toUpperCase()} {roll}%
                      </span>
                      <span className="font-bold text-[var(--ink-main)]">{ability.name}</span>
                      <span className="text-[11px] text-[var(--ink-muted)] ml-2">{ability.effectRule}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddSTAbility(ability)}
                      className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ACTIVE POWER USE CALCULATOR */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[var(--accent)]" />
            SpaceTime Active Power Use Calculator (pp. 96–98)
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            Spare WIL = WIL − Distraction · Roll 1d20 ≤ Spare WIL · Base Effect = WIL_used × Power_spent (÷2 for 1-hex, ÷4 for 4-hexes) · Modified Effect = Base Effect / max(1, Target POW) · RC4 Skill 10 targeting · Stamina check at −Power_spent.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Current WIL</label>
                <input
                  type="number"
                  min={1}
                  value={stWil}
                  onChange={(e) => setStWil(Number(e.target.value) || 1)}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Current POW</label>
                <input
                  type="number"
                  min={0}
                  value={stPow}
                  onChange={(e) => setStPow(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Current STA</label>
                <input
                  type="number"
                  min={1}
                  value={stSta}
                  onChange={(e) => setStSta(Number(e.target.value) || 1)}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className={distraction === 'using_skill' ? 'col-span-1' : 'col-span-2'}>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Distraction State</label>
                <select
                  value={distraction}
                  onChange={(e) => setDistraction(e.target.value as STDistractionState)}
                  className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {(Object.keys(ST_DISTRACTION_INFO) as STDistractionState[]).map((k) => (
                    <option key={k} value={k}>
                      {ST_DISTRACTION_INFO[k].label}
                    </option>
                  ))}
                </select>
              </div>
              {distraction === 'using_skill' && (
                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Simultaneous Skill Lv</label>
                  <input
                    type="number"
                    min={1}
                    value={simSkillLevel}
                    onChange={(e) => setSimSkillLevel(Number(e.target.value) || 1)}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Power Spent</label>
                <input
                  type="number"
                  min={1}
                  value={powerSpent}
                  onChange={(e) => setPowerSpent(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Target POW</label>
                <input
                  type="number"
                  min={0}
                  value={stTargetPow}
                  onChange={(e) => setStTargetPow(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Range (m · RC4)</label>
                <input
                  type="number"
                  min={0}
                  value={rangeMeters}
                  onChange={(e) => setRangeMeters(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">Area Scope</label>
                <select
                  value={areaScope}
                  onChange={(e) => setAreaScope(e.target.value as STAreaScope)}
                  className="w-full px-2 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  <option value="single_target">Single Target (×1)</option>
                  <option value="one_hex">1 Hex Area (÷2)</option>
                  <option value="four_hexes">4 Touching Hexes (÷4)</option>
                </select>
              </div>
              <div className="flex items-end gap-1.5">
                <div className="flex-1">
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-0.5">1d20 WIL Roll</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={stWilRoll}
                    onChange={(e) => setStWilRoll(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                    className="w-full px-2 py-1.5 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setStWilRoll(Math.floor(Math.random() * 20) + 1)}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] flex items-center gap-1 cursor-pointer"
                >
                  <Dices className="w-3.5 h-3.5" />
                  1d20
                </button>
              </div>
            </div>

            {/* Clairaudience / Clairvoyance modifiers */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Clairaudience / Clairvoyance Modifiers (Net: {clairModTotal >= 0 ? `+${clairModTotal}` : clairModTotal} WIL)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {ST_CLAIR_MODIFIERS.map((m) => (
                  <label key={m.id} className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(clairSelected[m.id])}
                      onChange={(e) =>
                        setClairSelected((prev) => ({ ...prev, [m.id]: e.target.checked }))
                      }
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Live Calculation Readout */}
          <div className="lg:col-span-6 space-y-3">
            {stCalc.exceedsPlCap && (
              <div className="p-2.5 border border-[var(--warn)] bg-[var(--bg-surface)] text-xs text-[var(--warn)] font-medium">
                Warning: Power spent ({powerSpent}) exceeds your Power Level cap (PL {stCalc.powerLevel}).
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Spare WIL (Distr. −{stCalc.distractionCost})</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  {stCalc.effectiveSpareWil}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">1d20 ≤ Spare WIL</div>
                <div className={`text-base font-bold font-mono-num ${stCalc.wilSuccess ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
                  {stCalc.wilSuccess ? `Success (${stWilRoll} ≤ ${stCalc.effectiveSpareWil})` : `Failed (${stWilRoll} > ${stCalc.effectiveSpareWil})`}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Base Effect (Raw → Area)</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  {stCalc.baseEffectRaw} → {stCalc.baseEffectAfterArea}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--accent)] bg-[var(--accent-soft)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Modified Effect (/ Target POW)</div>
                <div className="text-xl font-bold font-mono-num text-[var(--accent)]">
                  {stCalc.modifiedEffect}
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">RC4 Target Roll (Skill 10)</div>
                <div className="text-base font-bold font-mono-num text-[var(--ink-main)]">
                  ≤ {stCalc.rc4TargetNumber} <span className="text-xs text-[var(--ink-muted)]">({stCalc.rc4RangeMod})</span>
                </div>
              </div>
              <div className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                <div className="text-[10px] text-[var(--ink-muted)]">Stamina Roll (−{powerSpent})</div>
                <div className={`text-base font-bold font-mono-num ${stCalc.staminaCheckTarget <= 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}>
                  ≤ {stCalc.staminaCheckTarget}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ALL 12 ACTIVE & 5 PASSIVE SPACETIME PSIONICS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink-main)]">
            Active Psionic Abilities (12 · SpaceTime pp. 97–98)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {ST_ACTIVE_PSIONICS.map((a) => (
              <div
                key={a.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[var(--ink-main)]">{a.name}</span>
                    <span className="text-[10px] font-mono-num text-[var(--accent)]">
                      {a.rollMin}–{a.rollMax}% · {a.pageRef}
                    </span>
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">Range: {a.rangeNote}</div>
                  <p className="text-[11px] text-[var(--ink-main)] mt-1 leading-snug">{a.effectRule}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">{a.notes}</p>
                </div>
                <div className="pt-2 border-t border-[var(--border-line)] flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddSTAbility(a)}
                    className={`px-2.5 py-1 text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                      characterLocked
                        ? 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)]'
                        : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    Add to {characterName || 'Sheet'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-4 border border-[var(--border-line)] bg-[var(--bg-card)] p-4 space-y-3">
          <h3 className="text-sm font-bold text-[var(--ink-main)]">
            Passive Psionic Abilities (5 · SpaceTime p. 98)
          </h3>
          <div className="space-y-2.5">
            {ST_PASSIVE_PSIONICS.map((p) => (
              <div
                key={p.id}
                className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-[var(--ink-main)]">{p.name}</span>
                  <span className="text-[10px] font-mono-num text-[var(--accent)]">
                    {p.rollMin}–{p.rollMax}% · {p.pageRef}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--ink-main)] leading-snug">{p.effectRule}</p>
                <p className="text-[11px] text-[var(--ink-muted)] leading-snug">{p.notes}</p>
                <div className="pt-1.5 border-t border-[var(--border-line)]">
                  <button
                    type="button"
                    onClick={() => handleAddSTAbility(p)}
                    className={`px-2.5 py-1 text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                      characterLocked
                        ? 'border-[var(--border-line)] bg-[var(--bg-card)] text-[var(--ink-muted)]'
                        : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    Add to {characterName || 'Sheet'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
