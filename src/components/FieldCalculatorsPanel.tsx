import React, { useMemo, useState } from 'react';
import {
  CYBER_QUALITY_TABLE,
  CharDerived,
  CharEquipmentItem,
  CorpsCharacter,
  CyberQualityTier,
  DRUG_POISON_PRESETS,
  EXERTION_PRESETS,
  ExertionPressure,
  MeleeManeuver,
  PRESSURE_META,
  REGEN_TIER_LABELS,
  RecoilStance,
  RegenTier,
  ShotgunGauge,
  ShotgunPellet,
  TEMP_PRESETS,
  calcAccelerationHazard,
  calcAlcoholHazard,
  calcAutofireAndShotgun,
  calcCombatRecovery,
  calcCyberwareSurgery,
  calcExertionTime,
  calcExplosionHazard,
  calcFallImpact,
  calcFearCheck,
  calcFeltTemperature,
  calcGravityHazard,
  calcHungerThirstSleep,
  calcMeleeCombat,
  calcRadiationHazard,
  calcRangedShot,
  calcTrainingAndAdvancement,
  corpsRollTarget,
  getCharacterSkillOptions,
  getItemCoveredLimbs,
  isItemEffectivelyStowed,
  isWinterClothingItem,
  parseBaseDvFromSummary,
  resolveItemTechLevel,
} from '../engine/characterMath';
import { signed } from '../engine/weaponMath';
import { CompactNumInput } from './FormFields';
import { useSessionState } from '../utils/useSessionState';

export interface FieldCalcInputs {
  // 1. Ranged Shot (CORPS pp. 61-65)
  shotWeaponId: string; // 'custom' or CharEquipmentItem.id
  shotSkillId: string;  // 'custom' or CharacterSkillOption.id
  shotDistM: number;
  shotWeaponRm: number;
  shotBaseDv: number;
  shotSizeMod: number;
  shotTargetSpeed: number;
  shotShooterSpeed: number;
  shotAimSec: number;
  shotBraced: boolean;
  shotLightPen: number;
  shotCoverPen: number;
  shotCalledShotPen: number;
  shotUnderwater: boolean;
  shotOutOfCombat?: boolean;
  shotTargetDodgeAglApt?: number;
  shotScopePower?: number;
  shotLaserSight?: boolean;
  shotOffHand?: boolean;
  shotOneHandedLongarm?: boolean;
  shotSkillLvl: number;
  // 2. Fall Impact (CORPS p. 93)
  fallHeightM: number;
  fallGravityG: number;
  fallControlled: boolean;
  fallAcrobatics: number;
  fallSurface: 'soft' | 'normal' | 'hard';
  fallImpactArmor: boolean;
  fallInAir: boolean;
  // 3. Felt Temp + Hunger/Thirst/Sleep (CORPS pp. 83, 93-94)
  envAmbientC: number;
  envMedium: 'air' | 'water';
  envWindMs: number;
  envWet: boolean;
  envArmorCovOverride: 'auto' | 'none' | 'torso' | 'partial' | 'full';
  envWinterClothing: boolean;
  envWinterMode?: 'auto' | 'off' | 'on';
  envWinterTl: number;
  envWinterTlOverride?: number | null;
  envWinterBtOverride?: number | null;
  envUseBedding?: boolean;
  htsHotHumid: boolean;
  htsResting: boolean;
  htsHoursAwake: number;
  // 4. Exertion (CORPS pp. 82-84)
  exActivityLevel: number;
  exPressure: ExertionPressure;
  exDisableRecovery: boolean;
  exUseTempMod: boolean;
  exManualTempMod: number;
  // 5. Combat Recovery (CORPS p. 51 + Exp p. 2)
  recCareLevel: number;
  recBrokenBone: boolean;
  recRegenTier: RegenTier;
  // 6. Hazards & Alcohol (CORPS pp. 81-82 + Exp pp. 15-21)
  alcDoses: number;
  alcDrinkSkill: number;
  alcToughness: number;
  alcFrailness: number;
  alcSizeMod: number;
  alcFirstAid: number;
  alcAntidote: number;
  alcAddictionLvl: number;
  drugPresetId: string;
  drugCustomDiff: number;
  accelGs: number;
  accelDurSec: number;
  accelTurnMode: number;
  accelTurnDeg: 0 | 15 | 30 | 60 | 90;
  accelHasTol: boolean;
  radRads: number;
  gravG: number;
  gravSkill: number;
}

export function makeDefaultFieldCalcInputs(): FieldCalcInputs {
  return {
    shotWeaponId: 'custom',
    shotSkillId: 'custom',
    shotDistM: 50,
    shotWeaponRm: 2,
    shotBaseDv: 6,
    shotSizeMod: 0,
    shotTargetSpeed: 4,
    shotShooterSpeed: 0,
    shotAimSec: 1,
    shotBraced: false,
    shotLightPen: 0,
    shotCoverPen: 0,
    shotCalledShotPen: 0,
    shotUnderwater: false,
    shotOutOfCombat: false,
    shotTargetDodgeAglApt: 0,
    shotScopePower: 0,
    shotLaserSight: false,
    shotOffHand: false,
    shotOneHandedLongarm: false,
    shotSkillLvl: 5,

    fallHeightM: 10,
    fallGravityG: 1,
    fallControlled: true,
    fallAcrobatics: 0,
    fallSurface: 'normal',
    fallImpactArmor: false,
    fallInAir: true,

    envAmbientC: 22,
    envMedium: 'air',
    envWindMs: 0,
    envWet: false,
    envArmorCovOverride: 'auto',
    envWinterClothing: false,
    envWinterMode: 'auto',
    envWinterTl: 10,
    envWinterTlOverride: null,
    envWinterBtOverride: null,
    envUseBedding: false,
    htsHotHumid: false,
    htsResting: false,
    htsHoursAwake: 16,

    exActivityLevel: 2,
    exPressure: 'normal',
    exDisableRecovery: false,
    exUseTempMod: true,
    exManualTempMod: 0,

    recCareLevel: 0,
    recBrokenBone: false,
    recRegenTier: 'none',

    alcDoses: 3,
    alcDrinkSkill: 0,
    alcToughness: 0,
    alcFrailness: 0,
    alcSizeMod: 0,
    alcFirstAid: 0,
    alcAntidote: 0,
    alcAddictionLvl: 0,
    drugPresetId: 'mace',
    drugCustomDiff: 8,
    accelGs: 4,
    accelDurSec: 20,
    accelTurnMode: 0,
    accelTurnDeg: 0,
    accelHasTol: false,
    radRads: 50,
    gravG: 0.16,
    gravSkill: 0,
  };
}

