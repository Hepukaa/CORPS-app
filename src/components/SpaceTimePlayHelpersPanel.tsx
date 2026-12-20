import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Compass,
  Crosshair,
  Dices,
  Footprints,
  Gauge,
  Globe,
  Shield,
  Sparkles,
  Swords,
  Target,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  STAttrKey,
  STDerived,
  SpaceTimeCharacter,
  findMatchingWeaponSkill,
  getSTCarryState,
  getSkillGovAttrs,
  isSTUnarmedSkill,
} from '../engine/spacetimeMath';
import { CompactNumInput } from './FormFields';
import {
  STCombatSector,
  STEnvironmentInput,
  STRecoilStance,
  ST_AIM_RC_TABLE,
  ST_AREA_KNOWLEDGE_TABLE,
  ST_CLOSE_GROUP_LABELS,
  ST_COMBAT_MODIFIERS_REF,
  ST_DMG_RC_TABLE,
  ST_EXERTION_INTERVALS,
  ST_RANGE_BANDS,
  ST_RANGE_CLASSES,
  ST_SECTOR_MODS,
  calcAttrNextLevelCost,
  calcConsecutiveRecoilPenalty,
  calcMovementAndEnvironment,
  calcRangedAttackResolution,
  calcSkillNextLevelCost,
  calcUnboughtSkillDefault,
  calcWeaponInitiative,
  rollImprovementCheck,
  stCalcUmcTaskTarget,
  stCompetenceTier,
} from '../engine/spacetimeRulesEngine';
import { ST_SKILL_CATALOG, lookupCatalogCloseGroup, resolveSkillForSystem } from '../data/spacetimeCatalog';

export type HelperSubSection = 'combat' | 'movement' | 'skills_umc' | 'xp';

interface SpaceTimePlayHelpersPanelProps {
  character: SpaceTimeCharacter;
  derived: STDerived;
  onUpdateInPlay: (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onNotify: (msg: string) => void;
  activeSection?: HelperSubSection;
  hideSubNav?: boolean;
}

export const SpaceTimePlayHelpersPanel: React.FC<SpaceTimePlayHelpersPanelProps> = ({
  character,
  derived,
  onUpdateInPlay,
  onNotify,
  activeSection,
  hideSubNav = false,
}) => {
  const [internalSection, setInternalSection] = useState<HelperSubSection>(activeSection || 'combat');
  const section = activeSection ?? internalSection;

  const activeRuleset: 'spacetime' | 'timelords' =
    character.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime';
  const firearmMinInit = activeRuleset === 'timelords' ? 10 : 12;

  // Combat Initiative toggles
  const [initHolding, setInitHolding] = useState(false);
  const [initNonCombat, setInitNonCombat] = useState(false);
  const [initHipfire, setInitHipfire] = useState(false);
  const [initLengthAdv, setInitLengthAdv] = useState(false);
  const [initSector, setInitSector] = useState<STCombatSector>('front');

  // Interactive Ranged Attack Calculator (TL2e pp. 55-58, 136 / ST / 3G3)
  const rangedWeaponsList = useMemo(
    () => (character.rangedWeapons || []).filter((w) => getSTCarryState(w) !== 'stowed'),
    [character.rangedWeapons]
  );
  const [rangedWeaponId, setRangedWeaponId] = useState<string>(rangedWeaponsList[0]?.id || '__custom__');
  const [customRangedSkill, setCustomRangedSkill] = useState<number>(10);
  const [customRangedIa, setCustomRangedIa] = useState<number>(0);
  const [customRangedDv, setCustomRangedDv] = useState<number>(20);
  const [customAimRc, setCustomAimRc] = useState<number>(3);
  const [customDmgRc, setCustomDmgRc] = useState<number>(3);
  const [customIsEnergy, setCustomIsEnergy] = useState<boolean>(false);
  const [rangeMeters, setRangeMeters] = useState<number>(0);
  const [steadyPhases, setSteadyPhases] = useState<number>(0);
  const [bracePhases, setBracePhases] = useState<number>(0);
  const [twoHandsOn1H, setTwoHandsOn1H] = useState<boolean>(false);
  const [laserSight, setLaserSight] = useState<boolean>(false);
  const [scopePower, setScopePower] = useState<number>(1);
  const [inVacuum, setInVacuum] = useState<boolean>(false);
  const [rangedHipfire, setRangedHipfire] = useState<boolean>(false);
  const [visualCover, setVisualCover] = useState<boolean>(false);
  const [camouflage, setCamouflage] = useState<boolean>(false);
  const [firerMoveM, setFirerMoveM] = useState<number>(0);
  const [firerDodging, setFirerDodging] = useState<boolean>(false);
  const [gyroStabilized, setGyroStabilized] = useState<boolean>(false);
  const [targetMoveM, setTargetMoveM] = useState<number>(0);
  const [targetDodging, setTargetDodging] = useState<boolean>(false);
  const [firingArc, setFiringArc] = useState<'I' | 'II_VI' | 'III_V' | 'IV'>('I');
  const [firingTwoWeapons, setFiringTwoWeapons] = useState<boolean>(false);
  const [twoHandedFired1H, setTwoHandedFired1H] = useState<boolean>(false);
  const [calledShot, setCalledShot] = useState<boolean>(false);
  const [consecutiveShotIdx, setConsecutiveShotIdx] = useState<number>(1);
  const [rofBurst, setRofBurst] = useState<number>(1);
  const [extraRangedMod, setExtraRangedMod] = useState<number>(0);
  const [rangedRollLog, setRangedRollLog] = useState<
    { id: string; label: string; roll: number; target: number; ok: boolean; detail: string }[]
  >([]);
  const [rangeTableView, setRangeTableView] = useState<'summary' | 'aim' | 'dmg'>('summary');

  useEffect(() => {
    if (rangedWeaponId !== '__custom__' && !rangedWeaponsList.some((w) => w.id === rangedWeaponId)) {
      setRangedWeaponId(rangedWeaponsList[0]?.id || '__custom__');
    }
  }, [rangedWeaponId, rangedWeaponsList]);

  // Environment controls
  const [env, setEnv] = useState<STEnvironmentInput>({
    tempC: 20,
    gravityG: 1.0,
    atmosphere: 'standard',
  });
  const [breathRoll, setBreathRoll] = useState<number | null>(null);

  // UMC & Task Roller + Skill Relations Browser
  const [umcMode, setUmcMode] = useState<'owned_skill' | 'unbought_default' | 'attr'>('owned_skill');
  const [selectedOwnedId, setSelectedOwnedId] = useState<string>(character.skills[0]?.id || '');
  const [selectedCatalogName, setSelectedCatalogName] = useState<string>(ST_SKILL_CATALOG[0]?.name || 'Pistol');
  const [selectedAttr, setSelectedAttr] = useState<STAttrKey>('DEX');
  const [umcMod, setUmcMod] = useState<number>(0);
  const [nonCombat2x, setNonCombat2x] = useState<boolean>(false);
  const [applySheetPenalties, setApplySheetPenalties] = useState<boolean>(true);
  const [relationsSearch, setRelationsSearch] = useState<string>('');
  const [relationsCategory, setRelationsCategory] = useState<string>('ALL');
  const [umcRollHistory, setUmcRollHistory] = useState<
    { id: string; time: string; label: string; roll: number; target: number; ok: boolean; detail: string }[]
  >([]);

  // XP / Improvement Helper state
  const [xpDiceTier, setXpDiceTier] = useState<1 | 2 | 3>(2);
  const [xpLogs, setXpLogs] = useState<string[]>([]);

  // Unified skill lookup helper using spacetimeMath.findMatchingWeaponSkill + Skill Relations default fallback
  const resolveWeaponSkill = useMemo(() => {
    return (skillName: string, weaponName: string, isFirearm: boolean) => {
      const matched = findMatchingWeaponSkill(
        skillName,
        weaponName,
        character.skills || [],
        character.staminaLoss || 0,
        derived.globalImpairments.SKILL || 0,
        derived.healthyAttrs,
        derived.effectiveAttrs,
        'DEX'
      );
      if (matched.matched) {
        const specSuffix = matched.specificBonus > 0 ? ` +${matched.specificBonus} spec` : '';
        return {
          level: matched.effectiveSkill,
          healthyLevel: matched.healthyLevel,
          source: `${matched.skillName}${specSuffix}`,
        };
      }
      const grp = lookupCatalogCloseGroup(skillName || (isFirearm ? 'Pistol' : 'Melee Weapon'));
      const def = calcUnboughtSkillDefault(
        skillName || 'Weapon',
        ['DEX'],
        grp,
        character.skills || [],
        derived.effectiveAttrs,
        lookupCatalogCloseGroup
      );
      const liveDefault = Math.max(0, def.defaultLevel + (derived.totalSkillPenalty || 0));
      return {
        level: liveDefault,
        healthyLevel: def.defaultLevel,
        source: `Default (${def.basis.replace('_', ' ')})`,
      };
    };
  }, [character.skills, character.staminaLoss, derived]);

  // Per-weapon Initiative list (equipped weapons + ALL owned unarmed skills: Martial Arts, Brawling, Boxing, Wrestling)
  const weaponInits = useMemo(() => {
    const rows: {
      id: string;
      name: string;
      type: 'Ranged' | 'HTH' | 'Unarmed';
      skillUsed: string;
      skillLevel: number;
      dvLabel: string;
      recoilPenalty: number | null;
      initRes: ReturnType<typeof calcWeaponInitiative>;
    }[] = [];

    for (const w of character.rangedWeapons || []) {
      if (getSTCarryState(w) !== 'equipped') continue;
      const text = `${w.name} ${w.skill} ${w.caliber || ''} ${w.notes || ''}`;
      const isFirearm = !/\bbow\b|crossbow|cbow|sling|throw|dart|shuriken|bola|boomerang|blowgun/i.test(text);
      const isEnergy = /\blaser\b|\bplasma\b|\bbeam\b|\bparticle\b|\bblaster\b|\bmaser\b|\bphaser\b|\brecoilless\b|\benergy\b/i.test(text);
      const sk = resolveWeaponSkill(w.skill || 'Pistol', w.name, isFirearm);
      const live = derived.rangedWeaponStats?.[w.id];
      const h = (w.hands || '1H').toUpperCase();
      const stance: STRecoilStance =
        h === '2H' && w.useTwoHanded === false
          ? '2h_as_1h'
          : w.useTwoHanded || h === '2H'
            ? '2h'
            : '1h';
      rows.push({
        id: w.id,
        name: w.name,
        type: 'Ranged',
        skillUsed: sk.source,
        skillLevel: sk.level,
        dvLabel: `${live ? live.effectiveDv : w.dv} ${w.dmgClass} (RC ${w.aimRc}/${w.dmgRc})`,
        recoilPenalty: isFirearm
          ? calcConsecutiveRecoilPenalty(live ? live.effectiveDv : w.dv, derived.effectiveAttrs.STR, stance, isEnergy)
          : null,
        initRes: calcWeaponInitiative({
          weaponName: w.name,
          weaponSkillName: w.skill,
          skillLevel: sk.level,
          weaponInit: w.init || 0,
          isFirearm,
          physicalSpeedEff: derived.physicalSpeedEff,
          charInitMod: character.initiativeMod || 0,
          holding: initHolding,
          nonCombat: initNonCombat,
          hipfire: initHipfire,
          lengthAdvantage: false,
          sector: initSector,
          ruleset: activeRuleset,
        }),
      });
    }

    for (const w of character.hthWeapons || []) {
      if (getSTCarryState(w) !== 'equipped') continue;
      const sk = resolveWeaponSkill(w.skill || 'Melee Weapon', w.name, false);
      const live = derived.hthWeaponStats?.[w.id];
      rows.push({
        id: w.id,
        name: w.name,
        type: 'HTH',
        skillUsed: sk.source,
        skillLevel: sk.level,
        dvLabel: `${live ? live.effectiveDv : w.dv} ${w.dmgClass} (${w.lengthM}m)`,
        recoilPenalty: null,
        initRes: calcWeaponInitiative({
          weaponName: w.name,
          weaponSkillName: w.skill,
          skillLevel: sk.level,
          weaponInit: w.init || 0,
          isFirearm: false,
          physicalSpeedEff: derived.physicalSpeedEff,
          charInitMod: character.initiativeMod || 0,
          holding: initHolding,
          nonCombat: initNonCombat,
          hipfire: false,
          lengthAdvantage: initLengthAdv,
          sector: initSector,
          ruleset: activeRuleset,
        }),
      });
    }

    // Owned Unarmed skills (Martial Arts [MRTS], Brawling [BRWL], Boxing [BOXG], Wrestling [WRTS])
    const ownedUnarmed = (character.skills || [])
      .filter((s) => !s.isSpecific && s.level > 0 && isSTUnarmedSkill(s))
      .sort((a, b) => b.level - a.level);

    if (ownedUnarmed.length > 0) {
      for (const sk of ownedUnarmed) {
        const cleanName = sk.name.replace(/\[[^\]]*\]/g, '').trim();
        const isWrestle = /wrestl|wrts|grappl/i.test(`${sk.name} ${sk.abbr || ''}`);
        const liveLvl = Math.max(0, sk.level + (derived.totalSkillPenalty || 0));
        rows.push({
          id: `unarmed_${sk.id}`,
          name: `Unarmed — ${cleanName}`,
          type: 'Unarmed',
          skillUsed: sk.abbr ? `${cleanName} [${sk.abbr}]` : cleanName,
          skillLevel: liveLvl,
          dvLabel: isWrestle
            ? `Grapple / Throw (STR ${derived.effectiveAttrs.STR})`
            : `Punch ${derived.punchDv}${derived.punchClass} / Kick ${derived.kickDv}${derived.kickClass}`,
          recoilPenalty: null,
          initRes: calcWeaponInitiative({
            weaponName: cleanName,
            weaponSkillName: sk.name,
            skillLevel: liveLvl,
            weaponInit: 0,
            isFirearm: false,
            physicalSpeedEff: derived.physicalSpeedEff,
            charInitMod: character.initiativeMod || 0,
            holding: initHolding,
            nonCombat: initNonCombat,
            hipfire: false,
            lengthAdvantage: initLengthAdv,
            sector: initSector,
            ruleset: activeRuleset,
          }),
        });
      }
    } else {
      const defUnarmed = resolveWeaponSkill('Brawling', 'Unarmed', false);
      rows.push({
        id: 'unarmed_default',
        name: 'Unarmed (Brawling / Default)',
        type: 'Unarmed',
        skillUsed: defUnarmed.source,
        skillLevel: defUnarmed.level,
        dvLabel: `Punch ${derived.punchDv}${derived.punchClass} / Kick ${derived.kickDv}${derived.kickClass}`,
        recoilPenalty: null,
        initRes: calcWeaponInitiative({
          weaponName: 'Unarmed',
          weaponSkillName: defUnarmed.source,
          skillLevel: defUnarmed.level,
          weaponInit: 0,
          isFirearm: false,
          physicalSpeedEff: derived.physicalSpeedEff,
          charInitMod: character.initiativeMod || 0,
          holding: initHolding,
          nonCombat: initNonCombat,
          hipfire: false,
          lengthAdvantage: initLengthAdv,
          sector: initSector,
          ruleset: activeRuleset,
        }),
      });
    }

    return rows;
  }, [
    character.rangedWeapons,
    character.hthWeapons,
    character.skills,
    character.initiativeMod,
    derived,
    resolveWeaponSkill,
    initHolding,
    initNonCombat,
    initHipfire,
    initLengthAdv,
    initSector,
    activeRuleset,
  ]);

