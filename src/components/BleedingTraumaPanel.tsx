import React, { useMemo, useState } from 'react';
import {
  BleedingWound,
  CHAR_ATTR_KEYS,
  CharAttrKey,
  CharDerived,
  CorpsCharacter,
  HIT_LOCATION_META,
  HitLocKey,
  PermanentInjuryEntry,
  calcIncomingHit,
  parseToughnessAndPainTraits,
  resolveArmorSoak,
} from '../engine/characterMath';
import { makeSafeId } from '../lib/storage';
import { CompactNumInput } from './FormFields';

interface BleedingTraumaPanelProps {
  character: CorpsCharacter;
  derived: CharDerived;
  onUpdateBleeders: (next: BleedingWound[]) => void;
  onUpdatePermanentInjuries?: (next: PermanentInjuryEntry[]) => void;
  onUpdateCumulativeLethal?: (next: number) => void;
  onApplyHitLocDamage: (
    loc: HitLocKey,
    addNl: number,
    addLt: number,
    addImp: number,
    newBleeder?: BleedingWound,
    brokenNote?: string,
    turnImp?: number,
    addLethalImp?: number
  ) => void;
}

// CORPS Basic p. 47 exact 1d10 Hit Location Table
const LOC_ROLL_MAP: Record<number, HitLocKey> = {
  1: 'head',
  2: 'rArm',
  3: 'torso',
  4: 'torso',
  5: 'lArm',
  6: 'abdomen',
  7: 'rLeg',
  8: 'lLeg',
  9: 'rLeg',
  10: 'lLeg',
};

const BLEEDER_LOCATION_PRESETS: {
  key: HitLocKey | 'custom';
  label: string;
  defaultDmg: number;
  efOffset: number; // CORPS Basic pp. 47 & 49: Head +1, Torso/Abdomen/Whole Body 0, Arms/Legs -1
  defaultInterval: number;
}[] = [
  { key: 'head', label: 'Head (1)', defaultDmg: 4, efOffset: 1, defaultInterval: 2 },
  { key: 'torso', label: 'Torso (3-4)', defaultDmg: 4, efOffset: 0, defaultInterval: 3 },
  { key: 'abdomen', label: 'Abdomen (6)', defaultDmg: 4, efOffset: 0, defaultInterval: 3 },
  { key: 'rArm', label: 'Right Arm (2)', defaultDmg: 3, efOffset: -1, defaultInterval: 5 },
  { key: 'lArm', label: 'Left Arm (5)', defaultDmg: 3, efOffset: -1, defaultInterval: 5 },
  { key: 'rLeg', label: 'Right Leg (7, 9)', defaultDmg: 3, efOffset: -1, defaultInterval: 4 },
  { key: 'lLeg', label: 'Left Leg (8, 10)', defaultDmg: 3, efOffset: -1, defaultInterval: 4 },
  { key: 'wholeBody', label: 'Whole Body / Systemic', defaultDmg: 4, efOffset: 0, defaultInterval: 3 },
  { key: 'custom', label: 'Custom Location...', defaultDmg: 4, efOffset: 0, defaultInterval: 3 },
];