export function computeAllFieldCalcs(
  inp: FieldCalcInputs,
  character: CorpsCharacter,
  derived: CharDerived
) {
  const avgTorsoSoak = derived.hitLocRows.find((r) => r.key === 'torso')?.soak || 0;
  const torsoBt = derived.hitLocRows.find((r) => r.key === 'torso')?.bt || 0;
  const headBt = derived.hitLocRows.find((r) => r.key === 'head')?.bt || 0;
  const armBt = Math.max(
    derived.hitLocRows.find((r) => r.key === 'lArm')?.bt || 0,
    derived.hitLocRows.find((r) => r.key === 'rArm')?.bt || 0
  );
  const legBt = Math.max(
    derived.hitLocRows.find((r) => r.key === 'lLeg')?.bt || 0,
    derived.hitLocRows.find((r) => r.key === 'rLeg')?.bt || 0
  );
  const wornCov = derived.wornCoverage;
  const maxArmorBt = Math.max(torsoBt, headBt, armBt, legBt);
  let autoCov: 'none' | 'torso' | 'partial' | 'full' = 'none';
  if (wornCov && wornCov.armorCoverageTier !== 'none') {
    autoCov = wornCov.armorCoverageTier;
  } else if (maxArmorBt > 0) {
    if (torsoBt > 0 && headBt > 0 && armBt > 0 && legBt > 0) autoCov = 'full';
    else if (torsoBt > 0 && (headBt > 0 || (armBt > 0 && legBt > 0))) autoCov = 'partial';
    else autoCov = 'torso';
  }
  const armorCoverage = inp.envArmorCovOverride === 'auto' ? autoCov : inp.envArmorCovOverride;
  const covTierMultStr = (t: 'none' | 'torso' | 'partial' | 'full') =>
    t === 'full' ? '×3' : t === 'partial' ? '×2' : t === 'torso' ? '×1' : '×0';
  const armorCoverageLabel =
    wornCov && wornCov.armorCoverageFrac > 0
      ? `${wornCov.armorCoverageLabel} · ${covTierMultStr(autoCov)}`
      : `${autoCov === 'none' ? 'None' : autoCov} · ${covTierMultStr(autoCov)}`;

  // Resolve selected equipment weapon & character skill automatically if bound
  const selectedWeapon: CharEquipmentItem | undefined =
    inp.shotWeaponId && inp.shotWeaponId !== 'custom'
      ? (character.equipment || []).find((it) => it.id === inp.shotWeaponId && isRangedWeaponItem(it))
      : undefined;
  const skillOpts = getCharacterSkillOptions(character, derived);
  const selectedSkillOpt =
    inp.shotSkillId && inp.shotSkillId !== 'custom'
      ? skillOpts.find((o) => o.id === inp.shotSkillId)
      : undefined;

  const resolvedWeaponRm =
    selectedWeapon && selectedWeapon.rm !== undefined ? selectedWeapon.rm : inp.shotWeaponRm;
  const resolvedBaseDv = selectedWeapon
    ? parseBaseDvFromSummary(selectedWeapon.dvSummary)
    : inp.shotBaseDv;
  const resolvedSkillLvl = selectedSkillOpt ? selectedSkillOpt.level : inp.shotSkillLvl;

  const shotResult = calcRangedShot({
    distanceM: inp.shotDistM,
    weaponRm: resolvedWeaponRm,
    baseDv: resolvedBaseDv,
    targetSizeMod: inp.shotSizeMod,
    targetSpeedMs: inp.shotTargetSpeed,
    shooterSpeedMs: inp.shotShooterSpeed,
    aimSec: inp.shotAimSec,
    braced: inp.shotBraced,
    lightPen: inp.shotLightPen,
    coverPen: inp.shotCoverPen,
    calledShotPen: inp.shotCalledShotPen || 0,
    underwater: Boolean(inp.shotUnderwater),
    outOfCombat: Boolean(inp.shotOutOfCombat),
    targetDodgeAglApt: inp.shotTargetDodgeAglApt || 0,
    scopePower: inp.shotScopePower || 0,
    laserSight: Boolean(inp.shotLaserSight),
    offHand: Boolean(inp.shotOffHand),
    oneHandedLongarm: Boolean(inp.shotOneHandedLongarm),
    skillLevel: resolvedSkillLvl,
  });

  const fallResult = calcFallImpact({
    heightM: inp.fallHeightM,
    gravityG: inp.fallGravityG,
    str: derived.effectiveAttrs.STR,
    agl: derived.effectiveAttrs.AGL,
    controlled: inp.fallControlled,
    acrobaticsLvl: inp.fallAcrobatics,
    armorSoak: avgTorsoSoak,
    impactAbsorbingArmor: inp.fallImpactArmor,
    surface: inp.fallSurface,
    inAtmosphere: inp.fallInAir,
  });

  // Auto-detect worn/carried armor, winter clothing, civilian clothing, blankets, and climate suits
  const campaignTl = Math.max(1, Number(character.campaignTl) || 10);
  const allEquip = character.equipment || [];
  const activeGear = allEquip.filter(
    (it) => !isItemEffectivelyStowed(it, allEquip) && !it.containerId && !it.isShield
  );
  let detectedWinter = false;
  let detectedWinterTl = 0;
  let detectedClimateLvl = 0;
  let detectedSealed = false;
  let detectedWetsuit = false;
  let detectedClothingWarmthC = 0;
  let detectedBeddingWarmthC = 0;
  let detectedBeddingName = '';
  const detectedGearTags: string[] = [];

  for (const it of activeGear) {
    const nm = `${it.name || ''} ${it.notes || ''}`.toLowerCase();
    const isWinterItem = isWinterClothingItem(it);
    const coveredLimbs = getItemCoveredLimbs(it);
    const locMaxBt = it.locArmor
      ? Object.values(it.locArmor).reduce((mx, z) => Math.max(mx, Number(z?.bt) || 0), 0)
      : 0;
    const hasArmorProtection =
      (Number(it.bt) || 0) > 0 ||
      (Number(it.soak) || 0) > 0 ||
      Boolean(it.locArmor && Object.values(it.locArmor).some((z) => (Number(z?.bt) || 0) > 0 || (Number(z?.soak) || 0) > 0));
    const isCampBedding = !hasArmorProtection && /\b(blanket|sleeping bag)\b/.test(nm);
    const isUnarmoredCloth =
      !hasArmorProtection &&
      !isCampBedding &&
      (Boolean(it.clothingLayer) || /\b(thermal underwear|heavy clothes)\b/.test(nm));

    // Parse explicit CORPS p. 131 temperature shift from item field or notes (e.g. "Provides a 20°C temperature shift")
    let parsedShiftC =
      typeof it.thermalShiftC === 'number' && Number.isFinite(it.thermalShiftC) ? it.thermalShiftC : 0;
    if (parsedShiftC === 0 && it.notes) {
      const m = it.notes.match(/([+-]?\d+(?:\.\d+)?)\s*°?\s*c\s*temperature\s*shift/i);
      if (m) parsedShiftC = Number(m[1]) || 0;
    }

    if (isWinterItem) {
      if (coveredLimbs.length > 0) {
        detectedWinter = true;
        const itemTl = resolveItemTechLevel(it, campaignTl);
        detectedWinterTl = Math.max(detectedWinterTl, itemTl);
        const itemBt = Math.max(1, locMaxBt || Number(it.bt) || 0);
        detectedGearTags.push(`${it.name} (Winter TL${itemTl} · B.T. ${itemBt})`);
      }
    } else if (isCampBedding) {
      // CORPS p. 131: Blankets (+5°C) & Sleeping bags (+10°C / +20°C) only warm you when actively wrapped/sleeping in them
      const bedShift = parsedShiftC > 0 ? parsedShiftC : 5;
      if (bedShift > detectedBeddingWarmthC) {
        detectedBeddingWarmthC = bedShift;
        detectedBeddingName = it.name;
      }
    } else if (parsedShiftC !== 0 && (!hasArmorProtection || parsedShiftC < 0)) {
      detectedClothingWarmthC += parsedShiftC;
      detectedGearTags.push(`${it.name} (${parsedShiftC > 0 ? '+' : ''}${parsedShiftC}°C)`);
    } else if (isUnarmoredCloth) {
      detectedClothingWarmthC = Math.max(detectedClothingWarmthC, 1);
      detectedGearTags.push(`${it.name} (+1°C)`);
    }

    const cLvl = Math.max(0, Math.min(3, Math.round(Number(it.climateLvl || 0))));
    if (cLvl > detectedClimateLvl && (coveredLimbs.length > 0 || Boolean(it.climateLvl))) {
      detectedClimateLvl = cLvl;
      detectedGearTags.push(`${it.name} (Climate ±${cLvl * 20}°C)`);
    }
    if (
      Boolean(it.sealedSuit) ||
      (coveredLimbs.length > 0 &&
        /\b(sealed|vacc\s*suit|vacuum suit|spacesuit|hazmat|nbc\s*suit|drysuit|enviro[\s-]?suit|pressure suit)\b/.test(nm))
    ) {
      detectedSealed = true;
    } else if (
      coveredLimbs.length > 0 &&
      /\b(wetsuit|wet suit|diving suit|neoprene)\b/.test(nm)
    ) {
      detectedWetsuit = true;
      detectedGearTags.push(`${it.name} (Wetsuit)`);
    }
  }

  // Separate non-winter armor from winter clothing so winter coats are NEVER double-counted!
  // Winter mode: 'auto' follows equipped gear, 'off' disables winter insulation (treats worn coats as regular non-insulated B.T.),
  // and 'on' forces custom winter insulation (with editable Winter B.T. & TL).
  const isOverrideNone = inp.envArmorCovOverride === 'none';
  const manualOverrideTier: 'torso' | 'partial' | 'full' | null =
    inp.envArmorCovOverride === 'torso' ||
    inp.envArmorCovOverride === 'partial' ||
    inp.envArmorCovOverride === 'full'
      ? inp.envArmorCovOverride
      : null;

  const winterMode: 'auto' | 'off' | 'on' =
    inp.envWinterMode ?? (inp.envWinterClothing ? 'on' : 'auto');
  const isWinterForcedOff = winterMode === 'off';
  const isWinterForcedOn = winterMode === 'on';

  const autoNonWinterTier = wornCov ? wornCov.nonWinterArmorTier : 'none';
  const autoNonWinterBt = wornCov ? wornCov.nonWinterArmorBt : 0;
  const autoAllArmorTier = wornCov ? wornCov.armorCoverageTier : autoCov;
  const autoAllArmorBt = wornCov && wornCov.weightedArmorBt > 0 ? wornCov.weightedArmorBt : maxArmorBt;
  const autoWinterTier = wornCov ? wornCov.winterCoverageTier : detectedWinter ? 'torso' : 'none';
  const autoWinterBt = wornCov && wornCov.winterBt > 0 ? wornCov.winterBt : 1;

  // When winter insulation is explicitly switched Off, any equipped winter coat behaves as a non-insulated garment of the same B.T. (CORPS p. 83)
  const baseArmorTier = isWinterForcedOff ? autoAllArmorTier : autoNonWinterTier;
  const baseArmorBt = isWinterForcedOff ? autoAllArmorBt : autoNonWinterBt;

  const effectiveArmorCoverage: 'none' | 'torso' | 'partial' | 'full' = isOverrideNone
    ? 'none'
    : manualOverrideTier
      ? baseArmorBt > 0
        ? manualOverrideTier
        : !detectedWinter && !isWinterForcedOn && maxArmorBt > 0
          ? manualOverrideTier
          : 'none'
      : baseArmorTier;

  const effectiveArmorBt =
    effectiveArmorCoverage === 'none'
      ? 0
      : baseArmorBt > 0
        ? baseArmorBt
        : !detectedWinter && !isWinterForcedOn
          ? maxArmorBt
          : 0;

  const autoWinterTl = detectedWinterTl || campaignTl;
  const hasWinterTlOverride =
    typeof inp.envWinterTlOverride === 'number' &&
    Number.isFinite(inp.envWinterTlOverride) &&
    inp.envWinterTlOverride > 0;
  const hasWinterBtOverride =
    typeof inp.envWinterBtOverride === 'number' &&
    Number.isFinite(inp.envWinterBtOverride) &&
    inp.envWinterBtOverride > 0;
  // Selecting None (×0) strictly zeros out worn coverage (both armor & winter) so ×0 always yields +0°C.
  const effectiveWinterClothing =
    !isOverrideNone && !isWinterForcedOff && (isWinterForcedOn || detectedWinter);
  const effectiveWinterTl = hasWinterTlOverride
    ? inp.envWinterTlOverride!
    : isWinterForcedOn
      ? inp.envWinterTl
      : autoWinterTl;
  const effectiveWinterCoverage: 'none' | 'torso' | 'partial' | 'full' = !effectiveWinterClothing
    ? 'none'
    : manualOverrideTier
      ? manualOverrideTier
      : autoWinterTier !== 'none'
        ? autoWinterTier
        : 'torso';
  const defaultWinterBt = detectedWinter ? autoWinterBt : 1;
  const effectiveWinterBt = !effectiveWinterClothing
    ? 0
    : hasWinterBtOverride && isWinterForcedOn
      ? inp.envWinterBtOverride!
      : defaultWinterBt;

  const displayGearBt =
    wornCov && wornCov.weightedArmorBt > 0 ? wornCov.weightedArmorBt : maxArmorBt;

  const activeBeddingWarmthC =
    !isOverrideNone && Boolean(inp.envUseBedding) && detectedBeddingWarmthC > 0
      ? detectedBeddingWarmthC
      : 0;
  if (activeBeddingWarmthC > 0 && detectedBeddingName) {
    detectedGearTags.push(`${detectedBeddingName} (+${activeBeddingWarmthC}°C)`);
  }

  const effectiveSealed = isOverrideNone ? false : detectedSealed;
  const effectiveWetsuit = isOverrideNone ? false : detectedWetsuit;

  const tempResult = calcFeltTemperature({
    ambientC: inp.envAmbientC,
    medium: inp.envMedium,
    windMs: inp.envWindMs,
    wet: inp.envWet,
    humid: Boolean(inp.htsHotHumid),
    armorBt: effectiveArmorBt,
    armorCoverage: effectiveArmorCoverage,
    winterClothing: effectiveWinterClothing,
    winterTl: effectiveWinterTl,
    winterBt: effectiveWinterBt,
    winterCoverage: effectiveWinterCoverage,
    clothingWarmthC: isOverrideNone ? 0 : detectedClothingWarmthC + activeBeddingWarmthC,
    climateControlC: isOverrideNone ? 0 : detectedClimateLvl * 20,
    sealedSuit: effectiveSealed,
    waterInsulated: effectiveWetsuit,
  });

  const htsResult = calcHungerThirstSleep({
    hlt: derived.effectiveAttrs.HLT,
    exertionMax: derived.exertionMax,
    hotOrHumid:
      (Boolean(inp.htsHotHumid) && !tempResult.isUnsealedWater && !effectiveSealed) ||
      tempResult.zone === 'hot',
    resting: inp.htsResting,
    hoursAwake: inp.htsHoursAwake,
  });

  const fullEncRow = derived.carryRows.find((r) => /full encumbered/i.test(r.label));
  const fullEncMaxKg = Math.max(
    1,
    fullEncRow?.maxKg || derived.effectiveAttrs.STR * derived.effectiveAttrs.STR
  );
  const encLevels =
    derived.carriedMassKg <= fullEncMaxKg ? 0 : Math.floor(derived.carriedMassKg / fullEncMaxKg);
  const activeTempMod = inp.exUseTempMod ? tempResult.tempExertionMod : inp.exManualTempMod;

  const exertionResult = calcExertionTime({
    baseHlt: derived.exertionBaseHlt,
    recoveryBaseHlt: derived.exertionRecoveryBaseHlt,
    bleedHltLost: derived.bleedHltLost,
    exertionUsed: derived.totalExertionUsed,
    activityLevel: inp.exActivityLevel,
    encumbranceLevels: encLevels,
    pressure: inp.exPressure,
    tempExertionMod: activeTempMod,
    forceMinLevel1: inp.exUseTempMod && tempResult.forcesBaseExertion && tempResult.zone === 'cold',
    tempZone: inp.exUseTempMod ? tempResult.zone : undefined,
    linkTempActive: inp.exUseTempMod,
    disableRecovery: inp.exDisableRecovery,
  });

  const totalLt = derived.hitLocRows.reduce((s, l) => s + l.lt, 0);
  const totalNl = derived.hitLocRows.reduce((s, l) => s + l.nl, 0);
  const largestSingleLtImp = derived.hitLocRows.reduce((mx, l) => Math.max(mx, l.lt > 0 ? l.imp : 0), 0);

  const hasSheetBrokenBone =
    derived.hitLocRows.some((l) => l.brokenBone) ||
    (character.bleedingWounds || []).some((w) => w.brokenBone);

  const recoveryResult = calcCombatRecovery({
    hlt: derived.exertionRecoveryBaseHlt,
    currentHlt: derived.currentHlt,
    exertionBaseHlt: derived.exertionBaseHlt,
    bleedHltLost: derived.bleedHltLost,
    injuryRecoveryHlt: derived.recoveryHlt,
    exertionUsed: derived.totalExertionUsed,
    nlDamage: totalNl,
    ltDamage: totalLt,
    largestSingleLtImp,
    careLevel: inp.recCareLevel,
    brokenBone: inp.recBrokenBone,
    regenTier: inp.recRegenTier,
  });

  const alcoholResult = calcAlcoholHazard({
    doses: inp.alcDoses,
    hlt: derived.effectiveAttrs.HLT,
    awr: derived.effectiveAttrs.AWR,
    drinkingSkill: inp.alcDrinkSkill,
    toughnessLvls: inp.alcToughness,
    frailnessLvls: inp.alcFrailness,
    sizeModLvls: inp.alcSizeMod,
    firstAidBonus: inp.alcFirstAid,
    antidoteBonus: inp.alcAntidote,
  });

  const accelResult = calcAccelerationHazard({
    gs: inp.accelGs,
    durationSec: inp.accelDurSec,
    hlt: derived.effectiveAttrs.HLT,
    wilApt: derived.attrApt.WIL,
    hasAccelTol: inp.accelHasTol,
    turnMode: inp.accelTurnMode,
    turnDeg: inp.accelTurnDeg,
  });

  const radResult = calcRadiationHazard({
    rads: inp.radRads,
    hlt: derived.effectiveAttrs.HLT,
    currentHltAfterLoss: derived.currentHlt,
  });

  const gravResult = calcGravityHazard({
    gravityG: inp.gravG,
    str: derived.effectiveAttrs.STR,
    weightKg: character.weightKg,
    carriedKg: derived.carriedMassKg,
    gravSkill: inp.gravSkill,
    wil: derived.effectiveAttrs.WIL,
  });

  return {
    avgTorsoSoak,
    maxArmorBt: displayGearBt,
    armorCoverage,
    armorCoverageLabel,
    encLevels,
    selectedWeapon,
    selectedSkillOpt,
    resolvedWeaponRm,
    resolvedBaseDv,
    resolvedSkillLvl,
    shotResult,
    fallResult,
    tempResult,
    winterMode,
    detectedWinter,
    autoWinterTl,
    effectiveWinterTl,
    defaultWinterBt,
    effectiveWinterBt,
    effectiveWinterCoverage,
    effectiveArmorBt,
    effectiveArmorCoverage,
    detectedGearTags,
    detectedSealed: effectiveSealed,
    detectedWetsuit: effectiveWetsuit,
    detectedBeddingWarmthC,
    detectedBeddingName,
    htsResult,
    exertionResult,
    hasSheetBrokenBone,
    recoveryResult,
    alcoholResult,
    accelResult,
    radResult,
    gravResult,
  };
}

interface FieldCalculatorsPanelProps {
  character: CorpsCharacter;
  derived: CharDerived;
  inputs: FieldCalcInputs;
  setInputs: React.Dispatch<React.SetStateAction<FieldCalcInputs>>;
  results: ReturnType<typeof computeAllFieldCalcs>;
}

/**
 * True ONLY for actual ranged weapons (firearms, energy/special ranged, bows/archaic ranged).
 * Strictly excludes vehicles (including Ram DV), melee weapons, armor, general equipment, and lifestyles.
 */
