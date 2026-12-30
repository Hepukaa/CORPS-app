import React, { useEffect, useMemo, useState } from 'react';
import {
  Crosshair,
  Dices,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  X,
} from 'lucide-react';
import {
  CharDerived,
  CharEquipmentItem,
  CorpsCharacter,
  parseBaseDvFromSummary,
} from '../engine/characterMath';
import {
  CORPS_SUBLOC_META,
  CorpsCheckResult,
  CorpsCombatantState,
  CorpsLimbChoice,
  computeAimBonus,
  computeCombatantDefenses,
  computeLimbImpairment,
  computeMultiActionDiffPenalty,
  evaluateCorpsCheck,
  getCorpsCalledShotMod,
} from '../engine/corpsCombatEngine';

export type QuickCheckLimbMode =
  | 'rArm'
  | 'lArm'
  | 'bothArms'
  | 'rLeg'
  | 'lLeg'
  | 'head'
  | 'torso'
  | 'none';

export type QuickCheckDamageClass = 'L' | 'C' | 'N';

export type QuickCheckMeleeManeuver =
  | 'normal_strike'
  | 'lethal_blow'
  | 'grab'
  | 'throw'
  | 'pin'
  | 'feint'
  | 'moving_attack';

export interface QuickCheckRequest {
  label: string;
  baseLevel: number;
  kind: 'skill' | 'attribute' | 'weapon';
  isPhysical?: boolean;
  /** CORPS p. 37: True when rolling raw Attribute Aptitude (no skill training) — never auto-succeeds, 10 always fails */
  isUntrainedAptitude?: boolean;
  /** Default limb for CORPS p. 48 wound/impairment calculation */
  defaultLimb?: QuickCheckLimbMode;
  /** Default base Difficulty (defaults to 5 for checks, 3 for melee attacks, 2 for ranged) */
  defaultDifficulty?: number;
  weaponItem?: CharEquipmentItem;
  weaponDv?: string;
  /** CORPS p. 45 damage class: L = Lethal, C = Combination (floor/ceil split, no BT), N = Non-Lethal */
  damageClass?: QuickCheckDamageClass;
  /** True for unarmed strikes (enables Lethal Blow -> Combination + Ow! self-damage warning) */
  isUnarmed?: boolean;
  /** Optional explicit weapon Range Mod (parsed automatically from weaponItem if omitted) */
  weaponRm?: number;
  /** Optional melee flag (shows Melee Maneuver / Length / Move Attack controls instead of Range/RM) */
  isMeleeWeapon?: boolean;
  /** Optional pre-selected melee maneuver */
  defaultMeleeManeuver?: QuickCheckMeleeManeuver;
}

export interface LiveCombatTurnMods {
  actionsTaken: number;
  defenseAttackPenalty: number;
  defenseLabel: string;
  aimSeconds: number;
  braced?: boolean;
}

interface CorpsQuickCheckBarProps {
  request: QuickCheckRequest;
  character: CorpsCharacter;
  derived: CharDerived;
  activeCombatant?: CorpsCombatantState | null;
  liveTurnMods?: LiveCombatTurnMods | null;
  onActionRolled?: () => void;
  onClose: () => void;
  onConsumeWeaponAmmo?: (itemId: string, rounds?: number) => void;
  onShareRollToParty?: (summaryText: string) => Promise<void> | void;
  onNotify?: (msg: string, tone?: 'info' | 'ok' | 'err') => void;
}

const LIMB_OPTIONS: { id: QuickCheckLimbMode; label: string; short: string }[] = [
  { id: 'rArm', label: 'Right Arm', short: 'R.Arm' },
  { id: 'lArm', label: 'Left Arm', short: 'L.Arm' },
  { id: 'bothArms', label: '2-Handed (Avg)', short: '2H' },
  { id: 'rLeg', label: 'Right Leg', short: 'R.Leg' },
  { id: 'lLeg', label: 'Left Leg', short: 'L.Leg' },
  { id: 'head', label: 'Head / AWR', short: 'Head' },
  { id: 'torso', label: 'Torso / Body', short: 'Body' },
  { id: 'none', label: 'Ignore Wounds', short: 'Off' },
];

const MELEE_MANEUVERS: { id: QuickCheckMeleeManeuver; label: string; short: string; diff: number; note: string }[] = [
  { id: 'normal_strike', label: 'Normal Strike', short: 'Strike', diff: 0, note: 'Standard strike (Full / ½ / Graze)' },
  { id: 'lethal_blow', label: 'Lethal Blow (+2D)', short: 'Lethal +2', diff: 2, note: 'Unarmed: NL→Comb (+STR Apt Ow! self-NL); Armed: +1 DV / Lethal' },
  { id: 'moving_attack', label: 'Moving Atk (+v)', short: 'Charge', diff: 0, note: '+ceil(√v) Diff, +floor(v/3) DV (p. 59)' },
  { id: 'grab', label: 'Grab / Hold', short: 'Grab', diff: 0, note: 'Holds target; STR/AGL contest to escape (p. 56)' },
  { id: 'throw', label: 'Throw (+1D)', short: 'Throw +1', diff: 1, note: 'Throws STR Apt m → Combination Fall DV (p. 56)' },
  { id: 'pin', label: 'Pin (+2D)', short: 'Pin +2', diff: 2, note: 'Immobilizes grabbed target (p. 56)' },
  { id: 'feint', label: 'Feint', short: 'Feint', diff: 0, note: 'Opposed Melee/AWR; margin reduces next attack Diff (p. 59)' },
];

const QUICK_CALLED_SHOTS: { key: string; label: string; mod: number }[] = [
  { key: 'random', label: 'Random (0)', mod: 0 },
  { key: 'torso', label: 'Torso (+1)', mod: 1 },
  { key: 'abdomen', label: 'Abdomen (+1)', mod: 1 },
  { key: 'head', label: 'Head (+2)', mod: 2 },
  { key: 'face', label: 'Face (+2)', mod: 2 },
  { key: 'rArm', label: 'Arm (+2)', mod: 2 },
  { key: 'rLeg', label: 'Leg (+2)', mod: 2 },
  { key: 'ribs', label: 'Ribs (+2)', mod: 2 },
  { key: 'throat', label: 'Throat (+3)', mod: 3 },
  { key: 'groin', label: 'Groin (+3)', mod: 3 },
  { key: 'hand', label: 'Hand (+3)', mod: 3 },
  { key: 'foot', label: 'Foot (+3)', mod: 3 },
  { key: 'spine', label: 'Spine (+3)', mod: 3 },
  { key: 'jaw', label: 'Jaw (+3)', mod: 3 },
  { key: 'eye', label: 'Eye (+4)', mod: 4 },
  { key: 'heart', label: 'Heart (+4)', mod: 4 },
  { key: 'knee', label: 'Knee (+4)', mod: 4 },
];