export const BleedingTraumaPanel: React.FC<BleedingTraumaPanelProps> = ({
  character,
  derived,
  onUpdateBleeders,
  onUpdatePermanentInjuries,
  onUpdateCumulativeLethal,
  onApplyHitLocDamage,
}) => {
  const bleeders = Array.isArray(character.bleedingWounds) ? character.bleedingWounds : [];
  const permanentInjuries = Array.isArray(character.permanentInjuries) ? character.permanentInjuries : [];
  const cumulativeLt = Math.max(0, Math.round(Number(character.cumulativeLethalTaken) || 0));
  const [hitCalcOpen, setHitCalcOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [permOpen, setPermOpen] = useState(false);
  const [newPermDesc, setNewPermDesc] = useState('');
  const [newPermAttr, setNewPermAttr] = useState<CharAttrKey | ''>('AGL');
  const [newPermApLost, setNewPermApLost] = useState(1);
  const [liveStatus, setLiveStatus] = useState('');

  // Incoming Hit Calculator state
  const [incomingDv, setIncomingDv] = useState(6);
  const [attackType, setAttackType] = useState<'normal' | 'melee_thrust' | 'hollow_point' | 'ap' | 'non_lethal' | 'combination'>('normal');
  const [fabricArmor, setFabricArmor] = useState(false);
  const [locKey, setLocKey] = useState<HitLocKey>('torso');
  const [calledShot, setCalledShot] = useState<'none' | 'face' | 'eye' | 'throat' | 'groin' | 'spine'>('none');
  const [koRollResult, setKoRollResult] = useState<string>('');
  const [hitManualEfRoll, setHitManualEfRoll] = useState<number>(0); // 0 = auto random 1d10, 1..10 = player-entered roll

  // Manual Bleeder form (Location Preset + Manual overrides + Eventually Fatal Roll)
  const [manLocPreset, setManLocPreset] = useState<HitLocKey | 'custom'>('torso');
  const [manLoc, setManLoc] = useState('Torso (3-4)');
  const [manDmg, setManDmg] = useState(4);
  const [manDiff, setManDiff] = useState(5);
  const [manInterval, setManInterval] = useState(3);
  const [manBroken, setManBroken] = useState(false);

  const applyBleederPreset = (presetKey: HitLocKey | 'custom') => {
    setManLocPreset(presetKey);
    const p = BLEEDER_LOCATION_PRESETS.find((x) => x.key === presetKey);
    if (!p) return;
    if (presetKey !== 'custom') {
      setManLoc(p.label);
      setManDmg(p.defaultDmg);
      setManDiff(Math.max(1, p.defaultDmg + p.efOffset));
      setManInterval(p.defaultInterval);
    }
  };

  // Detect Toughness / Frailness & Pain Tolerance from character traits
  const traitCombatMods = useMemo(() => {
    const parsed = parseToughnessAndPainTraits(character.advDisads, derived.attrApt.WIL);
    return { toughnessMult: parsed.toughnessMult, hasPainTol: parsed.hasPainTolerance };
  }, [character.advDisads, derived.attrApt.WIL]);

  const locRow = derived.hitLocRows.find((r) => r.key === locKey) || derived.hitLocRows[1];
  const { effHeadLocSoak, effHeadLocBt } = useMemo(() => {
    let soak = locRow?.soak ?? 0;
    let bt = locRow?.bt ?? 0;
    if (locKey === 'head' && calledShot === 'face') {
      for (const eq of character.equipment || []) {
        const isActive =
          eq.equipped &&
          eq.readiness !== 'stowed' &&
          eq.readiness !== 'carried' &&
          eq.slot !== 'stowed' &&
          eq.slot !== 'carried';
        if (!isActive) continue;
        const text = `${eq.name || ''} ${eq.summaryText || ''} ${eq.notes || ''}`.toLowerCase();
        if (!/all\s*but\s*face|open\s*face|no\s*face|half\s*helm/.test(text)) continue;
        if (eq.locArmor?.head) {
          soak = Math.max(0, soak - (eq.locArmor.head.soak || 0));
          bt = Math.max(0, bt - (eq.locArmor.head.bt || 0));
        } else if (eq.slot === 'head' || eq.slot === 'full_suit') {
          const sVal = resolveArmorSoak(eq);
          const bVal = eq.bt ?? 0;
          soak = Math.max(0, soak - sVal);
          bt = Math.max(0, bt - bVal);
        }
      }
    }
    return { effHeadLocSoak: soak, effHeadLocBt: bt };
  }, [locRow, locKey, calledShot, character.equipment]);
  const hitRes = useMemo(
    () =>
      calcIncomingHit({
        incomingDv,
        attackType,
        locationKey: locKey,
        calledShot,
        soak: effHeadLocSoak,
        bt: effHeadLocBt,
        hlt: derived.effectiveAttrs.HLT,
        wil: derived.effectiveAttrs.WIL,
        wilApt: derived.attrApt.WIL,
        str: derived.effectiveAttrs.STR,
        fabricArmor,
        toughnessMult: traitCombatMods.toughnessMult,
        hasPainTolerance: traitCombatMods.hasPainTol,
      }),
    [
      incomingDv,
      attackType,
      locKey,
      calledShot,
      effHeadLocSoak,
      effHeadLocBt,
      derived.attrApt.WIL,
      derived.effectiveAttrs.HLT,
      derived.effectiveAttrs.WIL,
      derived.effectiveAttrs.STR,
      fabricArmor,
      traitCombatMods,
    ]
  );

  const baseHltCap = Math.max(1, derived.effectiveAttrs.HLT);
  const rawTotalBleedLost = bleeders.reduce((s, w) => s + Math.max(0, Number(w.hltLost) || 0), 0);
  const isBleedAtCap = rawTotalBleedLost >= baseHltCap;
  const canRewindBleed = bleeders.some(
    (w) => w.status === 'bleeding' && (Number(w.elapsedMin) || 0) > 0
  );

  // Deterministic CORPS p. 49 doubling tick calculation: ticks at R, 2R, 4R, 8R...
  const recomputeBleederAtElapsed = (w: BleedingWound, nextElapsedMin: number): BleedingWound => {
    const R = Math.max(1, Number(w.rollIntervalMin) || 1);
    const elapsed = Math.max(0, Math.round(nextElapsedMin));
    let ticks = 0;
    let nextTick = R;
    if (elapsed >= R) {
      ticks = Math.min(30, Math.floor(Math.log2((elapsed + 1e-9) / R)) + 1);
      nextTick = R * Math.pow(2, ticks);
    }
    return { ...w, elapsedMin: elapsed, nextTickMin: nextTick, hltLost: ticks };
  };

  // Advance or rewind bleeding timers by dt minutes (supports negative dt)
  const adjustMinutes = (dt: number, customMsg?: string) => {
    if (dt === 0) return;
    const prevRaw = bleeders.reduce((s, w) => s + Math.max(0, Number(w.hltLost) || 0), 0);
    const next = bleeders.map((w) => {
      if (w.status !== 'bleeding') return w;
      const curElapsed = Math.max(0, Number(w.elapsedMin) || 0);
      return recomputeBleederAtElapsed(w, Math.max(0, curElapsed + dt));
    });
    const nextRaw = next.reduce((s, w) => s + Math.max(0, Number(w.hltLost) || 0), 0);
    const prevEff = Math.min(baseHltCap, prevRaw);
    const nextEff = Math.min(baseHltCap, nextRaw);
    const deltaTicks = nextRaw - prevRaw;
    const deltaEff = nextEff - prevEff;
    onUpdateBleeders(next);
    if (customMsg) {
      setLiveStatus(customMsg);
      return;
    }
    if (dt > 0) {
      setLiveStatus(
        deltaTicks > 0
          ? `Advanced +${dt} min: ${deltaTicks} bleed tick${deltaTicks > 1 ? 's' : ''} (${
              deltaEff > 0 ? `−${deltaEff} HLT` : `HLT penalty capped at −${baseHltCap}`
            }).`
          : `Advanced +${dt} min: no bleed ticks triggered yet.`
      );
    } else {
      const absDt = Math.abs(dt);
      setLiveStatus(
        deltaTicks < 0
          ? `Rewound −${absDt} min: undone ${Math.abs(deltaTicks)} bleed tick${Math.abs(deltaTicks) > 1 ? 's' : ''} (${
              deltaEff < 0 ? `+${Math.abs(deltaEff)} HLT restored` : `still capped at −${baseHltCap} HLT`
            }).`
          : `Rewound −${absDt} min.`
      );
    }
  };

  const advanceToNextTick = () => {
    const active = bleeders.filter((w) => w.status === 'bleeding');
    if (active.length === 0) return;
    let minWait = Infinity;
    for (const w of active) {
      const wait = Math.max(1, (Number(w.nextTickMin) || 1) - (Number(w.elapsedMin) || 0));
      if (wait < minWait) minWait = wait;
    }
    if (Number.isFinite(minWait)) {
      adjustMinutes(minWait);
    }
  };

  const rewindToPrevTick = () => {
    const active = bleeders.filter(
      (w) => w.status === 'bleeding' && (Number(w.elapsedMin) || 0) > 0
    );
    if (active.length === 0) return;
    let minBack = Infinity;
    for (const w of active) {
      const norm = recomputeBleederAtElapsed(w, Number(w.elapsedMin) || 0);
      const R = Math.max(1, Number(w.rollIntervalMin) || 1);
      const prevBoundary = norm.hltLost >= 2 ? R * Math.pow(2, norm.hltLost - 2) : 0;
      const back = norm.elapsedMin - prevBoundary;
      if (back > 0 && back < minBack) minBack = back;
    }
    if (Number.isFinite(minBack) && minBack > 0) {
      adjustMinutes(-minBack);
    }
  };

  const jumpToLastTick = () => {
    const active = bleeders.filter((w) => w.status === 'bleeding');
    if (active.length === 0) return;
    const deathBudget = Math.max(
      1,
      Math.min(
        baseHltCap,
        derived.bleedDeathHltBudget > 0 ? derived.bleedDeathHltBudget : baseHltCap
      )
    );
    const treatedLost = bleeders
      .filter((w) => w.status !== 'bleeding')
      .reduce((s, w) => s + Math.max(0, Number(w.hltLost) || 0), 0);
    const targetLoss = rawTotalBleedLost < deathBudget ? deathBudget : baseHltCap;
    if (rawTotalBleedLost >= targetLoss) {
      setLiveStatus(
        `Already at final bleed tick (−${Math.min(baseHltCap, rawTotalBleedLost)}/${baseHltCap} HLT cap).`
      );
      return;
    }
    const sim = active.map((w) => recomputeBleederAtElapsed(w, Number(w.elapsedMin) || 0));
    let totalDt = 0;
    let guard = 0;
    while (guard < 60) {
      const curLost = treatedLost + sim.reduce((s, w) => s + w.hltLost, 0);
      if (curLost >= targetLoss) break;
      let minWait = Infinity;
      for (const w of sim) {
        const wait = Math.max(1, w.nextTickMin - w.elapsedMin);
        if (wait < minWait) minWait = wait;
      }
      if (!Number.isFinite(minWait)) break;
      totalDt += minWait;
      for (let i = 0; i < sim.length; i++) {
        sim[i] = recomputeBleederAtElapsed(sim[i], sim[i].elapsedMin + minWait);
      }
      guard++;
    }
    if (totalDt > 0) {
      const finalEff = Math.min(baseHltCap, treatedLost + sim.reduce((s, w) => s + w.hltLost, 0));
      adjustMinutes(
        totalDt,
        `Jumped to last bleed tick (+${totalDt} min): −${finalEff}/${baseHltCap} HLT (0 HLT / Fatal).`
      );
    }
  };

  const setBleederStatus = (id: string, status: BleedingWound['status']) => {
    onUpdateBleeders(bleeders.map((w) => (w.id === id ? { ...w, status } : w)));
    setLiveStatus(
      status === 'bandaged'
        ? 'Wound bandaged (paused — reopens if hit again).'
        : status === 'stitched'
          ? 'Wound stitched and stabilized.'
          : 'Wound reopened — active bleeding resumed!'
    );
  };

  const removeBleeder = (id: string) => {
    onUpdateBleeders(bleeders.filter((w) => w.id !== id));
    setLiveStatus('Bleeding wound entry removed.');
  };

  const addManualBleeder = () => {
    const iv = Math.max(1, Math.min(10, Math.round(manInterval) || 1));
    const b: BleedingWound = {
      id: makeSafeId('bld'),
      location: manLoc,
      damage: Math.max(1, Math.round(manDmg) || 1),
      evFatalTarget: Math.max(1, Math.round(manDiff) || 1),
      rollIntervalMin: iv,
      nextTickMin: iv,
      elapsedMin: 0,
      hltLost: 0,
      status: 'bleeding',
      brokenBone: manBroken,
    };
    onUpdateBleeders([...bleeders, b]);
    setManualOpen(false);
    setLiveStatus(`Added active bleeder on ${manLoc} (tick @ ${iv}m, 1st Aid Diff ${b.evFatalTarget}).`);
  };

  const handleApplyHit = (startBleeder: boolean) => {
    const locMeta = HIT_LOCATION_META.find((m) => m.key === locKey);
    const locLabel = calledShot !== 'none' ? `${locMeta?.label || locKey} (${calledShot})` : locMeta?.label || locKey;
    let bleeder: BleedingWound | undefined;
    let rollMsg = '';
    if (startBleeder && hitRes.lethal > 0 && hitRes.evFatalTarget > 0) {
      const roll =
        hitManualEfRoll >= 1 && hitManualEfRoll <= 10
          ? Math.round(hitManualEfRoll)
          : Math.floor(Math.random() * 10) + 1;
      const target = hitRes.evFatalTarget;
      const isAutokill = hitRes.autokillTarget > 0 && roll <= hitRes.autokillTarget;
      if (roll <= target) {
        bleeder = {
          id: makeSafeId('bld'),
          location: locLabel,
          damage: hitRes.lethal,
          evFatalTarget: target,
          rollIntervalMin: roll,
          nextTickMin: roll,
          elapsedMin: 0,
          hltLost: 0,
          status: 'bleeding',
          brokenBone: hitRes.brokenBone,
        };
        if (isAutokill) {
          rollMsg = ` Ev. Fatal Roll ${roll} ≤ ${Math.min(10, hitRes.autokillTarget)}${hitRes.autokillTarget >= 10 ? ' (100%)' : ''}: INSTANT AUTOKILL! (Ev. Fatal Diff ${target}, 1st HLT loss @ ${roll}m)`;
        } else {
          rollMsg = ` Ev. Fatal Roll ${roll} ≤ ${Math.min(10, target)}${target >= 10 ? ' (100%)' : ''}: Eventually Fatal bleeder started (1st HLT loss @ ${roll}m, 1st Aid Diff ${target})!`;
        }
      } else {
        rollMsg = ` Ev. Fatal Roll ${roll} > ${target}: No arterial bleed triggered.`;
      }
    }
    const brokenNote = hitRes.brokenBone ? `Broken bone — ${locLabel} (DV ${incomingDv})` : undefined;
    // Pass actual lethal damage (`hitRes.lethal`) for LT and modified lethal impairment (`hitRes.lethalImp`) for Imp
    onApplyHitLocDamage(
      locKey,
      hitRes.nonLethal,
      hitRes.lethal,
      hitRes.impairment,
      bleeder,
      brokenNote,
      hitRes.turnImpairment,
      hitRes.lethalImp
    );
    setLiveStatus(
      `Applied ${hitRes.nonLethal} NL / ${hitRes.lethal} LT (${hitRes.lethalImp} LT Imp) / ${hitRes.impairment} Imp${hitRes.turnImpairment > hitRes.impairment ? ` (${hitRes.turnImpairment} turn)` : ''}${hitRes.painIgnored > 0 ? ` [PT −${hitRes.painIgnored} of ${hitRes.rawNonLethal} NL]` : ''} to ${locLabel}.${rollMsg}`
    );
  };

  return (
    <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs">
      {/* Header Bar */}
      <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold italic text-[var(--ink-main)]">Trauma &amp; Bleeding (p. 49)</span>
          {derived.activeBleedersCount > 0 && (
            <span
              className="px-1.5 py-0.5 text-[11px] font-mono-num font-bold bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--danger)]"
              title={`Bleeding HLT loss is capped at Base HLT (${baseHltCap}).`}
            >
              {derived.activeBleedersCount} Active · −{derived.bleedHltLost}/{baseHltCap} HLT
              {isBleedAtCap ? ' (MAX)' : ''}
            </span>
          )}
          {derived.bleedUnconsciousMin !== null && (
            <span
              className="text-[11px] font-mono-num text-[var(--warn)] font-semibold"
              title={`Time remaining until Unconscious based on pre-bleed HLT (${derived.bleedKoHltBudget} HLT, reduced only by NL/Exertion)`}
            >
              KO: {derived.bleedUnconsciousMin}m ({derived.bleedKoHltBudget} HLT)
            </span>
          )}
          {derived.bleedDeathMin !== null && (
            <span
              className="text-[11px] font-mono-num text-[var(--danger)] font-bold"
              title={`Time remaining until Death based on pre-bleed HLT minus Whole Body LT damage (${derived.bleedDeathHltBudget} HLT)`}
            >
              Death: {derived.bleedDeathMin}m ({derived.bleedDeathHltBudget} HLT)
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setHitCalcOpen((o) => !o)}
            className={`px-2 py-0.5 min-h-[28px] text-[11px] font-semibold border cursor-pointer ${
              hitCalcOpen
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                : 'bg-[var(--bg-surface)] text-[var(--accent)] border-[var(--border-line)] hover:border-[var(--accent)]'
            }`}
          >
            {hitCalcOpen ? 'Hide Hit Calc' : 'Incoming Hit Calc'}
          </button>
          <button
            type="button"
            onClick={() => setManualOpen((o) => !o)}
            className="px-2 py-0.5 min-h-[28px] text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
          >
            + Bleeder
          </button>
          <button
            type="button"
            onClick={() => setPermOpen((o) => !o)}
            title="Track cumulative lethal damage & permanent injuries (CORPS Basic p. 52)"
            className={`px-2 py-0.5 min-h-[28px] text-[11px] font-semibold border cursor-pointer ${
              permOpen || permanentInjuries.length > 0 || cumulativeLt >= 10
                ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
            }`}
          >
            Perm. Injuries ({permanentInjuries.length}{cumulativeLt >= 10 ? ` · ${cumulativeLt} LT` : ''})
          </button>
        </div>
      </div>

      {liveStatus && (
        <div
          aria-live="polite"
          className="px-2 py-1 text-[11px] font-mono-num bg-[var(--accent-soft)] border-b border-[var(--border-line)] text-[var(--ink-main)]"
        >
          {liveStatus}
        </div>
      )}

      {/* Incoming Hit / Wound Calculator Popover */}
      {hitCalcOpen && (
        <div className="p-2.5 bg-[var(--bg-canvas)] border-b border-[var(--border-strong)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
            <span className="font-bold text-[var(--ink-main)]">Incoming Hit / Wound Calculator (pp. 46–50)</span>
            <span className="font-mono-num text-[var(--ink-muted)]">
              Dmg Mult ×{traitCombatMods.toughnessMult}
              {traitCombatMods.hasPainTol ? ` · Pain Tol (${derived.attrApt.WIL})` : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
            <label>
              <span className="text-[var(--ink-muted)] block">Incoming DV</span>
              <CompactNumInput
                value={incomingDv}
                min={0}
                fallback={0}
                onChange={setIncomingDv}
                className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
              />
            </label>
            <label>
              <span className="text-[var(--ink-muted)] block">Attack Type</span>
              <select
                value={attackType}
                onChange={(e) => setAttackType(e.target.value as typeof attackType)}
                className="w-full px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
              >
                <option value="normal">Normal Lethal</option>
                <option value="melee_thrust">Melee Thrust (−1 Imp, AP vs fabric)</option>
                <option value="hollow_point">Hollow-Point (×1.5 AV, +1 Imp/+1 EF)</option>
                <option value="ap">Armor Piercing (½ AV, −2 Imp/−1 EF)</option>
                <option value="non_lethal">Non-Lethal / Blunt (no BT)</option>
                <option value="combination">Combination (½ LT / ½ NL, fractions NL, no BT)</option>
              </select>
            </label>
            <label>
              <span className="text-[var(--ink-muted)] flex items-center justify-between">
                <span>Hit Loc</span>
                <button
                  type="button"
                  onClick={() => {
                    const r10 = Math.floor(Math.random() * 10) + 1;
                    setLocKey(LOC_ROLL_MAP[r10] || 'torso');
                    setLiveStatus(`Hit Location 1d10 = ${r10} → ${HIT_LOCATION_META.find((m) => m.key === LOC_ROLL_MAP[r10])?.label}`);
                  }}
                  className="text-[var(--accent)] font-semibold cursor-pointer hover:underline"
                >
                  1d10
                </button>
              </span>
              <select
                value={locKey}
                onChange={(e) => setLocKey(e.target.value as HitLocKey)}
                className="w-full px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
              >
                {HIT_LOCATION_META.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="text-[var(--ink-muted)] block">Called Shot</span>
              <select
                value={calledShot}
                onChange={(e) => setCalledShot(e.target.value as typeof calledShot)}
                className="w-full px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
              >
                <option value="none">None</option>
                <option value="face">Face (bypasses &apos;All but face&apos; armor)</option>
                <option value="eye">Eye (0 AV, BT @ DV 2)</option>
                <option value="throat">Throat (Head +1 EF, BT @ DV 4)</option>
                <option value="groin">Groin (Head KO Diff, BT @ DV 3)</option>
                <option value="spine">Spine (Paralysis on Broken Bone)</option>
              </select>
            </label>
          </div>

          {attackType === 'melee_thrust' && (
            <label className="flex items-center gap-1.5 text-[11px] text-[var(--ink-main)] cursor-pointer">
              <input
                type="checkbox"
                checked={fabricArmor}
                onChange={(e) => setFabricArmor(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Target wears Fabric Armor (Melee Thrust halves Soak &amp; BT rounded down, Core p. 46)</span>
            </label>
          )}

          {/* Calculated Impact Readout */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono-num text-[11px]">
              <div>
                <div className="text-[var(--ink-muted)]">Eff. Armor</div>
                <div className="font-bold">
                  {hitRes.effSoak} Sk / {hitRes.effBt} BT
                </div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Lethal / NL</div>
                <div className="font-bold">
                  <span className={hitRes.lethal > 0 ? 'text-[var(--danger)]' : ''}>{hitRes.lethal} LT</span>
                  {' / '}
                  <span className={hitRes.nonLethal > 0 ? 'text-[var(--warn)]' : ''}>{hitRes.nonLethal} NL</span>
                  {hitRes.rawNonLethal > hitRes.nonLethal && (
                    <span className="text-[10px] text-[var(--ok)] ml-1">(raw {hitRes.rawNonLethal}, −PT)</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Impairment</div>
                <div className="font-bold text-[var(--accent)]">
                  +{hitRes.impairment}
                  {hitRes.turnImpairment > hitRes.impairment ? ` (+${hitRes.turnImpairment} turn)` : ''}
                  {hitRes.painIgnored > 0 ? ` (−${hitRes.painIgnored} PT)` : ''}
                </div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Ev. Fatal / AK</div>
                <div className="font-bold text-[var(--danger)]">
                  {hitRes.evFatalTarget > 0
                    ? `Ev. Fatal ≤${Math.min(10, hitRes.evFatalTarget)}${hitRes.evFatalTarget >= 10 ? ' (100%)' : ''}`
                    : 'None'}
                  {hitRes.autokillTarget > 0
                    ? ` · AK ≤${Math.min(10, hitRes.autokillTarget)}${hitRes.autokillTarget >= 10 ? ' (100%)' : ''}`
                    : ''}
                </div>
              </div>
            </div>

            {hitRes.koRoll && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-line)] text-[11px] font-mono-num">
                <span>
                  KO / Stun: WIL {derived.effectiveAttrs.WIL} vs Diff {hitRes.koDiff} → <strong>{hitRes.koRoll.label}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const effWil = Math.max(1, derived.effectiveAttrs.WIL);
                      const kr = hitRes.koRoll!;
                      const r1 = Math.floor(Math.random() * 10) + 1;
                      if (kr.oddsPct >= 100) {
                        setKoRollResult(`Auto Success (1d10=${r1}) → CONSCIOUS`);
                        return;
                      }
                      let failBy = 0;
                      let rollText = `1d10=${r1}`;
                      if (kr.target && kr.target > 0 && kr.diffDelta <= 5) {
                        failBy = r1 - kr.target;
                      } else if (kr.target === 1 && kr.diffDelta >= 6 && kr.diffDelta <= 10) {
                        const t2 = 11 - 2 * (kr.diffDelta - 5);
                        if (r1 === 1) {
                          const r2 = Math.floor(Math.random() * 10) + 1;
                          rollText = `1d10=[1, ${r2}]`;
                          failBy = r2 - t2;
                        } else {
                          failBy = r1 - 1 + (kr.diffDelta - 5);
                        }
                      } else {
                        failBy = Math.max(effWil + 1, (hitRes.koDiff - effWil) + r1 - 1);
                      }
                      if (failBy <= 0) {
                        setKoRollResult(`${rollText} → CONSCIOUS`);
                      } else if (failBy <= effWil) {
                        setKoRollResult(
                          `${rollText} (fail ${failBy} ≤ WIL ${effWil}) → STUNNED (+${failBy} pen until end of next sec)`
                        );
                      } else {
                        const overWil = failBy - effWil;
                        const koSec = 10 * Math.pow(2, Math.min(16, overWil - 1));
                        const durLabel =
                          koSec >= 3600
                            ? `${(koSec / 3600).toFixed(1)} hr`
                            : koSec >= 60
                              ? `${(koSec / 60).toFixed(1)} min`
                              : `${koSec} sec`;
                        setKoRollResult(
                          `${rollText} (fail ${failBy} > WIL ${effWil}) → KNOCKED OUT for ${durLabel}!`
                        );
                      }
                    }}
                    className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] font-semibold cursor-pointer"
                  >
                    Roll KO
                  </button>
                  {koRollResult && <span className="font-bold text-[var(--ink-main)]">{koRollResult}</span>}
                </div>
              </div>
            )}

            {(hitRes.blowthrough ||
              hitRes.blowoff ||
              hitRes.brokenBone ||
              hitRes.spineParalysisCheck ||
              hitRes.autoEfFromBlowthrough ||
              hitRes.autoKillFromBlowthrough) && (
              <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-mono-num font-bold text-[var(--danger)]">
                {hitRes.brokenBone && <span className="px-1.5 py-0.5 bg-[var(--danger-soft)] border border-[var(--danger)]">BROKEN BONE (4× heal / 4 HLT per LT)</span>}
                {hitRes.blowthrough && !hitRes.blowoff && (
                  <span className="px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/50">
                    BLOWTHROUGH (+{hitRes.blowthroughExcessDv} DV exits, p. 48)
                  </span>
                )}
                {hitRes.blowoff && <span className="px-1.5 py-0.5 bg-[var(--danger-soft)] border border-[var(--danger)]">BLOWOFF (&gt;10×STR)</span>}
                {hitRes.autoEfFromBlowthrough && (
                  <span className="px-1.5 py-0.5 bg-[var(--danger-soft)] border border-[var(--danger)]">
                    AUTO EV. FATAL (BLOWOFF)
                  </span>
                )}
                {hitRes.autoKillFromBlowthrough && (
                  <span className="px-1.5 py-0.5 bg-[var(--danger)] text-white border border-[var(--danger)]">
                    INSTANT AUTOKILL — HEAD/TORSO BLOWOFF (p. 48)
                  </span>
                )}
                {hitRes.spineParalysisCheck && <span className="px-1.5 py-0.5 bg-[var(--danger-soft)] border border-[var(--danger)]">SPINE PARALYSIS CHECK</span>}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleApplyHit(false)}
              className="px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
            >
              Apply Wound to Sheet
            </button>
            {hitRes.evFatalTarget > 0 && (
              <>
                <label
                  className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                  title="Optional manual Eventually Fatal 1d10 roll (1–10 min to lose 1st HLT). Leave 0 to roll randomly."
                >
                  <span className="text-[var(--ink-muted)]">Ev.Fatal Roll:</span>
                  <CompactNumInput
                    value={hitManualEfRoll}
                    min={0}
                    max={10}
                    fallback={0}
                    onChange={setHitManualEfRoll}
                    className="w-10 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                  />
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    {hitManualEfRoll > 0 ? `${hitManualEfRoll}m` : 'auto'}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => handleApplyHit(true)}
                  className="px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--danger)] text-white cursor-pointer hover:opacity-90"
                >
                  Apply + {hitManualEfRoll > 0 ? `Use Roll ${hitManualEfRoll}m` : 'Roll Ev. Fatal'} (≤
                  {Math.min(10, hitRes.evFatalTarget)}
                  {hitRes.evFatalTarget >= 10 ? ' · 100%' : ''})
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Manual Bleeder Quick Form (Location Presets + Full Manual Overrides + Ev. Fatal Roll) */}
      {manualOpen && (
        <div className="p-2.5 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] space-y-2 text-[11px]">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            <label className="col-span-2 sm:col-span-2">
              <span className="text-[var(--ink-muted)] block">Hit Location Preset</span>
              <select
                value={manLocPreset}
                onChange={(e) => applyBleederPreset(e.target.value as HitLocKey | 'custom')}
                className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
              >
                {BLEEDER_LOCATION_PRESETS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                    {p.key !== 'custom'
                      ? ` (LT ${p.defaultDmg}, EF ${p.efOffset >= 0 ? `+${p.efOffset}` : p.efOffset})`
                      : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 sm:col-span-3">
              <span className="text-[var(--ink-muted)] block">Location Label (Manual Override)</span>
              <input
                type="text"
                value={manLoc}
                onChange={(e) => {
                  setManLoc(e.target.value);
                  setManLocPreset('custom');
                }}
                placeholder="e.g. Left Leg — Femoral Artery..."
                className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)]"
              />
            </label>
            <label>
              <span className="text-[var(--ink-muted)] block">Lethal Dmg</span>
              <CompactNumInput
                value={manDmg}
                min={1}
                fallback={1}
                onChange={(v) => {
                  setManDmg(v);
                  const preset = BLEEDER_LOCATION_PRESETS.find((x) => x.key === manLocPreset);
                  setManDiff(Math.max(1, v + (preset?.efOffset ?? 0)));
                }}
                className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
              />
            </label>
            <label>
              <span className="text-[var(--ink-muted)] block">1st Aid Diff</span>
              <CompactNumInput
                value={manDiff}
                min={1}
                fallback={1}
                onChange={setManDiff}
                className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
              />
            </label>
            <label className="col-span-2 sm:col-span-3">
              <span className="text-[var(--ink-muted)] flex items-center justify-between">
                <span>Eventually Fatal Roll (mins to 1st HLT loss)</span>
                <button
                  type="button"
                  onClick={() => setManInterval(Math.floor(Math.random() * 10) + 1)}
                  className="text-[var(--accent)] font-semibold cursor-pointer hover:underline"
                >
                  Roll 1d10
                </button>
              </span>
              <div className="flex items-center gap-1.5">
                <CompactNumInput
                  value={manInterval}
                  min={1}
                  max={10}
                  fallback={1}
                  onChange={setManInterval}
                  className="w-16 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                />
                <span className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">
                  Ticks @ {manInterval}m → {manInterval * 2}m → {manInterval * 4}m → {manInterval * 8}m
                </span>
              </div>
            </label>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={manBroken}
                onChange={(e) => setManBroken(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Broken Bone</span>
            </label>
            <button
              type="button"
              onClick={addManualBleeder}
              className="px-3 py-1 font-semibold bg-[var(--danger)] text-white cursor-pointer"
            >
              Start Bleeder
            </button>
          </div>
        </div>
      )}

      {/* Time Progression & Rewind Controls when bleeding */}
      {derived.activeBleedersCount > 0 && (
        <div className="px-2 py-1.5 bg-[var(--danger-soft)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <span className="font-semibold text-[var(--danger)]">
            Bleed Clock (R → 2R → 4R · Cap −{baseHltCap} HLT):
          </span>
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={!canRewindBleed}
              onClick={rewindToPrevTick}
              title="Rewind bleeding clock to the previous tick boundary"
              className="px-2 py-0.5 min-h-[28px] font-semibold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Prev Tick
            </button>
            <button
              type="button"
              disabled={!canRewindBleed}
              onClick={() => adjustMinutes(-5)}
              title="Reduce elapsed bleed time by 5 minutes"
              className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              −5m
            </button>
            <button
              type="button"
              disabled={!canRewindBleed}
              onClick={() => adjustMinutes(-1)}
              title="Reduce elapsed bleed time by 1 minute"
              className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              −1m
            </button>
            <span className="text-[var(--border-strong)] select-none">|</span>
            <button
              type="button"
              onClick={() => adjustMinutes(1)}
              className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] cursor-pointer hover:bg-[var(--danger)] hover:text-white"
            >
              +1m
            </button>
            <button
              type="button"
              onClick={() => adjustMinutes(5)}
              className="px-2 py-0.5 min-h-[28px] font-mono-num font-bold border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] cursor-pointer hover:bg-[var(--danger)] hover:text-white"
            >
              +5m
            </button>
            <button
              type="button"
              onClick={advanceToNextTick}
              className="px-2 py-0.5 min-h-[28px] font-semibold bg-[var(--danger)] text-white cursor-pointer hover:opacity-90"
            >
              Next Tick
            </button>
            <button
              type="button"
              disabled={isBleedAtCap}
              onClick={jumpToLastTick}
              title="Advance directly to the final fatal bleed tick (0 HLT / Base HLT cap)"
              className="px-2 py-0.5 min-h-[28px] font-semibold border border-[var(--danger)] bg-[var(--bg-well)] text-[var(--danger)] cursor-pointer hover:bg-[var(--danger)] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Last Tick
            </button>
          </div>
        </div>
      )}

      {/* Active & Treated Bleeders List */}
      {bleeders.length === 0 ? (
        <div className="px-2 py-2 text-[11px] text-[var(--ink-muted)] italic text-center">
          No active bleeding wounds. Use &ldquo;Incoming Hit Calc&rdquo; to resolve hits &amp; roll Eventually Fatal.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-line)]">
          {bleeders.map((w) => {
            const waitMin = Math.max(0, w.nextTickMin - w.elapsedMin);
            return (
              <div key={w.id} className="p-2 space-y-1 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-[var(--ink-main)]">{w.location}</span>
                    <span
                      className={`px-1 py-0.5 font-mono-num font-bold border ${
                        w.status === 'bleeding'
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                          : w.status === 'bandaged'
                            ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                            : 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                      }`}
                    >
                      {w.status.toUpperCase()}
                    </span>
                    {w.brokenBone && (
                      <span className="px-1 py-0.5 font-mono-num font-semibold border border-[var(--danger)] text-[var(--danger)]">
                        Broken Bone
                      </span>
                    )}
                  </div>
                  <span className="font-mono-num text-[var(--ink-muted)]">
                    LT {w.damage} · Diff {w.evFatalTarget} · <strong className="text-[var(--danger)]">−{w.hltLost} HLT</strong>
                  </span>
                </div>

                {w.status === 'bleeding' && (
                  <div className="font-mono-num text-[var(--ink-muted)]">
                    Elapsed {w.elapsedMin}m · Next tick @ {w.nextTickMin}m (in {waitMin}m) · Roll interval {w.rollIntervalMin}m
                  </div>
                )}
                {w.status === 'bandaged' && (
                  <div className="text-[var(--warn)] font-medium">
                    Bandaged (bleeding paused) — reopens immediately if {w.location} takes any damage!
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {w.status === 'bleeding' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setBleederStatus(w.id, 'bandaged')}
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] font-semibold cursor-pointer hover:border-[var(--accent)]"
                      >
                        Bandage (1st Aid Diff {w.evFatalTarget}, 1m)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBleederStatus(w.id, 'stitched')}
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)] font-semibold cursor-pointer"
                      >
                        Stitch (Med Diff {w.evFatalTarget}, 10m)
                      </button>
                    </>
                  )}
                  {w.status === 'bandaged' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setBleederStatus(w.id, 'stitched')}
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)] font-semibold cursor-pointer"
                      >
                        Stitch (Med Diff {w.evFatalTarget}, 10m)
                      </button>
                      <button
                        type="button"
                        onClick={() => setBleederStatus(w.id, 'bleeding')}
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--danger)] text-[var(--danger)] font-semibold cursor-pointer"
                      >
                        Reopen
                      </button>
                    </>
                  )}
                  {w.status === 'stitched' && (
                    <button
                      type="button"
                      onClick={() => setBleederStatus(w.id, 'bleeding')}
                      className="px-2 py-0.5 min-h-[28px] border border-[var(--border-line)] text-[var(--ink-muted)] cursor-pointer hover:text-[var(--danger)]"
                    >
                      Reopen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeBleeder(w.id)}
                    aria-label={`Remove bleeding wound on ${w.location}`}
                    className="px-2 py-0.5 min-h-[28px] border border-[var(--border-line)] text-[var(--danger)] cursor-pointer ml-auto hover:border-[var(--danger)]"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Permanent Injuries & Cumulative Lethal Trauma Tracker (CORPS Basic p. 52) */}
      {permOpen && (
        <div className="p-2.5 bg-[var(--bg-canvas)] border-t border-[var(--border-strong)] space-y-2 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-[var(--ink-main)]">Permanent Injuries &amp; Cumulative Trauma (Basic p. 52)</strong>
              <div className="text-[10px] text-[var(--ink-muted)]">
                Every 10 cumulative Lethal impairment points taken causes −1 AP from STR/AGL/AWR/HLT (or equivalent Physical Lim).
              </div>
            </div>
            <div className="flex items-center gap-1.5 font-mono-num">
              <span className="text-[var(--ink-muted)]">Cumul. LT:</span>
              <CompactNumInput
                value={cumulativeLt}
                min={0}
                fallback={0}
                onChange={(v) => onUpdateCumulativeLethal?.(Math.max(0, v))}
                className="w-14 px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-right"
              />
              <span className="px-1.5 py-0.5 border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] font-bold">
                Threshold: −{Math.floor(cumulativeLt / 10)} AP
              </span>
            </div>
          </div>

          {permanentInjuries.length > 0 && (
            <div className="space-y-1">
              {permanentInjuries.map((pi) => (
                <div
                  key={pi.id}
                  className="flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                >
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className={`font-semibold ${pi.surgeryRecovered ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-main)]'}`}>
                      {pi.description}
                    </span>
                    <span className="font-mono-num text-[10px] px-1 border border-[var(--danger)] text-[var(--danger)]">
                      −{pi.apLost} AP{pi.targetAttr ? ` (${pi.targetAttr})` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="flex items-center gap-1 text-[10px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(pi.surgeryRecovered)}
                        onChange={(e) =>
                          onUpdatePermanentInjuries?.(
                            permanentInjuries.map((x) =>
                              x.id === pi.id ? { ...x, surgeryRecovered: e.target.checked } : x
                            )
                          )
                        }
                        className="accent-[var(--ok)]"
                      />
                      <span>Surgery Fixed</span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePermanentInjuries?.(permanentInjuries.filter((x) => x.id !== pi.id))
                      }
                      className="text-[var(--danger)] hover:underline cursor-pointer text-[10px]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {onUpdatePermanentInjuries && (
            <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-end pt-1 border-t border-[var(--border-line)]">
              <label className="col-span-2 sm:col-span-6">
                <span className="text-[10px] text-[var(--ink-muted)] block">Injury / Scarring / Physical Lim</span>
                <input
                  type="text"
                  value={newPermDesc}
                  onChange={(e) => setNewPermDesc(e.target.value)}
                  placeholder="e.g. Shattered knee (Lame), Lost eye…"
                  className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                />
              </label>
              <label className="col-span-1 sm:col-span-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">Attr</span>
                <select
                  value={newPermAttr}
                  onChange={(e) => setNewPermAttr(e.target.value as CharAttrKey | '')}
                  className="w-full px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                >
                  <option value="">Phys Lim</option>
                  {CHAR_ATTR_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-1 sm:col-span-2">
                <span className="text-[10px] text-[var(--ink-muted)] block">AP Lost</span>
                <CompactNumInput
                  value={newPermApLost}
                  min={1}
                  fallback={1}
                  onChange={setNewPermApLost}
                  className="w-full px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const desc = newPermDesc.trim();
                  if (!desc) return;
                  const entry: PermanentInjuryEntry = {
                    id: makeSafeId('pinj'),
                    description: desc,
                    apLost: Math.max(1, Math.round(newPermApLost) || 1),
                    targetAttr: newPermAttr || undefined,
                    surgeryRecovered: false,
                  };
                  onUpdatePermanentInjuries([...permanentInjuries, entry]);
                  setNewPermDesc('');
                  setLiveStatus(`Logged permanent injury: ${desc} (−${entry.apLost} AP).`);
                }}
                className="col-span-2 sm:col-span-2 px-2 py-1 min-h-[30px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
              >
                + Log
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
