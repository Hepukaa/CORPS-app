import React, { useEffect, useMemo, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  Activity,
  AlertTriangle,
  Crosshair,
  Dices,
  FastForward,
  Flame,
  HeartPulse,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  X,
  Zap,
} from 'lucide-react';
import {
  CharDerived,
  CharEquipmentItem,
  CorpsCharacter,
  HitLocKey,
  IncomingHitCalledShot,
  applyCorpsHitToLocation,
  calcIncomingHit,
  calcPhysicalLimits,
  computeItemTotalDv,
  formatWeaponDvStat,
  parseToughnessAndPainTraits,
  resolveItemReadiness,
} from '../engine/characterMath';
import {
  computeMultiActionDiffPenalty,
  rollCorpsHitLocation,
} from '../engine/corpsCombatEngine';
import {
  LiveCombatTurnMods,
  QuickCheckDamageClass,
  QuickCheckLimbMode,
  QuickCheckRequest,
} from './CorpsQuickCheckBar';

export type HudDefenseStance = 'none' | 'dodge' | 'martial_dodge' | 'block' | 'parry' | 'both' | 'retreat';

export interface LiveCombatTurnState {
  turnNumber: number;
  actionsTaken: number;
  defenseStance: HudDefenseStance;
  aimSeconds: number;
  braced: boolean;
}

export function makeDefaultCombatTurnState(): LiveCombatTurnState {
  return {
    turnNumber: 1,
    actionsTaken: 0,
    defenseStance: 'none',
    aimSeconds: 0,
    braced: false,
  };
}

export function computeLiveTurnMods(
  turn: LiveCombatTurnState,
  derived: CharDerived
): LiveCombatTurnMods & { effectiveDefLabel: string } {
  const aglApt = derived.attrApt.AGL;
  let defenseAttackPenalty = 0;
  let defenseLabel = 'None';
  let effectiveDefLabel = `Base ${derived.baseDefense}`;

  switch (turn.defenseStance) {
    case 'dodge':
      // CORPS p. 53: Full Dodge (+Dodge / +AGL Apt) costs -AGL Apt to own attacks (2m/s+)
      defenseAttackPenalty = Math.max(1, aglApt);
      defenseLabel = 'Dodge';
      effectiveDefLabel = `Dodge ${derived.plusDodge}`;
      break;
    case 'martial_dodge':
      // CORPS p. 55: Martial Dodge adds Dodge skill with half attack penalty (min 1)
      defenseAttackPenalty = Math.max(1, Math.floor(aglApt / 2));
      defenseLabel = 'Martial Dodge';
      effectiveDefLabel = `M.Dodge ${derived.plusDodge}`;
      break;
    case 'block':
      // CORPS p. 54: Block is a consecutive action (-2 Skill / +2 Diff when attacking)
      defenseAttackPenalty = 2;
      defenseLabel = 'Block';
      effectiveDefLabel = `Block ${derived.plusBlock}`;
      break;
    case 'parry':
      defenseAttackPenalty = 2;
      defenseLabel = 'Parry';
      effectiveDefLabel = `Parry ${derived.plusBlock}`;
      break;
    case 'both':
      defenseAttackPenalty = Math.max(2, aglApt + 2);
      defenseLabel = 'Dodge+Block';
      effectiveDefLabel = `Both ${derived.plusBoth}`;
      break;
    case 'retreat':
      defenseAttackPenalty = 0;
      defenseLabel = 'Retreat (no Atk)';
      effectiveDefLabel = `Retreat ${derived.plusDodge + 1}`;
      break;
    default:
      break;
  }

  return {
    actionsTaken: turn.actionsTaken,
    defenseAttackPenalty,
    defenseLabel,
    aimSeconds: turn.aimSeconds,
    braced: turn.braced,
    effectiveDefLabel,
  };
}

interface MobileCombatHudDrawerProps {
  open: boolean;
  onClose: () => void;
  character: CorpsCharacter;
  derived: CharDerived;
  isLocked: boolean;
  turnState: LiveCombatTurnState;
  onUpdateTurnState: React.Dispatch<React.SetStateAction<LiveCombatTurnState>>;
  onUpdateCharacter: React.Dispatch<React.SetStateAction<CorpsCharacter>>;
  onOpenQuickCheck: (req: QuickCheckRequest) => void;
  onNotify?: (msg: string, tone?: 'info' | 'ok' | 'err') => void;
}

type HudTab = 'attack' | 'hit' | 'body';
type IncomingAttackType = 'normal' | 'ap' | 'hollow_point' | 'melee_thrust' | 'energy' | 'combination' | 'non_lethal';

const BODY_ZONES: { key: Exclude<HitLocKey, 'wholeBody'>; label: string; short: string; rollTag: string }[] = [
  { key: 'head', label: 'Head', short: 'Head', rollTag: '1' },
  { key: 'torso', label: 'Torso', short: 'Torso', rollTag: '3–4' },
  { key: 'abdomen', label: 'Abdomen', short: 'Abd', rollTag: '6' },
  { key: 'rArm', label: 'Right Arm', short: 'R.Arm', rollTag: '2' },
  { key: 'lArm', label: 'Left Arm', short: 'L.Arm', rollTag: '5' },
  { key: 'rLeg', label: 'Right Leg', short: 'R.Leg', rollTag: '7–8' },
  { key: 'lLeg', label: 'Left Leg', short: 'L.Leg', rollTag: '9–10' },
];

const ATTACK_TYPES: { id: IncomingAttackType; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normal (L)', hint: 'Standard lethal' },
  { id: 'ap', label: 'AP (L)', hint: '½ AV, −2 Imp, −1 EF' },
  { id: 'hollow_point', label: 'HP (L)', hint: '×1.5 AV, +1 Imp, +1 EF' },
  { id: 'melee_thrust', label: 'Thrust (L)', hint: '−1 Imp, AP vs fabric' },
  { id: 'energy', label: 'Energy (L)', hint: 'Soak+BT combined' },
  { id: 'combination', label: 'Comb (C)', hint: '½ LT / ½ NL, no BT' },
  { id: 'non_lethal', label: 'Non-Lethal (N)', hint: 'NL only, no BT' },
];

const DEFENSE_STANCES: { id: HudDefenseStance; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'dodge', label: 'Dodge' },
  { id: 'martial_dodge', label: 'M.Dodge' },
  { id: 'block', label: 'Block' },
  { id: 'parry', label: 'Parry' },
  { id: 'both', label: 'Dodge+Blk' },
  { id: 'retreat', label: 'Retreat' },
];

