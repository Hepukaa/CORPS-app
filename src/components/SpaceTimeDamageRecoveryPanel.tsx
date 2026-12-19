import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bone,
  Clock,
  Dices,
  Flame,
  HeartPulse,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  ST_IMPAIR_LOCS,
  ST_IMPAIR_STATS,
  STActiveCondition,
  STDamageClass,
  STDerived,
  STImpairLocKey,
  STImpairStatKey,
  STImpairmentMatrix,
  SpaceTimeCharacter,
  createEmptyImpairments,
  makeStId,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';
import {
  STActivityLevel,
  STCareCondition,
  STSpecialAmmo,
  STWeaponEffect,
  ST_HIT_LOCATIONS,
  ST_SPECIAL_AMMO_INFO,
  ST_WEAPON_EFFECT_INFO,
  applyStabilization,
  calcRecoveryRates,
  getHitLocationDef,
  lookupEventuallyFatal,
  resolveIncomingHit,
  rollPermanentDamageCheck,
} from '../engine/spacetimeRulesEngine';

interface SpaceTimeDamageRecoveryPanelProps {
  character: SpaceTimeCharacter;
  derived: STDerived;
  onUpdateInPlay: (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onNotify: (msg: string) => void;
}

const DAMAGE_CLASSES: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];

function cloneMatrix(m?: STImpairmentMatrix): STImpairmentMatrix {
  const out = createEmptyImpairments();
  if (!m) return out;
  for (const loc of ST_IMPAIR_LOCS) {
    for (const st of ST_IMPAIR_STATS) {
      out[loc.key][st] = Math.round(Number(m[loc.key]?.[st]) || 0);
    }
  }
  return out;
}

function sumMatrices(a: STImpairmentMatrix, b: STImpairmentMatrix): STImpairmentMatrix {
  const out = createEmptyImpairments();
  for (const loc of ST_IMPAIR_LOCS) {
    for (const st of ST_IMPAIR_STATS) {
      out[loc.key][st] = (a[loc.key]?.[st] || 0) + (b[loc.key]?.[st] || 0);
    }
  }
  return out;
}

