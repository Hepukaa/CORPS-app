import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Bone,
  Clock,
  Crosshair,
  Dices,
  Flame,
  HeartPulse,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Stethoscope,
  Swords,
  Trash2,
  UserCheck,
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
  calcSpaceTimeCharacter,
  createBlankSpaceTimeCharacter,
  createEmptyImpairments,
  getSTCarryState,
  stApplyUmc,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';
import {
  STActivityLevel,
  STCareCondition,
  STDamageRuleset,
  STHitSector,
  STIncomingHitResolution,
  STSpecialAmmo,
  STWeaponEffect,
  ST_HIT_LOCATIONS,
  ST_LOCATION_MODIFIERS,
  ST_SECTOR_LABELS,
  ST_SPECIAL_AMMO_INFO,
  ST_WEAPON_EFFECT_INFO,
  applySpaceTimeHitToCharacter,
  applyStabilization,
  calcRecoveryRates,
  getCharacterDamageRuleset,
  getHitLocationDef,
  lookupHitLocationByRoll,
  resolveIncomingHit,
  rollPermanentDamageCheck,
} from '../engine/spacetimeRulesEngine';

export interface STTargetCharacterOption {
  id: string;
  name: string;
  source: 'tab' | 'cloud' | 'local';
  tabId?: string;
  character: SpaceTimeCharacter;
}

interface SpaceTimeDamageRecoveryPanelProps {
  character: SpaceTimeCharacter;
  derived: STDerived;
  onUpdateInPlay: (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onNotify: (msg: string) => void;
  targetCharacters?: STTargetCharacterOption[];
  onApplyHitToTargetCharacter?: (
    target: STTargetCharacterOption,
    updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter
  ) => void;
}

const DAMAGE_CLASSES: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];
const SECTORS: STHitSector[] = ['I', 'II', 'III', 'IV', 'V', 'VI'];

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

function inferWeaponEffectFromText(name: string, notes = ''): STWeaponEffect {
  const txt = `${name} ${notes}`.toLowerCase();
  if (/flamer|flame|plasma|laser|thermal|incendiary|burn|heat|fire/.test(txt)) return 'burns';
  if (/spear|dagger|stiletto|rapier|thrust|arrow|bolt|needle|icepick|bayonet|pick|pike/.test(txt)) {
    return 'puncturing';
  }
  if (/sword|katana|knife|blade|axe|machete|cleaver|claw|slash|cut|saber|sabre/.test(txt)) {
    return 'sharp';
  }
  if (/rifle|sniper|assault|carbine|hv|gauss|rail|hyper|5\.56|7\.62|\.308|\.50/.test(txt)) {
    return 'hydrostatic';
  }
  if (/club|mace|baton|hammer|staff|punch|kick|fist|unarmed|knuckle|blackjack|maul|sap/.test(txt)) {
    return 'blunt';
  }
  return 'normal';
}

interface AttackerWeaponPreset {
  id: string;
  label: string;
  kind: 'ranged' | 'hth' | 'unarmed';
  dv: number;
  dmgClass: STDamageClass;
  effect: STWeaponEffect;
  carryTag: string;
}