const CALLED_SUBLOCS_BY_ZONE: Record<Exclude<HitLocKey, 'wholeBody'>, { key: IncomingHitCalledShot; label: string }[]> = {
  head: [
    { key: 'none', label: 'General Head (Cap 10)' },
    { key: 'face', label: 'Face (Cap 8)' },
    { key: 'jaw', label: 'Jaw / Mouth (Cap 6, no AK)' },
    { key: 'skull', label: 'Skull (Cap 10)' },
    { key: 'throat', label: 'Throat / Neck (Cap 4)' },
    { key: 'eye', label: 'Eye (Cap 2, bypasses AV)' },
    { key: 'ear', label: 'Ear (Cap 2, no AK)' },
  ],
  torso: [
    { key: 'none', label: 'General Chest (Cap 5)' },
    { key: 'ribs', label: 'Ribs (Cap 4)' },
    { key: 'collar', label: 'Collar (Cap 3)' },
    { key: 'spine', label: 'Spine (Cap 5, paralysis)' },
    { key: 'heart', label: 'Heart (Cap 5)' },
  ],
  abdomen: [
    { key: 'none', label: 'General Abdomen (Cap 5)' },
    { key: 'groin', label: 'Groin (Cap 3, Head KO)' },
  ],
  rArm: [
    { key: 'none', label: 'General Arm (Cap 5)' },
    { key: 'shoulder', label: 'Shoulder (Cap 5)' },
    { key: 'upperArm', label: 'Upper Arm (Cap 4)' },
    { key: 'elbow', label: 'Elbow (Cap 3)' },
    { key: 'lowerArm', label: 'Lower Arm (Cap 4)' },
    { key: 'hand', label: 'Hand (Cap 3)' },
    { key: 'fingers', label: 'Fingers (Cap 2)' },
  ],
  lArm: [
    { key: 'none', label: 'General Arm (Cap 5)' },
    { key: 'shoulder', label: 'Shoulder (Cap 5)' },
    { key: 'upperArm', label: 'Upper Arm (Cap 4)' },
    { key: 'elbow', label: 'Elbow (Cap 3)' },
    { key: 'lowerArm', label: 'Lower Arm (Cap 4)' },
    { key: 'hand', label: 'Hand (Cap 3)' },
    { key: 'fingers', label: 'Fingers (Cap 2)' },
  ],
  rLeg: [
    { key: 'none', label: 'General Leg (Cap 5)' },
    { key: 'hip', label: 'Hip / Buttock (Cap 5)' },
    { key: 'thigh', label: 'Thigh (Cap 4)' },
    { key: 'knee', label: 'Knee (Cap 3)' },
    { key: 'shin', label: 'Shin / Calf (Cap 5)' },
    { key: 'foot', label: 'Foot (Cap 4)' },
    { key: 'toes', label: 'Toes (Cap 3)' },
  ],
  lLeg: [
    { key: 'none', label: 'General Leg (Cap 5)' },
    { key: 'hip', label: 'Hip / Buttock (Cap 5)' },
    { key: 'thigh', label: 'Thigh (Cap 4)' },
    { key: 'knee', label: 'Knee (Cap 3)' },
    { key: 'shin', label: 'Shin / Calf (Cap 5)' },
    { key: 'foot', label: 'Foot (Cap 4)' },
    { key: 'toes', label: 'Toes (Cap 3)' },
  ],
};

function detectWeaponDamageClass(item: CharEquipmentItem, dvText: string): QuickCheckDamageClass {
  const combined = `${dvText} ${item.dvSummary || ''} ${item.notes || ''}`;
  if (/\d\s*C\b|\bcomb(?:ination)?\b/i.test(combined)) return 'C';
  if (/\d\s*N\b|\bnon[-\s]?lethal\b|\bNL\b/i.test(combined)) return 'N';
  if (/\d\s*L\b|\d\s*E\b|\blethal\b/i.test(combined)) return 'L';
  if (/\b(club|baton|mace|hammer|staff|tonfa|knuckle|blackjack|crowbar|pipe|stick)\b/i.test(item.name || '')) return 'C';
  if (/\b(taser|stun|rubber|beanbag|sap)\b/i.test(item.name || '')) return 'N';
  return 'L';
}

/**
 * Match the most appropriate CORPS combat skill for a weapon (or fall back to AGL Aptitude as untrained).
 */
export function resolveWeaponCombatSkill(
  character: CorpsCharacter,
  derived: CharDerived,
  item: CharEquipmentItem
): { skillName: string; level: number; isUntrainedAptitude: boolean; isMelee: boolean; damageClass: QuickCheckDamageClass } {
  const nameLower = `${item.name || ''} ${item.notes || ''} ${item.sourceCategory || ''}`.toLowerCase();
  const isMelee =
    item.sourceCategory === 'core:melee' ||
    (!item.ammo?.enabled &&
      /\b(knife|dagger|sword|axe|club|baton|spear|staff|mace|hammer|blade|katana|bayonet|whip|melee|tonfa|brass|knuckle|stick|crowbar|pipe|sap)\b/i.test(
        nameLower
      ));
  const isBow = /\b(bow|crossbow|sling|throw|grenade)\b/i.test(nameLower);
  const isHeavy = /\b(rocket|launcher|mortar|cannon|machine\s*gun|autocannon|heavy|flamethrower|missile)\b/i.test(nameLower);
  const damageClass = detectWeaponDamageClass(item, item.dvSummary || '');

  const primaryPat = isMelee
    ? /melee|sword|knife|blade|fenc|club|axe|polearm|staff|weapon|hand.?to.?hand|martial/i
    : isHeavy
      ? /heavy\s*weapon|gunnery|artillery|firearm|rifle/i
      : isBow
        ? /archery|bow|crossbow|throw|missile/i
        : /firearm|pistol|rifle|shotgun|smg|submachine|gun|marksman|carbine|handgun|energy\s*weapon|laser/i;

  const secondaryPat = isMelee
    ? /knife|dagger|sword|blade|club|axe|spear|staff|melee/i
    : /pistol|revolver|handgun|rifle|carbine|shotgun|smg|submachine|auto|sniper|laser|energy/i;

  let bestLevel = -1;
  let bestName = '';

  for (const sk of derived.skillsComputed || []) {
    const skLvl = Math.max(0, Math.round(Number(sk.effectiveLevel ?? sk.level) || 0));
    if (skLvl <= 0) continue;
    const skNm = sk.name || '';
    if (primaryPat.test(skNm)) {
      if (skLvl > bestLevel) {
        bestLevel = skLvl;
        bestName = skNm;
      }
      for (const sub of sk.secondaryComputed || []) {
        const subLvl = Math.max(0, Math.round(Number(sub.level) || 0));
        if (subLvl <= 0) continue;
        const subNm = sub.name || '';
        const matchesSpecific =
          (subNm && nameLower.includes(subNm.toLowerCase())) || secondaryPat.test(subNm);
        if (matchesSpecific && skLvl + subLvl > bestLevel) {
          bestLevel = skLvl + subLvl;
          bestName = `${skNm} (${subNm})`;
        }
      }
    }
  }

  if (bestLevel > 0) {
    return {
      skillName: bestName,
      level: bestLevel + (item.meleeSkillMod || 0),
      isUntrainedAptitude: false,
      isMelee,
      damageClass,
    };
  }

  return {
    skillName: 'AGL Aptitude (Untrained)',
    level: derived.attrApt.AGL + (item.meleeSkillMod || 0),
    isUntrainedAptitude: true,
    isMelee,
    damageClass,
  };
}