export function isRangedWeaponItem(it: CharEquipmentItem): boolean {
  const cat = (it.sourceCategory || '').toLowerCase();
  if (
    cat === 'vehicle' ||
    cat.startsWith('vehicle') ||
    cat.includes('vehicle') ||
    cat === 'melee' ||
    cat.includes('melee') ||
    cat.includes('armor') ||
    cat === 'core:equipment' ||
    cat.includes('lifestyle')
  ) {
    return false;
  }
  if (
    it.slot === 'head' ||
    it.slot === 'torso' ||
    it.slot === 'arms' ||
    it.slot === 'hands' ||
    it.slot === 'legs' ||
    it.slot === 'feet' ||
    it.slot === 'full_suit'
  ) {
    return false;
  }
  if (/^ram\s+dv/i.test((it.dvSummary || '').trim())) {
    return false;
  }
  if (it.meleeLength !== undefined && !it.ammo?.enabled) {
    return false;
  }
  if (it.ammo?.enabled) return true;
  if (typeof it.rm === 'number' && it.rm > 0) return true;
  if (Boolean(it.rof && it.rof.trim() !== '')) return true;
  if (/^(conventional|energy|special|core:(pistol|machine_pistol|smg|shotgun|rifle|machinegun|heavy|archaic|ranged))$/i.test(cat)) {
    return true;
  }
  if (it.slot === 'weapon_hand' && (typeof it.rm === 'number' || Boolean(it.clip && it.clip.trim() !== ''))) {
    return true;
  }
  return false;
}

const NumBox: React.FC<{
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  allowFloat?: boolean;
  showZero?: boolean;
  ariaLabel?: string;
}> = ({ value, onChange, min, max, step = 1, allowFloat = false, showZero = false, ariaLabel }) => (
  <CompactNumInput
    value={Number.isFinite(value) ? value : 0}
    onChange={onChange}
    min={min}
    max={max}
    step={step}
    allowFloat={allowFloat}
    showZero={showZero}
    ariaLabel={ariaLabel}
    className="w-full px-2 py-1.5 sm:py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)] placeholder:text-[var(--ink-muted)] placeholder:opacity-50 focus:outline-none focus:border-[var(--accent)]"
  />
);