export const SpaceTimeDamageRecoveryPanel: React.FC<SpaceTimeDamageRecoveryPanelProps> = ({
  character,
  derived,
  onUpdateInPlay,
  onNotify,
  targetCharacters = [],
  onApplyHitToTargetCharacter,
}) => {
  const activeRuleset = getCharacterDamageRuleset(character);
  const [panelTab, setPanelTab] = useState<'incoming' | 'deal'>('incoming');

  // ── INCOMING / MY HEALTH STATE ────────────────────────────────────────────
  const [hitLocCode, setHitLocCode] = useState<string>('11');
  const [incSector, setIncSector] = useState<STHitSector>('I');
  const [incLocModId, setIncLocModId] = useState<string>('none');
  const [incLastRollNote, setIncLastRollNote] = useState<string>('');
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

  // ── DEAL DAMAGE (TO TARGET) STATE ─────────────────────────────────────────
  const [selectedTargetId, setSelectedTargetId] = useState<string>('custom');
  const [customTargetName, setCustomTargetName] = useState<string>('Target NPC');
  const [customTargetBp, setCustomTargetBp] = useState<number>(18);
  const [customTargetBr, setCustomTargetBr] = useState<number>(30);
  const [customTargetWil, setCustomTargetWil] = useState<number>(11);
  const [customTargetAvTotal, setCustomTargetAvTotal] = useState<number>(0);
  const [customTargetAvBlunt, setCustomTargetAvBlunt] = useState<number>(0);
  const [dealOverrideArmor, setDealOverrideArmor] = useState<boolean>(false);
  const [dealManualAvTotal, setDealManualAvTotal] = useState<number>(10);
  const [dealManualAvBlunt, setDealManualAvBlunt] = useState<number>(3);

  const [selectedWeaponId, setSelectedWeaponId] = useState<string>('custom');
  const [dealRawDamage, setDealRawDamage] = useState<number>(18);
  const [dealDamageType, setDealDamageType] = useState<STDamageClass>('II');
  const [dealWeaponEffect, setDealWeaponEffect] = useState<STWeaponEffect>('normal');
  const [dealSpecialAmmo, setDealSpecialAmmo] = useState<STSpecialAmmo>('standard');
  const [dealSector, setDealSector] = useState<STHitSector>('I');
  const [dealLocModIds, setDealLocModIds] = useState<string[]>([]);
  const [dealHitLocCode, setDealHitLocCode] = useState<string>('11');
  const [dealLastRollNote, setDealLastRollNote] = useState<string>('');
  const [dealOptionalNeckX4, setDealOptionalNeckX4] = useState<boolean>(false);
  const [dealQuickResults, setDealQuickResults] = useState<boolean>(false);
  const [dealBcSharpThrust, setDealBcSharpThrust] = useState<boolean>(false);
  const [dealFlamePhase, setDealFlamePhase] = useState<number | null>(null);
  const [dealManualColShift, setDealManualColShift] = useState<number>(0);
  const [dealRollBp, setDealRollBp] = useState<number>(5);
  const [dealRollBr, setDealRollBr] = useState<number>(5);
  const [dealStatsOverride, setDealStatsOverride] = useState<STImpairStatKey[] | null>(null);
  const [dealLog, setDealLog] = useState<string[]>([]);

  // ── INCOMING RESOLUTION ───────────────────────────────────────────────────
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
        ruleset: activeRuleset,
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
      activeRuleset,
    ]
  );

  // ── ATTACKER WEAPON PRESETS (FOR DEAL DAMAGE) ─────────────────────────────
  const attackerWeapons = useMemo<AttackerWeaponPreset[]>(() => {
    const list: AttackerWeaponPreset[] = [];
    for (const w of character.rangedWeapons || []) {
      const cs = getSTCarryState(w);
      if (cs === 'stowed') continue;
      const live = derived.rangedWeaponStats[w.id];
      const dv = live ? live.effectiveDv : w.dv;
      list.push({
        id: `rng:${w.id}`,
        label: `${w.name || 'Ranged Weapon'} (DV ${dv} Type ${w.dmgClass}${w.caliber ? ` · ${w.caliber}` : ''})`,
        kind: 'ranged',
        dv,
        dmgClass: w.dmgClass,
        effect: inferWeaponEffectFromText(w.name, `${w.caliber} ${w.notes || ''}`),
        carryTag: cs === 'equipped' ? 'Equipped' : 'Carried',
      });
    }
    for (const w of character.hthWeapons || []) {
      const cs = getSTCarryState(w);
      if (cs === 'stowed') continue;
      const live = derived.hthWeaponStats[w.id];
      const dv1 = live ? live.effectiveDv : w.dv;
      const mode1Name = w.modeLabels ? w.modeLabels.split('/')[0]?.trim() : '';
      list.push({
        id: `hth1:${w.id}`,
        label: `${w.name || 'HTH Weapon'}${mode1Name ? ` [${mode1Name}]` : ''} (DV ${dv1} Type ${w.dmgClass}${live?.gripMod ? `, grip ${live.gripMod > 0 ? '+' : ''}${live.gripMod}` : ''})`,
        kind: 'hth',
        dv: dv1,
        dmgClass: w.dmgClass,
        effect: inferWeaponEffectFromText(`${w.name} ${mode1Name}`, w.notes || ''),
        carryTag: cs === 'equipped' ? 'Equipped' : 'Carried',
      });
      if (w.dvSecondary !== undefined && w.dmgClassSecondary) {
        const dv2 = live?.effectiveDvSecondary ?? w.dvSecondary;
        const mode2Name = w.modeLabels ? w.modeLabels.split('/')[1]?.trim() || 'Secondary' : 'Secondary';
        list.push({
          id: `hth2:${w.id}`,
          label: `${w.name || 'HTH Weapon'} [${mode2Name}] (DV ${dv2} Type ${w.dmgClassSecondary})`,
          kind: 'hth',
          dv: dv2,
          dmgClass: w.dmgClassSecondary,
          effect: inferWeaponEffectFromText(`${w.name} ${mode2Name}`, w.notes || ''),
          carryTag: cs === 'equipped' ? 'Equipped' : 'Carried',
        });
      }
    }
    list.push({
      id: 'unarmed:punch',
      label: `Unarmed Punch (DV ${derived.punchDv} Type ${derived.punchClass})`,
      kind: 'unarmed',
      dv: derived.punchDv,
      dmgClass: derived.punchClass,
      effect: 'blunt',
      carryTag: 'Unarmed',
    });
    list.push({
      id: 'unarmed:kick',
      label: `Unarmed Kick (DV ${derived.kickDv} Type ${derived.kickClass})`,
      kind: 'unarmed',
      dv: derived.kickDv,
      dmgClass: derived.kickClass,
      effect: 'blunt',
      carryTag: 'Unarmed',
    });
    return list;
  }, [character.rangedWeapons, character.hthWeapons, derived]);

  const handleSelectAttackerWeapon = (id: string) => {
    setSelectedWeaponId(id);
    if (id === 'custom') return;
    const found = attackerWeapons.find((w) => w.id === id);
    if (!found) return;
    setDealRawDamage(found.dv);
    setDealDamageType(found.dmgClass);
    setDealWeaponEffect(found.effect);
    if (found.kind !== 'ranged') {
      setDealSpecialAmmo('standard');
    }
  };

  // ── DEAL DAMAGE TARGET & RESOLUTION ───────────────────────────────────────
  const selectedTargetOption = useMemo(
    () => (selectedTargetId === 'custom' ? null : targetCharacters.find((t) => t.id === selectedTargetId) || null),
    [selectedTargetId, targetCharacters]
  );

  const syntheticCustomChar = useMemo<SpaceTimeCharacter>(() => {
    const blank = createBlankSpaceTimeCharacter();
    blank.name = customTargetName.trim() || 'Target NPC';
    blank.skillCostMode = character.skillCostMode;
    blank.attrs.WIL.base = Math.max(1, customTargetWil);
    return blank;
  }, [customTargetName, customTargetWil, character.skillCostMode]);

  const targetCharForCalc = selectedTargetOption ? selectedTargetOption.character : syntheticCustomChar;

  const targetDerivedForCalc = useMemo<STDerived>(() => {
    const d = calcSpaceTimeCharacter(targetCharForCalc);
    if (!selectedTargetOption) {
      return {
        ...d,
        bodyPoints: Math.max(1, customTargetBp),
        bruisePoints: Math.max(1, customTargetBr),
        effectiveAttrs: {
          ...d.effectiveAttrs,
          WIL: Math.max(1, customTargetWil),
        },
      };
    }
    return d;
  }, [targetCharForCalc, selectedTargetOption, customTargetBp, customTargetBr, customTargetWil]);

  const dealRuleset: STDamageRuleset = selectedTargetOption
    ? getCharacterDamageRuleset(selectedTargetOption.character)
    : activeRuleset;

  const dealHitDef = useMemo(() => getHitLocationDef(dealHitLocCode), [dealHitLocCode]);
  const dealTargetStats = dealStatsOverride ?? dealHitDef.affectedStats;

  const dealHitRes = useMemo<STIncomingHitResolution>(() => {
    const overrideArmor = !selectedTargetOption
      ? { avTotal: customTargetAvTotal, avBlunt: customTargetAvBlunt }
      : dealOverrideArmor
        ? { avTotal: dealManualAvTotal, avBlunt: dealManualAvBlunt }
        : null;

    return resolveIncomingHit(targetCharForCalc, targetDerivedForCalc, {
      hitLocationCode: dealHitLocCode,
      rawDamage: dealRawDamage,
      damageType: dealDamageType,
      weaponEffect: dealWeaponEffect,
      specialAmmo: dealSpecialAmmo,
      optionalNeckX4: dealOptionalNeckX4,
      quickResults: dealQuickResults,
      ballisticClothSharpThrust: dealBcSharpThrust,
      flamePhase: dealFlamePhase,
      overrideArmor,
      manualColShift: dealManualColShift,
      rollBp: dealRollBp,
      rollBr: dealRollBr,
      medTechTL: permMedTL,
      ruleset: dealRuleset,
    });
  }, [
    targetCharForCalc,
    targetDerivedForCalc,
    selectedTargetOption,
    customTargetAvTotal,
    customTargetAvBlunt,
    dealOverrideArmor,
    dealManualAvTotal,
    dealManualAvBlunt,
    dealHitLocCode,
    dealRawDamage,
    dealDamageType,
    dealWeaponEffect,
    dealSpecialAmmo,
    dealOptionalNeckX4,
    dealQuickResults,
    dealBcSharpThrust,
    dealFlamePhase,
    dealManualColShift,
    dealRollBp,
    dealRollBr,
    permMedTL,
    dealRuleset,
  ]);

  // ── RECOVERY CALCULATIONS ─────────────────────────────────────────────────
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

  // ── HANDLERS ──────────────────────────────────────────────────────────────
  const handleSelectHitLoc = (code: string) => {
    setHitLocCode(code);
    setApplyStatsOverride(null);
  };

  const handleRollIncomingLoc = (die: 'd100' | 'd20') => {
    const raw = Math.floor(Math.random() * (die === 'd20' ? 20 : 100)) + 1;
    const modIds = incLocModId !== 'none' ? [incLocModId] : [];
    const res = lookupHitLocationByRoll(raw, die, incSector, modIds);
    handleSelectHitLoc(res.location.code);
    const modText = res.totalMod !== 0 ? ` ${res.totalMod > 0 ? `+${res.totalMod}` : res.totalMod} = ${res.modifiedRoll}` : '';
    const note = `${die === 'd20' ? '1d20' : 'd%'} Sector ${incSector}: rolled ${res.rawRoll}${modText} → #${res.location.rollNum} ${res.location.name}`;
    setIncLastRollNote(note);
    onNotify(note);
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
    onUpdateInPlay((prev) => applySpaceTimeHitToCharacter(prev, hitRes, targetStats));
    onNotify(`Applied hit to ${hitRes.location.name}: Lethal ${lEff?.code ?? '0'} / Bruise ${bEff?.code ?? '0'}`);
  };

  const handleRollDealLoc = (die: 'd100' | 'd20') => {
    const raw = Math.floor(Math.random() * (die === 'd20' ? 20 : 100)) + 1;
    const res = lookupHitLocationByRoll(raw, die, dealSector, dealLocModIds);
    setDealHitLocCode(res.location.code);
    setDealStatsOverride(null);
    const modText = res.totalMod !== 0 ? ` ${res.totalMod > 0 ? `+${res.totalMod}` : res.totalMod} = ${res.modifiedRoll}` : '';
    const note = `${die === 'd20' ? '1d20' : 'd%'} Sector ${dealSector}: rolled ${res.rawRoll}${modText} → #${res.location.rollNum} ${res.location.name}`;
    setDealLastRollNote(note);
    onNotify(note);
  };

  const handleRollDealDamageDice = () => {
    const r1 = Math.floor(Math.random() * 10) + 1;
    const r2 = Math.floor(Math.random() * 10) + 1;
    setDealRollBp(r1);
    setDealRollBr(r2);
    onNotify(`Target Damage Table Rolls: Lethal 1d10 = ${r1}, Bruise 1d10 = ${r2}`);
  };

  const handleApplyHitToTarget = () => {
    const lEff = dealHitRes.lethalEffect;
    const bEff = dealHitRes.bruiseEffect;
    if (!lEff && !bEff) {
      onNotify('No penetrating or blunted damage reached the target.');
      return;
    }
    const targetName = selectedTargetOption ? selectedTargetOption.name : customTargetName.trim() || 'Target NPC';
    const summaryLine = `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — ${character.name || 'Attacker'} → ${targetName} (${dealHitRes.location.name}, DV ${dealRawDamage} Type ${dealDamageType}): BP ${dealHitRes.totalBpTaken} [${lEff?.code ?? '0'}] / BR ${dealHitRes.totalBrTaken} [${bEff?.code ?? '0'}]`;

    if (selectedTargetOption && onApplyHitToTargetCharacter) {
      onApplyHitToTargetCharacter(selectedTargetOption, (prev) =>
        applySpaceTimeHitToCharacter(prev, dealHitRes, dealTargetStats)
      );
      setDealLog((prev) => [`[APPLIED] ${summaryLine}`, ...prev].slice(0, 12));
      onNotify(`Applied injury to ${targetName} (${dealHitRes.location.name}): Lethal ${lEff?.code ?? '0'} / Bruise ${bEff?.code ?? '0'}`);
    } else {
      setDealLog((prev) => [`[LOGGED] ${summaryLine}`, ...prev].slice(0, 12));
      onNotify(`Logged hit vs ${targetName}: Lethal ${lEff?.code ?? '0'} / Bruise ${bEff?.code ?? '0'}`);
    }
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
        drugHealed =
          Math.floor(hours) > 0 && prev.drugImpairment > 0
            ? Math.max(1, Math.ceil(prev.drugImpairment * 0.1 * Math.floor(hours)))
            : 0;
      }

      for (const loc of ST_IMPAIR_LOCS) {
        if (bruisePts > 0) {
          for (const st of ST_IMPAIR_STATS) {
            if (nextBruise[loc.key][st] < 0) {
              nextBruise[loc.key][st] = Math.min(0, nextBruise[loc.key][st] + bruisePts);
            }
          }
        }
        let effLethalHeal = lethalPts;
        if (nextBroken[loc.key]) {
          if (preset === 'step') {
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

  const renderResolutionBreakdown = (
    res: STIncomingHitResolution,
    ammoKey: STSpecialAmmo,
    targetWil: number
  ) => {
    const ammoDef = ST_SPECIAL_AMMO_INFO[ammoKey];
    const lEff = res.lethalEffect;
    const bEff = res.bruiseEffect;
    const lShockMod = lEff?.unconsciousMod ?? lEff?.outOfItMod ?? lEff?.stunMod ?? null;
    const bShockMod = bEff?.unconsciousMod ?? bEff?.outOfItMod ?? bEff?.stunMod ?? null;

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[var(--accent)]" />
            Hit Resolution ({res.ruleset === 'timelords' ? 'TimeLords 2e' : 'SpaceTime'})
          </span>
          <span className="text-[11px] font-mono text-[var(--accent)]">
            {res.location.code === 'whole' ? 'Avg AV/30: ' : 'AV '}
            {res.armorUsed.avTotal}/{res.armorUsed.avBlunt}
          </span>
        </div>

        <div className="text-[11px] text-[var(--ink-main)] space-y-1 bg-[var(--bg-well)] border border-[var(--border-line)] rounded p-2.5 font-mono">
          <div className="text-[var(--ink-muted)] truncate" title={res.armorUsed.layers.join(' + ')}>
            Armor: {res.armorUsed.layers.length > 0 ? res.armorUsed.layers.join(' + ') : 'Unarmored (0/0)'}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">
            Table: <span className="text-[var(--ink-main)] uppercase">{res.location.tableType}</span> · {res.location.modLabel}
          </div>
          {res.isUnarmored ? (
            <div>
              Unarmored Hit: Raw <span className="text-[var(--ink-main)]">{res.dmgVsArmor}</span>
              {ammoKey !== 'standard' && (
                <>
                  {' '}→ {res.ruleset === 'timelords' ? `TL Unarmored (${ammoDef.tlUnarmoredUmc >= 0 ? '+' : ''}${ammoDef.tlUnarmoredUmc} UMC)` : `Ammo (${ammoDef.afterPen}x)`}:{' '}
                  <span className="text-[var(--danger)]">{res.penetratedAfterAmmo}</span>
                </>
              )}
              {res.locationMultApplied > 1 && res.penetratedAfterAmmo > res.locationThresholdApplied && (
                <>
                  {' '}→ Loc x{res.locationMultApplied} (&gt;{res.locationThresholdApplied}):{' '}
                  <span className="text-[var(--danger)] font-bold">{res.penetratedMultiplied}</span>
                </>
              )}
            </div>
          ) : (
            <>
              <div>
                vs Armor: <span className="text-[var(--ink-main)]">{res.dmgVsArmor}</span> → Stopped (y):{' '}
                <span className="text-[var(--ok)]">{res.stoppedByBlunt}</span> · Blunted (no loc mult):{' '}
                <span className="text-[var(--warn)]">
                  {res.bluntedPoints} {res.bluntedClass ? `(Type ${res.bluntedClass})` : '(>V = 0)'}
                </span>
              </div>
              <div>
                Penetrated: <span className="text-[var(--danger)]">{res.penetratedRaw}</span>
                {ammoKey !== 'standard' && res.penetratedRaw > 0 && (
                  <>
                    {' '}→ After-Pen ({res.ruleset === 'timelords' ? `${ammoDef.tlAfterPenUmc >= 0 ? '+' : ''}${ammoDef.tlAfterPenUmc} UMC` : `${ammoDef.afterPen}x`}):{' '}
                    <span className="text-[var(--danger)]">{res.penetratedAfterAmmo}</span>
                  </>
                )}
                {res.locationMultApplied > 1 && res.penetratedAfterAmmo > res.locationThresholdApplied && (
                  <>
                    {' '}→ Loc x{res.locationMultApplied} (&gt;{res.locationThresholdApplied}):{' '}
                    <span className="text-[var(--danger)] font-bold">{res.penetratedMultiplied}</span>
                  </>
                )}
              </div>
            </>
          )}
          <div className="pt-1 border-t border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1">
            <span>
              Lethal BP: <strong className="text-[var(--danger)]">{res.totalBpTaken}</strong>{' '}
              <span className="text-[var(--ink-muted)]">
                (DL {res.bpUmc.damageLevel}{res.bpUmc.scaleFactorK > 1 ? ` · k=${res.bpUmc.scaleFactorK}` : ''})
              </span>
            </span>
            <span>
              Bruise BR: <strong className="text-[var(--warn)]">{res.totalBrTaken}</strong>{' '}
              <span className="text-[var(--ink-muted)]">
                (DL {res.brUmc.damageLevel}{res.brUmc.scaleFactorK > 1 ? ` · k=${res.brUmc.scaleFactorK}` : ''})
              </span>
            </span>
          </div>
        </div>

        {/* Lethal Result Box */}
        <div className="rounded-lg border border-[var(--danger)]/50 bg-[var(--danger)]/12 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--danger)]">Lethal (BP) Effect</span>
            {lEff ? (
              <span className="font-mono text-[11px] text-[var(--danger)]">
                {lEff.tableType === 'whole'
                  ? `Whole Body DL ${lEff.effectiveRow} (No 1d10)`
                  : `Row ${lEff.effectiveRow} / Col ${lEff.effectiveCol}`}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--ink-muted)]">None (0 BP)</span>
            )}
          </div>
          {lEff && (
            <div className="mt-1 space-y-0.5">
              <div className="text-sm font-mono font-bold text-[var(--danger)] flex flex-wrap items-center gap-1.5">
                <span>{lEff.code}</span>
                {lEff.possibleAmputation && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-700 text-white font-sans font-bold">
                    POSSIBLE AMPUTATION / LIMB SEVERED
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--danger)]">{lEff.summary}</div>
              {lShockMod !== null && !lEff.fatal && (
                <div className="text-[10.5px] font-mono text-[var(--ink-main)]">
                  Target WIL Check: ≤ <strong>{stApplyUmc(targetWil, -lShockMod)}</strong> (WIL {targetWil}, UMC −{lShockMod})
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bruise Result Box */}
        <div className="rounded-lg border border-[var(--warn)]/50 bg-[var(--warn)]/12 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--warn)]">
              Bruise (BR) Effect <span className="text-[10px] font-normal">(no E/F/B)</span>
            </span>
            {bEff ? (
              <span className="font-mono text-[11px] text-[var(--warn)]">
                {bEff.tableType === 'whole'
                  ? `Whole Body DL ${bEff.effectiveRow} (No 1d10)`
                  : `Row ${bEff.effectiveRow} / Col ${bEff.effectiveCol}`}
              </span>
            ) : (
              <span className="text-[11px] text-[var(--ink-muted)]">None (0 BR)</span>
            )}
          </div>
          {bEff && (
            <div className="mt-1 space-y-0.5">
              <div className="text-sm font-mono font-bold text-[var(--warn)]">{bEff.code}</div>
              <div className="text-[11px] text-[var(--warn)]">{bEff.summary}</div>
              {bShockMod !== null && (
                <div className="text-[10.5px] font-mono text-[var(--ink-main)]">
                  Target WIL Check: ≤ <strong>{stApplyUmc(targetWil, -bShockMod)}</strong> (WIL {targetWil}, UMC −{bShockMod})
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-Tab Switcher inside Damage & Healing */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPanelTab('incoming')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
              panelTab === 'incoming'
                ? 'bg-[var(--danger)]/15 border-[var(--danger)] text-[var(--danger)]'
                : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
            }`}
          >
            <HeartPulse className="w-3.5 h-3.5" />
            Incoming / My Health
          </button>
          <button
            type="button"
            onClick={() => setPanelTab('deal')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
              panelTab === 'deal'
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Deal Damage (To Target)
          </button>
        </div>
        <span className="text-[11px] font-mono text-[var(--ink-muted)]">
          Ruleset: <strong className="text-[var(--ink-main)]">{activeRuleset === 'timelords' ? 'TimeLords 2e (UMC ≤40)' : 'SpaceTime 1988 (UMC ≤30)'}</strong>
        </span>
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 2: DEAL DAMAGE (TO TARGET)                                  */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {panelTab === 'deal' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Left: Target + Attack Source + Hit Location & Modifiers */}
            <div className="xl:col-span-7 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3.5">
              {/* Target Selector */}
              <div className="space-y-2 border-b border-[var(--border-line)] pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--accent)] flex items-center gap-2">
                    <UserCheck className="w-4 h-4" />
                    1. Target Selection
                  </h3>
                  <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                    Target BP <strong className="text-[var(--danger)]">{targetDerivedForCalc.bodyPoints}</strong> · BR{' '}
                    <strong className="text-[var(--warn)]">{targetDerivedForCalc.bruisePoints}</strong> · WIL{' '}
                    <strong className="text-[var(--accent)]">{targetDerivedForCalc.effectiveAttrs.WIL}</strong> · CON{' '}
                    <strong className="text-[var(--ok)]">{targetDerivedForCalc.effectiveAttrs.CON}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Choose Saved/Open Character or Custom Target
                    </span>
                    <select
                      value={selectedTargetId}
                      onChange={(e) => {
                        setSelectedTargetId(e.target.value);
                        setDealOverrideArmor(false);
                      }}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      <option value="custom">Custom Target (Enter BP / BR / WIL / Armor manually)</option>
                      {targetCharacters.map((t) => {
                        const td = calcSpaceTimeCharacter(t.character);
                        return (
                          <option key={t.id} value={t.id}>
                            {t.name} [{t.source === 'tab' ? 'Open Tab' : t.source === 'cloud' ? 'Cloud' : 'Local'}] — BP {td.bodyPoints} / BR {td.bruisePoints} / WIL {td.effectiveAttrs.WIL}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                </div>

                {!selectedTargetOption ? (
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs bg-[var(--bg-well)] border border-[var(--border-line)] rounded p-2.5">
                    <label className="flex flex-col gap-0.5 col-span-2">
                      <span className="text-[10px] text-[var(--ink-muted)]">Target Name</span>
                      <input
                        type="text"
                        value={customTargetName}
                        onChange={(e) => setCustomTargetName(e.target.value)}
                        className="bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 text-xs text-[var(--ink-main)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-[var(--danger)]">BP</span>
                      <CompactNumInput
                        min={1}
                        showZero
                        value={customTargetBp}
                        onChange={(n) => setCustomTargetBp(Math.max(1, n))}
                        className="bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-xs text-[var(--danger)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-[var(--warn)]">BR</span>
                      <CompactNumInput
                        min={1}
                        showZero
                        value={customTargetBr}
                        onChange={(n) => setCustomTargetBr(Math.max(1, n))}
                        className="bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-xs text-[var(--warn)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-[var(--accent)]">WIL</span>
                      <CompactNumInput
                        min={1}
                        showZero
                        value={customTargetWil}
                        onChange={(n) => setCustomTargetWil(Math.max(1, n))}
                        className="bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-xs text-[var(--accent)]"
                      />
                    </label>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] text-[var(--ink-muted)]">Armor x / y</span>
                      <div className="flex items-center gap-1">
                        <CompactNumInput
                          min={0}
                          showZero
                          value={customTargetAvTotal}
                          onChange={(n) => setCustomTargetAvTotal(Math.max(0, n))}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-1 py-1 font-mono text-xs text-center text-[var(--accent)]"
                        />
                        <span className="text-[var(--ink-muted)]">/</span>
                        <CompactNumInput
                          min={0}
                          showZero
                          value={customTargetAvBlunt}
                          onChange={(n) => setCustomTargetAvBlunt(Math.max(0, n))}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-1 py-1 font-mono text-xs text-center text-[var(--accent)]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 text-[11px]">
                    <span className="text-[var(--ink-main)]">
                      Equipped Armor at {dealHitDef.name}:{' '}
                      <strong className="font-mono text-[var(--accent)]">
                        {dealHitRes.armorUsed.avTotal}/{dealHitRes.armorUsed.avBlunt}
                      </strong>
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dealOverrideArmor}
                        onChange={(e) => setDealOverrideArmor(e.target.checked)}
                        className="accent-indigo-500"
                      />
                      <span className="text-[var(--ink-muted)]">Override Target AV</span>
                    </label>
                  </div>
                )}

                {selectedTargetOption && dealOverrideArmor && (
                  <div className="grid grid-cols-2 gap-2 bg-[var(--bg-well)] border border-[var(--accent)]/50 rounded p-2 text-xs">
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-[var(--ink-muted)]">Override AV (x):</span>
                      <CompactNumInput
                        min={0}
                        showZero
                        value={dealManualAvTotal}
                        onChange={(n) => setDealManualAvTotal(Math.max(0, n))}
                        className="w-20 bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-[var(--accent)]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span className="text-[var(--ink-muted)]">BluntStop (y):</span>
                      <CompactNumInput
                        min={0}
                        showZero
                        value={dealManualAvBlunt}
                        onChange={(n) => setDealManualAvBlunt(Math.max(0, n))}
                        className="w-20 bg-[var(--bg-surface)] border border-[var(--border-line)] rounded px-2 py-1 font-mono text-[var(--accent)]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Attack Source */}
              <div className="space-y-2 border-b border-[var(--border-line)] pb-3">
                <h3 className="text-sm font-bold text-[var(--warn)] flex items-center gap-2">
                  <Swords className="w-4 h-4" />
                  2. Attack Source ({character.name || 'Active Character'})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Weapon / Attack Preset (auto-fills live DV with STR/2H mods)
                    </span>
                    <select
                      value={selectedWeaponId}
                      onChange={(e) => handleSelectAttackerWeapon(e.target.value)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      <option value="custom">Custom Damage Input</option>
                      {attackerWeapons.map((w) => (
                        <option key={w.id} value={w.id}>
                          [{w.carryTag}] {w.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Raw DV
                    </span>
                    <CompactNumInput
                      min={0}
                      showZero
                      value={dealRawDamage}
                      onChange={(n) => {
                        setDealRawDamage(Math.max(0, n));
                        setSelectedWeaponId('custom');
                      }}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 font-mono text-xs text-[var(--danger)]"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Damage Type
                    </span>
                    <select
                      value={dealDamageType}
                      onChange={(e) => setDealDamageType(e.target.value as STDamageClass)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      {DAMAGE_CLASSES.map((dc) => (
                        <option key={dc} value={dc}>
                          Type {dc} ({dc === 'I' ? 'All BP' : dc === 'II' ? '¼BR/¾BP' : dc === 'III' ? '½/½' : dc === 'IV' ? '¾BR/¼BP' : 'All BR'})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Weapon Effect
                    </span>
                    <select
                      value={dealWeaponEffect}
                      onChange={(e) => setDealWeaponEffect(e.target.value as STWeaponEffect)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      {(Object.keys(ST_WEAPON_EFFECT_INFO) as STWeaponEffect[]).map((k) => (
                        <option key={k} value={k}>
                          {ST_WEAPON_EFFECT_INFO[k].label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Special Ammo
                    </span>
                    <select
                      value={dealSpecialAmmo}
                      onChange={(e) => setDealSpecialAmmo(e.target.value as STSpecialAmmo)}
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
              </div>

              {/* Hit Location, Sector, Modifiers & Dice */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--danger)] flex items-center gap-2">
                    <Crosshair className="w-4 h-4" />
                    3. Hit Location, Sector &amp; Modifiers (ST p. 59 / TL pp. 47–48)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRollDealLoc('d100')}
                      className="px-2 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[11px] text-[var(--warn)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3.5 h-3.5" /> Roll d% Loc
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRollDealLoc('d20')}
                      className="px-2 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[11px] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3.5 h-3.5" /> Roll 1d20
                    </button>
                    <button
                      type="button"
                      onClick={handleRollDealDamageDice}
                      className="px-2 py-1 rounded bg-[var(--danger)]/12 hover:bg-[var(--danger)]/20 border border-[var(--danger)]/50 text-[11px] text-[var(--danger)] flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-3.5 h-3.5" /> Roll 1d10 Tables
                    </button>
                  </div>
                </div>

                {dealLastRollNote && (
                  <div className="text-[11px] font-mono text-[var(--warn)] bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1">
                    {dealLastRollNote}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Attack Sector
                    </span>
                    <select
                      value={dealSector}
                      onChange={(e) => setDealSector(e.target.value as STHitSector)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      {SECTORS.map((s) => (
                        <option key={s} value={s}>
                          {ST_SECTOR_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                      Hit Location (01–31 / Whole Body)
                    </span>
                    <select
                      value={dealHitLocCode}
                      onChange={(e) => {
                        setDealHitLocCode(e.target.value);
                        setDealStatsOverride(null);
                      }}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                    >
                      {ST_HIT_LOCATIONS.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.rollNum !== null ? `#${String(l.rollNum).padStart(2, '0')} — ` : ''}
                          {l.name} [{l.tableType.toUpperCase()} · {l.penMult > 1 ? `x${l.penMult} >${l.isNeck && dealOptionalNeckX4 ? 1 : l.penThreshold}` : 'x1'} · {l.modLabel}]
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Location Roll Modifiers Chips (ST p. 59) */}
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Location Roll Modifiers (click to toggle for d% / 1d20 roll)
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ST_LOCATION_MODIFIERS.filter((m) => m.id !== 'none').map((m) => {
                      const active = dealLocModIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setDealLocModIds((prev) =>
                              active ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                            )
                          }
                          className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${
                            active
                              ? 'bg-[var(--warn)]/15 border-[var(--warn)] text-[var(--warn)] font-semibold'
                              : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Options + Rolls */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dealQuickResults}
                      onChange={(e) => setDealQuickResults(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span className="text-[var(--ink-main)]">Quick Results (skip 1d10)</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dealOptionalNeckX4}
                      onChange={(e) => setDealOptionalNeckX4(e.target.checked)}
                      className="accent-rose-500"
                    />
                    <span className="text-[var(--ink-main)]">Optional Neck x4 (&gt;1 pt)</span>
                  </label>
                  <label className="flex items-center gap-2 bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2.5 py-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dealBcSharpThrust}
                      onChange={(e) => setDealBcSharpThrust(e.target.checked)}
                      className="accent-cyan-500"
                    />
                    <span className="text-[var(--ink-main)]">Ballistic Cloth ¼(u) AV</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-[var(--warn)] flex items-center gap-1">
                      <Flame className="w-3 h-3" /> Flame Phase
                    </span>
                    <select
                      value={dealFlamePhase === null ? '' : String(dealFlamePhase)}
                      onChange={(e) => setDealFlamePhase(e.target.value ? parseInt(e.target.value, 10) : null)}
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
                    <span className="text-[10px] text-[var(--ink-muted)]">Lethal 1d10</span>
                    <CompactNumInput
                      min={1}
                      max={10}
                      showZero
                      disabled={dealQuickResults || dealHitLocCode === 'whole'}
                      value={dealQuickResults ? 5 : dealRollBp}
                      onChange={(n) => setDealRollBp(Math.max(1, Math.min(10, n)))}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--danger)] disabled:opacity-50"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-[var(--ink-muted)]">Bruise 1d10</span>
                    <CompactNumInput
                      min={1}
                      max={10}
                      showZero
                      disabled={dealQuickResults || dealHitLocCode === 'whole'}
                      value={dealQuickResults ? 5 : dealRollBr}
                      onChange={(n) => setDealRollBr(Math.max(1, Math.min(10, n)))}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--warn)] disabled:opacity-50"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] text-[var(--ink-muted)]">Extra Col Shift</span>
                    <CompactNumInput
                      min={-10}
                      max={10}
                      showZero
                      value={dealManualColShift}
                      onChange={(n) => setDealManualColShift(n)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1 text-xs font-mono text-[var(--ink-main)]"
                    />
                  </label>
                </div>

                {/* Affected Stats for Target */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-line)] text-[11px]">
                  <span className="text-[var(--ink-muted)] mr-1">
                    Target Stats Impaired ({dealHitRes.location.tableType.toUpperCase()}):
                  </span>
                  {ST_IMPAIR_STATS.map((st) => {
                    const active = dealTargetStats.includes(st);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? dealTargetStats.filter((x) => x !== st)
                            : [...dealTargetStats, st];
                          setDealStatsOverride(next);
                        }}
                        className={`px-2 py-0.5 rounded border font-mono text-[10px] cursor-pointer ${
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
            </div>

            {/* Right: Target Resolution Card & Apply Injury Button */}
            <div className="xl:col-span-5 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
              {renderResolutionBreakdown(dealHitRes, dealSpecialAmmo, targetDerivedForCalc.effectiveAttrs.WIL)}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleApplyHitToTarget}
                  className={`w-full py-2.5 rounded-lg text-white text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 shadow cursor-pointer ${
                    selectedTargetOption
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-sky-700 hover:bg-sky-600'
                  }`}
                >
                  <Crosshair className="w-4 h-4" />
                  {selectedTargetOption
                    ? `Apply Injury to Target (${selectedTargetOption.name})`
                    : `Log Hit vs ${customTargetName.trim() || 'Target NPC'}`}
                </button>
                {selectedTargetOption && (
                  <p className="text-[10.5px] text-[var(--ink-muted)] text-center">
                    Updates {selectedTargetOption.name}&apos;s Impairment Matrix, Broken Bones, and Active Trauma Conditions immediately.
                  </p>
                )}
              </div>
            </div>
          </div>

          {dealLog.length > 0 && (
            <div className="rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5">
              <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
                <span className="text-xs font-bold text-[var(--ink-main)]">Recent Outgoing Attacks Log</span>
                <button
                  type="button"
                  onClick={() => setDealLog([])}
                  className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px]">
                {dealLog.map((line, idx) => (
                  <div key={idx} className="px-2 py-1 rounded bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-main)]">
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 1: INCOMING / MY HEALTH                                     */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {panelTab === 'incoming' && (
        <>
          {/* Top Row: Incoming Hit Calculator + Resolution Summary */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Incoming Hit Calculator */}
            <div className="xl:col-span-7 rounded-xl border border-[var(--border-line)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--danger)] flex items-center gap-2">
                    <AlertOctagon className="w-4 h-4" />
                    Incoming Hit Calculator (ST pp. 59–69, 75, 77 / TL pp. 47–51, 62, 72–79)
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Full static thresholds: <span className="text-[var(--danger)] font-semibold">BP {derived.bodyPoints}</span> ·{' '}
                    <span className="text-[var(--warn)] font-semibold">BR {derived.bruisePoints}</span> (never subtracted)
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRollIncomingLoc('d100')}
                    className="px-2 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[11px] text-[var(--warn)] flex items-center gap-1 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" /> Roll d% Loc
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRollIncomingLoc('d20')}
                    className="px-2 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[11px] text-[var(--accent)] flex items-center gap-1 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" /> 1d20
                  </button>
                  <button
                    type="button"
                    onClick={handleRollDamageDice}
                    className="px-2 py-1 rounded bg-[var(--danger)]/12 hover:bg-[var(--danger)]/20 border border-[var(--danger)]/50 text-[11px] text-[var(--danger)] flex items-center gap-1 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" /> Roll 1d10
                  </button>
                </div>
              </div>

              {incLastRollNote && (
                <div className="text-[11px] font-mono text-[var(--warn)] bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1">
                  {incLastRollNote}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Sector (d% / 1d20)
                  </span>
                  <select
                    value={incSector}
                    onChange={(e) => setIncSector(e.target.value as STHitSector)}
                    className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                  >
                    {SECTORS.map((s) => (
                      <option key={s} value={s}>
                        {ST_SECTOR_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Location Roll Mod (ST p. 59)
                  </span>
                  <select
                    value={incLocModId}
                    onChange={(e) => setIncLocModId(e.target.value)}
                    className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                  >
                    {ST_LOCATION_MODIFIERS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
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

                <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Hit Location (01–31 / Whole Body)
                  </span>
                  <select
                    value={hitLocCode}
                    onChange={(e) => handleSelectHitLoc(e.target.value)}
                    className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                  >
                    {ST_HIT_LOCATIONS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.rollNum !== null ? `#${String(l.rollNum).padStart(2, '0')} — ` : ''}
                        {l.name} [{l.tableType.toUpperCase()} · {l.penMult > 1 ? `x${l.penMult} >${l.isNeck && optionalNeckX4 ? 1 : l.penThreshold}` : 'x1'} · {l.modLabel}]
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Damage Type (ST p. 60)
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
                    Weapon Effect (ST pp. 63–65)
                  </span>
                  <select
                    value={weaponEffect}
                    onChange={(e) => setWeaponEffect(e.target.value as STWeaponEffect)}
                    className="bg-[var(--bg-well)] border border-[var(--border-line)] rounded px-2 py-1.5 text-xs text-[var(--ink-main)]"
                  >
                    {(Object.keys(ST_WEAPON_EFFECT_INFO) as STWeaponEffect[]).map((k) => (
                      <option key={k} value={k}>
                        {ST_WEAPON_EFFECT_INFO[k].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                    Special Ammo ({activeRuleset === 'timelords' ? 'TL p. 62' : 'ST p. 50'})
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
                    disabled={quickResults || hitLocCode === 'whole'}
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
                    disabled={quickResults || hitLocCode === 'whole'}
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
                <span className="text-[var(--ink-muted)] mr-1">Apply Impairments to ({hitRes.location.tableType.toUpperCase()}):</span>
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
                      className={`px-2 py-0.5 rounded border font-mono text-[10px] cursor-pointer ${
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
              {renderResolutionBreakdown(hitRes, specialAmmo, wilNow)}

              <button
                type="button"
                onClick={handleApplyHitToCharacter}
                className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-1.5 shadow cursor-pointer"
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
                    className="px-2 py-0.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] text-[var(--ink-main)] border border-[var(--border-line)] cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>

            {(character.activeConditions || []).length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] italic">
                No active Stun, Daze, Unconscious, Out of It, Possible Amputation, Eventually Fatal, or Permanent Damage alerts.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {(character.activeConditions || []).map((cond) => {
                  const wilTarget =
                    cond.wilPenalty !== undefined ? stApplyUmc(wilNow, -cond.wilPenalty) : null;
                  const isFatal = cond.kind === 'fatal';
                  const isAmp = cond.kind === 'possible_amputation';
                  const isEf = cond.kind === 'eventually_fatal';
                  const isPerm = cond.kind === 'permanent_damage';
                  return (
                    <div
                      key={cond.id}
                      className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                        isFatal || isAmp
                          ? 'border-[var(--danger)]/60 bg-[var(--danger)]/12'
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
                            {(isFatal || isAmp) && <Skull className="w-3.5 h-3.5 text-[var(--danger)]" />}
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
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] p-0.5 cursor-pointer"
                          title="Dismiss condition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* WIL Check Helper (UMC Modifier — ST p. 31 / TL p. 34) */}
                      {wilTarget !== null && (
                        <div className="flex items-center justify-between bg-[var(--bg-well)] rounded px-2 py-1 text-[11px]">
                          <span className="text-[var(--ink-main)]">
                            WIL Target: <strong className="font-mono text-[var(--accent)]">{wilTarget}</strong>{' '}
                            <span className="text-[var(--ink-muted)]">(WIL {wilNow}, UMC −{cond.wilPenalty})</span>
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
                            className="px-2 py-0.5 rounded bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/50 text-[var(--accent)] font-semibold cursor-pointer"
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
                                className="flex-1 px-2 py-1 rounded bg-[var(--ok)]/12 hover:bg-[var(--ok)]/12 disabled:opacity-40 border border-[var(--ok)]/50 text-[var(--ok)] text-[11px] cursor-pointer"
                              >
                                First Aid (+{stabMargin * 2} cols)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStabilizeCondition(cond, 'medicine')}
                                className="flex-1 px-2 py-1 rounded bg-[var(--accent-soft)] hover:bg-[var(--accent-soft)] border border-[var(--accent)]/50 text-[var(--accent)] text-[11px] cursor-pointer"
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
                                const tType =
                                  cond.location === 'head'
                                    ? 'head'
                                    : cond.location === 'rArm' || cond.location === 'lArm'
                                      ? 'arm'
                                      : cond.location === 'rLeg' || cond.location === 'lLeg'
                                        ? 'leg'
                                        : 'torso';
                                const res = rollPermanentDamageCheck(cond.permRow || 12, permMedTL, r, tType);
                                setPermRollReport((p) => ({ ...p, [cond.id]: res.note }));
                                onNotify(res.note);
                              }}
                              className="px-2 py-0.5 rounded bg-[var(--accent-sec-soft)] hover:bg-[var(--accent-sec)]/20 border border-[var(--accent-sec)]/50 text-[var(--accent-sec)] font-semibold cursor-pointer"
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
                      className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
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
                    className="px-2 py-1 rounded text-[11px] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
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
                              className={`px-1.5 py-0.5 rounded border text-[10px] inline-flex items-center gap-1 cursor-pointer ${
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
                      className="flex-1 py-1 rounded bg-[var(--ok)]/12 hover:bg-[var(--ok)]/12 border border-[var(--ok)]/50 text-[var(--ok)] text-[11px] cursor-pointer"
                    >
                      -1 Recover
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateInPlay((p) => ({ ...p, staminaLoss: (p.staminaLoss || 0) + 1 }))
                      }
                      className="flex-1 py-1 rounded bg-[var(--warn)]/12 hover:bg-[var(--warn)]/20 border border-[var(--warn)]/50 text-[var(--warn)] text-[11px] cursor-pointer"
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
                      className="flex-1 py-1 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ink-main)] text-[11px] cursor-pointer"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateInPlay((p) => ({ ...p, drugImpairment: (p.drugImpairment || 0) + 1 }))
                      }
                      className="flex-1 py-1 rounded bg-[var(--accent-sec-soft)] hover:bg-[var(--accent-sec-soft)] border border-[var(--accent-sec)]/50 text-[var(--accent-sec)] text-[11px] cursor-pointer"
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
                    className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--accent)] font-semibold cursor-pointer"
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePassTimeHeal('1h')}
                    className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--warn)] font-semibold cursor-pointer"
                  >
                    +1 hr
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePassTimeHeal('1d')}
                    className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ok)] font-semibold cursor-pointer"
                  >
                    +1 day
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePassTimeHeal('1w')}
                    className="py-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--ok)] font-semibold cursor-pointer"
                  >
                    +1 wk
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePassTimeHeal('step')}
                    className="py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                    title="Heal 1 step across Stamina, Bruise, Lethal & Drug impairments"
                  >
                    1 Step
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