  // Active Ranged Attack Calculation (includes +80 at 0m, +30..+55 at 1m, up to +100+ with steady/brace/laser/energy)
  const rangedCalcContext = useMemo(() => {
    const selWeapon = rangedWeaponsList.find((w) => w.id === rangedWeaponId) || null;
    if (selWeapon) {
      const live = derived.rangedWeaponStats?.[selWeapon.id];
      const text = `${selWeapon.name} ${selWeapon.skill} ${selWeapon.caliber || ''} ${selWeapon.notes || ''}`;
      const isFirearm = !/\bbow\b|crossbow|cbow|sling|throw|dart|shuriken|bola|boomerang|blowgun/i.test(text);
      const isEnergy = /\blaser\b|\bplasma\b|\bbeam\b|\bparticle\b|\bblaster\b|\bmaser\b|\bphaser\b|\brecoilless\b|\benergy\b/i.test(text);
      const sk = resolveWeaponSkill(selWeapon.skill || 'Pistol', selWeapon.name, isFirearm);
      const stance: STRecoilStance = twoHandedFired1H
        ? '2h_as_1h'
        : selWeapon.useTwoHanded || (selWeapon.hands || '').toUpperCase() === '2H' || twoHandsOn1H
          ? '2h'
          : '1h';
      const dv = live ? live.effectiveDv : selWeapon.dv;
      const recoilPerShot = isFirearm
        ? calcConsecutiveRecoilPenalty(dv, derived.effectiveAttrs.STR, stance, isEnergy)
        : 0;
      const result = calcRangedAttackResolution({
        skillLevel: sk.level,
        weaponIa: selWeapon.ia || 0,
        weaponDv: dv,
        aimRc: selWeapon.aimRc || 3,
        dmgRc: selWeapon.dmgRc || selWeapon.aimRc || 3,
        rangeMeters,
        isEnergyWeapon: isEnergy,
        inVacuum,
        steadyPhases,
        twoHandsOn1H,
        bracePhases,
        laserSight,
        scopePower,
        hipfire: rangedHipfire,
        visualCover,
        camouflage,
        firerMoveMeters: firerMoveM,
        firerDodging,
        gyroStabilized,
        targetMoveMeters: targetMoveM,
        targetDodging,
        firingArc,
        firingTwoWeapons,
        twoHandedFired1H,
        calledShot,
        consecutiveShotIndex: consecutiveShotIdx,
        recoilPerShot,
        rofBurst,
        extraMod: extraRangedMod,
      });
      return {
        label: selWeapon.name,
        skillName: sk.source,
        skillLevel: sk.level,
        dv,
        dmgClass: selWeapon.dmgClass,
        aimRc: selWeapon.aimRc || 3,
        dmgRc: selWeapon.dmgRc || selWeapon.aimRc || 3,
        isEnergy,
        recoilPerShot,
        result,
      };
    }

    const recoilPerShot = calcConsecutiveRecoilPenalty(
      customRangedDv,
      derived.effectiveAttrs.STR,
      twoHandedFired1H ? '2h_as_1h' : twoHandsOn1H ? '2h' : '1h',
      customIsEnergy
    );
    const result = calcRangedAttackResolution({
      skillLevel: customRangedSkill,
      weaponIa: customRangedIa,
      weaponDv: customRangedDv,
      aimRc: customAimRc,
      dmgRc: customDmgRc,
      rangeMeters,
      isEnergyWeapon: customIsEnergy,
      inVacuum,
      steadyPhases,
      twoHandsOn1H,
      bracePhases,
      laserSight,
      scopePower,
      hipfire: rangedHipfire,
      visualCover,
      camouflage,
      firerMoveMeters: firerMoveM,
      firerDodging,
      gyroStabilized,
      targetMoveMeters: targetMoveM,
      targetDodging,
      firingArc,
      firingTwoWeapons,
      twoHandedFired1H,
      calledShot,
      consecutiveShotIndex: consecutiveShotIdx,
      recoilPerShot,
      rofBurst,
      extraMod: extraRangedMod,
    });
    return {
      label: 'Custom Ranged Shot',
      skillName: 'Custom Skill',
      skillLevel: customRangedSkill,
      dv: customRangedDv,
      dmgClass: 'B',
      aimRc: customAimRc,
      dmgRc: customDmgRc,
      isEnergy: customIsEnergy,
      recoilPerShot,
      result,
    };
  }, [
    rangedWeaponsList,
    rangedWeaponId,
    derived,
    resolveWeaponSkill,
    customRangedSkill,
    customRangedIa,
    customRangedDv,
    customAimRc,
    customDmgRc,
    customIsEnergy,
    rangeMeters,
    inVacuum,
    steadyPhases,
    twoHandsOn1H,
    bracePhases,
    laserSight,
    scopePower,
    rangedHipfire,
    visualCover,
    camouflage,
    firerMoveM,
    firerDodging,
    gyroStabilized,
    targetMoveM,
    targetDodging,
    firingArc,
    firingTwoWeapons,
    twoHandedFired1H,
    calledShot,
    consecutiveShotIdx,
    rofBurst,
    extraRangedMod,
  ]);