export const FieldCalculatorsPanel: React.FC<FieldCalculatorsPanelProps> = ({
  character,
  derived,
  inputs,
  setInputs,
  results,
}) => {
  const [hazardTab, setHazardTab] = useSessionState<'alcohol' | 'drugs' | 'accel' | 'rad' | 'grav'>(
    'corps_field_hazard_tab',
    'alcohol'
  );
  const [advTab, setAdvTab] = useSessionState<'autofire' | 'melee' | 'explosion' | 'fear' | 'training' | 'cyber'>(
    'corps_field_adv_tab',
    'autofire'
  );
  const [liveRollMsg, setLiveRollMsg] = useState('');

  // Section 7 local state: Autofire / Recoil / Shotguns
  const [afMode, setAfMode] = useState<'single_recoil' | 'autofire' | 'spray_fire' | 'shotgun'>('autofire');
  const [afStance, setAfStance] = useState<RecoilStance>('two_hands');
  const [afRecoilless, setAfRecoilless] = useState(false);
  const [afShots, setAfShots] = useState(5);
  const [afChangeTarget, setAfChangeTarget] = useState(false);
  const [afSprayHexes, setAfSprayHexes] = useState(2);
  const [afTargetCover, setAfTargetCover] = useState(0);
  const [afGauge, setAfGauge] = useState<ShotgunGauge>('12ga');
  const [afPellet, setAfPellet] = useState<ShotgunPellet>('00_buck');

  // Section 7 local state: Melee Combat
  const [mlSkill, setMlSkill] = useState(5);
  const [mlWeaponLen, setMlWeaponLen] = useState(1);
  const [mlWeaponDvBonus, setMlWeaponDvBonus] = useState(1);
  const [mlWeaponSkillMod, setMlWeaponSkillMod] = useState(0);
  const [mlDefBase, setMlDefBase] = useState(3);
  const [mlDefLen, setMlDefLen] = useState(1);
  const [mlDefDodge, setMlDefDodge] = useState(false);
  const [mlDefDodgeLvl, setMlDefDodgeLvl] = useState(2);
  const [mlDefBlock, setMlDefBlock] = useState(false);
  const [mlDefBlockLvl, setMlDefBlockLvl] = useState(2);
  const [mlDefShield, setMlDefShield] = useState(0);
  const [mlManeuver, setMlManeuver] = useState<MeleeManeuver>('normal_strike');
  const [mlCalledShot, setMlCalledShot] = useState(0);
  const [mlOffHand, setMlOffHand] = useState(false);
  const [mlUnarmed, setMlUnarmed] = useState(false);
  const [mlLethal, setMlLethal] = useState(true);
  const [mlMoveMs, setMlMoveMs] = useState(0);
  const [mlTargetSpeed, setMlTargetSpeed] = useState(0);

  // Section 7 local state: Explosions & Knockback
  const [expDv, setExpDv] = useState(12);
  const [expDistM, setExpDistM] = useState(4);
  const [expUnderwater, setExpUnderwater] = useState(false);
  const [expStance, setExpStance] = useState<'standing' | 'kneeling' | 'prone'>('standing');

  // Section 7 local state: Fear Checks
  const [fearBaseFr, setFearBaseFr] = useState(7);
  const [fearSizeDbl, setFearSizeDbl] = useState(0);
  const [fearQty, setFearQty] = useState(1);
  const [fearWeaponDv, setFearWeaponDv] = useState(0);
  const [fearPhobia, setFearPhobia] = useState(0);
  const [fearSupport, setFearSupport] = useState(false);
  const [fearMentalStr, setFearMentalStr] = useState(0);

  // Section 7 local state: Training & ASP
  const [trMode, setTrMode] = useState<'attribute' | 'primary_skill' | 'sub_skill' | 'trait_buyoff'>('primary_skill');
  const [trCurLvl, setTrCurLvl] = useState(4);
  const [trTgtLvl, setTrTgtLvl] = useState(5);
  const [trCostShift, setTrCostShift] = useState(0);
  const [trTier, setTrTier] = useState<1 | 2 | 3 | 4>(1);
  const [aspChecks, setAspChecks] = useState<Record<string, boolean>>({});

  // Section 7 local state: Cybernetics Surgery
  const [cyAp, setCyAp] = useState(16);
  const [cySp, setCySp] = useState(18);
  const [cyOldAp, setCyOldAp] = useState(0);
  const [cyOldSp, setCyOldSp] = useState(0);
  const [cyTl, setCyTl] = useState(12);
  const [cyNano, setCyNano] = useState(false);
  const [cyQuality, setCyQuality] = useState<CyberQualityTier>('typical');
  const [cyPsychosis, setCyPsychosis] = useState(false);
  const [cyEnvWeak, setCyEnvWeak] = useState(0);
  const [cyFailMargin, setCyFailMargin] = useState(0);

  const set = <K extends keyof FieldCalcInputs>(k: K, v: FieldCalcInputs[K]) =>
    setInputs((prev) => ({ ...prev, [k]: v }));

  // Ranged weapons from the character's equipment list (equipped first, then stowed)
  const rangedWeapons = useMemo(() => {
    const eq = character.equipment || [];
    const list = eq.filter(isRangedWeaponItem);
    return list.sort((a, b) => Number(b.equipped) - Number(a.equipped));
  }, [character.equipment]);

  const skillOptions = useMemo(() => getCharacterSkillOptions(character, derived), [character, derived]);

  const {
    avgTorsoSoak,
    maxArmorBt,
    armorCoverageLabel,
    encLevels,
    selectedWeapon,
    resolvedWeaponRm,
    resolvedBaseDv,
    resolvedSkillLvl,
    shotResult,
    fallResult,
    tempResult,
    winterMode,
    detectedWinter,
    autoWinterTl,
    effectiveWinterTl,
    defaultWinterBt,
    effectiveWinterBt,
    effectiveWinterCoverage,
    effectiveArmorBt,
    effectiveArmorCoverage,
    detectedGearTags,
    detectedSealed,
    detectedWetsuit,
    detectedBeddingWarmthC,
    detectedBeddingName,
    htsResult,
    exertionResult,
    hasSheetBrokenBone,
    recoveryResult,
    alcoholResult,
    accelResult,
    radResult,
    gravResult,
  } = results;

  const isCustomDrug = inputs.drugPresetId === 'custom';
  const selectedDrug = DRUG_POISON_PRESETS.find((d) => d.id === inputs.drugPresetId) || DRUG_POISON_PRESETS[0];
  const drugBaseDiff = isCustomDrug ? Math.max(0, inputs.drugCustomDiff || 0) : selectedDrug.baseDiff;
  const withdrawalPen = Math.floor(Math.max(0, inputs.alcAddictionLvl || 0) / 2);
  const drugEffDiff = Math.max(
    0,
    drugBaseDiff - inputs.alcToughness - inputs.alcSizeMod + inputs.alcFrailness - inputs.alcFirstAid - inputs.alcAntidote + withdrawalPen
  );
  const drugResistAttr: 'HLT' | 'WIL' = !isCustomDrug && selectedDrug.resistAttr === 'WIL' ? 'WIL' : 'HLT';
  const drugResistVal = drugResistAttr === 'WIL' ? derived.effectiveAttrs.WIL : derived.effectiveAttrs.HLT;
  const drugRoll = corpsRollTarget(drugResistVal, drugEffDiff);

  const afResult = useMemo(
    () =>
      calcAutofireAndShotgun({
        mode: afMode,
        skillLevel: resolvedSkillLvl,
        baseShotDiff: shotResult.totalDiff,
        weaponDv: resolvedBaseDv,
        weaponRm: resolvedWeaponRm,
        rangeDiff: shotResult.rangeBand,
        str: derived.effectiveAttrs.STR,
        stance: afStance,
        recoilless: afRecoilless,
        shotsFired: afShots,
        changeTarget: afChangeTarget,
        sprayHexes: afSprayHexes,
        braced: inputs.shotBraced,
        targetProneOrCoverMod: afTargetCover,
        shotgunGauge: afGauge,
        shotgunPellet: afPellet,
      }),
    [
      afMode,
      resolvedSkillLvl,
      shotResult.totalDiff,
      shotResult.rangeBand,
      resolvedBaseDv,
      resolvedWeaponRm,
      derived.effectiveAttrs.STR,
      afStance,
      afRecoilless,
      afShots,
      afChangeTarget,
      afSprayHexes,
      inputs.shotBraced,
      afTargetCover,
      afGauge,
      afPellet,
    ]
  );

  const meleeResult = useMemo(
    () =>
      calcMeleeCombat({
        attackerSkill: mlSkill,
        attackerStr: derived.effectiveAttrs.STR,
        attackerAgl: derived.effectiveAttrs.AGL,
        attackerWeaponLen: mlWeaponLen,
        attackerWeaponDvBonus: mlWeaponDvBonus,
        attackerWeaponSkillMod: mlWeaponSkillMod,
        defenderBaseDef: mlDefBase,
        defenderWeaponLen: mlDefLen,
        defenderDodge: mlDefDodge,
        defenderDodgeLvl: mlDefDodgeLvl,
        defenderBlock: mlDefBlock,
        defenderBlockLvl: mlDefBlockLvl,
        defenderShieldBonus: mlDefShield,
        maneuver: mlManeuver,
        calledShotPen: mlCalledShot,
        offHand: mlOffHand,
        isUnarmed: mlUnarmed,
        unarmedBaseDv: derived.punchDamage,
        isLethalWeapon: mlLethal,
        attackerMoveMs: mlMoveMs,
        targetSpeedMs: mlTargetSpeed,
      }),
    [
      mlSkill,
      derived.effectiveAttrs.STR,
      derived.effectiveAttrs.AGL,
      derived.punchDamage,
      mlWeaponLen,
      mlWeaponDvBonus,
      mlWeaponSkillMod,
      mlDefBase,
      mlDefLen,
      mlDefDodge,
      mlDefDodgeLvl,
      mlDefBlock,
      mlDefBlockLvl,
      mlDefShield,
      mlManeuver,
      mlCalledShot,
      mlOffHand,
      mlUnarmed,
      mlLethal,
      mlMoveMs,
      mlTargetSpeed,
    ]
  );

  const expResult = useMemo(
    () =>
      calcExplosionHazard({
        blastDv: expDv,
        distanceM: expDistM,
        underwater: expUnderwater,
        stance: expStance,
        targetAglApt: derived.attrApt.AGL,
        targetArmorSoak: avgTorsoSoak,
      }),
    [expDv, expDistM, expUnderwater, expStance, derived.attrApt.AGL, avgTorsoSoak]
  );

  const fearResult = useMemo(
    () =>
      calcFearCheck({
        baseFearRating: fearBaseFr,
        sizeDoublings: fearSizeDbl,
        quantityCount: fearQty,
        weaponDv: fearWeaponDv,
        phobiaBonus: fearPhobia,
        emotionalSupport: fearSupport,
        mentalStrengthBonus: fearMentalStr,
        wil: derived.effectiveAttrs.WIL,
      }),
    [fearBaseFr, fearSizeDbl, fearQty, fearWeaponDv, fearPhobia, fearSupport, fearMentalStr, derived.effectiveAttrs.WIL]
  );

  const totalAttrLevels =
    derived.effectiveAttrs.STR +
    derived.effectiveAttrs.AGL +
    derived.effectiveAttrs.AWR +
    derived.effectiveAttrs.WIL +
    derived.effectiveAttrs.HLT +
    derived.effectiveAttrs.POW;
  const totalSkillLevels = useMemo(
    () =>
      derived.skillsComputed.reduce(
        (sum, s) =>
          sum +
          s.level +
          s.secondaryComputed.reduce(
            (ss, sec) => ss + sec.level + sec.tertiaryComputed.reduce((ts, t) => ts + t.level, 0),
            0
          ),
        0
      ),
    [derived.skillsComputed]
  );

  const trainingResult = useMemo(
    () =>
      calcTrainingAndAdvancement({
        mode: trMode,
        currentLevel: trCurLvl,
        targetLevel: trTgtLvl,
        costShift: trCostShift,
        trainingTier: trTier,
        totalAttrLevels,
        totalSkillLevels,
      }),
    [trMode, trCurLvl, trTgtLvl, trCostShift, trTier, totalAttrLevels, totalSkillLevels]
  );

  const cyberResult = useMemo(
    () =>
      calcCyberwareSurgery({
        implantAp: cyAp,
        implantSp: cySp,
        existingAp: cyOldAp,
        existingSp: cyOldSp,
        techLevel: cyTl,
        nanotechSurgery: cyNano,
        qualityTier: cyQuality,
        cyberPsychosisDiscount: cyPsychosis,
        unshieldedEnvWeaknesses: cyEnvWeak,
        surgeonFailMargin: cyFailMargin,
      }),
    [cyAp, cySp, cyOldAp, cyOldSp, cyTl, cyNano, cyQuality, cyPsychosis, cyEnvWeak, cyFailMargin]
  );

  const roll1d10Against = (label: string, target: number | null) => {
    const d = Math.floor(Math.random() * 10) + 1;
    const ok = target !== null && target > 0 && d <= target;
    setLiveRollMsg(`${label}: Rolled ${d} on 1d10 vs ${target ?? 0}− → ${ok ? 'SUCCESS' : 'FAIL'}`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
      {/* Live announcement region for dice rolls */}
      <div aria-live="polite" className={liveRollMsg ? 'lg:col-span-2 px-3 py-1.5 bg-[var(--accent-soft)] border border-[var(--accent)] font-mono-num text-xs flex items-center justify-between gap-2' : 'sr-only'}>
        <span>{liveRollMsg}</span>
        {liveRollMsg && (
          <button
            type="button"
            onClick={() => setLiveRollMsg('')}
            aria-label="Dismiss roll result"
            className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer px-1"
          >
            Dismiss
          </button>
        )}
      </div>

      {/* 1. RANGED DISTANCE & VELOCITY (CORPS pp. 61-65) */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
        <div className="pb-1.5 border-b border-[var(--border-line)] flex flex-wrap justify-between items-center gap-1.5">
          <h3 className="font-bold text-sm text-[var(--ink-main)]">1. Ranged Shot &amp; Range DV Drop (CORPS pp. 61–65)</h3>
          <div className="flex items-center gap-1.5">
            <span className="font-mono-num font-bold text-[var(--accent)]">
              Diff {shotResult.totalDiff} · {shotResult.roll.label} ({shotResult.roll.oddsPct}%)
            </span>
            <button
              type="button"
              onClick={() => roll1d10Against(`Ranged Shot @ ${inputs.shotDistM}m`, shotResult.roll.target)}
              aria-label="Roll 1d10 for ranged shot"
              className="px-2 py-0.5 min-h-[28px] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
            >
              Roll 1d10
            </button>
          </div>
        </div>

        {/* Weapon & Skill Selectors from Character Sheet */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
          <label className="block">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] block mb-0.5">
              Weapon from Equipment ({rangedWeapons.length} guns)
            </span>
            <select
              aria-label="Select weapon from character equipment"
              value={selectedWeapon ? selectedWeapon.id : 'custom'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'custom') {
                  set('shotWeaponId', 'custom');
                } else {
                  const found = rangedWeapons.find((w) => w.id === val);
                  if (found) {
                    setInputs((prev) => ({
                      ...prev,
                      shotWeaponId: found.id,
                      shotWeaponRm: found.rm ?? prev.shotWeaponRm,
                      shotBaseDv: parseBaseDvFromSummary(found.dvSummary) || prev.shotBaseDv,
                    }));
                  }
                }
              }}
              className="w-full px-2 py-1.5 sm:py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] font-medium focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="custom">— Custom Weapon Values —</option>
              {rangedWeapons.map((w) => {
                const baseDv = parseBaseDvFromSummary(w.dvSummary);
                const ammoTag = w.ammo?.enabled ? ` · ${w.ammo.loaded}/${w.ammo.capacity}` : '';
                return (
                  <option key={w.id} value={w.id}>
                    {w.equipped ? '[Eq] ' : '[Stowed] '}
                    {w.name} — DV {baseDv}, RM {w.rm ?? 0}
                    {ammoTag}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] block mb-0.5">
              Skill from Character Sheet
            </span>
            <select
              aria-label="Select shooting skill from character sheet"
              value={inputs.shotSkillId || 'custom'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'custom') {
                  set('shotSkillId', 'custom');
                } else {
                  const opt = skillOptions.find((o) => o.id === val);
                  setInputs((prev) => ({
                    ...prev,
                    shotSkillId: val,
                    shotSkillLvl: opt ? opt.level : prev.shotSkillLvl,
                  }));
                }
              }}
              className="w-full px-2 py-1.5 sm:py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs text-[var(--ink-main)] font-medium focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="custom">— Custom Skill Level ({inputs.shotSkillLvl}) —</option>
              {skillOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {selectedWeapon && (
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[var(--ink-muted)] border-t border-[var(--border-line)] pt-1.5">
              <span>
                <strong className="text-[var(--ink-main)]">{selectedWeapon.name}</strong>
                {selectedWeapon.dvSummary ? ` · ${selectedWeapon.dvSummary}` : ''}
                {selectedWeapon.rof ? ` · ROF ${selectedWeapon.rof}` : ''}
                {selectedWeapon.initMod !== 0 ? ` · Init ${signed(selectedWeapon.initMod)}` : ''}
                {selectedWeapon.clip ? ` · Clip ${selectedWeapon.clip}` : ''}
              </span>
              {selectedWeapon.ammo?.enabled && (
                <span className="text-[var(--accent)] font-semibold">
                  Loaded: {selectedWeapon.ammo.loaded}/{selectedWeapon.ammo.capacity} ({selectedWeapon.ammo.ammoType})
                </span>
              )}
            </div>
          )}
        </div>

        {/* Quick Distance Presets */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-[var(--ink-muted)] mr-1">Range:</span>
          {[5, 16, 25, 36, 50, 100, 144, 250, 500].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => set('shotDistM', m)}
              className={`px-2 py-0.5 text-[11px] font-mono-num border cursor-pointer ${
                inputs.shotDistM === m
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                  : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Distance (m)</span>
            <NumBox ariaLabel="Shot distance in meters" value={inputs.shotDistM} min={0} onChange={(v) => set('shotDistM', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Weapon RM</span>
            <NumBox
              ariaLabel="Weapon range modifier"
              value={resolvedWeaponRm}
              onChange={(v) => setInputs((prev) => ({ ...prev, shotWeaponId: 'custom', shotWeaponRm: v }))}
            />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Base DV</span>
            <NumBox
              ariaLabel="Weapon base damage value"
              value={resolvedBaseDv}
              min={0}
              onChange={(v) => setInputs((prev) => ({ ...prev, shotWeaponId: 'custom', shotBaseDv: v }))}
            />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Skill Level</span>
            <NumBox
              ariaLabel="Shooter skill level"
              value={resolvedSkillLvl}
              min={0}
              onChange={(v) => setInputs((prev) => ({ ...prev, shotSkillId: 'custom', shotSkillLvl: v }))}
            />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Target Vel (m/s)</span>
            <NumBox ariaLabel="Target speed in meters per second" value={inputs.shotTargetSpeed} min={0} allowFloat step={0.5} onChange={(v) => set('shotTargetSpeed', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Firer Vel (m/s)</span>
            <NumBox ariaLabel="Shooter speed in meters per second" value={inputs.shotShooterSpeed} min={0} allowFloat step={0.5} onChange={(v) => set('shotShooterSpeed', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Aim Time (sec)</span>
            <NumBox ariaLabel="Aiming seconds" value={inputs.shotAimSec} min={0} onChange={(v) => set('shotAimSec', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Called Shot</span>
            <select
              aria-label="Called shot penalty"
              value={inputs.shotCalledShotPen || 0}
              onChange={(e) => set('shotCalledShotPen', Number(e.target.value))}
              className="w-full px-1.5 py-1.5 sm:py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
            >
              <option value={0}>Un-aimed / Body (+0)</option>
              <option value={1}>Chest / Abdomen (+1 Big)</option>
              <option value={2}>Head / Limb / Face (+2 Small)</option>
              <option value={3}>Skull / Throat / Groin / Hand (+3 V.Small)</option>
              <option value={4}>Eye / Ear / Fingers / Knee (+4 Tiny)</option>
            </select>
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Size (+sm/−lg)</span>
            <NumBox ariaLabel="Target size modifier" value={inputs.shotSizeMod} onChange={(v) => set('shotSizeMod', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Light Pen</span>
            <NumBox ariaLabel="Lighting penalty" value={inputs.shotLightPen} min={0} onChange={(v) => set('shotLightPen', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Cover Pen</span>
            <NumBox ariaLabel="Cover penalty" value={inputs.shotCoverPen} min={0} onChange={(v) => set('shotCoverPen', v)} />
          </label>
          <div className="flex flex-col justify-center gap-1 text-[11px]">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={inputs.shotBraced}
                onChange={(e) => set('shotBraced', e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Braced (+1 RM &amp; Max Aim)</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(inputs.shotUnderwater)}
                onChange={(e) => set('shotUnderwater', e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Underwater (−1 DV/band)</span>
            </label>
          </div>
        </div>

        {/* Additional CORPS Basic pp. 62 & 65 Modifiers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-[var(--border-line)] text-[11px] items-center">
          <label>
            <span className="text-[10.5px] text-[var(--ink-muted)]">Target Dodge (AGL Apt)</span>
            <NumBox ariaLabel="Target dodge AGL aptitude" value={inputs.shotTargetDodgeAglApt || 0} min={0} onChange={(v) => set('shotTargetDodgeAglApt', v)} />
          </label>
          <label>
            <span className="text-[10.5px] text-[var(--ink-muted)]">Scope Power (×)</span>
            <select
              value={(inputs.shotScopePower || 0) >= 2 ? inputs.shotScopePower : 0}
              onChange={(e) => set('shotScopePower', Number(e.target.value))}
              className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
            >
              <option value={0}>None (1×)</option>
              <option value={2}>2× Scope</option>
              <option value={3}>3× Scope</option>
              <option value={4}>4× Scope</option>
              <option value={6}>6× Scope</option>
              <option value={8}>8× Scope</option>
              <option value={10}>10× Scope</option>
            </select>
          </label>
          <div className="col-span-2 flex flex-wrap gap-x-3 gap-y-1 pt-3 sm:pt-0">
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={Boolean(inputs.shotOutOfCombat)} onChange={(e) => set('shotOutOfCombat', e.target.checked)} className="accent-[var(--accent)]" />
              <span>Out of Combat (−2)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={Boolean(inputs.shotLaserSight)} onChange={(e) => set('shotLaserSight', e.target.checked)} className="accent-[var(--accent)]" />
              <span>Laser Sight (+1s aim, −1 Init)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={Boolean(inputs.shotOffHand)} onChange={(e) => set('shotOffHand', e.target.checked)} className="accent-[var(--accent)]" />
              <span>Off-Hand (+2)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={Boolean(inputs.shotOneHandedLongarm)} onChange={(e) => set('shotOneHandedLongarm', e.target.checked)} className="accent-[var(--accent)]" />
              <span>1H Longarm (+3)</span>
            </label>
          </div>
        </div>

        {/* Dedicated Hit Chance & Damage-at-Range Summary */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="bg-[var(--bg-surface)] border border-[var(--border-line)] p-2">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
                Hit Chance @ {inputs.shotDistM}m
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--accent)]">
                {shotResult.roll.label} · {shotResult.roll.oddsPct}%
              </div>
              <div className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                Skill {resolvedSkillLvl} vs Diff {shotResult.totalDiff} (Band {shotResult.rangeBand}, Net +{shotResult.netRangeDiff}
                {shotResult.beyondEff ? `, Over Eff +${shotResult.extraBeyond}` : ''})
              </div>
            </div>
            <div className="bg-[var(--bg-surface)] border border-[var(--border-line)] p-2">
              <div className="text-[11px] uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
                Damage Delivered @ {inputs.shotDistM}m
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--ink-main)] flex items-baseline gap-1.5 flex-wrap">
                <span>Base DV {shotResult.baseDv}</span>
                <span className={shotResult.dvDrop > 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'}>
                  − {shotResult.dvDrop} lost
                </span>
                <span className="text-[var(--accent)]">= DV {shotResult.dvAtRange}</span>
              </div>
              <div className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                Graze DV {shotResult.grazeDv} · Margin-1 DV {shotResult.marginOneDv} · Next −1 DV @ {shotResult.nextDvDropRange} · 0 DV @ {shotResult.zeroDvRange}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono-num text-[11px] text-[var(--ink-main)] pt-0.5">
            <div>Eff Max: <strong>{shotResult.effMaxM}m</strong></div>
            <div>Move: <strong>+{shotResult.firerMoveDiff}</strong>F / <strong>+{shotResult.targetMoveDiff}</strong>T{shotResult.closeRmMovePen > 0 ? ` (+${shotResult.closeRmMovePen} close RM)` : ''}</div>
            <div>Aim Bonus: <strong>−{shotResult.aimBonus}</strong>{shotResult.laserInitMod !== 0 ? ` (Init ${shotResult.laserInitMod})` : ''}</div>
            <div>DV Rule: <strong>{inputs.shotUnderwater ? '−1/band' : '−1 / 6 bands'}</strong></div>
          </div>
          {shotResult.calledShotTooSmallWarning && (
            <div className="px-2 py-1 text-[11px] font-mono-num bg-[var(--warn-soft)] border border-[var(--warn)] text-[var(--warn)] font-semibold">
              {shotResult.calledShotTooSmallWarning}
            </div>
          )}
        </div>
      </div>

      {/* 2. FALL DAMAGE & IMPACT (CORPS p. 93) */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
        <div className="pb-1.5 border-b border-[var(--border-line)] flex flex-wrap justify-between items-center gap-1">
          <h3 className="font-bold text-sm text-[var(--ink-main)]">2. Fall Damage &amp; Impact (CORPS p. 93)</h3>
          <span className="font-mono-num font-bold text-[var(--accent)]">
            {fallResult.hitsCount}× hits @ DV {fallResult.netDvPerHit}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Height (m)</span>
            <NumBox value={inputs.fallHeightM} min={0} allowFloat step={1} onChange={(v) => set('fallHeightM', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Gravity (G)</span>
            <NumBox value={inputs.fallGravityG} min={0.05} allowFloat step={0.1} onChange={(v) => set('fallGravityG', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Surface</span>
            <select
              value={inputs.fallSurface}
              onChange={(e) => set('fallSurface', e.target.value as 'soft' | 'normal' | 'hard')}
              className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
            >
              <option value="soft">Soft (−2 DV)</option>
              <option value="normal">Normal Ground</option>
              <option value="hard">Hard (+1 DV, odd LT)</option>
            </select>
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Acrobatics</span>
            <NumBox value={inputs.fallAcrobatics} min={0} onChange={(v) => set('fallAcrobatics', v)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={inputs.fallControlled}
              onChange={(e) => set('fallControlled', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Controlled Fall (−{fallResult.controlReduction} DV)</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={inputs.fallInAir}
              onChange={(e) => set('fallInAir', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Air Terminal Cap (DV 10)</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={inputs.fallImpactArmor}
              onChange={(e) => set('fallImpactArmor', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Impact-Absorbing Armor</span>
          </label>
        </div>
        <div className="border-t border-[var(--border-line)] pt-2 font-mono-num text-[11px] bg-[var(--bg-well)] p-2 space-y-1">
          <div className="flex flex-wrap justify-between gap-2">
            <span>Eq. Height: <strong>{fallResult.eqHeightM}m</strong> · Impact <strong>{fallResult.impactMs} m/s</strong> ({fallResult.impactKph} km/h · {fallResult.airTimeS}s)</span>
            <span>Base DV {fallResult.baseDv} → Final <strong>{fallResult.finalDv}</strong></span>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <span>
              Per Hit: <strong>{fallResult.ltPerHit} LT / {fallResult.nlPerHit} NL</strong> (Armor stops {fallResult.armorStoppedPerHit}, max STR Apt {fallResult.strAptCap} w/ Torso Soak {avgTorsoSoak})
            </span>
            <span className="text-[var(--accent)] font-bold">{fallResult.severity}</span>
          </div>
        </div>
      </div>

      {/* 3. FELT TEMPERATURE + HUNGER / THIRST / SLEEP (CORPS pp. 83, 93-94) */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
        <div className="pb-1.5 border-b border-[var(--border-line)] flex flex-wrap justify-between items-center gap-1">
          <h3 className="font-bold text-sm text-[var(--ink-main)]">3. Felt Temp + Hunger / Thirst / Sleep</h3>
          <span className="font-mono-num font-bold text-[var(--accent)]">
            {tempResult.isUnsealedWater
              ? `Water ${tempResult.feltC}°C (Air eq. ${tempResult.airEquivalentC}°C / ${tempResult.airEquivalentF}°F) · +${tempResult.tempExertionMod} Ex`
              : `Felt ${tempResult.feltC}°C (${tempResult.feltF}°F) · +${tempResult.tempExertionMod} Ex`}
          </span>
        </div>

        {/* One-Click Condition Presets */}
        <div className="flex flex-wrap gap-1">
          {TEMP_PRESETS.map((pr) => (
            <button
              key={pr.id}
              type="button"
              onClick={() =>
                setInputs((prev) => ({
                  ...prev,
                  envAmbientC: pr.ambientC,
                  envMedium: pr.medium,
                  envWindMs: pr.windMs,
                  envWet: pr.wet,
                  htsHotHumid: Boolean(pr.humid),
                  envArmorCovOverride:
                    pr.winterClothing && prev.envArmorCovOverride === 'none'
                      ? 'auto'
                      : prev.envArmorCovOverride,
                  envWinterClothing: pr.winterClothing,
                  envWinterMode: pr.winterClothing ? 'on' : 'auto',
                  envWinterTl: prev.envWinterTlOverride ?? Math.max(1, Number(character.campaignTl) || pr.winterTl),
                  envWinterBtOverride: pr.winterClothing ? prev.envWinterBtOverride : null,
                }))
              }
              className="px-1.5 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
            >
              {pr.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Ambient (°C)</span>
            <NumBox value={inputs.envAmbientC} allowFloat showZero onChange={(v) => set('envAmbientC', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Medium</span>
            <select
              value={inputs.envMedium}
              onChange={(e) => set('envMedium', e.target.value as 'air' | 'water')}
              className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
            >
              <option value="air">Air (16–30°C)</option>
              <option value="water">Water (21–35°C)</option>
            </select>
          </label>
          <label className={inputs.envMedium === 'water' || detectedSealed ? 'opacity-50' : ''}>
            <span className="text-[11px] text-[var(--ink-muted)]">
              {inputs.envMedium === 'water'
                ? 'Wind (N/A in water)'
                : detectedSealed
                  ? 'Wind (Blocked: Sealed)'
                  : 'Wind (m/s, max 5)'}
            </span>
            <NumBox
              value={inputs.envWindMs}
              min={0}
              allowFloat
              onChange={(v) => set('envWindMs', v)}
            />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Armor / Gear Cov (B.T. {maxArmorBt})</span>
            <select
              value={inputs.envArmorCovOverride}
              onChange={(e) => set('envArmorCovOverride', e.target.value as FieldCalcInputs['envArmorCovOverride'])}
              className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
            >
              <option value="auto">Auto ({armorCoverageLabel})</option>
              <option value="none">None (×0)</option>
              <option value="torso">Torso (×1)</option>
              <option value="partial">Torso+Head or Arms+Legs (×2)</option>
              <option value="full">Full Body (×3)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <label
            className={`flex items-center gap-1 ${
              inputs.envMedium === 'water' || detectedSealed ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <input
              type="checkbox"
              checked={inputs.envWet}
              disabled={inputs.envMedium === 'water' || detectedSealed}
              onChange={(e) => set('envWet', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>{inputs.envMedium === 'water' ? 'Wet (submerged)' : 'Wet (Wind ×3)'}</span>
          </label>
          <label
            className={`flex items-center gap-1 ${
              inputs.envMedium === 'water' || detectedSealed ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
            title="CORPS p. 83 & p. 94: Very humid air (≥16°C) adds +1 exertion and cuts thirst grace to 3h"
          >
            <input
              type="checkbox"
              checked={inputs.htsHotHumid}
              disabled={inputs.envMedium === 'water' || detectedSealed}
              onChange={(e) => set('htsHotHumid', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Very Humid (+1 Ex, 3h Thirst)</span>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-[11px] text-[var(--ink-muted)]">Winter Insulation</span>
            <select
              value={winterMode}
              onChange={(e) => {
                const nextMode = e.target.value as 'auto' | 'off' | 'on';
                setInputs((prev) => ({
                  ...prev,
                  envWinterMode: nextMode,
                  envWinterClothing: nextMode === 'on',
                  envArmorCovOverride:
                    nextMode === 'on' && prev.envArmorCovOverride === 'none'
                      ? 'auto'
                      : prev.envArmorCovOverride,
                  envWinterTl: prev.envWinterTlOverride ?? autoWinterTl,
                  envWinterBtOverride: nextMode === 'on' ? prev.envWinterBtOverride ?? defaultWinterBt : null,
                }));
              }}
              className="px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs text-[var(--ink-main)]"
            >
              <option value="auto">Auto ({detectedWinter ? 'Equipped' : 'None'})</option>
              <option value="off">Off (Non-Insulated)</option>
              <option value="on">On (Custom)</option>
            </select>
          </label>
          {winterMode === 'on' && (
            <label className="flex items-center gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Winter B.T.</span>
              <CompactNumInput
                ariaLabel="Winter clothing blunt trauma rating"
                min={1}
                max={20}
                value={inputs.envWinterBtOverride ?? defaultWinterBt}
                onChange={(v) => {
                  const nextBt = Math.max(1, Math.min(20, Math.round(v) || 1));
                  setInputs((prev) => ({
                    ...prev,
                    envWinterBtOverride: nextBt,
                  }));
                }}
                className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
              />
            </label>
          )}
          {winterMode !== 'off' && (
            <label className="flex items-center gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">Winter TL</span>
              <CompactNumInput
                ariaLabel="Winter clothing tech level"
                min={1}
                max={19}
                value={effectiveWinterTl}
                onChange={(v) => {
                  const nextTl = Math.max(1, Math.min(19, Math.round(v) || 1));
                  setInputs((prev) => ({
                    ...prev,
                    envWinterTl: nextTl,
                    envWinterTlOverride: nextTl,
                  }));
                }}
                className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
              />
              {inputs.envWinterTlOverride != null && inputs.envWinterTlOverride !== autoWinterTl && (
                <button
                  type="button"
                  onClick={() =>
                    setInputs((prev) => ({
                      ...prev,
                      envWinterTl: autoWinterTl,
                      envWinterTlOverride: null,
                    }))
                  }
                  title={`Reset to sheet/gear TL (${autoWinterTl})`}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Auto (TL {autoWinterTl})
                </button>
              )}
            </label>
          )}
          {detectedBeddingWarmthC > 0 && (
            <label
              className={`flex items-center gap-1 ${
                tempResult.isUnsealedWater ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              }`}
              title="CORPS p. 131: Blankets (+5°C) and Sleeping Bags (+10°C/+20°C) apply when wrapped/sleeping in camp"
            >
              <input
                type="checkbox"
                checked={Boolean(inputs.envUseBedding)}
                disabled={tempResult.isUnsealedWater}
                onChange={(e) => set('envUseBedding', e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>In {detectedBeddingName} (+{detectedBeddingWarmthC}°C)</span>
            </label>
          )}
        </div>

        <div className="bg-[var(--bg-well)] p-2 border border-[var(--border-line)] font-mono-num text-[11px] space-y-1">
          <div className="flex flex-wrap justify-between gap-1">
            <span><strong>{tempResult.condition}</strong></span>
            <span>
              {tempResult.isUnsealedWater
                ? 'Wind N/A (water)'
                : `Wind ${signed(tempResult.windChillC)}°C`}
              {' · '}Armor +{tempResult.armorWarmthC}°C
              {tempResult.armorWarmthC > 0
                ? ` (B.T. ${effectiveArmorBt} ×${effectiveArmorCoverage === 'full' ? 3 : effectiveArmorCoverage === 'partial' ? 2 : 1})`
                : ''}
              {tempResult.winterBonusC > 0
                ? ` · Winter +${tempResult.winterBonusC}°C (B.T. ${effectiveWinterBt} ×${effectiveWinterCoverage === 'full' ? 3 : effectiveWinterCoverage === 'partial' ? 2 : 1} × ${effectiveWinterTl < 2 ? `1 min, TL${effectiveWinterTl}` : `TL${effectiveWinterTl}/2`})`
                : ''}
              {tempResult.clothingWarmthC !== 0 ? ` · Cloth ${signed(tempResult.clothingWarmthC)}°C` : ''}
              {tempResult.climateShiftC !== 0 ? ` · Climate ${signed(tempResult.climateShiftC)}°C` : ''}
            </span>
          </div>
          {detectedGearTags.length > 0 && (
            <div className="text-[10px] text-[var(--accent-sec)]">
              Auto-equipped gear: {detectedGearTags.slice(0, 4).join(' · ')}
              {detectedSealed ? ' · Sealed Suit' : ''}
              {winterMode === 'off' && inputs.envArmorCovOverride !== 'none'
                ? ' · Winter insulation OFF (counted as regular B.T.)'
                : inputs.envWinterTlOverride != null && inputs.envWinterTlOverride !== autoWinterTl
                  ? ` · Using TL ${effectiveWinterTl}`
                  : ''}
              {tempResult.isUnsealedWater && !detectedWetsuit && inputs.envArmorCovOverride !== 'none'
                ? ' (soaked in water — 0°C insulation)'
                : ''}
              {inputs.envArmorCovOverride === 'none' ? ' (ignored: None ×0)' : ''}
            </div>
          )}
        </div>

        {/* Hunger / Thirst / Sleep Mini-Tracker (CORPS pp. 93-94) */}
        <div className="border-t border-[var(--border-line)] pt-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[var(--ink-main)]">
              Hunger, Thirst &amp; Sleep (HLT {derived.effectiveAttrs.HLT}
              {derived.exertionBaseHlt !== derived.effectiveAttrs.HLT
                ? ` · Exertion HLT ${derived.exertionBaseHlt}, ${derived.exertionMax} pts`
                : ''}
              )
            </span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={inputs.htsResting} onChange={(e) => set('htsResting', e.target.checked)} className="accent-[var(--accent)]" />
                <span>Resting</span>
              </label>
              <label className="flex items-center gap-1">
                <span className="text-[11px] text-[var(--ink-muted)]">Awake h:</span>
                <CompactNumInput
                  ariaLabel="Hours awake"
                  min={0}
                  value={inputs.htsHoursAwake}
                  onChange={(v) => set('htsHoursAwake', Math.max(0, v))}
                  className="w-14 px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
                />
              </label>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1.5 font-mono-num text-[11px] bg-[var(--bg-well)] p-1.5 border border-[var(--border-line)]">
            <div>
              <div className="text-[var(--ink-muted)]">Hunger ({htsResult.hungerPtsPerDay}/d)</div>
              <div>Fatal <strong>{htsResult.hungerDeathDays}d</strong> (HLT 0)</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Thirst (grace {htsResult.thirstGraceH}h)</div>
              <div>Fatal <strong>{htsResult.thirstDeathHours}h</strong> (HLT 0)</div>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Sleep ({htsResult.sleepNeededHours}h/nt)</div>
              <div>Penalty: <strong className={htsResult.sleepPenalty > 0 ? 'text-[var(--danger)]' : ''}>{htsResult.sleepPenalty > 0 ? `+${htsResult.sleepPenalty} Diff` : 'None'}</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. EXERTION DURATION + RECOVERY TOGGLE & 5. COMBAT RECOVERY */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-3">
        <div className="space-y-2">
          <div className="pb-1.5 border-b border-[var(--border-line)] flex flex-wrap justify-between items-center gap-1">
            <h3 className="font-bold text-sm text-[var(--ink-main)]">4. Exertion Duration (CORPS pp. 82–84)</h3>
            <span className="font-mono-num font-bold text-[var(--accent-sec)]">
              {exertionResult.passOutLabel}
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            {EXERTION_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() =>
                  setInputs((prev) => ({
                    ...prev,
                    exActivityLevel: pr.activityLevel,
                    exPressure: pr.pressure,
                    exDisableRecovery: pr.disableRecovery,
                    exUseTempMod: false,
                    exManualTempMod: pr.tempExertionMod,
                  }))
                }
                className="px-1.5 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
              >
                {pr.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>
              <span className="text-[11px] text-[var(--ink-muted)]">Activity Level</span>
              <select
                value={inputs.exActivityLevel}
                onChange={(e) => set('exActivityLevel', Number(e.target.value))}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              >
                <option value={0}>Level 0: Rest (0 base)</option>
                <option value={1}>Level 1: Walk 1 m/s (1 pt / 10m)</option>
                <option value={2}>Level 2: Jog 2–4 m/s (1 pt / 1m)</option>
                <option value={3}>Level 3: Sprint 5–9 m/s (1 pt / 10s)</option>
                <option value={4}>Level 4: Super-Sprint 10–16 m/s (1 pt / 1s)</option>
              </select>
            </label>
            <label>
              <span className="text-[11px] text-[var(--ink-muted)]">Atmosphere / Pressure</span>
              <select
                value={inputs.exPressure}
                onChange={(e) => set('exPressure', e.target.value as ExertionPressure)}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              >
                {(Object.entries(PRESSURE_META) as [ExertionPressure, typeof PRESSURE_META['normal']][]).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-1.5 cursor-pointer font-medium text-[var(--ink-main)]">
              <input
                type="checkbox"
                checked={inputs.exDisableRecovery}
                onChange={(e) => set('exDisableRecovery', e.target.checked)}
                className="accent-[var(--danger)]"
              />
              <span>Disable exertion recovery (drowning, breath-hold, vacuum)</span>
            </label>
            <label className="flex items-center gap-1 cursor-pointer text-[11px]">
              <input
                type="checkbox"
                checked={inputs.exUseTempMod}
                onChange={(e) => set('exUseTempMod', e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Link Temp (+{tempResult.tempExertionMod})</span>
            </label>
          </div>

          <div className="bg-[var(--bg-well)] p-2 border border-[var(--border-line)] font-mono-num text-[11px] grid grid-cols-2 gap-1.5">
            <div>
              Pool: <strong>{exertionResult.startRemaining}/{exertionResult.exertionMax}</strong> (Ex HLT {exertionResult.currentHlt}/{exertionResult.baseHlt} · Rec HLT {exertionResult.recoveryCurrentHlt}/{exertionResult.recoveryBaseHlt})
            </div>
            <div>
              Eff Lvl {exertionResult.effectiveLevel} (+{encLevels} Enc{exertionResult.atmLevelMod > 0 ? `, +${exertionResult.atmLevelMod} Atm` : ''}) · {exertionResult.effectiveIntervalLabel}
            </div>
            <div>
              Burn: <strong>{exertionResult.burnPerHour} ex pts/hr</strong> · Rec:{' '}
              <strong>
                {exertionResult.recoveryBlocked
                  ? 'Blocked (0 HLT/hr)'
                  : `${exertionResult.recoveryPerHour} HLT/hr`}
              </strong>
            </div>
            <div>
              Pass Out: <strong>{exertionResult.passOutLabel}</strong>
              {exertionResult.lethalAtZero && (
                <span className="text-[var(--danger)] ml-1">· Death: {exertionResult.deathLabel}</span>
              )}
            </div>
          </div>
        </div>

        {/* 5. COMBAT RECOVERY (CORPS p. 51 + EXPANSION p. 2) */}
        <div className="border-t-2 border-[var(--border-strong)] pt-2.5 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-1">
            <h3 className="font-bold text-sm text-[var(--ink-main)]">5. Combat Recovery &amp; Regeneration</h3>
            <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
              Eff. Lethal HLT {recoveryResult.effectiveLethalHlt}
              {recoveryResult.careCapped ? ' (Care capped by Imp)' : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>
              <span className="text-[11px] text-[var(--ink-muted)]">Medical Care Level (−4..+6)</span>
              <select
                value={inputs.recCareLevel}
                onChange={(e) => set('recCareLevel', Number(e.target.value))}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              >
                <option value={-4}>−4 Extremely Poor (Field/Dirty)</option>
                <option value={-2}>−2 Poor / Unsanitary</option>
                <option value={0}>0 Standard Self-Care</option>
                <option value={2}>+2 Good Care / Clinic</option>
                <option value={4}>+4 Hospital Care</option>
                <option value={6}>+6 Intensive Care (ICU)</option>
              </select>
            </label>
            <label>
              <span className="text-[11px] text-[var(--ink-muted)]">Enhanced Regeneration (Exp p.2)</span>
              <select
                value={inputs.recRegenTier}
                onChange={(e) => set('recRegenTier', e.target.value as RegenTier)}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
              >
                {(Object.entries(REGEN_TIER_LABELS) as [RegenTier, string][]).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
            <input
              type="checkbox"
              checked={inputs.recBrokenBone}
              onChange={(e) => set('recBrokenBone', e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>
              Broken Bone (requires 4 HLT per 1 pt of lethal impairment healed)
              {hasSheetBrokenBone && !inputs.recBrokenBone && (
                <span className="ml-1 text-[var(--danger)] font-semibold">[Active on sheet]</span>
              )}
            </span>
          </label>
          <div className="grid grid-cols-3 gap-1.5 font-mono-num text-[11px] bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
            <div>
              <div className="text-[var(--ink-muted)]">Exertion ({recoveryResult.exRateLabel})</div>
              <strong>{recoveryResult.exDurationLabel}</strong>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">NL ({recoveryResult.nlRateLabel})</div>
              <strong>{recoveryResult.nlDurationLabel}</strong>
            </div>
            <div>
              <div className="text-[var(--ink-muted)]">Lethal ({recoveryResult.ltRateLabel})</div>
              <strong className={recoveryResult.woundsWorsening ? 'text-[var(--danger)]' : ''}>
                {recoveryResult.ltDurationLabel}
              </strong>
            </div>
          </div>
          {recoveryResult.woundsWorsening && (
            <div className="px-2 py-1 text-[11px] font-mono-num bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--danger)] font-semibold">
              Effective Lethal HLT ({recoveryResult.effectiveLethalHlt}) ≤ 0 (Healing HLT {recoveryResult.injuryRecoveryHlt} + Care {recoveryResult.effectiveCare >= 0 ? `+${recoveryResult.effectiveCare}` : recoveryResult.effectiveCare}): Wounds cannot heal and may worsen (Basic p. 51)!
            </div>
          )}
        </div>
      </div>

      {/* 6. HAZARDS & ALCOHOL CALCULATOR (FULL WIDTH, CORPS pp. 81-82 & EXPANSION pp. 15-21) */}
      <div className="lg:col-span-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-3">
        <div className="pb-2 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[var(--ink-main)]">
            6. Hazards &amp; Alcohol (CORPS pp. 81–82 &amp; Expansion pp. 15–21)
          </h3>
          <div className="flex flex-wrap border border-[var(--border-line)] text-[11px]">
            {(
              [
                ['alcohol', 'Alcohol'],
                ['drugs', 'Drugs & Poisons'],
                ['accel', 'High-G Accel'],
                ['rad', 'Radiation'],
                ['grav', 'Zero / Low / High-G'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setHazardTab(k)}
                className={`px-2.5 py-1 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                  hazardTab === k
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {hazardTab === 'alcohol' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Drinks / hr</span>
                <NumBox value={inputs.alcDoses} min={0} allowFloat step={0.5} onChange={(v) => set('alcDoses', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Drinking Skill</span>
                <NumBox value={inputs.alcDrinkSkill} min={0} onChange={(v) => set('alcDrinkSkill', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Toughness Lvls</span>
                <NumBox value={inputs.alcToughness} min={0} onChange={(v) => set('alcToughness', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Frailness Lvls</span>
                <NumBox value={inputs.alcFrailness} min={0} onChange={(v) => set('alcFrailness', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Size (+Lg/−Sm)</span>
                <NumBox value={inputs.alcSizeMod} onChange={(v) => set('alcSizeMod', v)} />
              </label>
              <div className="flex flex-col justify-center gap-1 text-[11px] pb-0.5">
                <label className="flex items-center gap-1.5 cursor-pointer" title="CORPS p. 82: Successful First Aid reduces poison/drug difficulty by 1">
                  <input
                    type="checkbox"
                    checked={inputs.alcFirstAid > 0}
                    onChange={(e) => set('alcFirstAid', e.target.checked ? 1 : 0)}
                    className="accent-[var(--accent)]"
                  />
                  <span>First Aid (−1 Diff)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer" title="CORPS p. 82: Specific Antidote reduces poison/drug difficulty by 2">
                  <input
                    type="checkbox"
                    checked={inputs.alcAntidote > 0}
                    onChange={(e) => set('alcAntidote', e.target.checked ? 2 : 0)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Antidote (−2 Diff)</span>
                </label>
              </div>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] flex flex-wrap items-center justify-between gap-2">
              <div>
                Base Diff <strong>{alcoholResult.baseDiff}</strong> → Eff Diff <strong>{alcoholResult.effDiff}</strong> vs Eff HLT <strong>{alcoholResult.effHlt}</strong> (HLT {derived.effectiveAttrs.HLT} + Drink {inputs.alcDrinkSkill})
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--accent)]">
                  Roll: {alcoholResult.roll.label} · Sober in ~{alcoholResult.soberHours}h
                </span>
                <button
                  type="button"
                  onClick={() => roll1d10Against('Alcohol HLT Check', alcoholResult.roll.target)}
                  aria-label="Roll 1d10 for alcohol resistance"
                  className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer"
                >
                  Roll 1d10
                </button>
              </div>
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">{alcoholResult.note}</div>
          </div>
        )}

        {hazardTab === 'drugs' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <label className="sm:col-span-2">
                <span className="text-[11px] text-[var(--ink-muted)]">CORPS Drug / Poison (pp. 81–82)</span>
                <select
                  value={inputs.drugPresetId}
                  onChange={(e) => set('drugPresetId', e.target.value)}
                  className="w-full px-2 py-1.5 sm:py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs font-semibold text-[var(--ink-main)]"
                >
                  {DRUG_POISON_PRESETS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.resistAttr} Diff {d.baseDiff})
                    </option>
                  ))}
                  <option value="custom">Custom Poison / Disease</option>
                </select>
              </label>
              {isCustomDrug ? (
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Custom Diff</span>
                  <NumBox ariaLabel="Custom poison base difficulty" value={inputs.drugCustomDiff || 8} min={0} onChange={(v) => set('drugCustomDiff', v)} />
                </label>
              ) : (
                <label>
                  <span className="text-[11px] text-[var(--ink-muted)]">Addiction Lvl (+1/2)</span>
                  <NumBox ariaLabel="Addiction level" value={inputs.alcAddictionLvl || 0} min={0} onChange={(v) => set('alcAddictionLvl', v)} />
                </label>
              )}
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Tough / Frail</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox ariaLabel="Toughness levels" value={inputs.alcToughness} min={0} onChange={(v) => set('alcToughness', v)} />
                  <NumBox ariaLabel="Frailness levels" value={inputs.alcFrailness} min={0} onChange={(v) => set('alcFrailness', v)} />
                </div>
              </label>
              <div className="flex flex-col justify-end gap-1 text-[11px] pb-0.5">
                <label className="flex items-center gap-1.5 cursor-pointer" title="CORPS p. 82: Successful First Aid reduces poison/drug difficulty by 1">
                  <input
                    type="checkbox"
                    checked={inputs.alcFirstAid > 0}
                    onChange={(e) => set('alcFirstAid', e.target.checked ? 1 : 0)}
                    className="accent-[var(--accent)]"
                  />
                  <span>First Aid (−1 Diff)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer" title="CORPS p. 82: Specific Antidote reduces poison/drug difficulty by 2">
                  <input
                    type="checkbox"
                    checked={inputs.alcAntidote > 0}
                    onChange={(e) => set('alcAntidote', e.target.checked ? 2 : 0)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Antidote (−2 Diff)</span>
                </label>
              </div>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 space-y-1 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num">
                <span>
                  Base Diff <strong>{drugBaseDiff}</strong>
                  {withdrawalPen > 0 ? ` + Withdrawal ${withdrawalPen}` : ''} → Eff Diff <strong>{drugEffDiff}</strong> vs {drugResistAttr} <strong>{drugResistVal}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--accent)]">{drugRoll.label} ({drugRoll.oddsPct}%)</span>
                  <button
                    type="button"
                    onClick={() => roll1d10Against(isCustomDrug ? 'Custom Poison' : selectedDrug.name, drugRoll.target)}
                    aria-label="Roll 1d10 for drug or poison resistance"
                    className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer"
                  >
                    Roll 1d10
                  </button>
                </div>
              </div>
              {!isCustomDrug && (
                <>
                  <div className="text-[var(--ink-main)]">
                    <strong>Effect:</strong> {selectedDrug.effect}
                  </div>
                  <div className="text-[var(--ink-muted)] font-mono-num">
                    Onset: {selectedDrug.onset} · Duration: {selectedDrug.duration} · Addiction: {selectedDrug.addiction}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {hazardTab === 'accel' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Linear Accel (G)</span>
                <NumBox value={inputs.accelGs} min={0} allowFloat step={0.5} onChange={(v) => set('accelGs', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Duration (sec)</span>
                <NumBox value={inputs.accelDurSec} min={1} onChange={(v) => set('accelDurSec', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Turn Mode (opt)</span>
                <NumBox value={inputs.accelTurnMode} min={0} onChange={(v) => set('accelTurnMode', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Turn Angle</span>
                <select
                  value={inputs.accelTurnDeg}
                  onChange={(e) => set('accelTurnDeg', Number(e.target.value) as FieldCalcInputs['accelTurnDeg'])}
                  className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
                >
                  <option value={0}>Straight (0°)</option>
                  <option value={15}>15° (TM/10 − 2)</option>
                  <option value={30}>30° (TM/10)</option>
                  <option value={60}>60° (TM/10 + 2)</option>
                  <option value={90}>90° (TM/10 + 4)</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 pt-4 cursor-pointer text-[11px]">
                <input
                  type="checkbox"
                  checked={inputs.accelHasTol}
                  onChange={(e) => set('accelHasTol', e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Accel Tol (+{derived.attrApt.WIL} HLT)</span>
              </label>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <span>Total: <strong>{accelResult.totalGs}G</strong> (Turn +{accelResult.turnGs}G) · {accelResult.intervals}× 10s checks</span>
                <span>Eff HLT <strong>{accelResult.effHlt}</strong></span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span>Start Diff {accelResult.initialDiff}: <strong>{accelResult.initialRoll.label}</strong></span>
                <span>Peak Diff {accelResult.peakDiff}: <strong className="text-[var(--accent)]">{accelResult.peakRoll.label}</strong></span>
                {accelResult.blackoutSec > 0 && (
                  <span className="text-[var(--danger)]">
                    Fail blackout: {accelResult.blackoutSec}s{accelResult.lethalWarning ? ' · Whole Body Imp!' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {hazardTab === 'rad' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Radiation Dose (Rads)</span>
                <NumBox value={inputs.radRads} min={0} onChange={(v) => set('radRads', v)} />
              </label>
              <div className="sm:col-span-3 flex flex-wrap gap-1">
                {[10, 30, 50, 100, 200, 400].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => set('radRads', val)}
                    className="px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {val} rad
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 space-y-1.5 text-[11px]">
              <div className="font-mono-num flex flex-wrap items-center justify-between gap-2">
                <span>
                  HLT Test Difficulty (rolled 3×): <strong>{radResult.hltDiff}</strong> vs HLT {derived.effectiveAttrs.HLT}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--accent)]">{radResult.roll.label}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const evalOne = () => {
                        const d = Math.floor(Math.random() * 10) + 1;
                        if (radResult.hltDiff === 0 || radResult.roll.diffDelta <= 0) return { d, margin: 0 };
                        const tgt = radResult.roll.target ?? 0;
                        return { d, margin: d <= tgt ? 0 : d - tgt };
                      };
                      const rS = evalOne();
                      const rC = evalOne();
                      const rM = evalOne();
                      const sDesc = radResult.describeForFailMargin(rS.margin).sickness;
                      const cDesc = radResult.describeForFailMargin(rC.margin).cancer;
                      const mDesc = radResult.describeForFailMargin(rM.margin).mutagenic;
                      setLiveRollMsg(
                        `Radiation (${radResult.rads} rad, Diff ${radResult.hltDiff}): Sickness [${rS.d}] ${sDesc} | Cancer [${rC.d}] ${cDesc} | Mutagenic [${rM.d}] ${mDesc}`
                      );
                    }}
                    className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold cursor-pointer"
                  >
                    Roll 3× HLT
                  </button>
                </div>
              </div>
              <div><strong>1. Sickness:</strong> {radResult.sickness}</div>
              <div><strong>2. Cancer:</strong> {radResult.cancer}</div>
              <div><strong>3. Mutagenic:</strong> {radResult.mutagenic}</div>
            </div>
          </div>
        )}

        {hazardTab === 'grav' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Gravity (G)</span>
                <NumBox value={inputs.gravG} min={0} allowFloat step={0.1} onChange={(v) => set('gravG', v)} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Zero/High-G Move Skill</span>
                <NumBox value={inputs.gravSkill} min={0} onChange={(v) => set('gravSkill', v)} />
              </label>
              <div className="col-span-2 flex flex-wrap gap-1">
                {[
                  ['Zero-G (0G)', 0],
                  ['Moon (0.16G)', 0.16],
                  ['Mars (0.38G)', 0.38],
                  ['Earth (1.0G)', 1.0],
                  ['Heavy (1.5G)', 1.5],
                  ['Super-Earth (2.0G)', 2.0],
                ].map(([lbl, g]) => (
                  <button
                    key={String(lbl)}
                    type="button"
                    onClick={() => set('gravG', Number(g))}
                    className="px-2 py-1 text-[11px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 text-[11px] font-mono-num">
              {gravResult.summary}
            </div>
          </div>
        )}
      </div>

      {/* 7. ADVANCED COMBAT, EXPLOSIONS, FEAR, ADVANCEMENT & CYBERNETICS (FULL WIDTH) */}
      <div className="lg:col-span-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-3">
        <div className="pb-2 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[var(--ink-main)]">
            7. Combat Maneuvers, Explosions, Fear, Advancement &amp; Cybernetics
          </h3>
          <div className="flex flex-wrap border border-[var(--border-line)] text-[11px]">
            {(
              [
                ['autofire', 'Autofire & Shotguns'],
                ['melee', 'Melee Combat'],
                ['explosion', 'Explosions & KB'],
                ['fear', 'Fear Checks'],
                ['training', 'Training & ASP'],
                ['cyber', 'Cyber Surgery'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAdvTab(k)}
                className={`px-2.5 py-1 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                  advTab === k
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* 7A: Recoil, Autofire, Spray Fire & Shotguns (Basic pp. 62-64) */}
        {advTab === 'autofire' && (
          <div className="space-y-2.5">
            <div className="text-[11px] text-[var(--ink-muted)]">
              Linked to Section 1 weapon (DV <strong>{resolvedBaseDv}</strong>, RM <strong>{resolvedWeaponRm}</strong>, Base Shot Diff <strong>{shotResult.totalDiff}</strong>, Skill <strong>{resolvedSkillLvl}</strong>, STR <strong>{derived.effectiveAttrs.STR}</strong>).
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Fire Mode</span>
                <select value={afMode} onChange={(e) => setAfMode(e.target.value as typeof afMode)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value="single_recoil">Semi-Auto / Multi-Shot</option>
                  <option value="autofire">Autofire Burst (3+)</option>
                  <option value="spray_fire">Spray Fire (Area)</option>
                  <option value="shotgun">Shotgun Pellets</option>
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Stance / Mount</span>
                <select value={afStance} onChange={(e) => setAfStance(e.target.value as RecoilStance)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value="one_hand">1 Hand (÷ 1×STR)</option>
                  <option value="two_hands">2 Hands (÷ 2×STR)</option>
                  <option value="tripod">Tripod / Bipod (÷ 3×STR)</option>
                  <option value="fixed_mount">Fixed Mount (max +1)</option>
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Shots / Burst Rds</span>
                <NumBox value={afShots} min={1} max={100} onChange={setAfShots} />
              </label>
              {afMode === 'spray_fire' ? (
                <>
                  <label>
                    <span className="text-[11px] text-[var(--ink-muted)]">Spray Hexes (min {afResult.minSprayHexes})</span>
                    <NumBox value={afSprayHexes} min={1} onChange={setAfSprayHexes} />
                  </label>
                  <label>
                    <span className="text-[11px] text-[var(--ink-muted)]">Target Prone/Cover</span>
                    <NumBox value={afTargetCover} min={0} onChange={setAfTargetCover} />
                  </label>
                </>
              ) : afMode === 'shotgun' ? (
                <>
                  <label>
                    <span className="text-[11px] text-[var(--ink-muted)]">Gauge</span>
                    <select value={afGauge} onChange={(e) => setAfGauge(e.target.value as ShotgunGauge)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                      <option value="410ga">.410 (−2)</option>
                      <option value="20ga">20 ga (−1)</option>
                      <option value="16ga">16 ga (0)</option>
                      <option value="12ga">12 ga (0)</option>
                      <option value="10ga">10 ga (+1)</option>
                      <option value="8ga">8 ga (+1)</option>
                      <option value="4ga">4 ga (+2)</option>
                    </select>
                  </label>
                  <label>
                    <span className="text-[11px] text-[var(--ink-muted)]">Pellet Load</span>
                    <select value={afPellet} onChange={(e) => setAfPellet(e.target.value as ShotgunPellet)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                      <option value="00_buck">00 Buck (0)</option>
                      <option value="num2_buck">#2 Buck (+1)</option>
                      <option value="num4_buck">#4 Buck (+2)</option>
                      <option value="birdshot">Birdshot (+3)</option>
                    </select>
                  </label>
                </>
              ) : (
                <div className="col-span-2 flex flex-wrap gap-3 text-[11px] pb-1">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input type="checkbox" checked={afRecoilless} onChange={(e) => setAfRecoilless(e.target.checked)} className="accent-[var(--accent)]" />
                    <span>Recoilless (0 recoil)</span>
                  </label>
                  {afMode === 'single_recoil' && (
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={afChangeTarget} onChange={(e) => setAfChangeTarget(e.target.checked)} className="accent-[var(--accent)]" />
                      <span>Switch Target (+2)</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1.5">
              <div>
                Recoil / Shot: <strong className="text-[var(--accent)]">+{afResult.recoilPerShot} Diff</strong>
              </div>
              {afMode === 'single_recoil' && (
                <div className="flex flex-wrap gap-1.5">
                  {afResult.semiAutoSteps.map((st) => (
                    <span key={st.shotNum} className="px-2 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)]">
                      #{st.shotNum}: Diff {st.diff} ({st.roll.label})
                    </span>
                  ))}
                </div>
              )}
              {afMode === 'autofire' && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    1st Round: Diff <strong>{shotResult.totalDiff}</strong> ({afResult.burstFirstRoll.label})
                  </span>
                  <span>
                    Remaining {afResult.burstExtraRounds} rds (+{afResult.burstGroupPen} recoil → Diff <strong>{afResult.burstGroupDiff}</strong>):{' '}
                    <strong className="text-[var(--accent)]">{afResult.burstGroupRoll.label}</strong>
                    {afResult.burstAutoExtraHits > 0 ? ` (${afResult.burstAutoExtraHits} auto hits)` : ' (1 hit + 1 per 2 below target)'}
                  </span>
                </div>
              )}
              {afMode === 'spray_fire' && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    {afResult.bulletsPerHex} rds/hex across {afResult.actualSprayHexes} hexes · Spray Skill <strong>{afResult.spraySkill}</strong> vs Diff <strong>{afResult.sprayTargetDiff}</strong>
                  </span>
                  <strong className="text-[var(--accent)]">{afResult.sprayRoll.label} ({afResult.sprayRoll.oddsPct}%)</strong>
                </div>
              )}
              {afMode === 'shotgun' && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span>
                    Base Shot: {afResult.shotgunBaseRoll.label} · Pattern Mod <strong>{signed(afResult.shotgunMod)}</strong>
                  </span>
                  <strong className="text-[var(--accent)]">
                    Effective Die Target: ≤ {afResult.shotgunEffectiveTarget} (1 pellet hit + extra per margin)
                  </strong>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 7B: Melee Combat (Basic pp. 56-60) */}
        {advTab === 'melee' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <label className="col-span-2">
                <span className="text-[11px] text-[var(--ink-muted)]">Maneuver (Basic pp. 56–60)</span>
                <select value={mlManeuver} onChange={(e) => setMlManeuver(e.target.value as MeleeManeuver)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value="normal_strike">Normal Strike</option>
                  <option value="grab">Grab / Grapple</option>
                  <option value="throw">Throw (+1 Diff, Fall DV)</option>
                  <option value="pin">Pin (+2 Diff)</option>
                  <option value="feint">Feint (Opposed)</option>
                  <option value="lethal_blow">Lethal / Power Blow (+2 Diff)</option>
                  <option value="called_block">Called Block / Parry (+2 Diff)</option>
                  <option value="moving_attack">Moving Attack (Charge)</option>
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Atk Skill</span>
                <NumBox value={mlSkill} min={0} onChange={setMlSkill} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Atk Len / Def Len</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={mlWeaponLen} min={0} onChange={setMlWeaponLen} />
                  <NumBox value={mlDefLen} min={0} onChange={setMlDefLen} />
                </div>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Wpn DV+ / Skill±</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={mlWeaponDvBonus} onChange={setMlWeaponDvBonus} />
                  <NumBox value={mlWeaponSkillMod} onChange={setMlWeaponSkillMod} />
                </div>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Def Base / Called</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={mlDefBase} min={0} onChange={setMlDefBase} />
                  <NumBox value={mlCalledShot} min={0} onChange={setMlCalledShot} />
                </div>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={mlDefDodge} onChange={(e) => setMlDefDodge(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Def Dodge</span>
                {mlDefDodge && <CompactNumInput value={mlDefDodgeLvl} min={0} onChange={setMlDefDodgeLvl} className="w-10 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right" />}
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={mlDefBlock} onChange={(e) => setMlDefBlock(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Def Block/Parry</span>
                {mlDefBlock && <CompactNumInput value={mlDefBlockLvl} min={0} onChange={setMlDefBlockLvl} className="w-10 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right" />}
              </label>
              <label className="flex items-center gap-1">
                <span className="text-[var(--ink-muted)]">Shield+:</span>
                <CompactNumInput value={mlDefShield} min={0} onChange={setMlDefShield} className="w-10 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right" />
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={mlUnarmed} onChange={(e) => setMlUnarmed(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Unarmed</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={mlLethal} onChange={(e) => setMlLethal(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Lethal Wpn</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={mlOffHand} onChange={(e) => setMlOffHand(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Off-Hand (+2)</span>
              </label>
              {mlManeuver === 'moving_attack' && (
                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-muted)]">Atk Speed (m/s):</span>
                  <CompactNumInput value={mlMoveMs} min={0} onChange={setMlMoveMs} className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right" />
                </label>
              )}
              {mlManeuver === 'throw' && (
                <label className="flex items-center gap-1">
                  <span className="text-[var(--ink-muted)]">Target Vel (m/s):</span>
                  <CompactNumInput value={mlTargetSpeed} min={0} onChange={setMlTargetSpeed} className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right" />
                </label>
              )}
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Eff. Skill <strong>{meleeResult.effectiveSkill}</strong> vs Total Diff <strong>{meleeResult.totalDiff}</strong> · Length Init Mod:{' '}
                  <strong>{signed(meleeResult.lengthInitMod)}</strong> · Damage:{' '}
                  <strong className="text-[var(--accent)]">DV {meleeResult.damageDv} ({meleeResult.damageTypeLabel})</strong>
                </span>
                <div className="flex items-center gap-2">
                  <strong className="text-[var(--accent)]">{meleeResult.roll.label} ({meleeResult.roll.oddsPct}%)</strong>
                  <button
                    type="button"
                    onClick={() => roll1d10Against(`Melee (${mlManeuver})`, meleeResult.roll.target)}
                    className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer"
                  >
                    Roll 1d10
                  </button>
                </div>
              </div>
              <div className="text-[var(--ink-muted)] font-sans">{meleeResult.maneuverNote}</div>
            </div>
          </div>
        )}

        {/* 7C: Explosions, Knockback, Deafening & Underwater (Expansion pp. 13-14) */}
        {advTab === 'explosion' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Blast Center DV</span>
                <NumBox value={expDv} min={1} onChange={setExpDv} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Distance (m)</span>
                <NumBox value={expDistM} min={0} allowFloat step={1} onChange={setExpDistM} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Target Stance</span>
                <select value={expStance} onChange={(e) => setExpStance(e.target.value as typeof expStance)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value="standing">Standing (×1.0 KB)</option>
                  <option value="kneeling">Kneeling (×0.5 KB)</option>
                  <option value="prone">Prone (×0.1 KB)</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 pb-1.5 cursor-pointer text-[11px]">
                <input type="checkbox" checked={expUnderwater} onChange={(e) => setExpUnderwater(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Underwater Blast (Exp p.14)</span>
              </label>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Range Band <strong>{expResult.rangeBand}</strong> · Shockwave NL DV: <strong className="text-[var(--warn)]">{expResult.shockwaveNlDv}</strong> · Frag Lethal DV:{' '}
                  <strong className="text-[var(--danger)]">{expResult.fragLethalDv}</strong>
                </span>
                <span>
                  Knockback: <strong className="text-[var(--accent)]">{expResult.knockbackM}m</strong> (Impact DV {expResult.knockbackImpactDv} vs AGL Apt {derived.attrApt.AGL})
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-line)]">
                <span className="font-sans text-[var(--ink-muted)]">{expResult.deafeningRule}</span>
                {expResult.deafeningTriggered && (
                  <button
                    type="button"
                    onClick={() => {
                      const mins = Math.floor(Math.random() * 10) + 1;
                      setLiveRollMsg(`Explosion Deafening (1d10=${mins}): +2 Hearing AWR Diff for ${mins} min, then +1 Hearing Diff for ${mins} more min.`);
                    }}
                    className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer shrink-0"
                  >
                    Roll Deafening (1d10)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 7D: Fear Ratings & Fear Checks (Basic p. 114; Expansion pp. 28-29) */}
        {advTab === 'fear' && (
          <div className="space-y-2.5">
            <div className="text-[11px] text-[var(--ink-muted)] flex flex-wrap justify-between gap-2">
              <span>Roll WIL ({derived.effectiveAttrs.WIL}) vs Threat Fear Rating (Basic p. 114; Exp pp. 28–29).</span>
              <span className="font-mono-num">
                Character&rsquo;s Own Fear Rating: <strong className="text-[var(--accent)]">FR {derived.ownFearRating}</strong>
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Threat Base FR</span>
                <NumBox value={fearBaseFr} min={0} onChange={setFearBaseFr} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Size Dbl (+0..5)</span>
                <NumBox value={fearSizeDbl} min={0} max={5} onChange={setFearSizeDbl} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Quantity</span>
                <NumBox value={fearQty} min={1} onChange={setFearQty} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Weapon DV (opt)</span>
                <NumBox value={fearWeaponDv} min={0} onChange={setFearWeaponDv} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Phobia / M.Str</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={fearPhobia} min={0} onChange={setFearPhobia} />
                  <NumBox value={fearMentalStr} min={0} onChange={setFearMentalStr} />
                </div>
              </label>
              <label className="flex items-center gap-1.5 pb-1.5 cursor-pointer text-[11px]">
                <input type="checkbox" checked={fearSupport} onChange={(e) => setFearSupport(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Support (−1 FR)</span>
              </label>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span>
                Total FR <strong>{fearResult.totalFearRating}</strong> vs Eff. WIL <strong>{fearResult.effWil}</strong> →{' '}
                <strong className="text-[var(--accent)]">{fearResult.roll.label} ({fearResult.roll.oddsPct}%)</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  const d = Math.floor(Math.random() * 10) + 1;
                  const out = fearResult.describeRollOutcome(d);
                  setLiveRollMsg(`Fear Check (FR ${fearResult.totalFearRating} vs WIL ${fearResult.effWil}, 1d10=${d}): [${out.status}] ${out.detail}`);
                }}
                className="px-2.5 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] font-semibold cursor-pointer"
              >
                Roll Fear Check (1d10)
              </button>
            </div>
          </div>
        )}

        {/* 7E: Training, Advancement & ASP Awards (Basic pp. 123-124) */}
        {advTab === 'training' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Advancement Type</span>
                <select value={trMode} onChange={(e) => setTrMode(e.target.value as typeof trMode)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value="attribute">Attribute (AP = Lv²)</option>
                  <option value="primary_skill">Primary Skill (SP)</option>
                  <option value="sub_skill">Secondary/Tertiary (SP)</option>
                  <option value="trait_buyoff">Trait / Lim Buy-Off (SP)</option>
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Current Lv</span>
                <NumBox value={trCurLvl} min={0} onChange={setTrCurLvl} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Target Lv</span>
                <NumBox value={trTgtLvl} min={1} onChange={setTrTgtLvl} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Cost Shift (±)</span>
                <NumBox value={trCostShift} min={-4} max={4} onChange={setTrCostShift} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Training Rate</span>
                <select value={trTier} onChange={(e) => setTrTier(Number(e.target.value) as 1 | 2 | 3 | 4)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  <option value={1}>1× Self (Free, 2h/wk)</option>
                  <option value={2}>2× Tutor (4h/wk)</option>
                  <option value={3}>3× Intensive (8h/wk)</option>
                  <option value={4}>4× Full-Time (16h/wk)</option>
                </select>
              </label>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Cost: <strong className="text-[var(--accent)]">{trainingResult.pointsNeeded} {trainingResult.pool}</strong> ({trainingResult.totalHours} hrs @ {trainingResult.hrsPerWeek} hr/wk →{' '}
                  <strong>{trainingResult.totalMonths} mo</strong>)
                </span>
                <span>
                  Tuition: <strong>{trainingResult.totalCostCr.toLocaleString()} Cr</strong> ({trainingResult.costPerPeriodCr.toLocaleString()} Cr / {trainingResult.periodMonths} mo)
                </span>
              </div>
              <div className="text-[var(--ink-muted)]">
                Sheet Maintenance (Basic p. 124, per 25 levels): Total Attrs {totalAttrLevels} → <strong>{trainingResult.maintApPer6Mo} AP / 6 mo</strong> · Total Skills {totalSkillLevels} →{' '}
                <strong>{trainingResult.maintSpPer3Mo} SP / 3 mo</strong>
              </div>
            </div>
            {/* Interactive ASP Adventure Award Checklist (Basic p. 123) */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between">
                <strong className="text-[var(--ink-main)]">Session ASP Award Checklist (Basic p. 123)</strong>
                <span className="font-mono-num font-bold text-[var(--accent)]">
                  Total Award:{' '}
                  {[
                    ['survive', 1],
                    ['goal', 1],
                    ['clever', 1],
                    ['roleplay', 1],
                    ['heroic', 1],
                  ].reduce((s, [k, v]) => s + (aspChecks[k as string] ? (v as number) : 0), 0)}{' '}
                  ASP
                </span>
              </div>
              <div className="flex flex-wrap gap-3">
                {[
                  ['survive', 'Survived Adventure (+1)'],
                  ['goal', 'Achieved Objective (+1)'],
                  ['clever', 'Clever Idea / Plan (+1)'],
                  ['roleplay', 'Good Roleplaying (+1)'],
                  ['heroic', 'Heroic Risk / Sacrifice (+1)'],
                ].map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(aspChecks[k])}
                      onChange={(e) => setAspChecks((p) => ({ ...p, [k]: e.target.checked }))}
                      className="accent-[var(--accent)]"
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 7F: Cybernetics Surgery, Nanotech & Environment (Expansion pp. 30-35) */}
        {advTab === 'cyber' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Implant AP</span>
                <NumBox value={cyAp} min={0} onChange={setCyAp} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Implant SP</span>
                <NumBox value={cySp} min={1} onChange={setCySp} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Upgrade Old AP/SP</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={cyOldAp} min={0} onChange={setCyOldAp} />
                  <NumBox value={cyOldSp} min={0} onChange={setCyOldSp} />
                </div>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Clinic TL (12+)</span>
                <NumBox value={cyTl} min={12} max={20} onChange={setCyTl} />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Quality Tier</span>
                <select value={cyQuality} onChange={(e) => setCyQuality(e.target.value as CyberQualityTier)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs">
                  {(Object.entries(CYBER_QUALITY_TABLE) as [CyberQualityTier, typeof CYBER_QUALITY_TABLE['typical']][]).map(([k, q]) => (
                    <option key={k} value={k}>
                      {q.label} ({q.fameText})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Env Weak (0..4) / Fail</span>
                <div className="grid grid-cols-2 gap-1">
                  <NumBox value={cyEnvWeak} min={0} max={4} onChange={setCyEnvWeak} />
                  <NumBox value={cyFailMargin} min={0} onChange={setCyFailMargin} />
                </div>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={cyNano} onChange={(e) => setCyNano(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Nanotech Surgery (+5 SP / +5 KCr → NL damage, Diff 3 injection)</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={cyPsychosis} onChange={(e) => setCyPsychosis(e.target.checked)} className="accent-[var(--accent)]" />
                <span>Cyber-Psychosis (−3 SP / −3 KCr, Psych Lim = POW)</span>
              </label>
            </div>
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 font-mono-num text-[11px] space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Net Cost: <strong className="text-[var(--accent)]">{cyberResult.netAp} AP / {cyberResult.netSp} SP · {cyberResult.totalCostKCr.toLocaleString()} KCr</strong>
                </span>
                <span>
                  Surgery Imp: <strong className="text-[var(--danger)]">+{cyberResult.surgeryImpairment}</strong> ({cyberResult.damageType}) · Time: <strong>{cyberResult.surgeryHours}h</strong> · Med Diff: <strong>{cyberResult.surgeryDiff}</strong>
                </span>
              </div>
              {cyberResult.failLimPoints > 0 && (
                <div className="text-[var(--danger)] font-bold">
                  Botched Surgery (fail {cyFailMargin}): Patient gains {cyberResult.failLimPoints} AP/SP of Physical or Psychological Limitations!
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-line)]">
                <span className="font-sans text-[var(--ink-muted)]">{cyberResult.envMalfunctionNote}</span>
                {cyEnvWeak > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const d = Math.floor(Math.random() * 10) + 1;
                      const res = d <= 5 ? 'FUNCTIONS NORMALLY' : d === 10 ? 'IMPLANT RUINED (10)!' : 'MALFUNCTION / SHORTS OUT (6–9)';
                      setLiveRollMsg(`Cyberware Env Exposure (5−): Rolled ${d} on 1d10 → ${res}`);
                    }}
                    className="px-2 py-0.5 bg-[var(--danger)] text-white font-semibold cursor-pointer shrink-0"
                  >
                    Roll Env Check (5−)
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