const RANGE_PRESETS_M = [0, 4, 9, 16, 25, 50, 100];

function detectWeaponRm(item?: CharEquipmentItem, explicitRm?: number): number {
  if (typeof explicitRm === 'number' && Number.isFinite(explicitRm)) {
    return Math.max(0, Math.round(explicitRm));
  }
  const src = `${item?.notes || ''} ${item?.dvSummary || ''} ${item?.name || ''}`;
  const m = src.match(/\bRM\s*[:=]?\s*(\d+)/i);
  if (m) return Math.max(0, parseInt(m[1], 10) || 0);
  if (item?.sourceCategory === 'core:melee') return 0;
  if (/rifle|carbine|sniper|dmr/i.test(item?.name || '')) return 4;
  if (/shotgun|smg|submachine/i.test(item?.name || '')) return 2;
  if (/pistol|revolver|handgun/i.test(item?.name || '')) return 1;
  return 2;
}

function detectIsMelee(req: QuickCheckRequest): boolean {
  if (typeof req.isMeleeWeapon === 'boolean') return req.isMeleeWeapon;
  if (req.weaponItem?.sourceCategory === 'core:melee') return true;
  if (req.weaponItem?.ammo?.enabled) return false;
  return /\b(punch|kick|knife|dagger|sword|axe|club|baton|spear|staff|unarmed|claw|bite|melee|mace|hammer|grab|throw|pin|feint|knuckle|tonfa|whip|slap|slam)\b/i.test(
    `${req.label} ${req.weaponItem?.name || ''}`
  );
}

function detectIsUnarmed(req: QuickCheckRequest): boolean {
  if (typeof req.isUnarmed === 'boolean') return req.isUnarmed;
  if (req.weaponItem) return false;
  return /\b(punch|kick|unarmed|grab|throw|pin|feint|slap|slam|bite|elbow|knee|headbutt|strike)\b/i.test(req.label);
}

function detectDamageClass(req: QuickCheckRequest): QuickCheckDamageClass {
  if (req.damageClass) return req.damageClass;
  const dvStr = `${req.weaponDv || ''} ${req.weaponItem?.dvSummary || ''}`.trim();
  if (/\d\s*C\b|\bcomb(?:ination)?\b/i.test(dvStr)) return 'C';
  if (/\d\s*N\b|\bnon[-\s]?lethal\b|\bNL\b/i.test(dvStr)) return 'N';
  if (/\d\s*L\b|\d\s*E\b|\blethal\b/i.test(dvStr)) return 'L';
  const nm = `${req.label} ${req.weaponItem?.name || ''}`;
  if (/\b(club|baton|mace|hammer|staff|tonfa|knuckle|blackjack|crowbar|throw|slam|tackle)\b/i.test(nm)) return 'C';
  if (/\b(punch|kick|slap|taser|stun|rubber|beanbag|unarmed)\b/i.test(nm)) return 'N';
  return 'L';
}

function detectDefaultLimb(req: QuickCheckRequest): QuickCheckLimbMode {
  if (req.defaultLimb) return req.defaultLimb;
  if (/kick|knee|stomp|run|jump|climb|swim/i.test(req.label)) return 'rLeg';
  if (/rifle|carbine|shotgun|bow|two.?hand|2h|staff|greatsword|polearm|grab|throw|pin/i.test(`${req.label} ${req.weaponItem?.name || ''}`)) {
    return 'bothArms';
  }
  if (req.kind === 'weapon') return 'rArm';
  if (!req.isPhysical) return 'head';
  return 'rArm';
}

function formatDamageTierLine(dv: number, dmgClass: QuickCheckDamageClass): string {
  if (dv <= 0) return '0';
  if (dmgClass === 'C') {
    const lt = Math.floor(dv / 2);
    const nl = Math.ceil(dv / 2);
    return `${dv}C (${lt}L + ${nl}N, no BT)`;
  }
  if (dmgClass === 'N') {
    return `${dv}N (Imp +${Math.ceil(dv / 10)}, Shock ${dv})`;
  }
  return `${dv}L`;
}