export const SpaceTimeDamageRecoveryPanel: React.FC<SpaceTimeDamageRecoveryPanelProps> = ({
  character,
  derived,
  onUpdateInPlay,
  onNotify,
}) => {
  // Incoming Hit Calculator state
  const [hitLocCode, setHitLocCode] = useState<string>('15');
  const [rawDamage, setRawDamage] = useState<number>(18);
  const [damageType, setDamageType] = useState<STDamageClass>('II');
  const [weaponEffect, setWeaponEffect] = useState<STWeaponEffect>('normal');
  const [specialAmmo, setSpecialAmmo] = useState<STSpecialAmmo>('standard');
  const [optionalNeckX4, setOptionalNeckX4] = useState<boolean>(false);
  const [quickResults, setQuickResults] = useState<boolean>(false);
  const [bcSharpThrust, setBcSharpThrust] = useState<boolean>(false);
  const [flamePhase, setFlamePhase] = useState<number | null>(null);
  const [useManualArmor, setUseManualArmor] = useState<boolean>(false);
  const [manualAvTotal, setManualAvTotal] = useState<number>(10);
  const [manualAvBlunt, setManualAvBlunt] = useState<number>(3);
  const [manualColShift, setManualColShift] = useState<number>(0);
  const [rollBp, setRollBp] = useState<number>(5);
  const [rollBr, setRollBr] = useState<number>(5);
  const [applyStatsOverride, setApplyStatsOverride] = useState<STImpairStatKey[] | null>(null);

  // Matrix view mode
  const [matrixMode, setMatrixMode] = useState<'combined' | 'lethal' | 'bruise'>('combined');

  // Stabilization & Permanent Damage helper state
  const [stabMargin, setStabMargin] = useState<number>(2);
  const [permMedTL, setPermMedTL] = useState<number>(12);
  const [permRollReport, setPermRollReport] = useState<Record<string, string>>({});

  // Recovery Table (p. 67) state
  const [careCondition, setCareCondition] = useState<STCareCondition>('average');
  const [trainedSkill, setTrainedSkill] = useState<number>(10);
  const [recoveryTL, setRecoveryTL] = useState<number>(12);
  const [activityLevel, setActivityLevel] = useState<STActivityLevel>('resting');

  const hitDef = useMemo(() => getHitLocationDef(hitLocCode), [hitLocCode]);
  const targetStats = applyStatsOverride ?? hitDef.affectedStats;

  const hitRes = useMemo(
    () =>
      resolveIncomingHit(character, derived, {
        hitLocationCode: hitLocCode,
        rawDamage,
        damageType,
        weaponEffect,
        specialAmmo,
        optionalNeckX4,
        quickResults,
        ballisticClothSharpThrust: bcSharpThrust,
        flamePhase,
        overrideArmor: useManualArmor ? { avTotal: manualAvTotal, avBlunt: manualAvBlunt } : null,
        manualColShift,
        rollBp,
        rollBr,
        medTechTL: permMedTL,
      }),
    [
      character,
      derived,
      hitLocCode,
      rawDamage,
      damageType,
      weaponEffect,
      specialAmmo,
      optionalNeckX4,
      quickResults,
      bcSharpThrust,
      flamePhase,
      useManualArmor,
      manualAvTotal,
      manualAvBlunt,
      manualColShift,
      rollBp,
      rollBr,
      permMedTL,
    ]
  );

  const recovery = useMemo(
    () =>
      calcRecoveryRates({
        baseCon: derived.effectiveAttrs.CON,
        careCondition,
        trainedCareSkill: trainedSkill,
        techLevel: recoveryTL,
        activity: activityLevel,
      }),
    [derived.effectiveAttrs.CON, careCondition, trainedSkill, recoveryTL, activityLevel]
  );

  // Summarize total worst lethal & bruise impairment for full-heal time estimates
  const healingSummary = useMemo(() => {
    let maxLethal = 0;
    let maxLethalBroken = false;
    let maxBruise = 0;
    for (const loc of ST_IMPAIR_LOCS) {
      let rowLethal = 0;
      let rowBruise = 0;
      for (const st of ST_IMPAIR_STATS) {
        rowLethal = Math.max(rowLethal, Math.abs(character.lethalImpairments?.[loc.key]?.[st] || 0));
        rowBruise = Math.max(rowBruise, Math.abs(character.bruiseImpairments?.[loc.key]?.[st] || 0));
      }
      if (rowLethal > maxLethal) {
        maxLethal = rowLethal;
        maxLethalBroken = Boolean(character.brokenLocations?.[loc.key]);
      }
      if (rowBruise > maxBruise) maxBruise = rowBruise;
    }
    const lethalFullDays =
      maxLethal <= 0
        ? 0
        : maxLethalBroken
          ? Math.round((recovery.brokenFirstPointDays + Math.max(0, maxLethal - 1) * recovery.lethalDaysPerPoint) * 10) / 10
          : Math.round(maxLethal * recovery.lethalDaysPerPoint * 10) / 10;
    const bruiseFullHours = Math.round(maxBruise * recovery.bruiseHoursPerPoint * 10) / 10;
    const staminaFullMin = (character.staminaLoss || 0) * recovery.staminaMinutesPerPoint;
    return { maxLethal, maxLethalBroken, maxBruise, lethalFullDays, bruiseFullHours, staminaFullMin };
  }, [character.lethalImpairments, character.bruiseImpairments, character.brokenLocations, character.staminaLoss, recovery]);

  const handleSelectHitLoc = (code: string) => {
    setHitLocCode(code);
    setApplyStatsOverride(null);
  };

  const handleRollHitLocation = () => {
    const r = Math.floor(Math.random() * 31) + 1;
    handleSelectHitLoc(String(r));
    const loc = getHitLocationDef(String(r));
    onNotify(`Hit Location Roll (1d31): #${r} — ${loc.name}`);
  };

  const handleRollDamageDice = () => {
    const r1 = Math.floor(Math.random() * 10) + 1;
    const r2 = Math.floor(Math.random() * 10) + 1;
    setRollBp(r1);
    setRollBr(r2);
    onNotify(`Damage Table Rolls: Lethal 1d10 = ${r1}, Bruise 1d10 = ${r2}`);
  };

  const handleApplyHitToCharacter = () => {
    const lEff = hitRes.lethalEffect;
    const bEff = hitRes.bruiseEffect;
    if (!lEff && !bEff) {
      onNotify('No penetrating or blunted damage reached the character.');
      return;
    }
    const region = hitRes.location.region;
    const statsToApply = targetStats.length > 0 ? targetStats : hitRes.location.affectedStats;

    onUpdateInPlay((prev) => {
      const nextLethal = cloneMatrix(prev.lethalImpairments);
      const nextBruise = cloneMatrix(prev.bruiseImpairments);
      const nextBroken = { ...(prev.brokenLocations || { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false }) };
      const nextConds: STActiveCondition[] = [...(prev.activeConditions || [])];
      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (lEff && lEff.impairment < 0) {
        for (const st of statsToApply) {
          nextLethal[region][st] = (nextLethal[region][st] || 0) + lEff.impairment;
        }
      }
      if (bEff && bEff.impairment < 0) {
        for (const st of statsToApply) {
          nextBruise[region][st] = (nextBruise[region][st] || 0) + bEff.impairment;
        }
      }

      if (lEff?.brokenBone) {
        nextBroken[region] = true;
      }

      const pushCondFromEff = (eff: NonNullable<typeof lEff>, tag: string) => {
        // SpaceTime pp. 63-65: Single hit applies at most ONE shock/fatality condition on the escalating ladder.
        // Instant Fatal (F) supersedes Eventually Fatal, Unconscious, Out of It, Stun, and Daze.
        if (eff.fatal) {
          nextConds.unshift({
            id: makeStId('cond'),
            kind: 'fatal',
            label: `FATAL WOUND (${hitRes.location.name})`,
            location: region,
            durationNote: 'Instant fatality — 15-minute TL14–15 resuscitation window (p. 62)',
            createdAt: nowStr,
          });
        } else {
          if (eff.unconsciousMod !== null) {
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'unconscious',
              label: `Unconscious U${eff.unconsciousMod} (${tag} · ${hitRes.location.name})`,
              location: region,
              wilPenalty: eff.unconsciousMod,
              durationNote: `Roll ≤ WIL − UMC(${eff.unconsciousMod}) or lose consciousness`,
              createdAt: nowStr,
            });
          } else if (eff.outOfItMod !== null) {
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'out_of_it',
              label: `Out of It O${eff.outOfItMod} (${tag} · ${hitRes.location.name})`,
              location: region,
              wilPenalty: eff.outOfItMod,
              durationNote: `Roll ≤ WIL − UMC(${eff.outOfItMod}) to act; severe shock`,
              createdAt: nowStr,
            });
          } else if (eff.stunMod !== null) {
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'stun',
              label: `Stunned S${eff.stunMod} (${tag} · ${hitRes.location.name})`,
              location: region,
              wilPenalty: eff.stunMod,
              durationNote: `Roll ≤ WIL − UMC(${eff.stunMod}) each turn to recover`,
              createdAt: nowStr,
            });
          } else if (eff.daze) {
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'daze',
              label: `Dazed (${tag} · ${hitRes.location.name})`,
              location: region,
              durationNote: '1 turn (no active offensive actions)',
              createdAt: nowStr,
            });
          }

          if (eff.eventuallyFatalCol !== null) {
            const efRoll = Math.floor(Math.random() * 10) + 1;
            const efCell = lookupEventuallyFatal(eff.eventuallyFatalCol, efRoll);
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'eventually_fatal',
              label: `Eventually Fatal E${eff.eventuallyFatalCol} (${hitRes.location.name})`,
              location: region,
              efCol: eff.eventuallyFatalCol,
              efRoll,
              efCountdown: efCell.countdown,
              efShaded: efCell.shaded,
              efStabilized: efCell.stabilized,
              durationNote: efCell.shaded
                ? 'SHADED CELL: Medicine required (First Aid cannot treat, p. 66)'
                : 'First Aid (+2 cols/pt, 1/turn) or Medicine (+4 cols/pt, 1/10m)',
              createdAt: nowStr,
            });
          }
          if (eff.permanentDamageCheck) {
            nextConds.unshift({
              id: makeStId('cond'),
              kind: 'permanent_damage',
              label: `Permanent Damage Check (${hitRes.location.name}, ${eff.impairment} Lethal)`,
              location: region,
              permRow: eff.effectiveRow,
              durationNote: 'Single lethal hit ≤ -15: Roll 1d20 across same Damage Table row (-5 per TL > 10, p. 60)',
              createdAt: nowStr,
            });
          }
        }
      };

      if (lEff) pushCondFromEff(lEff, 'Lethal');
      if (bEff) pushCondFromEff(bEff, 'Bruise');

      const combined = sumMatrices(nextLethal, nextBruise);
      return {
        ...prev,
        lethalImpairments: nextLethal,
        bruiseImpairments: nextBruise,
        impairments: combined,
        brokenLocations: nextBroken,
        activeConditions: nextConds,
      };
    });

    onNotify(`Applied hit to ${hitRes.location.name}: Lethal ${lEff?.code ?? '0'} / Bruise ${bEff?.code ?? '0'}`);
  };

  const handleEditMatrixCell = (
    layer: 'lethal' | 'bruise',
    loc: STImpairLocKey,
    stat: STImpairStatKey,
    val: number
  ) => {
    const clean = Math.min(0, Math.round(Number(val) || 0));
    onUpdateInPlay((prev) => {
      const nextLethal = cloneMatrix(prev.lethalImpairments);
      const nextBruise = cloneMatrix(prev.bruiseImpairments);
      if (layer === 'lethal') nextLethal[loc][stat] = clean;
      else nextBruise[loc][stat] = clean;
      return {
        ...prev,
        lethalImpairments: nextLethal,
        bruiseImpairments: nextBruise,
        impairments: sumMatrices(nextLethal, nextBruise),
      };
    });
  };

  const handleStabilizeCondition = (cond: STActiveCondition, method: 'first_aid' | 'medicine') => {
    if (!cond.efCol || !cond.efRoll) return;
    const res = applyStabilization(cond.efCol, cond.efRoll, method, stabMargin);
    if (!res.allowed) {
      onNotify(res.reason || 'Stabilization blocked.');
      return;
    }
    onUpdateInPlay((prev) => ({
      ...prev,
      activeConditions: (prev.activeConditions || []).map((c) => {
        if (c.id !== cond.id) return c;
        const locSuffix = /\(([^)]+)\)\s*$/.exec(c.label || '')?.[0] || '';
        const nextLabel = res.result.stabilized
          ? locSuffix
            ? `Eventually Fatal — STABILIZED ${locSuffix}`
            : 'Eventually Fatal — STABILIZED'
          : locSuffix
            ? `Eventually Fatal E${res.result.col} ${locSuffix}`
            : (c.label || '').replace(/\bE\d+\b/, `E${res.result.col}`);
        return {
          ...c,
          label: nextLabel,
          efCol: res.newCol,
          efCountdown: res.result.countdown,
          efShaded: res.result.shaded,
          efStabilized: res.result.stabilized,
          durationNote: res.result.stabilized
            ? 'Patient stabilized! No longer deteriorating.'
            : res.result.shaded
              ? 'Still in SHADED zone — Medicine required.'
              : `Countdown extended to ${res.result.countdown} (Col E${res.result.col})`,
        };
      }),
    }));
    onNotify(
      res.result.stabilized
        ? `Stabilized ${cond.label}!`
        : `${method === 'medicine' ? 'Medicine' : 'First Aid'} shifted to E${res.result.col} (${res.result.countdown}).`
    );
  };

  const handlePassTimeHeal = (preset: 'step' | '15m' | '1h' | '1d' | '1w') => {
    const mins =
      preset === '15m'
        ? 15
        : preset === '1h'
          ? 60
          : preset === '1d'
            ? 1440
            : preset === '1w'
              ? 10080
              : 0;

    onUpdateInPlay((prev) => {
      const nextLethal = cloneMatrix(prev.lethalImpairments);
      const nextBruise = cloneMatrix(prev.bruiseImpairments);
      const nextBroken = { ...(prev.brokenLocations || { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false }) };

      let staminaHealed = 0;
      let bruisePts = 0;
      let lethalPts = 0;
      let drugHealed = 0;

      if (preset === 'step') {
        staminaHealed = prev.staminaLoss > 0 ? 1 : 0;
        bruisePts = 1;
        lethalPts = 1;
        drugHealed = prev.drugImpairment > 0 ? Math.max(1, Math.ceil(prev.drugImpairment * 0.1)) : 0;
      } else {
        staminaHealed = Math.floor(mins / Math.max(1, recovery.staminaMinutesPerPoint));
        const hours = mins / 60;
        const days = mins / 1440;
        bruisePts = Math.floor(hours / Math.max(0.1, recovery.bruiseHoursPerPoint));
        lethalPts = Math.floor(days / Math.max(0.1, recovery.lethalDaysPerPoint));
        drugHealed = Math.floor(hours) > 0 && prev.drugImpairment > 0
          ? Math.max(1, Math.ceil(prev.drugImpairment * 0.1 * Math.floor(hours)))
          : 0;
      }

      for (const loc of ST_IMPAIR_LOCS) {
        // Bruise healing
        if (bruisePts > 0) {
          for (const st of ST_IMPAIR_STATS) {
            if (nextBruise[loc.key][st] < 0) {
              nextBruise[loc.key][st] = Math.min(0, nextBruise[loc.key][st] + bruisePts);
            }
          }
        }
        // Lethal healing (respecting Broken Bone 4x first-point rule, p. 62)
        let effLethalHeal = lethalPts;
        if (nextBroken[loc.key]) {
          if (preset === 'step') {
            // Single step clears broken flag and heals 1 point
            nextBroken[loc.key] = false;
            effLethalHeal = 1;
          } else {
            const days = mins / 1440;
            if (days >= recovery.brokenFirstPointDays) {
              nextBroken[loc.key] = false;
              const remDays = days - recovery.brokenFirstPointDays;
              effLethalHeal = 1 + Math.floor(remDays / Math.max(0.1, recovery.lethalDaysPerPoint));
            } else {
              effLethalHeal = 0;
            }
          }
        }
        if (effLethalHeal > 0) {
          for (const st of ST_IMPAIR_STATS) {
            if (nextLethal[loc.key][st] < 0) {
              nextLethal[loc.key][st] = Math.min(0, nextLethal[loc.key][st] + effLethalHeal);
            }
          }
        }
      }

      return {
        ...prev,
        staminaLoss: Math.max(0, (prev.staminaLoss || 0) - staminaHealed),
        drugImpairment: Math.max(0, (prev.drugImpairment || 0) - drugHealed),
        lethalImpairments: nextLethal,
        bruiseImpairments: nextBruise,
        impairments: sumMatrices(nextLethal, nextBruise),
        brokenLocations: nextBroken,
      };
    });

    const label =
      preset === 'step'
        ? '1 Healing Step (1 Stamina, 1 Bruise, 1 Lethal, 10% Drug)'
        : preset === '15m'
          ? '15 minutes'
          : preset === '1h'
            ? '1 hour'
            : preset === '1d'
              ? '1 day'
              : '1 week';
    onNotify(`Advanced recovery by ${label}.`);
  };

  const wilNow = derived.effectiveAttrs.WIL;

  return (
    <div className="space-y-4">
      {/* Top Row: Incoming Hit Calculator + Resolution Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Incoming Hit Calculator */}
        <div className="xl:col-span-7 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--danger)] flex items-center gap-2">
                <AlertOctagon className="w-4 h-4" />
                Incoming Hit Calculator (SpaceTime pp. 59–69, 77)
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Full static thresholds: <span className="text-[var(--danger)] font-semibold">BP {derived.bodyPoints}</span> ·{' '}
                <span className="text-[var(--warn)] font-semibold">BR {derived.bruisePoints}</span> (never subtracted)
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleRollHitLocation}
                className="px-2.5 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[11px] text-[var(--warn)] flex items-center gap-1"
              >
                <Dices className="w-3.5 h-3.5" /> Roll 1d31 Loc
              </button>
              <button
                type="button"
                onClick={handleRollDamageDice}
                className="px-2.5 py-1 rounded bg-[var(--danger)]/12 hover:bg-[var(--danger)]/20 border border-[var(--danger)]/50 text-[11px] text-[var(--danger)] flex items-center gap-1"
              >
                <Dices className="w-3.5 h-3.5" /> Roll 1d10 Tables
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-2">
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Hit Location (p. 59 Chart 1–31 / Whole Body)
              </span>
              <select
                value={hitLocCode}
                onChange={(e) => handleSelectHitLoc(e.target.value)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
              >
                {ST_HIT_LOCATIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.rollNum !== null ? `#${l.rollNum} — ` : ''}
                    {l.name} [{l.region.toUpperCase()} · {l.isNeck ? 'Neck' : l.penMult > 1 ? `x${l.penMult} >${l.penThreshold}` : 'x1'} · Col {l.colShift >= 0 ? `+${l.colShift}` : l.colShift}]
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Raw Damage (DV pts)
              </span>
              <CompactNumInput
                min={0}
                showZero
                value={rawDamage}
                onChange={(n) => setRawDamage(Math.max(0, n))}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs font-mono text-[var(--danger)]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Damage Type (p. 60)
              </span>
              <select
                value={damageType}
                onChange={(e) => setDamageType(e.target.value as STDamageClass)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
              >
                {DAMAGE_CLASSES.map((dc) => (
                  <option key={dc} value={dc}>
                    Type {dc} ({dc === 'I' ? 'All BP' : dc === 'II' ? '1/4 BR, 3/4 BP' : dc === 'III' ? '1/2 BR, 1/2 BP' : dc === 'IV' ? '3/4 BR, 1/4 BP' : 'All BR'})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Weapon Effect (p. 61)
              </span>
              <select
                value={weaponEffect}
                onChange={(e) => setWeaponEffect(e.target.value as STWeaponEffect)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
              >
                {(Object.keys(ST_WEAPON_EFFECT_INFO) as STWeaponEffect[]).map((k) => (
                  <option key={k} value={k}>
                    {ST_WEAPON_EFFECT_INFO[k].label} ({ST_WEAPON_EFFECT_INFO[k].colShift >= 0 ? `+${ST_WEAPON_EFFECT_INFO[k].colShift}` : ST_WEAPON_EFFECT_INFO[k].colShift} col)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Special Ammo
              </span>
              <select
                value={specialAmmo}
                onChange={(e) => setSpecialAmmo(e.target.value as STSpecialAmmo)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
              >
                {(Object.keys(ST_SPECIAL_AMMO_INFO) as STSpecialAmmo[]).map((k) => (
                  <option key={k} value={k}>
                    {ST_SPECIAL_AMMO_INFO[k].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Toggles & Flame / Manual Armor / Dice */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 text-[11px]">
            <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={quickResults}
                onChange={(e) => setQuickResults(e.target.checked)}
                className="accent-amber-500"
              />
              <span className="text-[var(--ink-main)]">Quick Results (skip 1d10)</span>
            </label>
            <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={optionalNeckX4}
                onChange={(e) => setOptionalNeckX4(e.target.checked)}
                className="accent-rose-500"
              />
              <span className="text-[var(--ink-main)]">Optional Neck x4 (&gt;1 pt)</span>
            </label>
            <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={bcSharpThrust}
                onChange={(e) => setBcSharpThrust(e.target.checked)}
                className="accent-cyan-500"
              />
              <span className="text-[var(--ink-main)]">Ballistic Cloth ¼(u) AV</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs items-end">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--warn)] flex items-center gap-1">
                <Flame className="w-3 h-3" /> Flame Phase (p.77)
              </span>
              <select
                value={flamePhase === null ? '' : String(flamePhase)}
                onChange={(e) => setFlamePhase(e.target.value ? parseInt(e.target.value, 10) : null)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs text-[var(--ink-main)]"
              >
                <option value="">Not Flame</option>
                <option value="1">1st Phase (4x AV)</option>
                <option value="2">2nd Phase (2x AV)</option>
                <option value="3">3rd Phase (1x AV)</option>
                <option value="4">4th Phase (½ AV)</option>
                <option value="5">5th Phase (¼ AV)</option>
                <option value="6">6th Phase (⅛ AV)</option>
                <option value="7">7th+ Phase (1/16 AV)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Lethal 1d10 Roll</span>
              <CompactNumInput
                min={1}
                max={10}
                showZero
                disabled={quickResults}
                value={quickResults ? 5 : rollBp}
                onChange={(n) => setRollBp(Math.max(1, Math.min(10, n)))}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--danger)] disabled:opacity-50"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Bruise 1d10 Roll</span>
              <CompactNumInput
                min={1}
                max={10}
                showZero
                disabled={quickResults}
                value={quickResults ? 5 : rollBr}
                onChange={(n) => setRollBr(Math.max(1, Math.min(10, n)))}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--warn)] disabled:opacity-50"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Extra Col Shift</span>
              <CompactNumInput
                min={-10}
                max={10}
                showZero
                value={manualColShift}
                onChange={(n) => setManualColShift(n)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--ink-main)]"
              />
            </label>

            <label className="flex items-center gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={useManualArmor}
                onChange={(e) => setUseManualArmor(e.target.checked)}
                className="accent-indigo-500"
              />
              <span className="text-[var(--ink-main)]">Override AV</span>
            </label>
          </div>

          {useManualArmor && (
            <div className="grid grid-cols-2 gap-2 bg-[var(--bg-well)] border border-[var(--accent)]/50 rounded p-2 text-xs">
              <label className="flex items-center justify-between gap-2">
                <span className="text-[var(--ink-muted)]">Manual AV (x):</span>
                <CompactNumInput
                  min={0}
                  showZero
                  value={manualAvTotal}
                  onChange={(n) => setManualAvTotal(Math.max(0, n))}
                  className="w-20 bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-[var(--accent)]"
                />
              </label>
              <label className="flex items-center justify-between gap-2">
                <span className="text-[var(--ink-muted)]">BluntStop (y):</span>
                <CompactNumInput
                  min={0}
                  showZero
                  value={manualAvBlunt}
                  onChange={(n) => setManualAvBlunt(Math.max(0, n))}
                  className="w-20 bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-[var(--accent)]"
                />
              </label>
            </div>
          )}

          {/* Affected Stats Picker */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-line)] text-[11px]">
            <span className="text-[var(--ink-muted)] mr-1">Apply Impairments to ({hitRes.location.region.toUpperCase()}):</span>
            {ST_IMPAIR_STATS.map((st) => {
              const active = targetStats.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    const next = active
                      ? targetStats.filter((x) => x !== st)
                      : [...targetStats, st];
                    setApplyStatsOverride(next);
                  }}
                  className={`px-2 py-0.5 rounded border font-mono text-[10px] ${
                    active
                      ? 'bg-[var(--danger)]/12 border-[var(--danger)]/50 text-[var(--danger)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>
        </div>

        {/* Resolution Output & Apply Card */}
        <div className="xl:col-span-5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[var(--accent)]" />
                Hit Resolution Breakdown
              </span>
              <span className="text-[11px] font-mono text-[var(--accent)]">
                AV {hitRes.armorUsed.avTotal}/{hitRes.armorUsed.avBlunt}
              </span>
            </div>

            <div className="text-[11px] text-[var(--ink-main)] space-y-1 bg-[var(--bg-well)] border border-[var(--border-line)] rounded p-2.5 font-mono">
              <div className="text-[var(--ink-muted)] truncate">
                Armor: {hitRes.armorUsed.layers.length > 0 ? hitRes.armorUsed.layers.join(' + ') : 'Unarmored (0/0)'}
              </div>
              <div>
                vs Armor: <span className="text-[var(--ink-main)]">{hitRes.dmgVsArmor}</span> → Stopped (y):{' '}
                <span className="text-[var(--ok)]">{hitRes.stoppedByBlunt}</span> · Blunted:{' '}
                <span className="text-[var(--warn)]">
                  {hitRes.bluntedPoints} {hitRes.bluntedClass ? `(Type ${hitRes.bluntedClass})` : '(>V = 0)'}
                </span>
              </div>
              <div>
                Penetrated: <span className="text-[var(--danger)]">{hitRes.penetratedRaw}</span>
                {specialAmmo !== 'standard' && (
                  <> → After-Pen ({ST_SPECIAL_AMMO_INFO[specialAmmo].afterPen}x): <span className="text-[var(--danger)]">{hitRes.penetratedAfterAmmo}</span></>
                )}
                {hitRes.locationMultApplied > 1 && hitRes.penetratedAfterAmmo > hitRes.locationThresholdApplied && (
                  <> → Loc x{hitRes.locationMultApplied} (&gt;{hitRes.locationThresholdApplied}): <span className="text-[var(--danger)] font-bold">{hitRes.penetratedMultiplied}</span></>
                )}
              </div>
              <div className="pt-1 border-t border-[var(--border-line)] flex items-center justify-between">
                <span>
                  Lethal BP Taken: <strong className="text-[var(--danger)]">{hitRes.totalBpTaken}</strong>{' '}
                  <span className="text-[var(--ink-muted)]">
                    (DL {hitRes.bpUmc.damageLevel}{hitRes.bpUmc.scaleFactorK > 1 ? ` · k=${hitRes.bpUmc.scaleFactorK}` : ''})
                  </span>
                </span>
                <span>
                  Bruise BR Taken: <strong className="text-[var(--warn)]">{hitRes.totalBrTaken}</strong>{' '}
                  <span className="text-[var(--ink-muted)]">
                    (DL {hitRes.brUmc.damageLevel}{hitRes.brUmc.scaleFactorK > 1 ? ` · k=${hitRes.brUmc.scaleFactorK}` : ''})
                  </span>
                </span>
              </div>
            </div>

            {/* Lethal Result Box */}
            <div className="rounded-lg border border-[var(--danger)]/50 bg-[var(--danger)]/12 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--danger)]">Lethal (BP) Effect</span>
                {hitRes.lethalEffect ? (
                  <span className="font-mono text-[11px] text-[var(--danger)]">
                    Row {hitRes.lethalEffect.effectiveRow} / Col {hitRes.lethalEffect.effectiveCol} (Shift {hitRes.lethalEffect.totalColShift >= 0 ? `+${hitRes.lethalEffect.totalColShift}` : hitRes.lethalEffect.totalColShift})
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--ink-muted)]">None (0 BP)</span>
                )}
              </div>
              {hitRes.lethalEffect && (
                <div className="mt-1">
                  <div className="text-sm font-mono font-bold text-[var(--danger)]">{hitRes.lethalEffect.code}</div>
                  <div className="text-[11px] text-[var(--danger)]">{hitRes.lethalEffect.summary}</div>
                </div>
              )}
            </div>

            {/* Bruise Result Box */}
            <div className="rounded-lg border border-[var(--warn)]/50 bg-[var(--warn)]/12 p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--warn)]">Bruise (BR) Effect <span className="text-[10px] font-normal text-[var(--warn)]">(no E/F/B)</span></span>
                {hitRes.bruiseEffect ? (
                  <span className="font-mono text-[11px] text-[var(--warn)]">
                    Row {hitRes.bruiseEffect.effectiveRow} / Col {hitRes.bruiseEffect.effectiveCol}
                  </span>
                ) : (
                  <span className="text-[11px] text-[var(--ink-muted)]">None (0 BR)</span>
                )}
              </div>
              {hitRes.bruiseEffect && (
                <div className="mt-1">
                  <div className="text-sm font-mono font-bold text-[var(--warn)]">{hitRes.bruiseEffect.code}</div>
                  <div className="text-[11px] text-[var(--warn)]">{hitRes.bruiseEffect.summary}</div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyHitToCharacter}
            className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 shadow"
          >
            <Plus className="w-4 h-4" /> Apply Hit &amp; Log Effects to {character.name || 'Operative'}
          </button>
        </div>
      </div>

      {/* Active Trauma Conditions, Eventually Fatal & Permanent Damage Checks */}
      <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
          <h3 className="text-sm font-bold text-[var(--warn)] flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-[var(--danger)]" />
            Active Trauma Conditions, Stabilization (p. 66), &amp; Permanent Damage (p. 60)
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[var(--ink-muted)]">
              Current WIL: <strong className="text-[var(--accent)] font-mono">{wilNow}</strong>
            </span>
            <label className="flex items-center gap-1 text-[var(--ink-muted)]">
              Med Margin:
              <CompactNumInput
                min={0}
                max={20}
                showZero
                value={stabMargin}
                onChange={(n) => setStabMargin(Math.max(0, n))}
                className="w-12 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-1.5 py-0.5 text-center font-mono text-[var(--ok)]"
              />
            </label>
            <label className="flex items-center gap-1 text-[var(--ink-muted)]">
              MedTech TL:
              <CompactNumInput
                min={1}
                max={20}
                fallback={10}
                showZero
                value={permMedTL}
                onChange={(n) => setPermMedTL(Math.max(1, n))}
                className="w-12 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-1.5 py-0.5 text-center font-mono text-[var(--accent)]"
              />
            </label>
            {(character.activeConditions || []).length > 0 && (
              <button
                type="button"
                onClick={() => onUpdateInPlay((prev) => ({ ...prev, activeConditions: [] }))}
                className="px-2 py-0.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] border border-[var(--border-line)]"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {(character.activeConditions || []).length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] italic">
            No active Stun, Daze, Unconscious, Out of It, Eventually Fatal, or Permanent Damage alerts.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {(character.activeConditions || []).map((cond) => {
              const wilTarget = cond.wilPenalty !== undefined ? Math.max(1, wilNow - cond.wilPenalty) : null;
              const isFatal = cond.kind === 'fatal';
              const isEf = cond.kind === 'eventually_fatal';
              const isPerm = cond.kind === 'permanent_damage';
              return (
                <div
                  key={cond.id}
                  className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                    isFatal
                      ? 'border-[var(--danger)]/50 bg-[var(--danger)]/12'
                      : isEf
                        ? cond.efStabilized
                          ? 'border-[var(--ok)]/50 bg-[var(--ok)]/12'
                          : 'border-[var(--danger)]/50 bg-[var(--danger)]/12'
                        : isPerm
                          ? 'border-[var(--accent-sec)]/50 bg-[var(--accent-sec-soft)]'
                          : 'border-[var(--warn)]/50 bg-[var(--warn)]/12'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                        {isFatal && <Skull className="w-3.5 h-3.5 text-[var(--danger)]" />}
                        {isEf && <Stethoscope className="w-3.5 h-3.5 text-[var(--danger)]" />}
                        {cond.label}
                      </div>
                      {cond.durationNote && (
                        <div className="text-[11px] text-[var(--ink-main)] mt-0.5">{cond.durationNote}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateInPlay((prev) => ({
                          ...prev,
                          activeConditions: (prev.activeConditions || []).filter((c) => c.id !== cond.id),
                        }))
                      }
                      className="text-[var(--ink-muted)] hover:text-[var(--danger)] p-0.5"
                      title="Dismiss condition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* WIL Check Helper */}
                  {wilTarget !== null && (
                    <div className="flex items-center justify-between bg-[var(--bg-well)] rounded px-2 py-1 text-[11px]">
                      <span className="text-[var(--ink-main)]">
                        WIL Target: <strong className="font-mono text-[var(--accent)]">{wilTarget}</strong>{' '}
                        <span className="text-[var(--ink-muted)]">({wilNow} WIL - {cond.wilPenalty})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const r = Math.floor(Math.random() * 20) + 1;
                          const ok = r === 1 || (r !== 20 && r <= wilTarget);
                          onNotify(
                            `WIL Check (${cond.label}): Rolled ${r} vs ${wilTarget} → ${ok ? 'PASSED (Resist/Recover!)' : 'FAILED'}`
                          );
                        }}
                        className="px-2 py-0.5 rounded bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/50 text-[var(--accent)] font-semibold"
                      >
                        Roll 1d20
                      </button>
                    </div>
                  )}

                  {/* Eventually Fatal Countdown & Stabilization */}
                  {isEf && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between bg-[var(--bg-well)] rounded px-2 py-1 text-[11px] font-mono">
                        <span>
                          Col <strong className="text-[var(--danger)]">E{cond.efCol}</strong> (1d10={cond.efRoll}) →{' '}
                          <strong className={cond.efStabilized ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}>
                            {cond.efCountdown}
                          </strong>
                        </span>
                        {cond.efShaded && !cond.efStabilized && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--danger)]/12 text-[var(--danger)] font-sans font-semibold">
                            SHADED (No First Aid)
                          </span>
                        )}
                      </div>
                      {!cond.efStabilized && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={Boolean(cond.efShaded)}
                            onClick={() => handleStabilizeCondition(cond, 'first_aid')}
                            className="flex-1 px-2 py-1 rounded bg-[var(--ok)]/12 hover:bg-[var(--ok)]/12 disabled:opacity-40 border border-[var(--ok)]/50 text-[var(--ok)] text-[11px]"
                          >
                            First Aid (+{stabMargin * 2} cols)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStabilizeCondition(cond, 'medicine')}
                            className="flex-1 px-2 py-1 rounded bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/50 text-[var(--accent)] text-[11px]"
                          >
                            Medicine (+{stabMargin * 4} cols)
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Permanent Damage Check */}
                  {isPerm && (
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between bg-[var(--bg-well)] rounded px-2 py-1 text-[11px]">
                        <span className="text-[var(--accent-sec)]">
                          TL{permMedTL} Mod: <strong>{permMedTL > 10 ? `-${(permMedTL - 10) * 5}` : '0'}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const r = Math.floor(Math.random() * 20) + 1;
                            const res = rollPermanentDamageCheck(cond.permRow || 12, permMedTL, r);
                            setPermRollReport((p) => ({ ...p, [cond.id]: res.note }));
                            onNotify(res.note);
                          }}
                          className="px-2 py-0.5 rounded bg-[var(--accent-sec-soft)] hover:bg-[var(--accent-sec)]/20 border border-[var(--accent-sec)]/50 text-[var(--accent-sec)] font-semibold"
                        >
                          Roll 1d20 Check
                        </button>
                      </div>
                      {permRollReport[cond.id] && (
                        <div className="text-[11px] text-[var(--accent-sec)] font-mono px-1">
                          {permRollReport[cond.id]}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Row: Dual Impairments Matrix + Stamina/Recovery Calculator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Dual Impairments Matrix (p. 122) */}
        <div className="xl:col-span-7 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
            <div>
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[var(--danger)]" />
                Impairments Matrix (SpaceTime p. 122)
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Tracks Lethal (BP, days) &amp; Bruise (BR, hours) separately. Regions at ≤ -20 are flagged UNUSABLE.
              </p>
            </div>
            <div className="flex items-center gap-1">
              {(['combined', 'lethal', 'bruise'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMatrixMode(m)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                    matrixMode === m
                      ? m === 'lethal'
                        ? 'bg-[var(--danger)]/12 border-[var(--danger)]/50 text-[var(--danger)]'
                        : m === 'bruise'
                          ? 'bg-[var(--warn)]/12 border-[var(--warn)]/50 text-[var(--warn)]'
                          : 'bg-[var(--accent-soft)] border-[var(--accent)]/50 text-[var(--accent)]'
                      : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  {m === 'combined' ? 'Combined' : m === 'lethal' ? 'Lethal (BP)' : 'Bruise (BR)'}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateInPlay((prev) => ({
                    ...prev,
                    lethalImpairments: createEmptyImpairments(),
                    bruiseImpairments: createEmptyImpairments(),
                    impairments: createEmptyImpairments(),
                    brokenLocations: { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false },
                  }))
                }
                className="px-2 py-1 rounded text-[11px] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ink-main)]"
                title="Clear all impairments and broken bones"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-line)] text-[10px] uppercase text-[var(--ink-muted)]">
                  <th className="text-left py-1.5 px-1.5">Region / Status</th>
                  {ST_IMPAIR_STATS.map((st) => (
                    <th key={st} className="text-center py-1.5 px-1 font-mono">
                      {st}
                    </th>
                  ))}
                  <th className="text-center py-1.5 px-1">Broken (4x)</th>
                </tr>
              </thead>
              <tbody>
                {ST_IMPAIR_LOCS.map((loc) => {
                  const isUnusable = derived.unusableLocations[loc.key];
                  const isBroken = Boolean(character.brokenLocations?.[loc.key]);
                  return (
                    <tr
                      key={loc.key}
                      className={`border-b border-[var(--border-line)] ${
                        isUnusable ? 'bg-[var(--danger)]/12' : ''
                      }`}
                    >
                      <td className="py-1 px-1.5 font-semibold text-[var(--ink-main)] whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{loc.label}</span>
                          {isUnusable && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-red-600 text-white font-bold">
                              UNUSABLE
                            </span>
                          )}
                        </div>
                      </td>
                      {ST_IMPAIR_STATS.map((st) => {
                        const lVal = character.lethalImpairments?.[loc.key]?.[st] || 0;
                        const bVal = character.bruiseImpairments?.[loc.key]?.[st] || 0;
                        const cVal = lVal + bVal;
                        if (matrixMode === 'combined') {
                          return (
                            <td key={st} className="py-1 px-1 text-center font-mono">
                              <span
                                className={
                                  cVal <= -20
                                    ? 'text-[var(--danger)] font-bold'
                                    : cVal < 0
                                      ? 'text-[var(--danger)] font-semibold'
                                      : 'text-[var(--ink-muted)]'
                                }
                                title={`Lethal: ${lVal}, Bruise: ${bVal}`}
                              >
                                {cVal}
                              </span>
                              {(lVal < 0 || bVal < 0) && (
                                <div className="text-[9px] text-[var(--ink-muted)] leading-none">
                                  {lVal}/{bVal}
                                </div>
                              )}
                            </td>
                          );
                        }
                        const curVal = matrixMode === 'lethal' ? lVal : bVal;
                        return (
                          <td key={st} className="py-1 px-1 text-center">
                            <CompactNumInput
                              max={0}
                              showZero
                              value={curVal}
                              onChange={(n) =>
                                handleEditMatrixCell(matrixMode, loc.key, st, n)
                              }
                              className={`w-12 bg-[var(--bg-well)] border rounded px-1 py-0.5 text-center font-mono text-xs ${
                                matrixMode === 'lethal'
                                  ? 'border-[var(--danger)]/50 text-[var(--danger)]'
                                  : 'border-[var(--warn)]/50 text-[var(--warn)]'
                              }`}
                            />
                          </td>
                        );
                      })}
                      <td className="py-1 px-1 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateInPlay((prev) => ({
                              ...prev,
                              brokenLocations: {
                                ...(prev.brokenLocations || { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false }),
                                [loc.key]: !prev.brokenLocations?.[loc.key],
                              },
                            }))
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10px] inline-flex items-center gap-1 ${
                            isBroken
                              ? 'bg-[var(--warn)]/12 border-[var(--warn)]/50 text-[var(--warn)] font-bold'
                              : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                          }`}
                          title="Broken bone: first 1 pt of lethal impairment takes 4x time to heal (p. 62)"
                        >
                          <Bone className="w-3 h-3" /> {isBroken ? 'BROKEN' : 'OK'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[var(--bg-well)] font-bold">
                  <td
                    className="py-1.5 px-1.5 text-[var(--ink-main)]"
                    title="Head/Torso/All apply globally via UMC; Arm/Leg wounds are localized to actions using that limb (Legs also impair RUN)"
                  >
                    GLOBAL (H/T/A)
                  </td>
                  {ST_IMPAIR_STATS.map((st) => (
                    <td
                      key={st}
                      className={`py-1.5 px-1 text-center font-mono ${
                        derived.globalImpairments[st] < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'
                      }`}
                      title={`Global (Head+Torso+All): ${derived.globalImpairments[st]} · All-region sum: ${derived.impairmentTotals[st]}`}
                    >
                      {derived.globalImpairments[st]}
                    </td>
                  ))}
                  <td
                    className="py-1.5 px-1 text-center text-[10px] text-[var(--ink-muted)]"
                    title="Global Skill UMC + Drug Impairment + Stamina Loss (localized limb wounds apply only to that limb)"
                  >
                    Global Skill: <span className="font-mono text-[var(--danger)]">{derived.totalSkillPenalty}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Stamina/Exertion Loss & Recovery Table (pp. 27, 67) */}
        <div className="xl:col-span-5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="border-b border-[var(--border-line)] pb-2">
            <h3 className="text-sm font-bold text-[var(--ok)] flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Stamina Loss &amp; Recovery Table (pp. 27, 67)
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Stamina Loss applies -1 per point to STA, STR, &amp; all Skills. Recovers 1 pt / 15m rest (1h active-rest).
            </p>
          </div>

          {/* Stamina Loss & Drug Impairment */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-lg border border-[var(--warn)]/50 bg-[var(--bg-well)] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--warn)]">Stamina Loss</span>
                <span className="font-mono text-xs text-[var(--warn)]">-{character.staminaLoss || 0}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInPlay((p) => ({ ...p, staminaLoss: Math.max(0, (p.staminaLoss || 0) - 1) }))
                  }
                  className="flex-1 py-1 rounded bg-[var(--ok)]/12 hover:bg-[var(--ok)]/12 border border-[var(--ok)]/50 text-[var(--ok)] text-[11px]"
                >
                  -1 Recover
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInPlay((p) => ({ ...p, staminaLoss: (p.staminaLoss || 0) + 1 }))
                  }
                  className="flex-1 py-1 rounded bg-[var(--warn)]/12 hover:bg-[var(--warn)]/20 border border-[var(--warn)]/50 text-[var(--warn)] text-[11px]"
                >
                  +1 Failed STA
                </button>
              </div>
              {derived.exhausted && (
                <div className="text-[10px] text-[var(--danger)] flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> EXHAUSTED (0 STA)
                </div>
              )}
            </div>

            <div className="rounded-lg border border-[var(--accent-sec)]/50 bg-[var(--bg-well)] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--accent-sec)]">Drug Impair</span>
                <span className="font-mono text-xs text-[var(--accent-sec)]">-{character.drugImpairment || 0}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInPlay((p) => ({ ...p, drugImpairment: Math.max(0, (p.drugImpairment || 0) - 1) }))
                  }
                  className="flex-1 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ink-main)] text-[11px]"
                >
                  -1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateInPlay((p) => ({ ...p, drugImpairment: (p.drugImpairment || 0) + 1 }))
                  }
                  className="flex-1 py-1 rounded bg-[var(--accent-sec-soft)] hover:bg-[var(--accent-sec-soft)] border border-[var(--accent-sec)]/50 text-[var(--accent-sec)] text-[11px]"
                >
                  +1 Drug
                </button>
              </div>
              <div className="text-[10px] text-[var(--ink-muted)]">Clears 1/10th max effect/hr</div>
            </div>
          </div>

          {/* Care Condition Controls */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Care Condition (p. 67)</span>
              <select
                value={careCondition}
                onChange={(e) => setCareCondition(e.target.value as STCareCondition)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs text-[var(--ink-main)]"
              >
                <option value="poor">Poor (-10 CON)</option>
                <option value="fair">Fair (-5 CON)</option>
                <option value="average">Average (+0 CON)</option>
                <option value="trained">Trained Care (+Skill)</option>
                <option value="hospital">Hospital (+5 / min CON 20)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Activity Level</span>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as STActivityLevel)}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs text-[var(--ink-main)]"
              >
                <option value="resting">Resting / Bedrest (1x)</option>
                <option value="moderate">Moderate Activity (½ rate / 2x time)</option>
                <option value="strenuous">Strenuous Activity (⅓ rate / 3x time)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-[var(--ink-muted)]">Medical Tech Level (TL-10)</span>
              <CompactNumInput
                min={1}
                max={20}
                fallback={10}
                showZero
                value={recoveryTL}
                onChange={(n) => setRecoveryTL(Math.max(1, n))}
                className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-xs text-[var(--accent)]"
              />
            </label>

            {careCondition === 'trained' ? (
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-[var(--ink-muted)]">Caregiver Med/FA Skill</span>
                <CompactNumInput
                  min={0}
                  max={30}
                  showZero
                  value={trainedSkill}
                  onChange={(n) => setTrainedSkill(Math.max(0, n))}
                  className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-xs text-[var(--ok)]"
                />
              </label>
            ) : (
              <div className="flex flex-col justify-end">
                <div className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-[11px] font-mono text-[var(--ok)]">
                  Eff CON: <strong>{recovery.effectiveCon}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Recovery Times Readout */}
          <div className="rounded-lg bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 text-[11px] font-mono space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--danger)]">Lethal (BP):</span>
              <span className="text-[var(--ink-main)]">
                {recovery.lethalDaysPerPoint}d/pt · Full: <strong>{healingSummary.lethalFullDays}d</strong>
                {healingSummary.maxLethalBroken ? ` (incl. ${recovery.brokenFirstPointDays}d broken)` : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--warn)]">Bruise (BR):</span>
              <span className="text-[var(--ink-main)]">
                {recovery.bruiseHoursPerPoint}h/pt · Full: <strong>{healingSummary.bruiseFullHours}h</strong>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--accent)]">Stamina:</span>
              <span className="text-[var(--ink-main)]">
                {recovery.staminaMinutesPerPoint}m/pt · Full: <strong>{healingSummary.staminaFullMin}m</strong>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--accent-sec)]">Drugs:</span>
              <span className="text-[var(--ink-muted)]">{recovery.drugStepNote}</span>
            </div>
          </div>

          {/* Pass Time / Heal Step Buttons */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
              Pass Time / Heal Step
            </div>
            <div className="grid grid-cols-5 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => handlePassTimeHeal('15m')}
                className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--accent)] font-semibold"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => handlePassTimeHeal('1h')}
                className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--warn)] font-semibold"
              >
                +1 hr
              </button>
              <button
                type="button"
                onClick={() => handlePassTimeHeal('1d')}
                className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ok)] font-semibold"
              >
                +1 day
              </button>
              <button
                type="button"
                onClick={() => handlePassTimeHeal('1w')}
                className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ok)] font-semibold"
              >
                +1 wk
              </button>
              <button
                type="button"
                onClick={() => handlePassTimeHeal('step')}
                className="py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold"
                title="Heal 1 step across Stamina, Bruise, Lethal & Drug impairments"
              >
                1 Step
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