  const handleRollRangedAttack = () => {
    const roll = Math.floor(Math.random() * 20) + 1;
    const tgt = rangedCalcContext.result.finalTarget;
    const impossible = rangedCalcContext.result.impossibleShot;
    const ok = !impossible && (roll === 1 || (roll !== 20 && roll <= tgt));
    const margin = tgt - roll;
    const detail = impossible
      ? roll === 1
        ? 'NAT 1 on Impossible Shot (+20 re-check!)'
        : 'Out of Range / Impossible'
      : roll === 1
        ? `NAT 1 CRIT! (Eff DV ${rangedCalcContext.result.effectiveDv}${rangedCalcContext.dmgClass})`
        : roll === 20
          ? 'NAT 20 FUMBLE!'
          : ok
            ? `HIT by ${margin} (Eff DV ${rangedCalcContext.result.effectiveDv}${rangedCalcContext.dmgClass})`
            : `MISS by ${Math.abs(margin)}`;
    setRangedRollLog((prev) =>
      [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: `${rangedCalcContext.label} @ ${rangeMeters}m`,
          roll,
          target: tgt,
          ok,
          detail,
        },
        ...prev,
      ].slice(0, 8)
    );
    onNotify(`${rangedCalcContext.label} @ ${rangeMeters}m: Rolled ${roll} vs ≤${tgt} → ${detail}`);
  };

  const moveEnv = useMemo(() => calcMovementAndEnvironment(derived, env), [derived, env]);

  // Skill Relations computed defaults across full catalog
  const catalogDefaults = useMemo(() => {
    const q = relationsSearch.trim().toLowerCase();
    return ST_SKILL_CATALOG.map((entry) => ({
      entry,
      res: resolveSkillForSystem(entry, activeRuleset),
    }))
      .filter(({ entry, res }) => {
        if (relationsCategory !== 'ALL' && entry.category !== relationsCategory) return false;
        if (
          q &&
          !entry.name.toLowerCase().includes(q) &&
          !entry.category.toLowerCase().includes(q) &&
          !(res.abbr || '').toLowerCase().includes(q) &&
          !entry.pageRef.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map(({ entry, res }) => ({
        entry,
        res,
        def: calcUnboughtSkillDefault(
          entry.name,
          res.attrs,
          entry.closeGroup,
          character.skills,
          derived.effectiveAttrs,
          lookupCatalogCloseGroup
        ),
      }));
  }, [character.skills, derived.effectiveAttrs, relationsSearch, relationsCategory, activeRuleset]);

  // Active UMC Roller base calculation
  const umcSelection = useMemo(() => {
    let label = '';
    let baseLevel = 0;
    let penalty = 0;
    if (umcMode === 'owned_skill') {
      const sk = character.skills.find((s) => s.id === selectedOwnedId) || character.skills[0];
      if (sk) {
        label = sk.name;
        baseLevel = sk.level;
        penalty = applySheetPenalties ? derived.totalSkillPenalty : 0;
      }
    } else if (umcMode === 'unbought_default') {
      const cat = ST_SKILL_CATALOG.find((c) => c.name === selectedCatalogName) || ST_SKILL_CATALOG[0];
      if (cat) {
        const res = resolveSkillForSystem(cat, activeRuleset);
        const d = calcUnboughtSkillDefault(
          cat.name,
          res.attrs,
          cat.closeGroup,
          character.skills,
          derived.effectiveAttrs,
          lookupCatalogCloseGroup
        );
        label = `${cat.name}${res.abbr ? ` [${res.abbr}]` : ''} [${d.basis.replace('_', ' ')}]`;
        baseLevel = d.defaultLevel;
        penalty = applySheetPenalties ? derived.totalSkillPenalty : 0;
      }
    } else {
      label = `${selectedAttr} (${ST_ATTR_LABELS[selectedAttr]})`;
      baseLevel = derived.effectiveAttrs[selectedAttr] ?? 10;
      penalty = 0;
    }
    const netBase = Math.max(0, baseLevel + penalty);
    const res = stCalcUmcTaskTarget(netBase, umcMod, nonCombat2x);
    return { label, rawBase: baseLevel, penalty, netBase, res };
  }, [
    umcMode,
    selectedOwnedId,
    selectedCatalogName,
    selectedAttr,
    character.skills,
    derived,
    applySheetPenalties,
    umcMod,
    nonCombat2x,
    activeRuleset,
  ]);

  const handleRollUmc = () => {
    const roll = Math.floor(Math.random() * 20) + 1;
    const target = umcSelection.res.target;
    const ok = roll === 1 || (roll !== 20 && roll <= target);
    const margin = target - roll;
    const entry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label: umcSelection.label,
      roll,
      target,
      ok,
      detail: `${roll === 1 ? 'NAT 1 CRIT!' : roll === 20 ? 'NAT 20 FUMBLE!' : ok ? `Made by ${margin}` : `Missed by ${Math.abs(margin)}`} · Base ${umcSelection.netBase}${nonCombat2x ? ' ×2' : ''} · UMC ${umcMod >= 0 ? `+${umcMod}` : umcMod}`,
    };
    setUmcRollHistory((prev) => [entry, ...prev].slice(0, 14));
    onNotify(`${entry.label}: Rolled ${roll} vs ${target} → ${ok ? 'SUCCESS' : 'FAIL'}`);
  };

  const handleRollAttrImprovement = (k: STAttrKey) => {
    const cur = character.attrs[k]?.base ?? 10;
    const res = rollImprovementCheck(cur, xpDiceTier);
    if (res.succeeded && res.pointsGained > 0) {
      onUpdateInPlay((prev) => ({
        ...prev,
        attrs: {
          ...prev.attrs,
          [k]: {
            ...prev.attrs[k],
            bank: (prev.attrs[k]?.bank || 0) + res.pointsGained,
          },
        },
      }));
    }
    setXpLogs((prev) => [`[${ST_ATTR_LABELS[k]}] ${res.note}`, ...prev].slice(0, 12));
    onNotify(`${ST_ATTR_LABELS[k]} XP Check: ${res.note}`);
  };

  const handleLevelUpAttrFromBank = (k: STAttrKey) => {
    const entry = character.attrs[k];
    if (!entry) return;
    const cost = calcAttrNextLevelCost(entry.base);
    if ((entry.bank || 0) < cost) {
      onNotify(`Need ${cost} banked AP to raise ${ST_ATTR_LABELS[k]} to ${entry.base + 1} (have ${entry.bank || 0}).`);
      return;
    }
    onUpdateInPlay((prev) => ({
      ...prev,
      attrs: {
        ...prev.attrs,
        [k]: {
          ...prev.attrs[k],
          base: prev.attrs[k].base + 1,
          bank: prev.attrs[k].bank - cost,
        },
      },
    }));
    onNotify(`Raised ${ST_ATTR_LABELS[k]} to ${entry.base + 1} using ${cost} banked AP!`);
  };

  const handleRollSkillImprovement = (skillId: string) => {
    const sk = character.skills.find((s) => s.id === skillId);
    if (!sk) return;
    const res = rollImprovementCheck(sk.level, xpDiceTier);
    if (res.succeeded && res.pointsGained > 0) {
      onUpdateInPlay((prev) => ({
        ...prev,
        skills: prev.skills.map((s) =>
          s.id === skillId ? { ...s, bank: (s.bank || 0) + res.pointsGained } : s
        ),
      }));
    }
    setXpLogs((prev) => [`[${sk.name}] ${res.note}`, ...prev].slice(0, 12));
    onNotify(`${sk.name} XP Check: ${res.note}`);
  };

  const handleLevelUpSkillFromBank = (skillId: string) => {
    const sk = character.skills.find((s) => s.id === skillId);
    if (!sk) return;
    const cost = calcSkillNextLevelCost(character, sk);
    if ((sk.bank || 0) < cost) {
      onNotify(`Need ${cost} banked SP to raise ${sk.name} to ${sk.level + 1} (have ${sk.bank || 0}).`);
      return;
    }
    onUpdateInPlay((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.id === skillId ? { ...s, level: s.level + 1, bank: s.bank - cost } : s
      ),
    }));
    onNotify(`Raised ${sk.name} to ${sk.level + 1} using ${cost} banked SP!`);
  };

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(ST_SKILL_CATALOG.map((c) => c.category)))],
    []
  );

  return (
    <div className="space-y-3">
      {/* Optional Sub-navigation bar (hidden when embedded in consolidated Combat & Tools tab) */}
      {!hideSubNav && (
        <div className="flex flex-wrap items-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-strong)] p-1.5">
          {[
            { id: 'combat' as const, label: 'Init & Ranged Calc', icon: Swords },
            { id: 'movement' as const, label: 'Movement & Env', icon: Footprints },
            { id: 'skills_umc' as const, label: 'UMC & Skill Defaults', icon: BookOpen },
            { id: 'xp' as const, label: 'XP Banks', icon: Award },
          ].map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInternalSection(t.id)}
                className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-colors ${
                  active
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}

      {/* ── SECTION 1: PER-WEAPON INITIATIVE, RANGED ATTACK (+80/+100+) & COMBAT REF ── */}
      {section === 'combat' && (
        <div className="space-y-3">
          {/* Top Row: Per-Weapon Initiative + Interactive Ranged Attack Calculator side-by-side on wide screens */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            {/* Per-Weapon Initiative Table */}
            <div className="xl:col-span-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--warn)] flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5" />
                    Per-Weapon &amp; Unarmed Initiative ({activeRuleset === 'timelords' ? 'TL2e p. 44' : 'ST p. 42'})
                  </h3>
                  <p className="text-[10px] text-[var(--ink-muted)]">
                    ⌊(Skill + Phys Spd {derived.physicalSpeedEff}) / 2⌋ (Firearm min {firearmMinInit}) + Wpn Init · Includes Martial Arts, Brawling, Boxing &amp; Wrestling.
                  </p>
                </div>
                <div className="text-[10px] font-mono text-[var(--accent)] bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5">
                  Ph [{derived.activePhases.join(',')}] · Off {derived.offPhaseMod}
                </div>
              </div>

              {/* Situational Toggles */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={initHolding} onChange={(e) => setInitHolding(e.target.checked)} />
                  <span className="text-[var(--ok)]">Hold +5</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={initNonCombat} onChange={(e) => setInitNonCombat(e.target.checked)} />
                  <span className="text-[var(--danger)]">Non-Cbt -3</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={initHipfire} onChange={(e) => setInitHipfire(e.target.checked)} />
                  <span className="text-[var(--warn)]">Unready -3</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={initLengthAdv} onChange={(e) => setInitLengthAdv(e.target.checked)} />
                  <span className="text-[var(--accent)]">Reach +5</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5">
                  <span className="text-[var(--ink-muted)] text-[10px]">Arc:</span>
                  <select
                    value={initSector}
                    onChange={(e) => setInitSector(e.target.value as STCombatSector)}
                    className="bg-[var(--bg-surface)] text-[var(--ink-main)] text-[11px] px-1"
                  >
                    {(Object.keys(ST_SECTOR_MODS) as STCombatSector[]).map((s) => (
                      <option key={s} value={s}>{ST_SECTOR_MODS[s].label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="overflow-x-auto max-h-[340px] overflow-y-auto border border-[var(--border-line)]">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-[var(--bg-well)] z-10">
                    <tr className="border-b border-[var(--border-line)] text-[9px] uppercase text-[var(--ink-muted)]">
                      <th className="text-left py-1 px-2">Weapon / Style</th>
                      <th className="text-left py-1 px-1.5">Skill</th>
                      <th className="text-center py-1 px-1">DV / Recoil</th>
                      <th className="text-center py-1 px-1.5">Init</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weaponInits.map((r) => (
                      <tr key={r.id} className="border-b border-[var(--border-line)] hover:bg-[var(--bg-well)]/60">
                        <td className="py-1 px-2">
                          <div className="font-bold text-[var(--ink-main)] leading-tight">
                            {r.name}{' '}
                            <span className="text-[9px] font-normal text-[var(--ink-muted)]">({r.type})</span>
                          </div>
                          <div className="text-[9px] font-mono text-[var(--ink-muted)] truncate max-w-[230px]" title={r.initRes.breakdown}>
                            {r.initRes.breakdown}
                          </div>
                        </td>
                        <td className="py-1 px-1.5 text-[var(--ink-main)]">
                          <span>{r.skillUsed}</span>{' '}
                          <span className="font-mono font-bold text-[var(--accent)]">({r.skillLevel})</span>
                        </td>
                        <td className="py-1 px-1 text-center font-mono">
                          <div className="text-[var(--danger)]">{r.dvLabel}</div>
                          {r.recoilPenalty !== null && (
                            <div className="text-[9px] text-[var(--warn)]">
                              Recoil {r.recoilPenalty}/shot
                            </div>
                          )}
                        </td>
                        <td className="py-1 px-1.5 text-center">
                          <span className="inline-block px-2 py-0.5 bg-[var(--warn)]/12 border border-[var(--warn)]/50 font-mono font-bold text-[var(--warn)]">
                            {r.initRes.finalInit}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Interactive Ranged Attack & Point-Blank (+80 to +100+) Calculator */}
            <div className="xl:col-span-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5" />
                    Ranged Attack &amp; Range Mod Calculator (TL2e pp. 55–58, 136 / 3G3)
                  </h3>
                  <p className="text-[10px] text-[var(--ink-muted)]">
                    Includes official +80 (0m point-blank) to +100+ UMC aiming bonuses, 3G3 Energy +4, Recoil &amp; Damage RC drop-off.
                  </p>
                </div>
              </div>

              {/* Weapon & Range Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-[11px]">
                <label className="sm:col-span-7 flex flex-col gap-0.5">
                  <span className="text-[9px] uppercase font-bold text-[var(--ink-muted)]">Weapon</span>
                  <select
                    value={rangedWeaponId}
                    onChange={(e) => setRangedWeaponId(e.target.value)}
                    className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-xs text-[var(--ink-main)]"
                  >
                    {rangedWeaponsList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} (DV {w.dv}{w.dmgClass} · IA {w.ia >= 0 ? `+${w.ia}` : w.ia} · RC {w.aimRc}/{w.dmgRc})
                      </option>
                    ))}
                    <option value="__custom__">— Custom Ranged Parameters —</option>
                  </select>
                </label>

                <label className="sm:col-span-5 flex flex-col gap-0.5">
                  <span className="text-[9px] uppercase font-bold text-[var(--ink-muted)]">Distance (meters)</span>
                  <div className="flex items-center gap-1">
                    <CompactNumInput
                      min={0}
                      max={10000}
                      showZero
                      value={rangeMeters}
                      onChange={(v) => setRangeMeters(Math.max(0, v))}
                      className="w-20 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-1 font-mono font-bold text-[var(--warn)]"
                    />
                    <span className="text-[10px] text-[var(--ink-muted)] font-mono">
                      Band {rangedCalcContext.result.bandLabel}
                    </span>
                  </div>
                </label>
              </div>

              {/* Quick Range Presets */}
              <div className="flex flex-wrap gap-1">
                {[
                  { label: '0m (+80)', m: 0 },
                  { label: '1m', m: 1 },
                  { label: '3m', m: 3 },
                  { label: '5m', m: 5 },
                  { label: '10m', m: 10 },
                  { label: '25m', m: 25 },
                  { label: '50m', m: 50 },
                  { label: '100m', m: 100 },
                  { label: '250m', m: 250 },
                ].map((p) => (
                  <button
                    key={p.m}
                    type="button"
                    onClick={() => setRangeMeters(p.m)}
                    className={`px-1.5 py-0.5 text-[10px] font-mono border ${
                      rangeMeters === p.m
                        ? 'bg-[var(--warn)]/15 border-[var(--warn)] text-[var(--warn)] font-bold'
                        : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {rangedWeaponId === '__custom__' && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] p-2 text-[10px]">
                  <label className="flex flex-col">
                    <span className="text-[var(--ink-muted)]">Skill</span>
                    <CompactNumInput min={0} max={40} showZero value={customRangedSkill} onChange={setCustomRangedSkill} className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 font-mono" />
                  </label>
                  <label className="flex flex-col">
                    <span className="text-[var(--ink-muted)]">IA</span>
                    <CompactNumInput min={-10} max={10} showZero value={customRangedIa} onChange={setCustomRangedIa} className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 font-mono" />
                  </label>
                  <label className="flex flex-col">
                    <span className="text-[var(--ink-muted)]">DV</span>
                    <CompactNumInput min={1} max={500} showZero value={customRangedDv} onChange={setCustomRangedDv} className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 font-mono" />
                  </label>
                  <label className="flex flex-col">
                    <span className="text-[var(--ink-muted)]">Aim RC</span>
                    <CompactNumInput min={1} max={8} showZero value={customAimRc} onChange={(v) => setCustomAimRc(Math.max(1, Math.min(8, v)))} className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 font-mono" />
                  </label>
                  <label className="flex flex-col">
                    <span className="text-[var(--ink-muted)]">Dmg RC</span>
                    <CompactNumInput min={1} max={8} showZero value={customDmgRc} onChange={(v) => setCustomDmgRc(Math.max(1, Math.min(8, v)))} className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 font-mono" />
                  </label>
                  <label className="flex items-center gap-1 pt-3 cursor-pointer">
                    <input type="checkbox" checked={customIsEnergy} onChange={(e) => setCustomIsEnergy(e.target.checked)} />
                    <span>Energy</span>
                  </label>
                </div>
              )}

              {/* Compact Modifiers Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                <label className="bg-[var(--bg-well)] border border-[var(--border-line)] p-1 flex flex-col">
                  <span className="text-[var(--ink-muted)]">Steady Ph (+5/ph)</span>
                  <select value={steadyPhases} onChange={(e) => setSteadyPhases(Number(e.target.value))} className="bg-[var(--bg-surface)] text-[var(--ok)] font-mono text-[11px]">
                    <option value={0}>0 ph (+0)</option>
                    <option value={1}>1 ph (+5)</option>
                    <option value={2}>2 ph (+10)</option>
                    <option value={3}>3 ph (+15)</option>
                    <option value={4}>4 ph (+20 2H-1H)</option>
                  </select>
                </label>
                <label className="bg-[var(--bg-well)] border border-[var(--border-line)] p-1 flex flex-col">
                  <span className="text-[var(--ink-muted)]">Brace Ph (+10/ph)</span>
                  <select value={bracePhases} onChange={(e) => setBracePhases(Number(e.target.value))} className="bg-[var(--bg-surface)] text-[var(--ok)] font-mono text-[11px]">
                    <option value={0}>0 ph (+0)</option>
                    <option value={1}>1 ph (+10)</option>
                    <option value={2}>2 ph (+20 max)</option>
                  </select>
                </label>
                <label className="bg-[var(--bg-well)] border border-[var(--border-line)] p-1 flex flex-col">
                  <span className="text-[var(--ink-muted)]">Scope / Arc</span>
                  <div className="flex gap-1">
                    <select value={scopePower} onChange={(e) => setScopePower(Number(e.target.value))} className="w-1/2 bg-[var(--bg-surface)] font-mono text-[11px]">
                      <option value={1}>1×</option>
                      <option value={2}>2×</option>
                      <option value={4}>4×</option>
                      <option value={8}>8×</option>
                    </select>
                    <select value={firingArc} onChange={(e) => setFiringArc(e.target.value as 'I' | 'II_VI' | 'III_V' | 'IV')} className="w-1/2 bg-[var(--bg-surface)] font-mono text-[11px]">
                      <option value="I">I (0)</option>
                      <option value="II_VI">II (-2)</option>
                      <option value="III_V">III (-4)</option>
                      <option value="IV">IV (-8)</option>
                    </select>
                  </div>
                </label>
                <label className="bg-[var(--bg-well)] border border-[var(--border-line)] p-1 flex flex-col">
                  <span className="text-[var(--ink-muted)]">Shot # / ROF / Other</span>
                  <div className="flex gap-1">
                    <CompactNumInput min={1} max={10} showZero value={consecutiveShotIdx} onChange={(v) => setConsecutiveShotIdx(Math.max(1, v))} className="w-1/3 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 font-mono" />
                    <CompactNumInput min={1} max={30} showZero value={rofBurst} onChange={(v) => setRofBurst(Math.max(1, v))} className="w-1/3 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 font-mono" />
                    <CompactNumInput min={-50} max={50} showZero value={extraRangedMod} onChange={setExtraRangedMod} className="w-1/3 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 font-mono" />
                  </div>
                </label>
              </div>

              {/* Situational Checkboxes + Movement */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={twoHandsOn1H} onChange={(e) => setTwoHandsOn1H(e.target.checked)} />
                  <span className="text-[var(--ok)]">2H on 1H (+5)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={laserSight} onChange={(e) => setLaserSight(e.target.checked)} />
                  <span className="text-[var(--ok)]">Laser (+5)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={rangedHipfire} onChange={(e) => setRangedHipfire(e.target.checked)} />
                  <span className="text-[var(--danger)]">Hipfire (-15)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={visualCover} onChange={(e) => setVisualCover(e.target.checked)} />
                  <span className="text-[var(--danger)]">Cover (-5)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={camouflage} onChange={(e) => setCamouflage(e.target.checked)} />
                  <span className="text-[var(--danger)]">Camo (-4)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={calledShot} onChange={(e) => setCalledShot(e.target.checked)} />
                  <span className="text-[var(--danger)]">Called (-10)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={firingTwoWeapons} onChange={(e) => setFiringTwoWeapons(e.target.checked)} />
                  <span className="text-[var(--danger)]">2 Wpns (-15)</span>
                </label>
                <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                  <input type="checkbox" checked={twoHandedFired1H} onChange={(e) => setTwoHandedFired1H(e.target.checked)} />
                  <span className="text-[var(--danger)]">2H as 1H (-15)</span>
                </label>
                {rangedCalcContext.isEnergy && (
                  <label className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5 cursor-pointer">
                    <input type="checkbox" checked={inVacuum} onChange={(e) => setInVacuum(e.target.checked)} />
                    <span className="text-[var(--accent)]">Vacuum</span>
                  </label>
                )}
                <div className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5">
                  <span className="text-[var(--ink-muted)]">Self m:</span>
                  <CompactNumInput min={0} max={50} showZero value={firerMoveM} onChange={(v) => setFirerMoveM(Math.max(0, v))} className="w-9 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 font-mono" />
                  <label className="flex items-center gap-0.5 cursor-pointer"><input type="checkbox" checked={firerDodging} onChange={(e) => setFirerDodging(e.target.checked)} /><span>Ddg</span></label>
                  <label className="flex items-center gap-0.5 cursor-pointer"><input type="checkbox" checked={gyroStabilized} onChange={(e) => setGyroStabilized(e.target.checked)} /><span>Gyro</span></label>
                </div>
                <div className="flex items-center gap-1 bg-[var(--bg-well)] border border-[var(--border-line)] px-1.5 py-0.5">
                  <span className="text-[var(--ink-muted)]">Tgt m:</span>
                  <CompactNumInput min={0} max={100} showZero value={targetMoveM} onChange={(v) => setTargetMoveM(Math.max(0, v))} className="w-9 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 font-mono" />
                  <label className="flex items-center gap-0.5 cursor-pointer"><input type="checkbox" checked={targetDodging} onChange={(e) => setTargetDodging(e.target.checked)} /><span>Ddg</span></label>
                </div>
              </div>

              {/* Result Readout Bar */}
              <div className="bg-[var(--bg-well)] border border-[var(--accent)] p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-[10px] text-[var(--ink-muted)] font-mono">
                    {rangedCalcContext.skillName} ({rangedCalcContext.skillLevel}) · Range Aim{' '}
                    <strong className="text-[var(--ok)]">
                      {rangedCalcContext.result.rangeAimMod === null
                        ? 'OUT OF RANGE'
                        : rangedCalcContext.result.rangeAimMod >= 0
                          ? `+${rangedCalcContext.result.rangeAimMod}`
                          : rangedCalcContext.result.rangeAimMod}
                    </strong>{' '}
                    · Total UMC{' '}
                    <strong className="text-[var(--warn)]">
                      {rangedCalcContext.result.totalSkillMod >= 0
                        ? `+${rangedCalcContext.result.totalSkillMod}`
                        : rangedCalcContext.result.totalSkillMod}
                    </strong>
                  </div>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <span className="text-base font-mono font-black text-[var(--warn)]">
                      {rangedCalcContext.result.impossibleShot
                        ? 'IMPOSSIBLE (Nat 1 +20)'
                        : `1d20 ≤ ${rangedCalcContext.result.finalTarget}`}
                    </span>
                    <span className="text-xs font-mono font-bold text-[var(--danger)]">
                      Eff DV: {rangedCalcContext.result.effectiveDv}
                      {rangedCalcContext.dmgClass}
                      {rangedCalcContext.result.rangeDmgMod !== null && rangedCalcContext.result.rangeDmgMod < 0
                        ? ` (${rangedCalcContext.result.rangeDmgMod} UMC)`
                        : ''}
                    </span>
                    {rangedCalcContext.result.avgAutofireHits !== null && (
                      <span className="text-xs font-mono text-[var(--accent)]">
                        Auto Avg: {rangedCalcContext.result.avgAutofireHits} hits / {rofBurst}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRollRangedAttack}
                  className="px-3 py-1.5 bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
                >
                  <Dices className="w-3.5 h-3.5" /> Roll 1d20
                </button>
              </div>

              {/* Breakdown chips */}
              {rangedCalcContext.result.breakdown.length > 0 && (
                <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                  {rangedCalcContext.result.breakdown.map((b, i) => (
                    <span
                      key={`${b.label}_${i}`}
                      className={`px-1.5 py-0.5 border ${
                        b.value > 0
                          ? 'bg-[var(--ok)]/10 border-[var(--ok)]/40 text-[var(--ok)]'
                          : 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[var(--danger)]'
                      }`}
                    >
                      {b.label}: {b.value >= 0 ? `+${b.value}` : b.value}
                    </span>
                  ))}
                </div>
              )}

              {rangedRollLog.length > 0 && (
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {rangedRollLog.map((h) => (
                    <div
                      key={h.id}
                      className={`flex items-center justify-between gap-2 px-2 py-0.5 text-[10px] font-mono border ${
                        h.ok
                          ? 'bg-[var(--ok)]/10 border-[var(--ok)]/40 text-[var(--ok)]'
                          : 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[var(--danger)]'
                      }`}
                    >
                      <span className="truncate font-semibold">{h.label}</span>
                      <span className="shrink-0">
                        <strong>{h.roll}</strong>/{h.target} · {h.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Row: Official RC1–RC8 Table + Combat Modifiers Quick Ref */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Official Range Tables (RC1–RC8 · TL2e pp. 55, 136 / 3G3 Aid Sheet 2)
                </h4>
                <div className="flex border border-[var(--border-line)]">
                  {[
                    { id: 'summary' as const, label: 'Summary' },
                    { id: 'aim' as const, label: 'Aiming RC (+80 @ 0m)' },
                    { id: 'dmg' as const, label: 'Damage RC' },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setRangeTableView(v.id)}
                      className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                        rangeTableView === v.id
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {rangeTableView === 'summary' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse font-mono">
                    <thead>
                      <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)] text-[9px] uppercase">
                        <th className="text-left py-1 px-1">Class</th>
                        <th className="text-center py-1 px-1">0m</th>
                        <th className="text-center py-1 px-1">1m</th>
                        <th className="text-center py-1 px-1">0 Mod</th>
                        <th className="text-center py-1 px-1">-5 Mod</th>
                        <th className="text-center py-1 px-1">Max Aim</th>
                        <th className="text-left py-1 px-1 font-sans">Typical</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ST_RANGE_CLASSES.map((rc) => (
                        <tr key={rc.rc} className="border-b border-[var(--border-line)] text-[var(--ink-main)]">
                          <td className="py-1 px-1 font-bold text-[var(--warn)]">{rc.rc}</td>
                          <td className="py-1 px-1 text-center text-[var(--ok)] font-bold">{rc.zeroM}</td>
                          <td className="py-1 px-1 text-center text-[var(--ok)]">{rc.oneM}</td>
                          <td className="py-1 px-1 text-center">{rc.zeroMod}</td>
                          <td className="py-1 px-1 text-center">{rc.minus5}</td>
                          <td className="py-1 px-1 text-center text-[var(--danger)]">{rc.maxRange}</td>
                          <td className="py-1 px-1 font-sans text-[10px] text-[var(--ink-muted)]">{rc.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[240px] overflow-y-auto border border-[var(--border-line)]">
                  <table className="w-full text-[10px] border-collapse font-mono">
                    <thead className="sticky top-0 bg-[var(--bg-well)] z-10">
                      <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)]">
                        <th className="text-left py-1 px-1.5 sticky left-0 bg-[var(--bg-well)]">RC</th>
                        {ST_RANGE_BANDS.slice(0, 20).map((b) => (
                          <th key={b.label} className="text-center py-1 px-1 whitespace-nowrap">{b.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((rcNum) => {
                        const row = (rangeTableView === 'aim' ? ST_AIM_RC_TABLE : ST_DMG_RC_TABLE)[rcNum];
                        return (
                          <tr key={rcNum} className="border-b border-[var(--border-line)]">
                            <td className="py-0.5 px-1.5 font-bold text-[var(--warn)] sticky left-0 bg-[var(--bg-surface)]">
                              RC{rcNum}
                            </td>
                            {row.slice(0, 20).map((val, idx) => (
                              <td
                                key={idx}
                                className={`py-0.5 px-1 text-center ${
                                  val === null
                                    ? 'text-[var(--ink-muted)]/40'
                                    : val > 0
                                      ? 'text-[var(--ok)] font-bold'
                                      : val < 0
                                        ? 'text-[var(--danger)]'
                                        : 'text-[var(--ink-main)]'
                                }`}
                              >
                                {val === null ? '—' : val > 0 ? `+${val}` : val}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--warn)] border-b border-[var(--border-line)] pb-1.5">
                Combat Modifiers Quick Reference (TL2e / ST / 3G3)
              </h4>
              <div className="space-y-1.5">
                {ST_COMBAT_MODIFIERS_REF.map((grp) => (
                  <div key={grp.category} className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2">
                    <div className="text-[10px] font-bold uppercase text-[var(--accent)] mb-0.5">{grp.category}</div>
                    <ul className="space-y-0.5 text-[10px] text-[var(--ink-main)] list-disc pl-3.5 leading-snug">
                      {grp.items.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 2: ENCUMBRANCE, MOVEMENT & ENVIRONMENT ── */}
      {section === 'movement' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
          {/* Encumbrance & Movement Rates */}
          <div className="xl:col-span-7 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ok)] flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5" />
                  Encumbrance &amp; Movement Rates (TL2e pp. 23, 138 / ST pp. 69–74)
                </h3>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Each 10%(u) over free carry ({derived.freeCarryKg} kg) gives -2 Phys Speed &amp; -1 m/s Run. Running [RUNN] adds +1 m/s per 5 pts(d) up to 13 m/s.
                </p>
              </div>
              <label className="flex items-center gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 text-[10px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(character.armorVsSpeedRule)}
                  onChange={(e) =>
                    onUpdateInPlay((p) => ({ ...p, armorVsSpeedRule: e.target.checked }))
                  }
                />
                <span className="text-[var(--warn)]">Optional Armor vs Speed (-4 / 10%)</span>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
              <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2">
                <div className="text-[9px] uppercase text-[var(--ink-muted)] font-sans">Carried + Perm Mass</div>
                <div className="text-sm font-bold text-[var(--ink-main)]">{derived.carriedMassKg} kg</div>
                <div className="text-[9px] text-[var(--ink-muted)]">Gear {derived.gearCarriedMassKg} + Wgt {derived.permanentWeightEncumbranceKg}</div>
              </div>
              <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2">
                <div className="text-[9px] uppercase text-[var(--ink-muted)] font-sans">Free / Max Lift (STR²)</div>
                <div className="text-sm font-bold text-[var(--ok)]">{derived.freeCarryKg} / {derived.maxLiftKg} kg</div>
                <div className="text-[9px] text-[var(--ink-muted)]">Worn Armor: {derived.wornArmorMassKg} kg</div>
              </div>
              <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2">
                <div className="text-[9px] uppercase text-[var(--ink-muted)] font-sans">Encumbrance Penalty</div>
                <div className={`text-sm font-bold ${derived.encumbranceSpeedPenalty > 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'}`}>
                  -{derived.encumbranceSpeedPenalty} Spd / -{derived.encumbranceSteps} Run
                </div>
                <div className="text-[9px] text-[var(--ink-muted)]">
                  {derived.encumbranceSteps} step{derived.encumbranceSteps === 1 ? '' : 's'}{derived.armorSpeedExtraPenalty > 0 ? ` + Armor(-${derived.armorSpeedExtraPenalty})` : ''}
                </div>
              </div>
              <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2">
                <div className="text-[9px] uppercase text-[var(--ink-muted)] font-sans">Eff Phys Speed / Run</div>
                <div className="text-sm font-bold text-[var(--accent)]">
                  {derived.physicalSpeedEff} / {derived.runningSpeedMs} m/s
                </div>
                <div className="text-[9px] text-[var(--ink-muted)]">Base Spd {derived.physicalSpeedBase}</div>
              </div>
            </div>

            {/* Live Movement Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs">
              {[
                { label: 'Walk', val: `${moveEnv.walkMs} m/s`, sub: '1 hr STA check' },
                { label: 'Type I (Jog)', val: `${moveEnv.type1JogMs} m/s`, sub: '10 min STA check' },
                { label: 'Type II (Run)', val: `${moveEnv.type2RunMs} m/s`, sub: '2 min STA check' },
                { label: 'Type III (Sprint)', val: `${moveEnv.type3SprintMs} m/s`, sub: '15 sec STA check' },
                { label: 'Crawl', val: `${moveEnv.crawlMs} m/s`, sub: 'Prone / cover' },
                { label: 'Swim', val: `${moveEnv.swimMs} m/s`, sub: 'Unencumbered' },
                { label: 'Jump (Horiz)', val: `${moveEnv.jumpHorizStandingM}m / ${moveEnv.jumpHorizRunningM}m`, sub: 'Stand / Running' },
                { label: 'Jump (Vert)', val: `${moveEnv.jumpVertM} m`, sub: `At ${env.gravityG}G` },
              ].map((m) => (
                <div key={m.label} className="bg-[var(--bg-well)] border border-[var(--border-line)] p-1.5">
                  <div className="text-[9px] uppercase text-[var(--ink-muted)]">{m.label}</div>
                  <div className="font-mono font-bold text-[var(--warn)] text-xs">{m.val}</div>
                  <div className="text-[9px] text-[var(--ink-muted)]">{m.sub}</div>
                </div>
              ))}
            </div>

            {/* Breath Hold */}
            <div className="bg-[var(--accent-soft)] border border-[var(--accent)]/50 p-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-[var(--accent)] text-[11px] flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5" /> Breath Hold Duration
                </div>
                <div className="font-mono text-[11px] text-[var(--ink-main)]">
                  {moveEnv.breathHoldFormula}
                  {breathRoll !== null && (
                    <span className="ml-2 text-[var(--accent)] font-bold">
                      → +{breathRoll}s = {moveEnv.breathHoldBaseSec + breathRoll}s ({((moveEnv.breathHoldBaseSec + breathRoll) / 60).toFixed(2)} min)
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const r = Math.floor(Math.random() * 10) + 1;
                  setBreathRoll(r);
                  onNotify(`Breath Hold: ${moveEnv.breathHoldBaseSec} + ${r} = ${moveEnv.breathHoldBaseSec + r} seconds`);
                }}
                className="px-2 py-1 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--accent)] text-[var(--accent)] text-[10px] font-bold uppercase flex items-center gap-1"
              >
                <Dices className="w-3 h-3" /> Roll +1d10s
              </button>
            </div>

            {/* Stamina Exertion Interval Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)] text-[9px] uppercase">
                    <th className="text-left py-1">Activity / Effort</th>
                    <th className="text-center py-1">Rate</th>
                    <th className="text-center py-1">STA Interval</th>
                    <th className="text-left py-1">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {ST_EXERTION_INTERVALS.map((row) => (
                    <tr key={row.effort} className="border-b border-[var(--border-line)] text-[var(--ink-main)]">
                      <td className="py-1 font-semibold">{row.effort}</td>
                      <td className="py-1 text-center font-mono text-[var(--warn)]">{row.speedRef}</td>
                      <td className="py-1 text-center font-mono text-[var(--accent)]">{row.interval}</td>
                      <td className="py-1 text-[var(--ink-muted)]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Environment Modifiers Panel */}
          <div className="xl:col-span-5 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="border-b border-[var(--border-line)] pb-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                Environment Modifiers (ST pp. 87–89)
              </h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-[var(--ink-muted)] flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-[var(--warn)]" /> Temperature: <strong className="text-[var(--warn)] font-mono">{env.tempC}°C</strong>
                </span>
                <input
                  type="range"
                  min={-60}
                  max={65}
                  value={env.tempC}
                  onChange={(e) => setEnv((p) => ({ ...p, tempC: parseInt(e.target.value, 10) || 20 }))}
                />
                <div className="flex justify-between text-[9px] text-[var(--ink-muted)] font-mono">
                  <span>-60°C</span>
                  <span>0°C</span>
                  <span>20°C</span>
                  <span>45°C</span>
                  <span>65°C</span>
                </div>
              </label>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] uppercase text-[var(--ink-muted)]">
                  <span>Local Gravity (G)</span>
                  <span className="font-mono text-[var(--accent)]">{env.gravityG}G (Eff Mass {moveEnv.effectiveGravityMassKg} kg)</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '0.05G Zero-G', g: 0.05 },
                    { label: '0.16G Moon', g: 0.16 },
                    { label: '0.38G Mars', g: 0.38 },
                    { label: '1.0G Earth', g: 1.0 },
                    { label: '1.5G Heavy', g: 1.5 },
                    { label: '2.0G Crush', g: 2.0 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setEnv((p) => ({ ...p, gravityG: preset.g }))}
                      className={`px-2 py-0.5 text-[10px] border ${
                        Math.abs(env.gravityG - preset.g) < 0.02
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white font-bold'
                          : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase text-[var(--ink-muted)]">Atmosphere &amp; Altitude</span>
                <select
                  value={env.atmosphere}
                  onChange={(e) => setEnv((p) => ({ ...p, atmosphere: e.target.value as STEnvironmentInput['atmosphere'] }))}
                  className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-xs text-[var(--ink-main)]"
                >
                  <option value="standard">Standard Breathable (1 atm / Sea Level)</option>
                  <option value="high_altitude">High Altitude (3,000–5,500m · -2 STA)</option>
                  <option value="thin">Thin / Trace (Mars / Respirator Required)</option>
                  <option value="vacuum">Hard Vacuum (Pressure Suit Mandatory)</option>
                  <option value="toxic">Toxic / Corrosive (Sealed Suit / Filter)</option>
                </select>
              </label>

              <div className="bg-[var(--bg-well)] border border-[var(--border-line)] p-2.5 space-y-1">
                <div className="text-[10px] uppercase font-bold text-[var(--warn)]">Active Environmental Effects</div>
                {moveEnv.envPenalties.length === 0 ? (
                  <p className="text-[11px] text-[var(--ok)]">Shirt-sleeve standard environment — no environmental penalties.</p>
                ) : (
                  <ul className="space-y-1 text-[11px] text-[var(--warn)] list-disc pl-4">
                    {moveEnv.envPenalties.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 3: UMC TASK ROLLER & SKILL RELATIONS DEFAULTS (pp. 29–40) ── */}
      {section === 'skills_umc' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            {/* UMC Task Roller */}
            <div className="xl:col-span-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <div className="border-b border-[var(--border-line)] pb-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--warn)] flex items-center gap-1.5">
                  <Dices className="w-3.5 h-3.5" />
                  UMC &amp; Task Roller (ST pp. 29–31 / TL2e p. 136)
                </h3>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Uncapped UMC (-100 to +200, including +80 point-blank &amp; +100 aiming) · Non-Combat 2× toggle.
                </p>
              </div>

              <div className="flex flex-wrap gap-1 text-xs">
                {[
                  { id: 'owned_skill' as const, label: 'Owned Skill' },
                  { id: 'unbought_default' as const, label: 'Unbought Default' },
                  { id: 'attr' as const, label: 'Attribute' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setUmcMode(m.id)}
                    className={`px-2 py-1 border text-[10px] font-bold uppercase ${
                      umcMode === m.id
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {umcMode === 'owned_skill' && (
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[10px] text-[var(--ink-muted)]">Select Owned Skill</span>
                    <select
                      value={selectedOwnedId}
                      onChange={(e) => setSelectedOwnedId(e.target.value)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-[var(--ink-main)]"
                    >
                      {character.skills.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — Level {s.level} ({stCompetenceTier(s.level)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {umcMode === 'unbought_default' && (
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[10px] text-[var(--ink-muted)]">Select Any Catalog Skill (auto-applies Skill Relations p. 32)</span>
                    <select
                      value={selectedCatalogName}
                      onChange={(e) => setSelectedCatalogName(e.target.value)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-[var(--ink-main)]"
                    >
                      {ST_SKILL_CATALOG.map((c) => {
                        const res = resolveSkillForSystem(c, activeRuleset);
                        return (
                          <option key={c.id} value={c.name}>
                            {c.name}
                            {res.abbr ? ` [${res.abbr}]` : ''} [{c.category} ·{' '}
                            {c.noGovAttr ? 'No Attr' : res.attrs.join('/')}]
                          </option>
                        );
                      })}
                    </select>
                  </label>
                )}

                {umcMode === 'attr' && (
                  <label className="flex flex-col gap-0.5 sm:col-span-2">
                    <span className="text-[10px] text-[var(--ink-muted)]">Select Attribute</span>
                    <select
                      value={selectedAttr}
                      onChange={(e) => setSelectedAttr(e.target.value as STAttrKey)}
                      className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 text-[var(--ink-main)]"
                    >
                      {ST_ATTR_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {ST_ATTR_LABELS[k]} ({k}) — Eff {derived.effectiveAttrs[k]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="sm:col-span-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[var(--ink-muted)]">
                    <span>UMC Modifier (-100 to +200)</span>
                    <div className="flex items-center gap-1.5">
                      <CompactNumInput
                        min={-100}
                        max={200}
                        showZero
                        value={umcMod}
                        onChange={(v) => setUmcMod(Math.max(-100, Math.min(200, v)))}
                        className="w-16 bg-[var(--bg-well)] border border-[var(--border-line)] px-1 py-0.5 text-center font-mono font-bold text-[var(--warn)]"
                      />
                      <span className="font-mono text-[var(--warn)]">
                        ({Math.round(umcSelection.res.multiplier * 100)}%)
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {[-20, -10, -5, 0, 5, 10, 20, 40, 80, 100].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setUmcMod(m)}
                        className={`px-1.5 py-0.5 text-[10px] font-mono border ${
                          umcMod === m
                            ? 'bg-[var(--warn)]/15 border-[var(--warn)] text-[var(--warn)] font-bold'
                            : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                        }`}
                      >
                        {m > 0 ? `+${m}` : m}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 cursor-pointer text-[11px]">
                  <input type="checkbox" checked={nonCombat2x} onChange={(e) => setNonCombat2x(e.target.checked)} />
                  <span className="text-[var(--ok)]">Non-Combat 2× Base</span>
                </label>

                <label className="flex items-center gap-1.5 bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-1 cursor-pointer text-[11px]">
                  <input type="checkbox" checked={applySheetPenalties} onChange={(e) => setApplySheetPenalties(e.target.checked)} />
                  <span className="text-[var(--danger)]">Sheet Penalties ({derived.totalSkillPenalty})</span>
                </label>
              </div>

              {/* Target Display & Roll Button */}
              <div className="bg-[var(--bg-well)] border border-[var(--warn)] p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">
                    {umcSelection.label} · Tier: <strong className="text-[var(--accent)]">{umcSelection.res.competenceTier}</strong>
                  </div>
                  <div className="text-base font-mono font-black text-[var(--warn)]">
                    1d20 Target: ≤ {umcSelection.res.target}
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)] font-mono">
                    Base {umcSelection.rawBase}{umcSelection.penalty ? ` (${umcSelection.penalty} pen)` : ''}{nonCombat2x ? ' × 2' : ''} × {umcSelection.res.multiplier}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRollUmc}
                  className="px-3 py-1.5 bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
                >
                  <Dices className="w-3.5 h-3.5" /> Roll 1d20
                </button>
              </div>

              {umcRollHistory.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {umcRollHistory.map((h) => (
                    <div
                      key={h.id}
                      className={`flex items-center justify-between gap-2 px-2 py-0.5 text-[10px] border ${
                        h.ok ? 'bg-[var(--ok)]/10 border-[var(--ok)]/40 text-[var(--ok)]' : 'bg-[var(--danger)]/10 border-[var(--danger)]/40 text-[var(--danger)]'
                      }`}
                    >
                      <span className="truncate font-semibold">{h.label}</span>
                      <span className="font-mono shrink-0">
                        <strong>{h.roll}</strong>/{h.target} · {h.detail}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Area Knowledge Multiplier Table (p. 35) */}
            <div className="xl:col-span-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <div className="border-b border-[var(--border-line)] pb-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  Area Knowledge (p. 35) &amp; Skill Relations (p. 32)
                </h3>
                <p className="text-[10px] text-[var(--ink-muted)]">
                  Closely Related: max(Apt+1, ⌈best/2⌉) · Related: Apt+1 if best ≥ 2×Apt · Unrelated: Apt.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] text-[var(--ink-muted)] text-[9px] uppercase">
                      <th className="text-left py-1">Area Scope</th>
                      <th className="text-center py-1">Area</th>
                      <th className="text-center py-1">Population</th>
                      <th className="text-right py-1">Diff Mod</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ST_AREA_KNOWLEDGE_TABLE.map((row) => (
                      <tr key={row.scope} className="border-b border-[var(--border-line)] text-[var(--ink-main)]">
                        <td className="py-1 font-semibold">{row.scope}</td>
                        <td className="py-1 text-center font-mono text-[var(--ink-muted)]">{row.areaSqKm}</td>
                        <td className="py-1 text-center font-mono text-[var(--ink-muted)]">{row.popRange}</td>
                        <td className="py-1 text-right font-mono text-[var(--warn)]">{row.diffMod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Skill Relations Unbought Defaults Browser */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[var(--ok)]" />
                Live Skill Relations Chart — All Unbought Defaults ({catalogDefaults.length} skills)
              </h4>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <select
                  value={relationsCategory}
                  onChange={(e) => setRelationsCategory(e.target.value)}
                  className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 text-[11px] text-[var(--ink-main)]"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Filter skills..."
                  value={relationsSearch}
                  onChange={(e) => setRelationsSearch(e.target.value)}
                  className="bg-[var(--bg-well)] border border-[var(--border-line)] px-2 py-0.5 text-[11px] text-[var(--ink-main)] w-40"
                />
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto border border-[var(--border-line)]">
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0 bg-[var(--bg-well)] z-10">
                  <tr className="border-b border-[var(--border-line)] text-[9px] uppercase text-[var(--ink-muted)]">
                    <th className="text-left py-1 px-2">Skill</th>
                    <th className="text-left py-1 px-2">Category / Relations Box</th>
                    <th className="text-center py-1 px-1">Attrs</th>
                    <th className="text-center py-1 px-1">Apt</th>
                    <th className="text-center py-1 px-1">Default</th>
                    <th className="text-left py-1 px-2">Relation Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {catalogDefaults.map(({ entry, res, def }) => (
                    <tr key={entry.id} className="border-b border-[var(--border-line)] hover:bg-[var(--bg-well)]">
                      <td className="py-1 px-2 font-semibold text-[var(--ink-main)]">
                        {entry.name}
                        {res.abbr && (
                          <span className="ml-1 text-[9px] font-mono text-[var(--ink-muted)]">[{res.abbr}]</span>
                        )}
                      </td>
                      <td className="py-1 px-2 text-[10px] text-[var(--ink-muted)]">
                        {entry.category} · {ST_CLOSE_GROUP_LABELS[entry.closeGroup]} · <span className="font-mono">{res.page}</span>
                      </td>
                      <td className="py-1 px-1 text-center font-mono">
                        {entry.noGovAttr ? 'No Attr' : res.attrs.join('/')}
                      </td>
                      <td className="py-1 px-1 text-center font-mono text-[var(--ink-muted)]">{def.apt}</td>
                      <td className="py-1 px-1 text-center font-mono font-bold text-[var(--warn)]">
                        {def.defaultLevel}
                      </td>
                      <td className="py-1 px-2 text-[10px]">
                        {def.basis === 'owned' ? (
                          <span className="text-[var(--ok)] font-semibold">Owned ({def.sourceSkillLevel})</span>
                        ) : def.basis === 'closely_related' ? (
                          <span className="text-[var(--accent)]">
                            Closely Related ← {def.sourceSkillName} ({def.sourceSkillLevel})
                          </span>
                        ) : def.basis === 'related' ? (
                          <span className="text-[var(--warn)]">
                            Related (Apt+1) ← {def.sourceSkillName} ({def.sourceSkillLevel})
                          </span>
                        ) : (
                          <span className="text-[var(--ink-muted)]">Unrelated (Apt)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── SECTION 4: CHARACTER IMPROVEMENT / XP HELPER (p. 99) ── */}
      {section === 'xp' && (
        <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ok)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Character Improvement &amp; XP Banks (ST p. 99)
              </h3>
              <p className="text-[10px] text-[var(--ink-muted)]">
                Roll 1d20 &gt; current level (or Nat 20) to bank 1d3 / 2d3 / 3d3 points, then spend banked points to level up.
              </p>
            </div>
            <div className="flex items-center gap-1 text-xs">
              <span className="text-[10px] text-[var(--ink-muted)] uppercase">Gain:</span>
              {([1, 2, 3] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setXpDiceTier(d)}
                  className={`px-2 py-0.5 border font-mono text-[11px] ${
                    xpDiceTier === d
                      ? 'bg-[var(--ok)]/15 border-[var(--ok)] text-[var(--ok)] font-bold'
                      : 'bg-[var(--bg-well)] border-[var(--border-line)] text-[var(--ink-muted)]'
                  }`}
                >
                  {d}d3
                </button>
              ))}
            </div>
          </div>

          {xpLogs.length > 0 && (
            <div className="bg-[var(--bg-well)] border border-[var(--ok)]/50 p-2 max-h-24 overflow-y-auto space-y-0.5 text-[10px] font-mono text-[var(--ok)]">
              {xpLogs.map((l, idx) => (
                <div key={idx}>{l}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Attribute Banks */}
            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-[var(--warn)]">
                Primary Attributes (Attribute Bank — AB)
              </h4>
              <div className="border border-[var(--border-line)]">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="bg-[var(--bg-well)]">
                    <tr className="border-b border-[var(--border-line)] text-[9px] uppercase text-[var(--ink-muted)]">
                      <th className="text-left py-1 px-2">Attribute</th>
                      <th className="text-center py-1 px-1">Base</th>
                      <th className="text-center py-1 px-1">Next</th>
                      <th className="text-center py-1 px-1">Bank</th>
                      <th className="text-right py-1 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ST_ATTR_KEYS.map((k) => {
                      const entry = character.attrs[k];
                      const nextCost = calcAttrNextLevelCost(entry.base);
                      const canLevel = (entry.bank || 0) >= nextCost;
                      return (
                        <tr key={k} className="border-b border-[var(--border-line)]">
                          <td className="py-1 px-2 font-semibold">{ST_ATTR_LABELS[k]}</td>
                          <td className="py-1 px-1 text-center font-mono">{entry.base}</td>
                          <td className="py-1 px-1 text-center font-mono text-[var(--warn)]">{nextCost} AP</td>
                          <td className="py-1 px-1 text-center">
                            <CompactNumInput
                              min={0}
                              showZero
                              value={entry.bank || 0}
                              onChange={(v) => {
                                onUpdateInPlay((p) => ({
                                  ...p,
                                  attrs: { ...p.attrs, [k]: { ...p.attrs[k], bank: Math.max(0, v) } },
                                }));
                              }}
                              className="w-12 bg-[var(--bg-well)] border border-[var(--border-line)] px-1 py-0.5 text-center font-mono text-[var(--ok)]"
                            />
                          </td>
                          <td className="py-1 px-2 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRollAttrImprovement(k)}
                              className="px-1.5 py-0.5 bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--accent)] text-[10px]"
                            >
                              Roll {xpDiceTier}d3
                            </button>
                            <button
                              type="button"
                              disabled={!canLevel}
                              onClick={() => handleLevelUpAttrFromBank(k)}
                              className="px-1.5 py-0.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 text-white text-[10px] font-bold"
                            >
                              +1 Lvl
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Skill Banks */}
            <div className="space-y-1.5">
              <h4 className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                Skills (Skill Bank)
              </h4>
              <div className="max-h-72 overflow-y-auto border border-[var(--border-line)]">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-[var(--bg-well)] z-10">
                    <tr className="border-b border-[var(--border-line)] text-[9px] uppercase text-[var(--ink-muted)]">
                      <th className="text-left py-1 px-2">Skill</th>
                      <th className="text-center py-1 px-1">Lvl</th>
                      <th className="text-center py-1 px-1">Next</th>
                      <th className="text-center py-1 px-1">Bank</th>
                      <th className="text-right py-1 px-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {character.skills.map((sk) => {
                      const nextCost = calcSkillNextLevelCost(character, sk);
                      const canLevel = (sk.bank || 0) >= nextCost;
                      const gov = getSkillGovAttrs(sk).join('/');
                      return (
                        <tr key={sk.id} className="border-b border-[var(--border-line)]">
                          <td className="py-1 px-2 font-semibold">
                            <div className="truncate max-w-[155px]" title={`${sk.name} (${gov})`}>{sk.name}</div>
                          </td>
                          <td className="py-1 px-1 text-center font-mono">{sk.level}</td>
                          <td className="py-1 px-1 text-center font-mono text-[var(--warn)]">{nextCost}</td>
                          <td className="py-1 px-1 text-center">
                            <CompactNumInput
                              min={0}
                              showZero
                              value={sk.bank || 0}
                              onChange={(v) => {
                                onUpdateInPlay((p) => ({
                                  ...p,
                                  skills: p.skills.map((s) => (s.id === sk.id ? { ...s, bank: Math.max(0, v) } : s)),
                                }));
                              }}
                              className="w-12 bg-[var(--bg-well)] border border-[var(--border-line)] px-1 py-0.5 text-center font-mono text-[var(--ok)]"
                            />
                          </td>
                          <td className="py-1 px-2 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleRollSkillImprovement(sk.id)}
                              className="px-1.5 py-0.5 bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-line)] text-[var(--accent)] text-[10px]"
                            >
                              Roll {xpDiceTier}d3
                            </button>
                            <button
                              type="button"
                              disabled={!canLevel}
                              onClick={() => handleLevelUpSkillFromBank(sk.id)}
                              className="px-1.5 py-0.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-35 text-white text-[10px] font-bold"
                            >
                              +1 Lvl
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