export const CorpsQuickCheckBar: React.FC<CorpsQuickCheckBarProps> = ({
  request,
  character,
  derived,
  activeCombatant,
  liveTurnMods,
  onActionRolled,
  onClose,
  onConsumeWeaponAmmo,
  onShareRollToParty,
  onNotify,
}) => {
  const isWeapon = request.kind === 'weapon';
  const isMelee = useMemo(() => detectIsMelee(request), [request]);
  const isUnarmed = useMemo(() => detectIsUnarmed(request), [request]);
  const weaponRm = useMemo(
    () => detectWeaponRm(request.weaponItem, request.weaponRm),
    [request.weaponItem, request.weaponRm]
  );

  // Detect real CORPS traits from character.advDisads
  const hasAmbidexterity = useMemo(
    () => (character.advDisads || []).some((ad) => /ambidex/i.test(ad.name || '')),
    [character.advDisads]
  );
  const hasNaturalDebilityTrait = useMemo(
    () => (character.advDisads || []).some((ad) => /natural\s+debility/i.test(ad.name || '')),
    [character.advDisads]
  );

  const [baseDifficulty, setBaseDifficulty] = useState<number>(
    request.defaultDifficulty ?? (isWeapon ? (isMelee ? 3 : 2) : 5)
  );
  const [extraDiffMod, setExtraDiffMod] = useState<number>(0);
  const [extraSkillMod, setExtraSkillMod] = useState<number>(0);
  const [limbMode, setLimbMode] = useState<QuickCheckLimbMode>(() => detectDefaultLimb(request));
  const [damageClass, setDamageClass] = useState<QuickCheckDamageClass>(() => detectDamageClass(request));
  const [isUntrained, setIsUntrained] = useState<boolean>(Boolean(request.isUntrainedAptitude));
  const [riskRoll, setRiskRoll] = useState<boolean>(false);
  const [pointBlank, setPointBlank] = useState<boolean>(false);

  // Auto-pulled sheet & live turn penalty toggles
  const [applyEncumbrance, setApplyEncumbrance] = useState<boolean>(Boolean(request.isPhysical));
  const [applySleep, setApplySleep] = useState<boolean>(true);
  const [applyExertion, setApplyExertion] = useState<boolean>(true);
  const [applyDebility, setApplyDebility] = useState<boolean>(false);
  const [applyCombatMods, setApplyCombatMods] = useState<boolean>(
    Boolean(activeCombatant || (liveTurnMods && (liveTurnMods.actionsTaken > 0 || liveTurnMods.defenseAttackPenalty > 0 || liveTurnMods.aimSeconds > 0)))
  );

  // Tactical modifiers drawer
  const [tacticalOpen, setTacticalOpen] = useState<boolean>(isWeapon);
  const [rangeM, setRangeM] = useState<number>(0);
  const [calledShot, setCalledShot] = useState<string>('random');
  const [extraDmgDiff, setExtraDmgDiff] = useState<number>(0);
  const [aimSec, setAimSec] = useState<number>(liveTurnMods?.aimSeconds || 0);
  const [braced, setBraced] = useState<boolean>(Boolean(liveTurnMods?.braced));
  const [laserSight, setLaserSight] = useState<boolean>(false);
  const [hipfire, setHipfire] = useState<boolean>(false);
  const [offHand, setOffHand] = useState<boolean>(false);
  const [outOfCombat, setOutOfCombat] = useState<boolean>(false);

  // Melee-specific tactical state (CORPS Basic pp. 56–59)
  const [meleeManeuver, setMeleeManeuver] = useState<QuickCheckMeleeManeuver>(
    request.defaultMeleeManeuver || 'normal_strike'
  );
  const [meleeMoveMs, setMeleeMoveMs] = useState<number>(3);
  const [weaponLenDiff, setWeaponLenDiff] = useState<number>(0); // +2 = attacker longer by 2 (reduces target def), -2 = defender longer / close quarters

  const [lastResult, setLastResult] = useState<CorpsCheckResult | null>(null);
  const [posting, setPosting] = useState(false);

  // Reset contextual defaults when switching to a different skill/weapon check
  useEffect(() => {
    const melee = detectIsMelee(request);
    setBaseDifficulty(request.defaultDifficulty ?? (request.kind === 'weapon' ? (melee ? 3 : 2) : 5));
    setLimbMode(detectDefaultLimb(request));
    setDamageClass(detectDamageClass(request));
    setIsUntrained(Boolean(request.isUntrainedAptitude));
    setApplyEncumbrance(Boolean(request.isPhysical));
    setTacticalOpen(request.kind === 'weapon');
    setMeleeManeuver(request.defaultMeleeManeuver || 'normal_strike');
    setMeleeMoveMs(3);
    setWeaponLenDiff(0);
    setRangeM(0);
    setCalledShot('random');
    setExtraDmgDiff(0);
    setAimSec(liveTurnMods?.aimSeconds || 0);
    setBraced(Boolean(liveTurnMods?.braced));
    setLaserSight(false);
    setHipfire(false);
    setOffHand(false);
    setRiskRoll(false);
    setPointBlank(false);
    setExtraDiffMod(0);
    setExtraSkillMod(0);
    setLastResult(null);
    if (liveTurnMods && (liveTurnMods.actionsTaken > 0 || liveTurnMods.defenseAttackPenalty > 0 || liveTurnMods.aimSeconds > 0)) {
      setApplyCombatMods(true);
    }
  }, [request, liveTurnMods]);

  // Compute exact CORPS p. 48 limb impairment using shared engine
  const limbImpairmentInfo = useMemo(() => {
    if (limbMode === 'none') {
      return { penalty: 0, note: 'Wounds ignored (0)' };
    }
    const locs = character.hitLocs || ({} as CorpsCharacter['hitLocs']);
    const getImp = (k: keyof typeof locs): number => {
      const row = (derived.hitLocRows || []).find((r) => r.key === k);
      if (row) {
        const lethalPart = Math.max(0, row.imp - row.nl);
        return row.turnShock > 0 ? Math.min(10, Math.max(row.imp, lethalPart + row.turnShock)) : row.imp;
      }
      return Math.max(0, Math.round(Number(locs[k]?.imp) || 0));
    };

    const impMap = {
      head: getImp('head'),
      torso: getImp('torso'),
      abdomen: getImp('abdomen'),
      rArm: getImp('rArm'),
      lArm: getImp('lArm'),
      rLeg: getImp('rLeg'),
      lLeg: getImp('lLeg'),
      wholeBody: getImp('wholeBody'),
    };
    const lostHlt = Math.max(0, derived.effectiveAttrs.HLT - derived.currentHlt);
    const chosenLimb: CorpsLimbChoice = limbMode === 'bothArms' ? 'both_arms' : limbMode;
    const res = computeLimbImpairment(impMap, limbMode === 'bothArms' ? 'weapon_2h' : 'general', chosenLimb);
    const totalWithHlt = res.total + lostHlt;
    const hltTag = lostHlt > 0 ? ` + Lost HLT ${lostHlt}` : '';
    return {
      penalty: totalWithHlt,
      note: `${res.breakdown}${hltTag}`,
    };
  }, [character.hitLocs, derived.hitLocRows, derived.effectiveAttrs.HLT, derived.currentHlt, limbMode]);

  const hasLiveOrTrackerCombatMods = Boolean(
    activeCombatant ||
      (liveTurnMods &&
        (liveTurnMods.actionsTaken > 0 ||
          liveTurnMods.defenseAttackPenalty > 0 ||
          liveTurnMods.aimSeconds > 0))
  );

  const combatMultiPen = applyCombatMods
    ? Math.max(
        activeCombatant ? computeMultiActionDiffPenalty(activeCombatant.actionsTakenThisTurn || 0) : 0,
        liveTurnMods ? computeMultiActionDiffPenalty(liveTurnMods.actionsTaken || 0) : 0
      )
    : 0;
  const combatDefAtkPen = applyCombatMods
    ? Math.max(
        activeCombatant ? computeCombatantDefenses(activeCombatant).attackPenaltyFromDefense : 0,
        liveTurnMods ? liveTurnMods.defenseAttackPenalty || 0 : 0
      )
    : 0;
  const combatAimBonus =
    applyCombatMods && !isMelee
      ? Math.max(
          activeCombatant ? computeAimBonus(activeCombatant.aimSeconds || 0, weaponRm, { braced }) : 0,
          liveTurnMods ? computeAimBonus(liveTurnMods.aimSeconds || 0, weaponRm, { braced: liveTurnMods.braced || braced }) : 0
        )
      : 0;

  // Compute Tactical Ranged OR Melee modifiers (CORPS Basic pp. 38, 56–65; Exp pp. 10–12)
  const tacticalBreakdown = useMemo(() => {
    let diffDelta = 0;
    let meleeBonusDv = 0;
    let owSelfNl = 0;
    let effectiveDmgClass: QuickCheckDamageClass = damageClass;
    let maneuverDealsNoDmg = false;
    let throwFallDv: number | null = null;
    const notes: string[] = [];

    // 1. Melee Maneuvers & Weapon Length (Basic pp. 56–59)
    if (isWeapon && isMelee) {
      if (meleeManeuver === 'lethal_blow') {
        diffDelta += 2;
        if (isUnarmed) {
          effectiveDmgClass = damageClass === 'L' ? 'L' : 'C';
          owSelfNl = derived.attrApt.STR;
          notes.push(`Lethal Blow +2D (${effectiveDmgClass}, Ow! ${owSelfNl} NL self)`);
        } else {
          meleeBonusDv += 1;
          effectiveDmgClass = 'L';
          notes.push('Lethal Blow +2D (+1 DV)');
        }
      } else if (meleeManeuver === 'grab') {
        maneuverDealsNoDmg = true;
        notes.push('Grab (holds target)');
      } else if (meleeManeuver === 'throw') {
        diffDelta += 1;
        effectiveDmgClass = 'C';
        const throwDist = Math.max(1, derived.attrApt.STR);
        throwFallDv = Math.max(1, Math.ceil(Math.sqrt(throwDist)));
        notes.push(`Throw +1D (${throwDist}m → ${throwFallDv}C Fall DV)`);
      } else if (meleeManeuver === 'pin') {
        diffDelta += 2;
        maneuverDealsNoDmg = true;
        notes.push('Pin +2D (immobilizes grabbed target)');
      } else if (meleeManeuver === 'feint') {
        maneuverDealsNoDmg = true;
        notes.push('Feint (margin reduces next attack Diff)');
      } else if (meleeManeuver === 'moving_attack') {
        const movePen = meleeMoveMs > 0 ? Math.ceil(Math.sqrt(meleeMoveMs)) : 0;
        const moveDv = Math.floor(Math.max(0, meleeMoveMs) / 3);
        diffDelta += movePen;
        meleeBonusDv += moveDv;
        notes.push(`Moving Atk ${meleeMoveMs}m/s (+${movePen}D, +${moveDv} DV)`);
      }

      if (weaponLenDiff !== 0) {
        // Basic p. 58: Longer reach reduces defender's base defense (-lenDiff to Diff); shorter/crowded increases Diff
        diffDelta -= weaponLenDiff;
        notes.push(
          weaponLenDiff > 0
            ? `Reach Advantage +${weaponLenDiff} (−${weaponLenDiff}D)`
            : `Shorter/Crowded ${weaponLenDiff} (+${Math.abs(weaponLenDiff)}D)`
        );
      }
    }

    // 2. Ranged distance + Range Mod
    let rangeBand = 0;
    let dvDrop = 0;
    const effRm = weaponRm + (braced ? 1 : 0);
    if (isWeapon && !isMelee && rangeM > 0) {
      rangeBand = Math.ceil(Math.sqrt(rangeM));
      const baseRangeDiff = rangeBand + 2;
      const effMaxBand = Math.max(1, effRm + 8);
      const extraBeyond = rangeBand > effMaxBand ? rangeBand - effMaxBand : 0;
      const netRangeDiff = Math.max(0, baseRangeDiff - effRm) + extraBeyond;
      diffDelta += netRangeDiff - 2;
      dvDrop = Math.floor(rangeBand / 6);
      notes.push(`Range ${rangeM}m (Band ${rangeBand}, RM ${effRm}${extraBeyond > 0 ? `, +${extraBeyond} past eff` : ''})`);
    } else if (isWeapon && !isMelee && braced && rangeM === 0) {
      notes.push(`Braced (RM ${effRm})`);
    }

    // 3. Called Shot + Extra Damage (CORPS Basic p. 62 & Expansion p. 12)
    const calledMod = getCorpsCalledShotMod(calledShot);
    if (calledMod > 0) {
      diffDelta += calledMod;
      const meta = CORPS_SUBLOC_META[calledShot];
      notes.push(`Called ${meta?.label || calledShot} +${calledMod}`);
    }
    const clampedExtraDmg = calledMod > 0 ? Math.max(0, Math.min(calledMod, extraDmgDiff)) : 0;
    if (clampedExtraDmg > 0) {
      diffDelta += clampedExtraDmg;
      notes.push(`Extra Dmg +${clampedExtraDmg}D (+${clampedExtraDmg} DV max)`);
    }

    // 4. Ranged Laser Sight + Hipfire + Aim (CORPS Basic p. 65)
    let combinedAimBonus = 0;
    if (isWeapon && !isMelee) {
      const laserNegatesHipfire = laserSight && hipfire;
      if (hipfire && !laserNegatesHipfire) {
        diffDelta += 3;
        notes.push('Hipfire/1H Longarm +3');
      } else if (laserNegatesHipfire) {
        notes.push('Laser negates Hipfire (0 Diff, −1 Init)');
      }
      const effAimSec = aimSec + (laserSight && !laserNegatesHipfire ? 1 : 0);
      const localAimBonus = computeAimBonus(effAimSec, weaponRm, { braced });
      combinedAimBonus = Math.max(combatAimBonus, localAimBonus);
      if (localAimBonus > 0) {
        notes.push(`Set/Aim ${effAimSec}s −${localAimBonus}`);
      }
    }

    // 5. Off-Hand (CORPS Basic p. 65, negated by Ambidexterity)
    if (offHand) {
      if (hasAmbidexterity) {
        notes.push('Off-Hand negated (Ambidexterity)');
      } else {
        diffDelta += 2;
        notes.push('Off-Hand +2');
      }
    }

    // 6. Out of Combat (-2 Diff, trained skills only per Basic p. 38)
    if (outOfCombat && !isUntrained) {
      diffDelta -= 2;
      notes.push('Out of Combat −2');
    }

    return {
      diffDelta,
      combinedAimBonus,
      calledMod,
      clampedExtraDmg,
      rangeBand,
      dvDrop,
      meleeBonusDv,
      owSelfNl,
      effectiveDmgClass,
      maneuverDealsNoDmg,
      throwFallDv,
      notes,
    };
  }, [
    isWeapon,
    isMelee,
    isUnarmed,
    meleeManeuver,
    meleeMoveMs,
    weaponLenDiff,
    damageClass,
    derived.attrApt.STR,
    rangeM,
    weaponRm,
    braced,
    calledShot,
    extraDmgDiff,
    laserSight,
    hipfire,
    aimSec,
    combatAimBonus,
    offHand,
    hasAmbidexterity,
    outOfCombat,
    isUntrained,
  ]);

  const preview = useMemo(
    () =>
      evaluateCorpsCheck({
        label: request.label,
        baseSkill: request.baseLevel,
        difficulty: baseDifficulty,
        isAttack: isWeapon && !tacticalBreakdown.maneuverDealsNoDmg,
        isUntrainedAptitude: isUntrained,
        riskRollForSolidHit: riskRoll,
        pointBlank,
        allowLongShot: true,
        woundPenalty: limbImpairmentInfo.penalty,
        encumbrancePenalty: applyEncumbrance ? derived.encumbrancePenalty : 0,
        sleepPenalty: applySleep ? derived.sleepPenalty : 0,
        exertionPenalty: applyExertion ? derived.exertionPenalty : 0,
        naturalDebility: hasNaturalDebilityTrait && applyDebility,
        multiActionPenalty: combatMultiPen,
        defenseAttackPenalty: combatDefAtkPen,
        aimBonus: tacticalBreakdown.combinedAimBonus,
        miscSkillMod: extraSkillMod,
        miscDiffMod: extraDiffMod + tacticalBreakdown.diffDelta,
        forcedRoll: 5,
        forcedLongShotRoll: 5,
      }),
    [
      request.label,
      request.baseLevel,
      baseDifficulty,
      isWeapon,
      tacticalBreakdown.maneuverDealsNoDmg,
      isUntrained,
      riskRoll,
      pointBlank,
      limbImpairmentInfo.penalty,
      applyEncumbrance,
      derived.encumbrancePenalty,
      applySleep,
      derived.sleepPenalty,
      applyExertion,
      derived.exertionPenalty,
      hasNaturalDebilityTrait,
      applyDebility,
      combatMultiPen,
      combatDefAtkPen,
      tacticalBreakdown.combinedAimBonus,
      tacticalBreakdown.diffDelta,
      extraSkillMod,
      extraDiffMod,
    ]
  );

  // Live L / C / N DV tier preview (Full / Half / Graze)
  const dvPreview = useMemo(() => {
    if (!isWeapon || tacticalBreakdown.maneuverDealsNoDmg) return null;
    if (tacticalBreakdown.throwFallDv !== null) {
      const full = tacticalBreakdown.throwFallDv;
      return {
        baseNum: full,
        atRange: full,
        fullWithExtra: full,
        half: Math.ceil(full / 2),
        graze: 1,
        dmgClass: 'C' as QuickCheckDamageClass,
      };
    }
    if (!request.weaponDv) return null;
    const baseNum = parseBaseDvFromSummary(request.weaponDv);
    if (baseNum <= 0) return null;
    const atRange = Math.max(0, baseNum - tacticalBreakdown.dvDrop + tacticalBreakdown.meleeBonusDv);
    const fullWithExtra = atRange + tacticalBreakdown.clampedExtraDmg;
    return {
      baseNum,
      atRange,
      fullWithExtra,
      half: Math.ceil(atRange / 2),
      graze: atRange > 0 ? 1 : 0,
      dmgClass: tacticalBreakdown.effectiveDmgClass,
    };
  }, [
    isWeapon,
    tacticalBreakdown.maneuverDealsNoDmg,
    tacticalBreakdown.throwFallDv,
    tacticalBreakdown.dvDrop,
    tacticalBreakdown.meleeBonusDv,
    tacticalBreakdown.clampedExtraDmg,
    tacticalBreakdown.effectiveDmgClass,
    request.weaponDv,
  ]);

  const runRoll = () => {
    const res = evaluateCorpsCheck({
      label: request.label,
      baseSkill: request.baseLevel,
      difficulty: baseDifficulty,
      isAttack: isWeapon && !tacticalBreakdown.maneuverDealsNoDmg,
      isUntrainedAptitude: isUntrained,
      riskRollForSolidHit: riskRoll,
      pointBlank,
      allowLongShot: true,
      woundPenalty: limbImpairmentInfo.penalty,
      encumbrancePenalty: applyEncumbrance ? derived.encumbrancePenalty : 0,
      sleepPenalty: applySleep ? derived.sleepPenalty : 0,
      exertionPenalty: applyExertion ? derived.exertionPenalty : 0,
      naturalDebility: hasNaturalDebilityTrait && applyDebility,
      multiActionPenalty: combatMultiPen,
      defenseAttackPenalty: combatDefAtkPen,
      aimBonus: tacticalBreakdown.combinedAimBonus,
      miscSkillMod: extraSkillMod,
      miscDiffMod: extraDiffMod + tacticalBreakdown.diffDelta,
    });
    setLastResult(res);
    onActionRolled?.();
    return res;
  };

  const handleFireAndRoll = () => {
    if (request.weaponItem && onConsumeWeaponAmmo) {
      const loaded = request.weaponItem.ammo?.loaded ?? 0;
      if (loaded <= 0) {
        onNotify?.(`${request.weaponItem.name} magazine is empty! Reload first.`, 'err');
        return;
      }
      onConsumeWeaponAmmo(request.weaponItem.id, 1);
    }
    runRoll();
  };

  const handleShare = async () => {
    if (!lastResult || !onShareRollToParty) return;
    setPosting(true);
    try {
      const wpnNote = dvPreview
        ? ` | DV ${formatDamageTierLine(dvPreview.fullWithExtra, dvPreview.dmgClass)}`
        : request.weaponDv
          ? ` | DV ${request.weaponDv}`
          : '';
      const tacNote =
        tacticalBreakdown.notes.length > 0 ? ` {${tacticalBreakdown.notes.join(', ')}}` : '';
      const detail =
        lastResult.breakdown.length > 2
          ? ` [${lastResult.breakdown.slice(2).join(', ')}]`
          : '';
      await onShareRollToParty(`${lastResult.summaryText}${wpnNote}${tacNote}${detail}`);
    } finally {
      setPosting(false);
    }
  };

  const ammoCur = request.weaponItem?.ammo?.enabled ? request.weaponItem.ammo.loaded : undefined;
  const ammoMax = request.weaponItem?.ammo?.enabled ? request.weaponItem.ammo.capacity : undefined;

  const targetDisplay = pointBlank
    ? '1–9 (PB)'
    : preview.outcome === 'auto_success' || (preview.outcome === 'graze' && preview.roll === null)
      ? preview.damageTier === 'graze'
        ? 'AUTO (Grz)'
        : preview.damageTier === 'half'
          ? 'AUTO (½)'
          : 'AUTO'
      : preview.longShot && preview.longShotTarget
        ? `1 → ≤${preview.longShotTarget}`
        : preview.outcome === 'impossible'
          ? 'IMPOSS.'
          : `≤ ${preview.targetRoll}`;

  return (
    <div
      data-prevent-scroll-chain="true"
      className="fixed inset-x-0 bottom-0 sm:inset-x-auto sm:bottom-4 sm:right-4 z-[85] w-full sm:w-[465px] max-h-[88dvh] flex flex-col border-t-2 sm:border-2 border-[var(--accent)] bg-[var(--bg-surface)] shadow-2xl rounded-t-xl sm:rounded-none text-xs"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] shrink-0 rounded-t-lg sm:rounded-none">
        <div className="flex items-center gap-2 min-w-0">
          {isWeapon ? (
            isMelee ? (
              <Swords className="w-4 h-4 shrink-0" />
            ) : (
              <Crosshair className="w-4 h-4 shrink-0" />
            )
          ) : (
            <Dices className="w-4 h-4 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="font-bold text-sm leading-tight truncate">{request.label}</div>
            <div className="text-[10px] opacity-85 truncate">
              {isUntrained
                ? 'Untrained Aptitude (p. 37 · 10 fails)'
                : isWeapon
                  ? isMelee
                    ? `Melee · ${tacticalBreakdown.effectiveDmgClass === 'C' ? 'Combination (C)' : tacticalBreakdown.effectiveDmgClass === 'N' ? 'Non-Lethal (N)' : 'Lethal (L)'}`
                    : `Ranged · RM ${weaponRm} · ${tacticalBreakdown.effectiveDmgClass}`
                  : 'CORPS 1d10 Skill / Stat Check'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
          aria-label="Close quick check"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-3 sm:p-3.5 space-y-3 overflow-y-auto overscroll-contain">
        {/* Top Live Readout */}
        <div className="grid grid-cols-3 gap-2 text-center font-mono-num">
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Eff. Skill</div>
            <div className="text-base font-bold text-[var(--accent)] leading-tight">
              {preview.effectiveSkill}
              <span className="text-[10px] text-[var(--ink-muted)] font-normal ml-1">
                (base {request.baseLevel})
              </span>
            </div>
          </div>
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Eff. Diff</div>
            <div className="text-base font-bold text-[var(--ink-main)] leading-tight">
              {preview.effectiveDifficulty}
            </div>
          </div>
          <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2">
            <div className="text-[10px] uppercase text-[var(--ink-muted)]">Target</div>
            <div
              className={`text-base font-bold leading-tight ${
                preview.outcome === 'impossible'
                  ? 'text-[var(--danger)]'
                  : preview.longShot
                    ? 'text-amber-500'
                    : 'text-[var(--ok)]'
              }`}
            >
              {targetDisplay}
            </div>
          </div>
        </div>

        {/* Touch-Friendly Steppers for Base Diff / ±Skill / ±Diff */}
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)] text-center">
              {isMelee && isWeapon ? 'Target Def' : 'Base Diff'}
            </div>
            <div className="flex items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
              <button
                type="button"
                onClick={() => setBaseDifficulty((v) => Math.max(0, v - 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Decrease base difficulty"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={0}
                max={30}
                value={baseDifficulty}
                onChange={(e) => setBaseDifficulty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full min-w-0 text-center bg-transparent font-mono-num text-sm font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setBaseDifficulty((v) => Math.min(30, v + 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Increase base difficulty"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)] text-center">
              ±Skill
            </div>
            <div className="flex items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
              <button
                type="button"
                onClick={() => setExtraSkillMod((v) => Math.max(-20, v - 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Decrease skill modifier"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={-20}
                max={20}
                value={extraSkillMod}
                onChange={(e) => setExtraSkillMod(parseInt(e.target.value, 10) || 0)}
                className="w-full min-w-0 text-center bg-transparent font-mono-num text-sm font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setExtraSkillMod((v) => Math.min(20, v + 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Increase skill modifier"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)] text-center">
              ±Diff
            </div>
            <div className="flex items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
              <button
                type="button"
                onClick={() => setExtraDiffMod((v) => Math.max(-20, v - 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Decrease difficulty modifier"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={-20}
                max={20}
                value={extraDiffMod}
                onChange={(e) => setExtraDiffMod(parseInt(e.target.value, 10) || 0)}
                className="w-full min-w-0 text-center bg-transparent font-mono-num text-sm font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setExtraDiffMod((v) => Math.min(20, v + 1))}
                className="min-h-[40px] w-9 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                aria-label="Increase difficulty modifier"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Limb Impairment Selector (CORPS p. 48) + Auto-Pulled Penalties */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Limb / Sheet Penalties</span>
            </span>
            <span className="text-[10px] font-mono-num font-bold text-[var(--ink-main)]">
              {limbImpairmentInfo.penalty > 0 ? `Wound −${limbImpairmentInfo.penalty}` : 'No Wound Pen'}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {LIMB_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLimbMode(opt.id)}
                className={`min-h-[34px] px-1.5 text-[11px] font-semibold border cursor-pointer transition-colors ${
                  limbMode === opt.id
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
                title={opt.label}
              >
                {opt.short}
              </button>
            ))}
          </div>

          {limbImpairmentInfo.penalty > 0 && (
            <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
              {limbImpairmentInfo.note}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {request.isPhysical && (
              <button
                type="button"
                onClick={() => setApplyEncumbrance((v) => !v)}
                className={`min-h-[34px] px-2.5 text-[11px] font-medium border cursor-pointer ${
                  applyEncumbrance
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                Enc {derived.encumbrancePenalty ? `−${Math.abs(derived.encumbrancePenalty)}` : '0'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setApplySleep((v) => !v)}
              className={`min-h-[34px] px-2.5 text-[11px] font-medium border cursor-pointer ${
                applySleep
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
            >
              Sleep {derived.sleepPenalty ? `−${Math.abs(derived.sleepPenalty)}` : '0'}
            </button>
            <button
              type="button"
              onClick={() => setApplyExertion((v) => !v)}
              className={`min-h-[34px] px-2.5 text-[11px] font-medium border cursor-pointer ${
                applyExertion
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
            >
              Exert {derived.exertionPenalty ? `−${Math.abs(derived.exertionPenalty)}` : '0'}
            </button>
            <button
              type="button"
              onClick={() => setIsUntrained((v) => !v)}
              className={`min-h-[34px] px-2.5 text-[11px] font-medium border cursor-pointer ${
                isUntrained
                  ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
              title="CORPS p. 37: Untrained Aptitude never auto-succeeds and fails on a 10"
            >
              Untrained Apt
            </button>
            {hasNaturalDebilityTrait && (
              <button
                type="button"
                onClick={() => setApplyDebility((v) => !v)}
                className={`min-h-[34px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                  applyDebility
                    ? 'border-red-500/70 bg-red-500/15 text-red-600 dark:text-red-300'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                Nat. Debility +4D
              </button>
            )}
            {hasLiveOrTrackerCombatMods && (
              <button
                type="button"
                onClick={() => setApplyCombatMods((v) => !v)}
                className={`min-h-[34px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                  applyCombatMods
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                }`}
              >
                Turn{combatMultiPen > 0 ? ` +${combatMultiPen}D` : ''}
                {combatDefAtkPen > 0 ? ` −${combatDefAtkPen}Sk` : ''}
                {combatAimBonus > 0 ? ` −${combatAimBonus}Aim` : ''}
              </button>
            )}
          </div>
        </div>

        {/* Tactical Modifiers Collapsible Section */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)]">
          <button
            type="button"
            onClick={() => setTacticalOpen((v) => !v)}
            className="w-full min-h-[40px] px-2.5 py-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--ink-main)] hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                {isWeapon && isMelee
                  ? 'Melee Maneuvers, Reach & Damage Class'
                  : 'Tactical Combat Mods (Range, Called Shot, Aim)'}
              </span>
            </span>
            <span className="font-mono-num text-[10px] text-[var(--accent)]">
              {tacticalBreakdown.diffDelta !== 0 || tacticalBreakdown.combinedAimBonus > 0
                ? `${tacticalBreakdown.diffDelta >= 0 ? `+${tacticalBreakdown.diffDelta}` : tacticalBreakdown.diffDelta}D${tacticalBreakdown.combinedAimBonus > 0 ? ` / −${tacticalBreakdown.combinedAimBonus}Aim` : ''}`
                : tacticalOpen
                  ? 'Hide'
                  : 'Open'}
            </span>
          </button>

          {tacticalOpen && (
            <div className="p-2.5 pt-2 border-t border-[var(--border-line)] space-y-2.5">
              {/* Damage Class Selector (L / C / N) for all weapon/unarmed attacks */}
              {isWeapon && !tacticalBreakdown.maneuverDealsNoDmg && (
                <div className="space-y-1">
                  <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
                    Attack Damage Class (CORPS p. 45)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'L', label: 'Lethal (L)' },
                        { id: 'C', label: 'Comb (C · ½L/½N)' },
                        { id: 'N', label: 'Non-Lethal (N)' },
                      ] as const
                    ).map((dc) => (
                      <button
                        key={dc.id}
                        type="button"
                        onClick={() => setDamageClass(dc.id)}
                        className={`min-h-[34px] px-1.5 text-[10.5px] font-bold border cursor-pointer ${
                          tacticalBreakdown.effectiveDmgClass === dc.id
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                        }`}
                      >
                        {dc.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* MELEE MANEUVERS, REACH & MOVING ATTACK */}
              {isWeapon && isMelee && (
                <div className="space-y-2">
                  <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
                    Melee Maneuver (CORPS Basic pp. 56–59)
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {MELEE_MANEUVERS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMeleeManeuver(m.id)}
                        className={`min-h-[36px] px-1.5 text-[10.5px] font-bold border cursor-pointer ${
                          meleeManeuver === m.id
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                        }`}
                        title={m.note}
                      >
                        {m.short}
                      </button>
                    ))}
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)]">
                    {MELEE_MANEUVERS.find((m) => m.id === meleeManeuver)?.note}
                  </div>

                  {meleeManeuver === 'moving_attack' && (
                    <div className="flex items-center justify-between gap-2 p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <span className="text-[11px] font-semibold">Move Speed (m/s)</span>
                      <div className="flex items-center gap-1">
                        {[2, 3, 6, 9].map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setMeleeMoveMs(v)}
                            className={`min-h-[32px] px-2 text-[11px] font-mono-num font-bold border cursor-pointer ${
                              meleeMoveMs === v
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-well)]'
                            }`}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Weapon Length Differential (Basic p. 58) */}
                  <div className="flex items-center justify-between gap-2 p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <span className="text-[11px] font-semibold">
                      Weapon Reach Diff (p. 58)
                    </span>
                    <div className="flex items-center gap-1 font-mono-num">
                      <button
                        type="button"
                        onClick={() => setWeaponLenDiff((v) => Math.max(-4, v - 1))}
                        className="min-h-[32px] w-8 inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-well)] cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-10 text-center font-bold">
                        {weaponLenDiff > 0 ? `+${weaponLenDiff}` : weaponLenDiff}
                      </span>
                      <button
                        type="button"
                        onClick={() => setWeaponLenDiff((v) => Math.min(4, v + 1))}
                        className="min-h-[32px] w-8 inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-well)] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* RANGED DISTANCE PRESETS */}
              {isWeapon && !isMelee && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--ink-muted)]">
                    <span>Range (m) · Weapon RM {weaponRm}{braced ? ' (+1 Braced)' : ''}</span>
                    <span className="font-mono-num text-[var(--ink-main)]">
                      {rangeM}m{tacticalBreakdown.dvDrop > 0 ? ` (−${tacticalBreakdown.dvDrop} DV)` : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {RANGE_PRESETS_M.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setRangeM(m)}
                        className={`min-h-[34px] text-[10px] font-mono-num font-bold border cursor-pointer ${
                          rangeM === m
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Called Shot & Extra Damage */}
              {isWeapon && !tacticalBreakdown.maneuverDealsNoDmg && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-[var(--ink-muted)] flex items-center gap-1">
                      <Target className="w-3 h-3" />
                      Called Shot (Exp p. 12)
                    </span>
                    <select
                      value={calledShot}
                      onChange={(e) => {
                        setCalledShot(e.target.value);
                        const nextMod = getCorpsCalledShotMod(e.target.value);
                        setExtraDmgDiff((prev) => Math.min(prev, nextMod));
                      }}
                      className="w-full min-h-[38px] px-2 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
                    >
                      {QUICK_CALLED_SHOTS.map((cs) => (
                        <option key={cs.key} value={cs.key}>
                          {cs.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1">
                    <div className="text-[10px] uppercase font-semibold text-[var(--ink-muted)]">
                      Called +Dmg (p. 62)
                    </div>
                    <div className="flex items-stretch border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      <button
                        type="button"
                        disabled={tacticalBreakdown.calledMod <= 0 || extraDmgDiff <= 0}
                        onClick={() => setExtraDmgDiff((v) => Math.max(0, v - 1))}
                        className="min-h-[38px] w-9 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex-1 inline-flex items-center justify-center font-mono-num text-xs font-bold">
                        +{tacticalBreakdown.clampedExtraDmg} / {tacticalBreakdown.calledMod}
                      </div>
                      <button
                        type="button"
                        disabled={tacticalBreakdown.calledMod <= 0 || extraDmgDiff >= tacticalBreakdown.calledMod}
                        onClick={() => setExtraDmgDiff((v) => Math.min(tacticalBreakdown.calledMod, v + 1))}
                        className="min-h-[38px] w-9 inline-flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Tactical Toggle Chips */}
              <div className="flex flex-wrap gap-1.5">
                {isWeapon && !isMelee && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAimSec((s) => (s === 0 ? 1 : s === 1 ? 2 : s === 2 ? 5 : 0))}
                      className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                        aimSec > 0
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                      }`}
                    >
                      Set {aimSec > 0 ? `${aimSec}s (−${computeAimBonus(aimSec, weaponRm, { braced })})` : '0s'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBraced((v) => !v)}
                      className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                        braced
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                      }`}
                    >
                      Braced (+1 RM)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaserSight((v) => !v)}
                      className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                        laserSight
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                      }`}
                    >
                      Laser (−1 Init)
                    </button>
                    <button
                      type="button"
                      onClick={() => setHipfire((v) => !v)}
                      className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                        hipfire
                          ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                      }`}
                    >
                      Hipfire / 1H
                    </button>
                  </>
                )}
                {isWeapon && (
                  <button
                    type="button"
                    onClick={() => setOffHand((v) => !v)}
                    className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                      offHand
                        ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                    }`}
                  >
                    Off-Hand {hasAmbidexterity ? '(0 Ambi)' : '+2D'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isUntrained}
                  onClick={() => setOutOfCombat((v) => !v)}
                  className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer disabled:opacity-40 ${
                    outOfCombat && !isUntrained
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                  }`}
                >
                  Out of Combat −2D
                </button>
                {!isMelee && (
                  <button
                    type="button"
                    onClick={() => setPointBlank((v) => !v)}
                    className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                      pointBlank
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                    }`}
                    title="CORPS p. 40: Ignores wound penalties; any roll except 10 succeeds"
                  >
                    Point Blank (1–9)
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Risk Solid Hit Prompt (CORPS p. 40) when marginal Auto-Success */}
        {isWeapon && !tacticalBreakdown.maneuverDealsNoDmg && !isUntrained && !pointBlank && (preview.canRiskSolidHit || riskRoll) && (
          <button
            type="button"
            onClick={() => setRiskRoll((v) => !v)}
            className={`w-full min-h-[40px] px-3 py-1.5 border text-xs font-semibold flex items-center justify-between cursor-pointer ${
              riskRoll
                ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Risk Roll (p. 40): Roll ≤9 for Solid Full Hit (10 misses)</span>
            </span>
            <span className="font-mono-num font-bold">{riskRoll ? 'ON' : 'OFF'}</span>
          </button>
        )}

        {/* Weapon DV & Damage Class (L/C/N) Preview Strip */}
        {(dvPreview || request.weaponDv) && (
          <div className="px-2.5 py-2 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num text-[11px] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {dvPreview ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>
                    Full: <strong className="text-[var(--ink-main)]">{formatDamageTierLine(dvPreview.fullWithExtra, dvPreview.dmgClass)}</strong>
                  </span>
                  <span className="text-[var(--ink-muted)]">·</span>
                  <span>
                    ½: <strong className="text-[var(--ink-main)]">{dvPreview.half}{dvPreview.dmgClass}</strong>
                  </span>
                  <span className="text-[var(--ink-muted)]">·</span>
                  <span>
                    Grz: <strong className="text-[var(--ink-main)]">{dvPreview.graze}{dvPreview.dmgClass}</strong>
                  </span>
                </div>
              ) : (
                <span>
                  DV: <strong className="text-[var(--ink-main)]">{request.weaponDv}</strong>
                </span>
              )}
              {typeof ammoMax === 'number' && ammoMax > 0 && (
                <span>
                  Ammo:{' '}
                  <strong className={ammoCur === 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}>
                    {ammoCur ?? 0}/{ammoMax}
                  </strong>
                </span>
              )}
            </div>
            {tacticalBreakdown.owSelfNl > 0 && (
              <div className="text-[10px] text-amber-700 dark:text-amber-300">
                Ow! Self-Damage (p. 58): {tacticalBreakdown.owSelfNl} NL to striking limb unless gloved/armored
              </div>
            )}
          </div>
        )}

        {/* Primary Action Buttons (44px Touch Targets) */}
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            onClick={() => runRoll()}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
          >
            <Dices className="w-4 h-4" />
            <span>
              {preview.outcome === 'auto_success' && !riskRoll && !pointBlank
                ? 'Resolve Auto'
                : preview.longShot
                  ? 'Roll Long Shot'
                  : 'Roll 1d10'}
            </span>
          </button>
          {request.weaponItem &&
            onConsumeWeaponAmmo &&
            typeof ammoMax === 'number' &&
            ammoMax > 0 && (
              <button
                type="button"
                disabled={(ammoCur ?? 0) <= 0}
                onClick={handleFireAndRoll}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold border border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                title="Roll attack and spend 1 round of ammo"
              >
                <Flame className="w-4 h-4" />
                <span>Fire (−1)</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              setExtraDiffMod(0);
              setExtraSkillMod(0);
              setCalledShot('random');
              setExtraDmgDiff(0);
              setAimSec(0);
              setBraced(false);
              setLaserSight(false);
              setHipfire(false);
              setOffHand(false);
              setRiskRoll(false);
              setPointBlank(false);
              setRangeM(0);
              setMeleeManeuver('normal_strike');
              setWeaponLenDiff(0);
              setLastResult(null);
            }}
            className="min-h-[44px] w-11 inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
            title="Reset modifiers"
            aria-label="Reset modifiers"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Roll Result Banner */}
        {lastResult && (
          <div
            className={`p-3 border-2 font-mono-num text-xs space-y-1.5 ${
              lastResult.outcome === 'auto_success' || lastResult.outcome === 'success'
                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : lastResult.outcome === 'graze'
                  ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-red-500/60 bg-red-500/10 text-red-700 dark:text-red-300'
            }`}
          >
            <div className="flex items-start justify-between gap-2 font-bold">
              <span className="leading-snug">{lastResult.summaryText}</span>
              {onShareRollToParty && (
                <button
                  type="button"
                  disabled={posting}
                  onClick={() => void handleShare()}
                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-current hover:opacity-80 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Party</span>
                </button>
              )}
            </div>
            {dvPreview && lastResult.damageTier && lastResult.damageTier !== 'miss' && (
              <div className="text-[11px] font-bold">
                Dealt:{' '}
                {lastResult.damageTier === 'full'
                  ? `FULL ${formatDamageTierLine(dvPreview.fullWithExtra, dvPreview.dmgClass)}`
                  : lastResult.damageTier === 'half'
                    ? `HALF ${formatDamageTierLine(dvPreview.half, dvPreview.dmgClass)} (ceil ½ after AV)`
                    : `GRAZE (${dvPreview.graze}${dvPreview.dmgClass} if armor penetrated)`}
              </div>
            )}
            <div className="text-[10px] opacity-85 leading-snug">
              {character.name ? `${character.name} · ` : ''}
              {lastResult.breakdown.join(' · ')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