export const MobileCombatHudDrawer: React.FC<MobileCombatHudDrawerProps> = ({
  open,
  onClose,
  character,
  derived,
  isLocked,
  turnState,
  onUpdateTurnState,
  onUpdateCharacter,
  onOpenQuickCheck,
  onNotify,
}) => {
  const [tab, setTab] = useState<HudTab>('attack');

  // Incoming Hit Resolver state
  const [hitLoc, setHitLoc] = useState<Exclude<HitLocKey, 'wholeBody'>>('torso');
  const [calledSubLoc, setCalledSubLoc] = useState<IncomingHitCalledShot>('none');
  const [incomingDv, setIncomingDv] = useState<number>(6);
  const [attackType, setAttackType] = useState<IncomingAttackType>('normal');
  const [fabricArmor, setFabricArmor] = useState<boolean>(false);
  const [hardenedArmor, setHardenedArmor] = useState<boolean>(false);
  const [lastLocRollNote, setLastLocRollNote] = useState<string>('');
  const [lastAppliedNote, setLastAppliedNote] = useState<string>('');

  const physLimits = useMemo(() => calcPhysicalLimits(character, derived), [character, derived]);
  const toughPain = useMemo(
    () => parseToughnessAndPainTraits(character.advDisads, derived.attrApt.WIL),
    [character.advDisads, derived.attrApt.WIL]
  );
  const liveTurnMods = useMemo(() => computeLiveTurnMods(turnState, derived), [turnState, derived]);

  const readyWeapons = useMemo(() => {
    return (character.equipment || []).filter((it) => {
      if (it.dropped || it.stowedInVehicleId || it.containerId || it.isShield) return false;
      if (resolveItemReadiness(it) === 'stowed') return false;
      return Boolean(it.dvSummary || it.dvFormula);
    });
  }, [character.equipment]);

  const unarmedSkillInfo = useMemo(() => {
    let best = 0;
    let label = 'AGL Apt (Untrained)';
    for (const sk of derived.skillsComputed || []) {
      if (/martial|hand.?to.?hand|brawl|box|karate|judo|kung|unarmed|wrestl/i.test(sk.name || '')) {
        const lvl = Math.max(0, Math.round(Number(sk.effectiveLevel ?? sk.level) || 0));
        if (lvl > best) {
          best = lvl;
          label = sk.name;
        }
      }
    }
    if (best > 0) return { label, level: best, untrained: false };
    return { label, level: derived.attrApt.AGL, untrained: true };
  }, [derived.skillsComputed, derived.attrApt.AGL]);

  const quickSkills = useMemo(() => {
    return (derived.skillsComputed || [])
      .filter((s) => (s.effectiveLevel ?? s.level) > 0)
      .sort((a, b) => (b.effectiveLevel ?? b.level) - (a.effectiveLevel ?? a.level))
      .slice(0, 6);
  }, [derived.skillsComputed]);

  const anyTurnShock = useMemo(
    () => (derived.hitLocRows || []).some((r) => r.turnShock > 0),
    [derived.hitLocRows]
  );

  const activeLocRow = useMemo(
    () => (derived.hitLocRows || []).find((r) => r.key === hitLoc),
    [derived.hitLocRows, hitLoc]
  );

  const hitPreview = useMemo(() => {
    return calcIncomingHit({
      incomingDv,
      attackType,
      locationKey: hitLoc,
      calledShot: calledSubLoc,
      soak: activeLocRow?.soak ?? 0,
      bt: activeLocRow?.bt ?? 0,
      hlt: derived.currentHlt,
      wil: derived.effectiveAttrs.WIL,
      wilApt: derived.attrApt.WIL,
      str: derived.effectiveAttrs.STR,
      fabricArmor,
      hardenedArmor,
      toughnessMult: toughPain.toughnessMult,
      hasPainTolerance: toughPain.hasPainTolerance,
    });
  }, [
    incomingDv,
    attackType,
    hitLoc,
    calledSubLoc,
    activeLocRow?.soak,
    activeLocRow?.bt,
    derived.currentHlt,
    derived.effectiveAttrs.WIL,
    derived.attrApt.WIL,
    derived.effectiveAttrs.STR,
    fabricArmor,
    hardenedArmor,
    toughPain.toughnessMult,
    toughPain.hasPainTolerance,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleNextTurn = () => {
    onUpdateTurnState((prev) => ({
      turnNumber: prev.turnNumber + 1,
      actionsTaken: 0,
      defenseStance: 'none',
      aimSeconds: prev.aimSeconds > 0 ? prev.aimSeconds + 1 : 0,
      braced: prev.braced,
    }));
    if (!isLocked && anyTurnShock) {
      onUpdateCharacter((prev) => {
        const nextLocs = { ...prev.hitLocs };
        (Object.keys(nextLocs) as HitLocKey[]).forEach((k) => {
          if (nextLocs[k]?.turnShock) {
            nextLocs[k] = { ...nextLocs[k], turnShock: 0 };
          }
        });
        return { ...prev, hitLocs: nextLocs };
      });
    }
    onNotify?.(
      `Turn ${turnState.turnNumber + 1} started — actions & defense reset${anyTurnShock && !isLocked ? ', 1-turn shock cleared' : ''}.`,
      'ok'
    );
  };

  const handleRollHitLocation = (modifier: number, tag: string) => {
    const res = rollCorpsHitLocation(modifier);
    setHitLoc(res.locKey);
    setCalledSubLoc('none');
    setLastLocRollNote(`Rolled ${res.rawRoll}${modifier !== 0 ? (modifier > 0 ? `+${modifier}` : `${modifier}`) : ''} = ${res.finalRoll} → ${res.label} (${tag})`);
  };

  const handleApplyHitToSheet = () => {
    if (isLocked) {
      onNotify?.('Unlock the sheet first to apply combat damage.', 'err');
      return;
    }
    const curLoc = character.hitLocs?.[hitLoc] || { nl: 0, lt: 0, imp: 0, manualArmor: 0 };
    const effectiveSoak = calledSubLoc === 'eye' ? 0 : activeLocRow?.soak ?? 0;
    const effectiveBt = calledSubLoc === 'eye' ? 0 : activeLocRow?.bt ?? 0;
    const res = applyCorpsHitToLocation(curLoc, hitLoc, {
      rawDv: incomingDv,
      isLethal: attackType !== 'non_lethal',
      ammoMode: attackType === 'ap' ? 'ap' : attackType === 'hollow_point' ? 'hp' : 'normal',
      attackType,
      soak: effectiveSoak,
      bt: effectiveBt,
      fabricArmor,
      hardenedArmor,
      toughnessMult: toughPain.toughnessMult,
      painToleranceIgnore: toughPain.painToleranceIgnore,
    });

    onUpdateCharacter((prev) => ({
      ...prev,
      hitLocs: {
        ...prev.hitLocs,
        [hitLoc]: {
          ...res.next,
          ...(hitPreview.brokenBone ? { brokenBone: true } : {}),
        },
      },
      cumulativeLethalTaken:
        (prev.cumulativeLethalTaken || 0) + (res.addedLt > 0 ? res.addedLt : 0),
    }));

    const zoneLabel = BODY_ZONES.find((z) => z.key === hitLoc)?.label || hitLoc;
    const msg = `${zoneLabel}: ${res.summary}`;
    setLastAppliedNote(msg);
    onNotify?.(msg, res.addedLt > 0 || res.addedNl > 0 ? 'info' : 'ok');
  };

  const handleClearAllTurnShock = () => {
    if (isLocked) return;
    onUpdateCharacter((prev) => {
      const nextLocs = { ...prev.hitLocs };
      (Object.keys(nextLocs) as HitLocKey[]).forEach((k) => {
        if (nextLocs[k]?.turnShock) {
          nextLocs[k] = { ...nextLocs[k], turnShock: 0 };
        }
      });
      return { ...prev, hitLocs: nextLocs };
    });
    onNotify?.('Cleared 1-turn shock across all hit locations.', 'ok');
  };

  const handleSpendAsp = (cost: number, reason: string) => {
    if (isLocked) {
      onNotify?.('Unlock the sheet to spend ASP.', 'err');
      return;
    }
    if (derived.aspTotal < cost) {
      onNotify?.(`Need ${cost} ASP (currently ${derived.aspTotal} available).`, 'err');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    onUpdateCharacter((prev) => ({
      ...prev,
      journal: [
        ...(prev.journal || []),
        {
          id: `asp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: today,
          title: `Combat ASP: ${reason}`,
          notes: `CORPS p. 35 ASP spend (−${cost} ASP)`,
          apDelta: 0,
          spDelta: 0,
          aspDelta: -cost,
          bankDelta: 0,
          incomeDelta: 0,
          goodsDelta: 0,
        },
      ],
    }));
    onNotify?.(`Spent ${cost} ASP — ${reason}`, 'ok');
  };

  const handleReloadWeapon = (item: CharEquipmentItem) => {
    if (isLocked || !item.ammo?.enabled) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.map((it) => {
        if (it.id !== item.id || !it.ammo?.enabled) return it;
        const need = Math.max(0, (it.ammo.capacity || 0) - (it.ammo.loaded || 0));
        if (need <= 0) return it;
        const spareMags = Array.isArray(it.ammo.extraMags) ? it.ammo.extraMags : [];
        const bestMagIdx = spareMags.findIndex((m) => (m.loaded || 0) > 0);
        if (bestMagIdx >= 0) {
          const mag = spareMags[bestMagIdx];
          const nextMags = spareMags.map((m, idx) =>
            idx === bestMagIdx ? { ...m, loaded: it.ammo!.loaded || 0 } : m
          );
          return {
            ...it,
            ammo: {
              ...it.ammo,
              loaded: Math.min(it.ammo.capacity, mag.loaded),
              extraMags: nextMags,
            },
          };
        }
        if ((it.ammo.looseRounds || 0) > 0) {
          const take = Math.min(need, it.ammo.looseRounds || 0);
          return {
            ...it,
            ammo: {
              ...it.ammo,
              loaded: (it.ammo.loaded || 0) + take,
              looseRounds: Math.max(0, (it.ammo.looseRounds || 0) - take),
            },
          };
        }
        return {
          ...it,
          ammo: { ...it.ammo, loaded: it.ammo.capacity },
        };
      }),
    }));
    onNotify?.(`Reloaded ${item.name}`, 'ok');
  };

  const multiActionPen = computeMultiActionDiffPenalty(turnState.actionsTaken);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-stretch sm:justify-end bg-black/50 backdrop-blur-[1px]"
      {...backdropDismissProps(onClose)}
    >
      <div
        className="w-full sm:w-[490px] max-h-[92dvh] sm:max-h-none sm:h-full flex flex-col bg-[var(--bg-surface)] border-t-2 sm:border-t-0 sm:border-l-2 border-[var(--accent)] shadow-2xl rounded-t-2xl sm:rounded-none"
        role="dialog"
        aria-modal="true"
        aria-label="CORPS Player Combat HUD"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[var(--accent)] text-[var(--accent-fg)] shrink-0 rounded-t-xl sm:rounded-none">
          <div className="flex items-center gap-2 min-w-0">
            <Swords className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight truncate">
                Combat HUD · {character.name || 'Operative'}
              </div>
              <div className="text-[11px] opacity-85 font-mono-num">
                Turn {turnState.turnNumber} · Init {derived.effectiveAttrs.AGL} · {liveTurnMods.effectiveDefLabel} · Move {physLimits.maxRunMs}m/s
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleNextTurn}
              className="min-h-[38px] px-2.5 text-xs font-bold bg-black/20 hover:bg-black/30 inline-flex items-center gap-1 cursor-pointer"
              title="Advance turn: resets multi-action count & active defense, and clears 1-turn shock"
            >
              <FastForward className="w-3.5 h-3.5" />
              <span>Next Turn</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
              aria-label="Close Combat HUD"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Turn State + Vitals Strip (Features NOT on static sheet!) */}
        <div className="px-3 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] shrink-0 space-y-2">
          {/* Vitals Row */}
          <div className="grid grid-cols-5 gap-1.5 text-center font-mono-num">
            <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
              <div className="text-[9px] uppercase text-[var(--ink-muted)]">HLT</div>
              <div className={`text-sm font-bold ${derived.currentHlt <= 1 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}>
                {derived.currentHlt}/{derived.effectiveAttrs.HLT}
              </div>
            </div>
            <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
              <div className="text-[9px] uppercase text-[var(--ink-muted)]">Exert</div>
              <div className="text-sm font-bold text-[var(--ink-main)]">
                {derived.exertionRemaining}/{derived.exertionMax}
              </div>
            </div>
            <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
              <div className="text-[9px] uppercase text-[var(--ink-muted)]">Multi-Act</div>
              <div className={`text-sm font-bold ${multiActionPen > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--ink-main)]'}`}>
                +{multiActionPen}D
              </div>
            </div>
            <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
              <div className="text-[9px] uppercase text-[var(--ink-muted)]">Def Pen</div>
              <div className={`text-sm font-bold ${liveTurnMods.defenseAttackPenalty > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--ink-main)]'}`}>
                {liveTurnMods.defenseAttackPenalty > 0 ? `−${liveTurnMods.defenseAttackPenalty}Sk` : '0'}
              </div>
            </div>
            <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
              <div className="text-[9px] uppercase text-[var(--ink-muted)]">ASP</div>
              <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {derived.aspTotal}
              </div>
            </div>
          </div>

          {/* Live Turn Action Counter + Active Defense Stance (auto-synced into Quick Check rolls!) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 font-mono-num">
                <span className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">Actions:</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTurnState((s) => ({ ...s, actionsTaken: Math.max(0, s.actionsTaken - 1) }))
                  }
                  className="min-h-[30px] w-7 inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-1.5 text-xs font-bold">{turnState.actionsTaken}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTurnState((s) => ({ ...s, actionsTaken: Math.min(8, s.actionsTaken + 1) }))
                  }
                  className="min-h-[30px] w-7 inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTurnState((s) => ({
                      ...s,
                      aimSeconds: s.aimSeconds === 0 ? 1 : s.aimSeconds === 1 ? 2 : s.aimSeconds === 2 ? 5 : 0,
                    }))
                  }
                  className={`min-h-[30px] px-2 text-[10.5px] font-bold border cursor-pointer ${
                    turnState.aimSeconds > 0
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                  }`}
                >
                  Set {turnState.aimSeconds}s
                </button>
                {anyTurnShock && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={handleClearAllTurnShock}
                    className="min-h-[30px] px-2 text-[10.5px] font-bold border border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <Zap className="w-3 h-3" />
                    <span>Clear Shock</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {DEFENSE_STANCES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdateTurnState((s) => ({ ...s, defenseStance: st.id }))}
                  className={`min-h-[30px] px-2 text-[10.5px] font-semibold border cursor-pointer ${
                    turnState.defenseStance === st.id
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* 1-Tap ASP Quick Actions (CORPS p. 35) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isLocked || derived.aspTotal < 1}
              onClick={() => handleSpendAsp(1, '±1 Die Roll (p. 35)')}
              className="min-h-[32px] px-2 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
            >
              −1 ASP: ±1 Roll
            </button>
            <button
              type="button"
              disabled={isLocked || derived.aspTotal < 1}
              onClick={() => handleSpendAsp(1, 'Hit → Graze / Graze → Miss (p. 35)')}
              className="min-h-[32px] px-2 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
            >
              −1 ASP: Hit→Graze
            </button>
            <button
              type="button"
              disabled={isLocked || derived.aspTotal < 1}
              onClick={() => handleSpendAsp(1, `Ignore Pain (${derived.effectiveAttrs.WIL} turns, p. 35)`)}
              className="min-h-[32px] px-2 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer disabled:opacity-40"
            >
              −1 ASP: No Pain ({derived.effectiveAttrs.WIL}t)
            </button>
          </div>
        </div>

        {/* 3 Touch-Friendly Segmented Tabs */}
        <div className="grid grid-cols-3 border-b border-[var(--border-line)] bg-[var(--bg-surface)] shrink-0">
          {(
            [
              { id: 'attack', label: 'Attack & Melee', icon: Swords },
              { id: 'hit', label: 'Take Hit', icon: ShieldAlert },
              { id: 'body', label: 'Body & Def', icon: HeartPulse },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-bold border-b-2 cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-4">
          {/* TAB 1: ATTACK & MELEE */}
          {tab === 'attack' && (
            <>
              {/* Ready Weapons (Melee & Ranged with explicit L/C/N class) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Ready Weapons ({readyWeapons.length})
                  </h3>
                  <span className="text-[10px] text-[var(--ink-muted)]">
                    Syncs Turn +Multi / −Def
                  </span>
                </div>

                {readyWeapons.length === 0 ? (
                  <div className="p-3 border border-dashed border-[var(--border-line)] text-xs text-[var(--ink-muted)]">
                    No drawn or worn weapons with DV found. Use Melee &amp; Unarmed maneuvers below, or mark a weapon as Drawn on the sheet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {readyWeapons.map((item) => {
                      const matched = resolveWeaponCombatSkill(character, derived, item);
                      const resolvedDv =
                        computeItemTotalDv(item, derived)?.totalText ||
                        formatWeaponDvStat(item.dvSummary) ||
                        item.dvSummary ||
                        '—';
                      const ammoEnabled = Boolean(item.ammo?.enabled && (item.ammo?.capacity || 0) > 0);
                      const loaded = item.ammo?.loaded ?? 0;
                      const cap = item.ammo?.capacity ?? 0;

                      return (
                        <div
                          key={item.id}
                          className="p-2.5 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[var(--ink-main)] flex items-center gap-1.5">
                                <span className="truncate">{item.name}</span>
                                <span className="px-1.5 py-0 text-[9.5px] font-mono-num font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] shrink-0">
                                  {matched.isMelee ? 'MELEE' : 'RANGED'} · {matched.damageClass}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                                {matched.skillName} ({matched.level}) · DV{' '}
                                <strong className="text-[var(--accent)]">{resolvedDv}</strong>
                                {ammoEnabled && (
                                  <>
                                    {' '}
                                    · Ammo{' '}
                                    <strong className={loaded === 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}>
                                      {loaded}/{cap}
                                    </strong>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-stretch gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenQuickCheck({
                                  label: `${item.name} Attack`,
                                  baseLevel: matched.level,
                                  kind: 'weapon',
                                  isPhysical: true,
                                  isUntrainedAptitude: matched.isUntrainedAptitude,
                                  isMeleeWeapon: matched.isMelee,
                                  damageClass: matched.damageClass,
                                  weaponItem: item,
                                  weaponDv: resolvedDv,
                                });
                              }}
                              className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                            >
                              {matched.isMelee ? <Swords className="w-4 h-4" /> : <Crosshair className="w-4 h-4" />}
                              <span>{matched.isMelee ? 'Melee Attack' : 'Ranged Attack'}</span>
                            </button>
                            {ammoEnabled && (
                              <button
                                type="button"
                                disabled={isLocked || loaded >= cap}
                                onClick={() => handleReloadWeapon(item)}
                                className="min-h-[42px] px-3 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                              >
                                Reload
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Unarmed & Melee Combat Maneuvers (Non-Lethal, Combination, Lethal Blow, Grab, Throw, Pin, Feint, Charge) */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Unarmed &amp; Melee Maneuvers ({unarmedSkillInfo.label} {unarmedSkillInfo.level})
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenQuickCheck({
                        label: character.punchDisplayName || 'Punch',
                        baseLevel: unarmedSkillInfo.level,
                        kind: 'weapon',
                        isPhysical: true,
                        isUntrainedAptitude: unarmedSkillInfo.untrained,
                        isMeleeWeapon: true,
                        isUnarmed: true,
                        damageClass: 'N',
                        defaultLimb: 'rArm',
                        defaultDifficulty: 3,
                        weaponDv: derived.punchDamageDisplay,
                      })
                    }
                    className="min-h-[52px] p-2.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[var(--ink-main)]">
                      {character.punchDisplayName || 'Punch'} (Non-Lethal)
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--accent)]">
                      DV {derived.punchDamageDisplay} N · Loc −1
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenQuickCheck({
                        label: character.kickDisplayName || 'Kick',
                        baseLevel: unarmedSkillInfo.level,
                        kind: 'weapon',
                        isPhysical: true,
                        isUntrainedAptitude: unarmedSkillInfo.untrained,
                        isMeleeWeapon: true,
                        isUnarmed: true,
                        damageClass: 'N',
                        defaultLimb: 'rLeg',
                        defaultDifficulty: 3,
                        weaponDv: derived.kickDamageDisplay,
                      })
                    }
                    className="min-h-[52px] p-2.5 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[var(--ink-main)]">
                      {character.kickDisplayName || 'Kick'} (Non-Lethal)
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--accent)]">
                      DV {derived.kickDamageDisplay} N · Loc +1
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenQuickCheck({
                        label: 'Lethal Blow (Unarmed)',
                        baseLevel: unarmedSkillInfo.level,
                        kind: 'weapon',
                        isPhysical: true,
                        isUntrainedAptitude: unarmedSkillInfo.untrained,
                        isMeleeWeapon: true,
                        isUnarmed: true,
                        damageClass: 'C',
                        defaultMeleeManeuver: 'lethal_blow',
                        defaultLimb: 'rArm',
                        defaultDifficulty: 3,
                        weaponDv: derived.punchDamageDisplay,
                      })
                    }
                    className="min-h-[50px] p-2 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[var(--ink-main)]">Lethal Blow (+2D)</div>
                    <div className="text-[10.5px] font-mono-num text-amber-600 dark:text-amber-400">
                      Comb (C) · Ow! {derived.attrApt.STR} NL self
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenQuickCheck({
                        label: 'Throw (Fall Impact)',
                        baseLevel: unarmedSkillInfo.level,
                        kind: 'weapon',
                        isPhysical: true,
                        isUntrainedAptitude: unarmedSkillInfo.untrained,
                        isMeleeWeapon: true,
                        isUnarmed: true,
                        damageClass: 'C',
                        defaultMeleeManeuver: 'throw',
                        defaultLimb: 'bothArms',
                        defaultDifficulty: 3,
                        weaponDv: `${Math.max(1, Math.ceil(Math.sqrt(Math.max(1, derived.attrApt.STR))))}C`,
                      })
                    }
                    className="min-h-[50px] p-2 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[var(--ink-main)]">Throw (+1D)</div>
                    <div className="text-[10.5px] font-mono-num text-[var(--accent)]">
                      {Math.max(1, derived.attrApt.STR)}m → {Math.max(1, Math.ceil(Math.sqrt(Math.max(1, derived.attrApt.STR))))}C Fall DV
                    </div>
                  </button>
                </div>

                {/* Secondary Melee Maneuvers Row */}
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { label: 'Grab', maneuver: 'grab' as const, limb: 'bothArms' as QuickCheckLimbMode },
                      { label: 'Pin +2', maneuver: 'pin' as const, limb: 'bothArms' as QuickCheckLimbMode },
                      { label: 'Feint', maneuver: 'feint' as const, limb: 'rArm' as QuickCheckLimbMode },
                      { label: 'Charge', maneuver: 'moving_attack' as const, limb: 'rArm' as QuickCheckLimbMode },
                    ] as const
                  ).map((mn) => (
                    <button
                      key={mn.label}
                      type="button"
                      onClick={() =>
                        onOpenQuickCheck({
                          label: `Melee · ${mn.label}`,
                          baseLevel: unarmedSkillInfo.level,
                          kind: 'weapon',
                          isPhysical: true,
                          isUntrainedAptitude: unarmedSkillInfo.untrained,
                          isMeleeWeapon: true,
                          isUnarmed: true,
                          damageClass: mn.maneuver === 'moving_attack' ? 'N' : 'C',
                          defaultMeleeManeuver: mn.maneuver,
                          defaultLimb: mn.limb,
                          defaultDifficulty: 3,
                          weaponDv: mn.maneuver === 'moving_attack' ? derived.punchDamageDisplay : undefined,
                        })
                      }
                      className="min-h-[38px] px-2 text-xs font-bold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {mn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Core Combat Stat Checks */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Core Combat Checks
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { label: 'Stun / KO (WIL)', level: derived.effectiveAttrs.WIL, phys: false, limb: 'none' as QuickCheckLimbMode },
                      { label: 'Perception (AWR)', level: derived.effectiveAttrs.AWR, phys: false, limb: 'head' as QuickCheckLimbMode },
                      { label: 'Agility / Balance (AGL)', level: derived.effectiveAttrs.AGL, phys: true, limb: 'rLeg' as QuickCheckLimbMode },
                      { label: 'Grapple / Break (STR)', level: derived.effectiveAttrs.STR, phys: true, limb: 'bothArms' as QuickCheckLimbMode },
                    ] as const
                  ).map((chk) => (
                    <button
                      key={chk.label}
                      type="button"
                      onClick={() =>
                        onOpenQuickCheck({
                          label: chk.label,
                          baseLevel: chk.level,
                          kind: 'attribute',
                          isPhysical: chk.phys,
                          defaultLimb: chk.limb,
                          defaultDifficulty: 5,
                        })
                      }
                      className="min-h-[42px] px-3 py-2 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                    >
                      <span className="truncate">{chk.label}</span>
                      <span className="font-mono-num font-bold text-[var(--accent)]">{chk.level}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Top Trained Skills */}
              {quickSkills.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Top Trained Skills
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {quickSkills.map((sk) => {
                      const lvl = Math.round(Number(sk.effectiveLevel ?? sk.level) || 0);
                      const isPhys = sk.attr === 'STR' || sk.attr === 'AGL' || sk.attr === 'HLT';
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          onClick={() =>
                            onOpenQuickCheck({
                              label: sk.name,
                              baseLevel: lvl,
                              kind: 'skill',
                              isPhysical: isPhys,
                              defaultLimb: isPhys ? 'rArm' : 'head',
                            })
                          }
                          className="min-h-[42px] px-3 py-2 border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
                        >
                          <span className="truncate">{sk.name}</span>
                          <span className="font-mono-num font-bold text-[var(--accent)]">{lvl}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: TAKE HIT (1-TAP INCOMING DAMAGE & TRAUMA RESOLVER) */}
          {tab === 'hit' && (
            <div className="space-y-3">
              {/* 1d10 Hit Location Roller */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <span>1. Hit Location (1d10 · p. 48)</span>
                  <span className="font-mono-num text-[var(--accent)]">
                    AV {activeLocRow?.soak ?? 0}/{activeLocRow?.bt ?? 0}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRollHitLocation(0, 'Standard')}
                    className="min-h-[40px] px-2 text-xs font-bold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Roll 1d10</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRollHitLocation(-1, 'Punch/Knife −1')}
                    className="min-h-[40px] px-2 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] cursor-pointer"
                  >
                    Punch/Knife −1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRollHitLocation(1, 'Kick +1')}
                    className="min-h-[40px] px-2 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] cursor-pointer"
                  >
                    Kick +1
                  </button>
                </div>
                {lastLocRollNote && (
                  <div className="text-[11px] font-mono-num text-[var(--accent)]">{lastLocRollNote}</div>
                )}

                <div className="grid grid-cols-4 gap-1.5">
                  {BODY_ZONES.map((z) => {
                    const row = (derived.hitLocRows || []).find((r) => r.key === z.key);
                    const active = hitLoc === z.key;
                    return (
                      <button
                        key={z.key}
                        type="button"
                        onClick={() => {
                          setHitLoc(z.key);
                          setCalledSubLoc('none');
                        }}
                        className={`min-h-[46px] p-1.5 border text-left cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                        }`}
                      >
                        <div className="text-[11px] font-bold leading-tight">{z.short}</div>
                        <div className={`text-[10px] font-mono-num ${active ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                          {row?.soak ?? 0}/{row?.bt ?? 0}
                          {(row?.imp || 0) > 0 ? ` · I${row?.imp}` : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Expansion Sub-Location Selector */}
                <select
                  value={calledSubLoc}
                  onChange={(e) => setCalledSubLoc(e.target.value as IncomingHitCalledShot)}
                  className="w-full min-h-[40px] px-2.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-xs"
                >
                  {(CALLED_SUBLOCS_BY_ZONE[hitLoc] || [{ key: 'none', label: 'Standard' }]).map((sub) => (
                    <option key={sub.key} value={sub.key}>
                      Sub-Location: {sub.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Incoming DV & Attack Type (L / C / N / AP / HP / Thrust / Energy) */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  2. Incoming DV &amp; Attack Type (L / C / N)
                </div>

                <div className="flex items-stretch gap-2">
                  <div className="flex items-stretch border border-[var(--border-line)] bg-[var(--bg-well)] flex-1">
                    <button
                      type="button"
                      onClick={() => setIncomingDv((v) => Math.max(0, v - 1))}
                      className="min-h-[44px] w-11 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      aria-label="Decrease incoming DV"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={incomingDv}
                      onChange={(e) => setIncomingDv(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full min-w-0 text-center bg-transparent font-mono-num text-base font-bold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setIncomingDv((v) => v + 1)}
                      className="min-h-[44px] w-11 inline-flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                      aria-label="Increase incoming DV"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-stretch gap-1">
                    {[2, 4, 6, 9, 12].map((dv) => (
                      <button
                        key={dv}
                        type="button"
                        onClick={() => setIncomingDv(dv)}
                        className={`min-h-[44px] min-w-[34px] text-xs font-mono-num font-bold border cursor-pointer ${
                          incomingDv === dv
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                        }`}
                      >
                        {dv}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {ATTACK_TYPES.map((at) => (
                    <button
                      key={at.id}
                      type="button"
                      onClick={() => setAttackType(at.id)}
                      className={`min-h-[40px] px-2 py-1 border text-left cursor-pointer ${
                        attackType === at.id
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                      }`}
                    >
                      <div className="text-[11px] font-bold leading-tight">{at.label}</div>
                      <div className={`text-[9.5px] leading-tight ${attackType === at.id ? 'opacity-90' : 'text-[var(--ink-muted)]'}`}>
                        {at.hint}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFabricArmor((v) => !v)}
                    className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                      fabricArmor
                        ? 'border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    Fabric Armor (Thrust = AP)
                  </button>
                  <button
                    type="button"
                    onClick={() => setHardenedArmor((v) => !v)}
                    className={`min-h-[36px] px-2.5 text-[11px] font-semibold border cursor-pointer ${
                      hardenedArmor
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    }`}
                  >
                    Hardened (H · Ignores AP)
                  </button>
                </div>
              </div>

              {/* 3. Live Trauma Preview Card */}
              <div className="p-3 border-2 border-[var(--border-strong)] bg-[var(--bg-well)] space-y-2 font-mono-num text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--ink-main)]">Trauma Preview</span>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Eff AV {hitPreview.effSoak}/{attackType === 'combination' || attackType === 'non_lethal' ? '0 (no BT)' : hitPreview.effBt}
                    {toughPain.toughnessMult !== 1 ? ` · ×${toughPain.toughnessMult}` : ''}
                    {hitPreview.painIgnored > 0 ? ` · PT −${hitPreview.painIgnored}` : ''}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[9.5px] text-[var(--ink-muted)]">Lethal / NL</div>
                    <div className="text-sm font-bold text-[var(--danger)]">
                      {hitPreview.lethal}L / {hitPreview.nonLethal}N
                    </div>
                  </div>
                  <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[9.5px] text-[var(--ink-muted)]">Imp / 1t Shock</div>
                    <div className="text-sm font-bold text-amber-600 dark:text-amber-400">
                      +{hitPreview.impairment} / {hitPreview.turnImpairment}
                    </div>
                  </div>
                  <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[9.5px] text-[var(--ink-muted)]">Stun WIL Diff</div>
                    <div className="text-sm font-bold text-[var(--ink-main)]">
                      {hitPreview.koDiff > 0 ? `Diff ${hitPreview.koDiff}` : 'None'}
                    </div>
                  </div>
                </div>

                {/* Critical Trauma Alerts */}
                <div className="space-y-1 text-[11px]">
                  {hitPreview.evFatalTarget > 0 && (
                    <div className="text-red-600 dark:text-red-400 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Eventually Fatal: {hitPreview.evFatalTarget >= 10 ? 'AUTO (100%)' : `≤ ${hitPreview.evFatalTarget} on 1d10`}
                        {hitPreview.autokillTarget > 0 &&
                          ` · Autokill: ${hitPreview.autokillTarget >= 10 ? 'AUTO!' : `≤ ${hitPreview.autokillTarget}`}`}
                      </span>
                    </div>
                  )}
                  {hitPreview.blowoff && (
                    <div className="text-red-600 dark:text-red-400 font-bold">
                      BLOWOFF (&gt;10×STR) —{' '}
                      {hitPreview.autoKillFromBlowthrough
                        ? 'AUTOKILL (Head/Torso Blowoff, p. 48)!'
                        : 'Location severed · Automatic Eventually Fatal'}
                    </div>
                  )}
                  {hitPreview.blowthrough && !hitPreview.blowoff && (
                    <div className="text-amber-700 dark:text-amber-300 font-semibold">
                      Blowthrough (+{hitPreview.blowthroughExcessDv} excess DV exits target, p. 48 · optional Exp p. 9: Auto EF)
                    </div>
                  )}
                  {hitPreview.brokenBone && (
                    <div className="text-amber-700 dark:text-amber-300 font-semibold">
                      Broken Bone triggered (4× lethal healing time, p. 51)
                    </div>
                  )}
                  {hitPreview.spineParalysisCheck && (
                    <div className="text-red-600 dark:text-red-400 font-bold">
                      Spine Hit: Paralysis check required (Exp p. 13)!
                    </div>
                  )}
                </div>

                {/* 1-Tap Apply & Stun Check Buttons */}
                <div className="flex items-stretch gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={handleApplyHitToSheet}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold bg-[var(--danger)] text-white hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    <Flame className="w-4 h-4" />
                    <span>Apply Hit to Sheet</span>
                  </button>
                  {hitPreview.koDiff > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenQuickCheck({
                          label: `Stun/KO Check (${BODY_ZONES.find((z) => z.key === hitLoc)?.short || hitLoc})`,
                          baseLevel: derived.effectiveAttrs.WIL,
                          kind: 'attribute',
                          isPhysical: false,
                          defaultLimb: 'none',
                          defaultDifficulty: hitPreview.koDiff,
                        })
                      }
                      className="min-h-[44px] px-3 text-xs font-bold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Dices className="w-4 h-4" />
                      <span>Roll Stun</span>
                    </button>
                  )}
                </div>

                {lastAppliedNote && (
                  <div className="pt-1.5 border-t border-[var(--border-line)] text-[11px] text-emerald-700 dark:text-emerald-300">
                    Applied: {lastAppliedNote}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BODY & DEFENSES */}
          {tab === 'body' && (
            <div className="space-y-4">
              {/* Active Defenses Card */}
              <div className="p-3 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  <Shield className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Active Combat Defenses (pp. 53–59)</span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono-num text-xs">
                  <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Base Defense (AGL Apt)</div>
                    <div className="text-base font-bold text-[var(--ink-main)]">{derived.baseDefense}</div>
                  </div>
                  <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Full Dodge (2m/s+)</div>
                    <div className="text-base font-bold text-[var(--accent)]">{derived.plusDodge}</div>
                  </div>
                  <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Block / Parry (Base / Mod)</div>
                    <div className="text-base font-bold text-[var(--accent)]">{derived.plusBlock}</div>
                  </div>
                  <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="text-[10px] text-[var(--ink-muted)]">Dodge + Block (−2 multi)</div>
                    <div className="text-base font-bold text-[var(--accent)]">{derived.plusBoth}</div>
                  </div>
                </div>
                {(toughPain.toughnessMult !== 1 || toughPain.hasPainTolerance) && (
                  <div className="text-[11px] font-mono-num text-[var(--ink-muted)] flex flex-wrap gap-2 pt-1">
                    {toughPain.toughnessMult !== 1 && (
                      <span className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                        Toughness/Frail: ×{toughPain.toughnessMult}
                      </span>
                    )}
                    {toughPain.hasPainTolerance && (
                      <span className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)]">
                        Pain Tolerance: −{toughPain.painToleranceIgnore} NL
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Live 7-Zone Body Impairment & Armor Breakdown */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Body Zones &amp; Spillover Penalties</span>
                  </div>
                  {anyTurnShock && !isLocked && (
                    <button
                      type="button"
                      onClick={handleClearAllTurnShock}
                      className="text-[11px] font-bold text-amber-600 dark:text-amber-400 underline cursor-pointer"
                    >
                      Clear Shock
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  {(derived.hitLocRows || []).map((row) => {
                    const hasInjury = row.lt > 0 || row.nl > 0 || row.turnShock > 0;
                    return (
                      <div
                        key={row.key}
                        className={`p-2.5 border font-mono-num text-xs flex items-center justify-between gap-2 ${
                          row.ampFatal
                            ? 'border-red-500/70 bg-red-500/10'
                            : hasInjury
                              ? 'border-amber-500/50 bg-amber-500/5'
                              : 'border-[var(--border-line)] bg-[var(--bg-well)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                            <span>{row.label.split(' (')[0]}</span>
                            <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                              AV {row.soak}/{row.bt}
                            </span>
                            {row.brokenBone && (
                              <span className="px-1 py-0 text-[9px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                                BROKEN
                              </span>
                            )}
                            {row.ampFatal && (
                              <span className="px-1 py-0 text-[9px] font-bold bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/40">
                                AMP/FATAL
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-[var(--ink-muted)]">
                            LT {row.lt} · NL {row.nl} · Imp {row.imp}
                            {row.turnShock > 0 ? ` · Shock ${row.turnShock}` : ''}
                            {row.adjSpillover > 0 ? ` · Spill −${row.adjSpillover}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-sm font-bold ${
                              row.totalSkillPenalty > 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-muted)]'
                            }`}
                            title={row.skillPenaltyBreakdown}
                          >
                            {row.totalSkillPenalty > 0 ? `−${row.totalSkillPenalty}` : '0'}
                          </span>
                          {hasInjury && !isLocked && (
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateCharacter((prev) => ({
                                  ...prev,
                                  hitLocs: {
                                    ...prev.hitLocs,
                                    [row.key]: {
                                      ...prev.hitLocs[row.key],
                                      nl: 0,
                                      lt: 0,
                                      imp: 0,
                                      maxLt: 0,
                                      maxLethalImp: 0,
                                      turnShock: 0,
                                      brokenBone: false,
                                      exactImp: false,
                                    },
                                  },
                                }));
                              }}
                              className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                              title={`Clear damage on ${row.label}`}
                              aria-label={`Clear damage on ${row.label}`}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Bleeding / Deprivation Reminder */}
              {(derived.activeBleedersCount > 0 || derived.encumbrancePenalty < 0 || derived.exertionPenalty > 0) && (
                <div className="p-2.5 border border-amber-500/50 bg-amber-500/10 text-[11px] font-mono-num space-y-1">
                  <div className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Active Combat Conditions</span>
                  </div>
                  {derived.activeBleedersCount > 0 && (
                    <div>
                      Bleeding: {derived.activeBleedersCount} active wound(s), −{derived.bleedHltLost} HLT lost
                    </div>
                  )}
                  {derived.encumbrancePenalty < 0 && (
                    <div>
                      Encumbrance: {derived.encumbranceLabel} ({derived.encumbrancePenalty} Skill / Move)
                    </div>
                  )}
                  {derived.exertionPenalty > 0 && (
                    <div>
                      Exertion Fatigue: −{derived.exertionPenalty} Skill (KO HLT {derived.exertionKoRemaining})
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
