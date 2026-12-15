import React, { useMemo, useState } from 'react';
import {
  CharDerived,
  CharEquipmentItem,
  CorpsCharacter,
  DRUG_POISON_PRESETS,
  EXERTION_PRESETS,
  ExertionPressure,
  PRESSURE_META,
  REGEN_TIER_LABELS,
  RegenTier,
  TEMP_PRESETS,
  calcAccelerationHazard,
  calcAlcoholHazard,
  calcCombatRecovery,
  calcExertionTime,
  calcFallImpact,
  calcFeltTemperature,
  calcGravityHazard,
  calcHungerThirstSleep,
  calcRadiationHazard,
  calcRangedShot,
  corpsRollTarget,
  getCharacterSkillOptions,
  parseBaseDvFromSummary,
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
  envWinterTl: number;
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
    envWinterTl: 11,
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
  if (wornCov && wornCov.armorCoverageFrac > 0) {
    autoCov = wornCov.armorCoverageTier;
  } else if (maxArmorBt > 0) {
    if (torsoBt > 0 && armBt > 0 && legBt > 0) autoCov = 'full';
    else if (torsoBt > 0 && (headBt > 0 || armBt > 0 || legBt > 0)) autoCov = 'partial';
    else autoCov = 'torso';
  }
  const armorCoverage = inp.envArmorCovOverride === 'auto' ? autoCov : inp.envArmorCovOverride;
  const armorCoverageLabel =
    wornCov && wornCov.armorCoverageFrac > 0
      ? wornCov.armorCoverageLabel
      : autoCov;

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
    skillLevel: resolvedSkillLvl,
  });

  const fallResult = calcFallImpact({
    heightM: inp.fallHeightM,
    gravityG: inp.fallGravityG,
    str: character.attrs.STR,
    agl: character.attrs.AGL,
    controlled: inp.fallControlled,
    acrobaticsLvl: inp.fallAcrobatics,
    armorSoak: avgTorsoSoak,
    impactAbsorbingArmor: inp.fallImpactArmor,
    surface: inp.fallSurface,
    inAtmosphere: inp.fallInAir,
  });

  // Auto-detect worn/carried armor, winter clothing, civilian clothing, blankets, and climate suits
  const activeGear = (character.equipment || []).filter((it) => it.equipped && it.readiness !== 'stowed' && it.slot !== 'stowed');
  let detectedWinter = false;
  let detectedWinterTl = 0;
  let detectedClimateLvl = 0;
  let detectedSealed = false;
  let detectedClothingWarmthC = 0;
  const detectedGearTags: string[] = [];

  for (const it of activeGear) {
    const nm = `${it.name || ''} ${it.notes || ''}`.toLowerCase();
    const isWinterItem =
      Boolean(it.winterClothing) ||
      /\b(winter|arctic|parka|cold[\s-]?weather|thermal suit|insulated coat|snowsuit)\b/.test(nm);
    const isCommonCloth =
      Boolean(it.clothingLayer) ||
      /\b(clothing|clothes|jacket|coat|sweater|uniform|fatigues|hoodie|blanket|sleeping bag)\b/.test(nm);
    if (isWinterItem) {
      detectedWinter = true;
      const itemTl = Number(it.winterTl || it.sourceBuildSnapshot?.tl || 11);
      detectedWinterTl = Math.max(detectedWinterTl, itemTl);
      detectedGearTags.push(`${it.name} (Winter TL${itemTl})`);
    } else if (isCommonCloth) {
      const shift = typeof it.thermalShiftC === 'number' && Number.isFinite(it.thermalShiftC) ? it.thermalShiftC : 2;
      detectedClothingWarmthC = Math.max(detectedClothingWarmthC, shift);
      detectedGearTags.push(`${it.name} (+${shift}°C)`);
    } else if (typeof it.thermalShiftC === 'number' && Number.isFinite(it.thermalShiftC) && it.thermalShiftC !== 0) {
      detectedClothingWarmthC += it.thermalShiftC;
      detectedGearTags.push(`${it.name} (${it.thermalShiftC > 0 ? '+' : ''}${it.thermalShiftC}°C)`);
    }
    const cLvl = Math.max(0, Math.min(3, Math.round(Number(it.climateLvl || 0))));
    if (cLvl > detectedClimateLvl) {
      detectedClimateLvl = cLvl;
      detectedGearTags.push(`${it.name} (Climate ±${cLvl * 20}°C)`);
    }
    if (it.sealedSuit || /\b(sealed|vacuum suit|spacesuit|hazmat|nbc|drysuit)\b/.test(nm)) {
      detectedSealed = true;
    }
  }

  const effectiveWinterClothing = inp.envWinterClothing || detectedWinter;
  const effectiveWinterTl = inp.envWinterClothing ? inp.envWinterTl : detectedWinterTl || inp.envWinterTl;
  const exactArmorFrac =
    inp.envArmorCovOverride === 'auto' && wornCov && wornCov.armorCoverageFrac > 0
      ? wornCov.armorCoverageFrac
      : undefined;
  const effectiveArmorBt =
    exactArmorFrac !== undefined && wornCov && wornCov.weightedArmorBt > 0
      ? wornCov.weightedArmorBt
      : maxArmorBt;
  const exactClothingFrac =
    !inp.envWinterClothing && wornCov
      ? effectiveWinterClothing && wornCov.winterCoverageFrac > 0
        ? wornCov.winterCoverageFrac
        : wornCov.clothingCoverageFrac > 0
          ? wornCov.clothingCoverageFrac
          : undefined
      : undefined;

  const tempResult = calcFeltTemperature({
    ambientC: inp.envAmbientC,
    medium: inp.envMedium,
    windMs: inp.envWindMs,
    wet: inp.envWet,
    armorBt: effectiveArmorBt,
    armorCoverage,
    armorCoverageFrac: exactArmorFrac,
    winterClothing: effectiveWinterClothing,
    winterTl: effectiveWinterTl,
    clothingCoverageFrac: exactClothingFrac,
    clothingWarmthC: detectedClothingWarmthC,
    climateControlC: detectedClimateLvl * 20,
    sealedSuit: detectedSealed,
  });

  const htsResult = calcHungerThirstSleep({
    hlt: derived.effectiveAttrs.HLT,
    exertionMax: derived.exertionMax,
    hotOrHumid: inp.htsHotHumid || tempResult.zone === 'hot',
    resting: inp.htsResting,
    hoursAwake: inp.htsHoursAwake,
  });

  const strSq = Math.max(1, derived.effectiveAttrs.STR * derived.effectiveAttrs.STR);
  const encLevels =
    derived.carriedMassKg <= strSq ? 0 : Math.floor(derived.carriedMassKg / strSq);
  const activeTempMod = inp.exUseTempMod ? tempResult.tempExertionMod : inp.exManualTempMod;

  const exertionResult = calcExertionTime({
    baseHlt: derived.exertionBaseHlt,
    exertionUsed: character.exertionUsed,
    activityLevel: inp.exActivityLevel,
    encumbranceLevels: encLevels,
    pressure: inp.exPressure,
    tempExertionMod: activeTempMod,
    disableRecovery: inp.exDisableRecovery,
  });

  const totalLt = derived.hitLocRows.reduce((s, l) => s + l.lt, 0);
  const totalNl = derived.hitLocRows.reduce((s, l) => s + l.nl, 0);
  const largestSingleLtImp = derived.hitLocRows.reduce((mx, l) => Math.max(mx, l.lt > 0 ? l.imp : 0), 0);

  const hasSheetBrokenBone =
    derived.hitLocRows.some((l) => l.brokenBone) ||
    (character.bleedingWounds || []).some((w) => w.brokenBone);

  const recoveryResult = calcCombatRecovery({
    hlt: derived.effectiveAttrs.HLT,
    currentHlt: derived.currentHlt,
    exertionUsed: character.exertionUsed,
    nlDamage: totalNl,
    ltDamage: totalLt,
    largestSingleLtImp,
    careLevel: inp.recCareLevel,
    brokenBone: inp.recBrokenBone,
    regenTier: inp.recRegenTier,
  });

  const alcoholResult = calcAlcoholHazard({
    doses: inp.alcDoses,
    hlt: character.attrs.HLT,
    awr: character.attrs.AWR,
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
    hlt: character.attrs.HLT,
    wilApt: derived.attrApt.WIL,
    hasAccelTol: inp.accelHasTol,
    turnMode: inp.accelTurnMode,
    turnDeg: inp.accelTurnDeg,
  });

  const radResult = calcRadiationHazard({
    rads: inp.radRads,
    hlt: character.attrs.HLT,
  });

  const gravResult = calcGravityHazard({
    gravityG: inp.gravG,
    str: character.attrs.STR,
    weightKg: character.weightKg,
    carriedKg: derived.carriedMassKg,
    gravSkill: inp.gravSkill,
    wil: character.attrs.WIL,
  });

  return {
    avgTorsoSoak,
    maxArmorBt: effectiveArmorBt,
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
    detectedGearTags,
    detectedSealed,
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
  const [liveRollMsg, setLiveRollMsg] = useState('');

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
    detectedGearTags,
    detectedSealed,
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
  const drugResistVal = drugResistAttr === 'WIL' ? character.attrs.WIL : character.attrs.HLT;
  const drugRoll = corpsRollTarget(drugResistVal, drugEffDiff);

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
              min={-4}
              max={25}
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
            <div>Move: <strong>+{shotResult.firerMoveDiff}</strong>F / <strong>+{shotResult.targetMoveDiff}</strong>T</div>
            <div>Aim Bonus: <strong>−{shotResult.aimBonus}</strong></div>
            <div>DV Rule: <strong>{inputs.shotUnderwater ? '−1/band' : '−1 / 6 bands'}</strong></div>
          </div>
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
            Felt {tempResult.feltC}°C ({tempResult.feltF}°F) · +{tempResult.tempExertionMod} Ex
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
                  envWinterClothing: pr.winterClothing,
                  envWinterTl: pr.winterTl,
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
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Wind (m/s, max 5)</span>
            <NumBox value={inputs.envWindMs} min={0} allowFloat onChange={(v) => set('envWindMs', v)} />
          </label>
          <label>
            <span className="text-[11px] text-[var(--ink-muted)]">Armor Cov (B.T. {maxArmorBt})</span>
            <select
              value={inputs.envArmorCovOverride}
              onChange={(e) => set('envArmorCovOverride', e.target.value as FieldCalcInputs['envArmorCovOverride'])}
              className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-xs"
            >
              <option value="auto">Auto ({armorCoverageLabel})</option>
              <option value="none">None (×0)</option>
              <option value="torso">Torso (×1)</option>
              <option value="partial">Torso+Head/Limbs (×2)</option>
              <option value="full">Full Body (×3)</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={inputs.envWet} onChange={(e) => set('envWet', e.target.checked)} className="accent-[var(--accent)]" />
            <span>Wet (Wind ×3)</span>
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={inputs.envWinterClothing} onChange={(e) => set('envWinterClothing', e.target.checked)} className="accent-[var(--accent)]" />
            <span>Winter Insulation</span>
          </label>
          {inputs.envWinterClothing && (
            <label className="flex items-center gap-1">
              <span className="text-[11px] text-[var(--ink-muted)]">TL</span>
              <CompactNumInput
                ariaLabel="Winter clothing tech level"
                min={1}
                max={19}
                value={inputs.envWinterTl}
                onChange={(v) => set('envWinterTl', Math.max(1, v))}
                className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-xs text-[var(--ink-main)]"
              />
            </label>
          )}
        </div>

        <div className="bg-[var(--bg-well)] p-2 border border-[var(--border-line)] font-mono-num text-[11px] space-y-1">
          <div className="flex flex-wrap justify-between gap-1">
            <span><strong>{tempResult.condition}</strong></span>
            <span>
              Wind {signed(tempResult.windChillC)}°C · Armor +{tempResult.armorWarmthC}°C
              {tempResult.winterBonusC > 0 ? ` · Winter +${tempResult.winterBonusC}°C` : ''}
              {tempResult.clothingWarmthC !== 0 ? ` · Cloth ${signed(tempResult.clothingWarmthC)}°C` : ''}
              {tempResult.climateShiftC !== 0 ? ` · Climate ${signed(tempResult.climateShiftC)}°C` : ''}
            </span>
          </div>
          {detectedGearTags.length > 0 && (
            <div className="text-[10px] text-[var(--accent-sec)]">
              Auto-equipped gear: {detectedGearTags.slice(0, 4).join(' · ')}
              {detectedSealed ? ' · Sealed Suit' : ''}
            </div>
          )}
        </div>

        {/* Hunger / Thirst / Sleep Mini-Tracker (CORPS pp. 93-94) */}
        <div className="border-t border-[var(--border-line)] pt-2 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-[var(--ink-main)]">Hunger, Thirst &amp; Sleep (HLT {character.attrs.HLT})</span>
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
              Pool: <strong>{exertionResult.startRemaining}/{exertionResult.exertionMax}</strong> (HLT {exertionResult.currentHlt}/{exertionResult.baseHlt})
            </div>
            <div>
              Eff Lvl {exertionResult.effectiveLevel} (+{encLevels} Enc) · {exertionResult.effectiveIntervalLabel}
            </div>
            <div>
              Burn: <strong>{exertionResult.burnPerHour}/hr</strong> · Rec: <strong>{exertionResult.recoveryPerHour}/hr</strong>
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
              <strong>{recoveryResult.ltDurationLabel}</strong>
            </div>
          </div>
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
                Base Diff <strong>{alcoholResult.baseDiff}</strong> → Eff Diff <strong>{alcoholResult.effDiff}</strong> vs Eff HLT <strong>{alcoholResult.effHlt}</strong> (HLT {character.attrs.HLT} + Drink {inputs.alcDrinkSkill})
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
            <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 space-y-1 text-[11px]">
              <div className="font-mono-num flex justify-between">
                <span>HLT Test Difficulty (rolled 3×): <strong>{radResult.hltDiff}</strong> vs HLT {character.attrs.HLT}</span>
                <span className="font-bold text-[var(--accent)]">{radResult.roll.label}</span>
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
    </div>
  );
};
