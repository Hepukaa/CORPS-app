import {
  type BleedingWound,
  type CharEquipmentItem,
  type CorpsCharacter,
  type EquipReadiness,
  type EquipSlot,
  type HitLocKey,
  HIT_LOCATION_META,
  calcCharacter,
  corpsRollTarget,
  getHitLocPerHitCap,
  parseToughnessAndPainTraits,
  resolveItemReadiness,
  savedBuildToEquipment,
} from './characterMath';
import {
  CORPS_CORE_ITEMS,
  type CorpsCoreItem,
  coreItemToEquipment,
  getCoreItemSource,
} from '../data/corpsCoreItems';
import type { SavedBuild } from '../lib/storage';

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// ── TYPES ──────────────────────────────────────────────────────────────────────

export type CorpsCmdDamageType = 'non_lethal' | 'lethal' | 'combination';
export type CorpsCmdDamageSpecial = 'none' | 'ap' | 'hp';
export type CorpsCmdCalledShot = 'none' | 'eye' | 'throat' | 'groin' | 'spine';

export interface CorpsCommandTargetCandidate {
  tabId: string;
  name: string;
  character: CorpsCharacter;
  isLocked?: boolean;
  isActive?: boolean;
}

export interface CorpsCommandContext {
  activeCharacter: CorpsCharacter;
  activeTabId: string;
  activeIsLocked?: boolean;
  openTargets?: CorpsCommandTargetCandidate[];
  allBuilds: SavedBuild[];
  /** Optional deterministic 1d10 roll (1–10) for Eventually Fatal checks (used in tests) */
  efRollOverride?: number;
}

export interface CorpsCommandResult {
  ok: boolean;
  command: 'damage' | 'inventory' | 'forge' | 'help' | 'unknown';
  summary: string;
  details: string[];
  mutatedTargetTabId?: string;
  mutatedTargetName?: string;
  updater?: (prev: CorpsCharacter) => CorpsCharacter;
}

// ── SLOT / READINESS HELPERS ───────────────────────────────────────────────────

export function inferCorpsEquipActiveSlot(item: CharEquipmentItem, excludeWeaponHand = false): EquipSlot {
  if (item.slot && item.slot !== 'stowed' && item.slot !== 'carried' && (!excludeWeaponHand || item.slot !== 'weapon_hand')) {
    return item.slot;
  }
  const soakVal = item.soak !== undefined ? item.soak : item.av;
  const btVal = item.bt ?? 0;
  const hasArmor = soakVal > 0 || btVal > 0 || Boolean(item.locArmor && Object.keys(item.locArmor).length > 0);
  if (hasArmor) {
    const n = item.name.toLowerCase();
    if (item.locArmor && Object.keys(item.locArmor).length > 2) return 'full_suit';
    if (/suit|battlesuit|sealed|exo|power\s*armor|hazmat/.test(n)) return 'full_suit';
    if (/helm|hood|visor|head|cap|hat/.test(n)) return 'head';
    if (/gauntlet|glove|hand/.test(n)) return 'hands';
    if (/sleeve|bracer|vambrace|arm|pauldron/.test(n)) return 'arms';
    if (/boot|shoe|foot|feet/.test(n)) return 'feet';
    if (/greave|pant|trouser|leg|shin|thigh/.test(n)) return 'legs';
    return 'torso';
  }
  if (!excludeWeaponHand) {
    const isWeapon = Boolean(
      item.dvSummary ||
        item.rm !== undefined ||
        item.rof ||
        item.meleeLength !== undefined ||
        item.ammo?.enabled
    );
    if (isWeapon) return 'weapon_hand';
  }
  return 'carried';
}

export function applyCorpsReadinessState(
  item: CharEquipmentItem,
  action: 'equip' | 'carry' | 'stow'
): CharEquipmentItem {
  if (action === 'equip') {
    const nextSlot = inferCorpsEquipActiveSlot(item);
    return {
      ...item,
      equipped: true,
      readiness: 'drawn' as EquipReadiness,
      slot: nextSlot,
      containerId: null,
    };
  }
  if (action === 'carry') {
    return {
      ...item,
      equipped: true,
      readiness: 'carried' as EquipReadiness,
      slot: 'carried',
    };
  }
  return {
    ...item,
    equipped: false,
    readiness: 'stowed' as EquipReadiness,
    slot: 'stowed',
  };
}

function isItemInActionState(item: CharEquipmentItem, action: 'equip' | 'carry' | 'stow'): boolean {
  const readiness = resolveItemReadiness(item);
  if (action === 'equip') {
    return item.equipped && readiness === 'drawn' && item.slot !== 'stowed';
  }
  if (action === 'carry') {
    return item.equipped && readiness === 'carried' && item.slot === 'carried';
  }
  return !item.equipped || readiness === 'stowed' || item.slot === 'stowed';
}

// ── PURE HIT LOCATION DAMAGE MUTATOR (MIRRORS CharacterSheetView.applyHitLocDamage) ──

export function applyCorpsHitLocDamage(
  prev: CorpsCharacter,
  loc: HitLocKey,
  addNl: number,
  addLt: number,
  addImp: number,
  newBleeder?: BleedingWound,
  brokenNote?: string
): CorpsCharacter {
  const cur = prev.hitLocs[loc] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
  const locCap = getHitLocPerHitCap(loc);
  const curLt = Math.max(0, Math.min(10, Math.round(cur.lt || 0)));
  const curNl = Math.max(0, Math.min(10 - curLt, Math.round(cur.nl || 0)));
  const curMaxLt = cur.maxLt ?? (curLt > 0 ? Math.min(locCap, curLt) : 0);
  let nextLt = curLt;
  let nextNl = curNl;
  let nextMaxLt = curMaxLt;

  if (addLt > 0) {
    const hitLt = Math.min(locCap, Math.round(addLt));
    if (curMaxLt === 0) {
      nextLt = Math.min(10, curLt + hitLt);
      nextMaxLt = hitLt;
    } else if (hitLt <= curMaxLt) {
      nextLt = Math.min(10, curLt + 1);
    } else {
      const priorSmaller = Math.max(0, curLt - curMaxLt);
      nextLt = Math.min(10, hitLt + priorSmaller + 1);
      nextMaxLt = hitLt;
    }
    // At +10 Imp cap, Lethal replaces NL 1-for-1
    nextNl = Math.max(0, Math.min(nextNl, 10 - nextLt));
  }
  if (addNl > 0) {
    const nlInc = Math.max(1, Math.ceil(addNl / 10));
    nextNl = Math.min(Math.max(0, 10 - nextLt), nextNl + nlInc);
  }

  const extraShock = addNl > 0 && addImp > 1 ? Math.max(0, Math.min(locCap, addImp) - 1) : 0;
  const nextShock = Math.min(10, Math.max(0, (cur.turnShock || 0) + extraShock));
  const locMetaLabel = (HIT_LOCATION_META.find((m) => m.key === loc)?.label || loc).toLowerCase();
  const existingBleeders = Array.isArray(prev.bleedingWounds) ? prev.bleedingWounds : [];
  const updatedBleeders = existingBleeders.map((w) => {
    if (
      w.status === 'bandaged' &&
      (addNl > 0 || addLt > 0) &&
      w.location.toLowerCase().includes(locMetaLabel.split(' ')[0])
    ) {
      return { ...w, status: 'bleeding' as const };
    }
    return w;
  });

  return {
    ...prev,
    hitLocs: {
      ...prev.hitLocs,
      [loc]: {
        ...cur,
        nl: nextNl,
        lt: nextLt,
        imp: Math.min(10, nextNl + nextLt),
        maxLt: nextMaxLt,
        turnShock: nextShock,
      },
    },
    bleedingWounds: newBleeder ? [...updatedBleeders, newBleeder] : updatedBleeders,
    injuries: brokenNote ? [...prev.injuries, brokenNote] : prev.injuries,
    cumulativeLethalTaken:
      addLt > 0
        ? Math.max(0, (prev.cumulativeLethalTaken || 0) + Math.max(0, nextLt - curLt))
        : prev.cumulativeLethalTaken,
  };
}

// ── CORPS DAMAGE RESOLUTION (HANDLES Non-Lethal, Lethal, Combination × Normal/AP/HP) ──

export interface CorpsCmdDamageResolution {
  rawDv: number;
  damageType: CorpsCmdDamageType;
  special: CorpsCmdDamageSpecial;
  locationKey: HitLocKey;
  locationLabel: string;
  calledShot: CorpsCmdCalledShot;
  baseSoak: number;
  baseBt: number;
  effSoak: number;
  effBt: number;
  soaked: number;
  btConverted: number;
  btBlockedNl: number;
  lethal: number;
  nonLethal: number;
  rawNonLethal: number;
  painIgnored: number;
  impairment: number;
  turnImpairment: number;
  koDiff: number;
  koRoll: ReturnType<typeof corpsRollTarget> | null;
  evFatalTarget: number;
  autokillTarget: number;
  blowthrough: boolean;
  blowoff: boolean;
  autoKillFromBlowthrough: boolean;
  brokenBone: boolean;
}

export function resolveCorpsCommandHit(inp: {
  dv: number;
  damageType: CorpsCmdDamageType;
  special: CorpsCmdDamageSpecial;
  locationKey: HitLocKey;
  locationLabel: string;
  calledShot: CorpsCmdCalledShot;
  soak: number;
  bt: number;
  wil: number;
  wilApt: number;
  str: number;
  toughnessMult: number;
  hasPainTolerance: boolean;
}): CorpsCmdDamageResolution {
  const rawDv = Math.max(0, Math.round(Number(inp.dv) || 0));
  const wil = Math.max(1, Math.round(Number(inp.wil) || 4));
  const wilApt = Math.max(0, Math.round(Number(inp.wilApt) || 1));
  const str = Math.max(1, Math.round(Number(inp.str) || 5));
  const toughMult = Math.max(0.1, Number(inp.toughnessMult) || 1);
  const baseSoak = Math.max(0, Number(inp.soak) || 0);
  const baseBt = Math.max(0, Number(inp.bt) || 0);

  // Armor modification by [special] (CORPS Core p. 46):
  // - AP: halves each AV part rounded down (Math.floor)
  // - HP: multiplies each AV part by 1.5x rounded up (Math.ceil)
  // - Eye called shot bypasses unsealed armor
  let effSoak = baseSoak;
  let effBt = baseBt;
  if (inp.calledShot === 'eye') {
    effSoak = 0;
    effBt = 0;
  } else if (inp.special === 'ap') {
    effSoak = Math.floor(baseSoak / 2);
    effBt = Math.floor(baseBt / 2);
  } else if (inp.special === 'hp') {
    effSoak = Math.ceil(baseSoak * 1.5);
    effBt = Math.ceil(baseBt * 1.5);
  }

  const soaked = Math.min(rawDv, effSoak);
  const afterSoak = Math.max(0, rawDv - effSoak);
  const scaledPen = Math.max(0, Math.round(afterSoak * toughMult));

  let lethal = 0;
  let rawNonLethal = 0;
  let btConverted = 0;
  let btBlockedNl = 0;

  if (inp.damageType === 'non_lethal') {
    btBlockedNl = Math.min(scaledPen, effBt);
    rawNonLethal = Math.max(0, scaledPen - btBlockedNl);
  } else if (inp.damageType === 'combination') {
    // CORPS Combination attack: penetrating damage splits into half Lethal (floor) + half Non-Lethal (ceil).
    // BT converts the lethal half into NL first; any leftover BT cushions the NL half.
    const rawLethalHalf = Math.floor(scaledPen / 2);
    const rawNlHalf = Math.ceil(scaledPen / 2);
    btConverted = Math.min(rawLethalHalf, effBt);
    const remainingBt = Math.max(0, effBt - btConverted);
    btBlockedNl = Math.min(rawNlHalf, remainingBt);
    lethal = Math.max(0, rawLethalHalf - btConverted);
    rawNonLethal = Math.max(0, rawNlHalf - btBlockedNl) + btConverted;
  } else {
    // Lethal
    btConverted = Math.min(scaledPen, effBt);
    lethal = Math.max(0, scaledPen - btConverted);
    rawNonLethal = btConverted;
  }

  const isLimb =
    inp.locationKey === 'lArm' ||
    inp.locationKey === 'rArm' ||
    inp.locationKey === 'lLeg' ||
    inp.locationKey === 'rLeg';

  const locImpMod = inp.locationKey === 'head' ? -1 : isLimb ? 1 : 0;
  const locEvFatalMod = inp.locationKey === 'head' || inp.calledShot === 'throat' ? 1 : isLimb ? -1 : 0;
  const maxLocImp = inp.locationKey === 'head' ? 10 : 5;

  const atkImpMod = inp.special === 'hp' ? 1 : inp.special === 'ap' ? -2 : 0;
  const atkEvFatalMod = inp.special === 'hp' ? 1 : inp.special === 'ap' ? -1 : 0;

  let lethalImp = 0;
  let rawLethalImpUnclamped = 0;
  if (lethal >= 1) {
    rawLethalImpUnclamped = lethal + locImpMod + atkImpMod;
    lethalImp = Math.min(maxLocImp, Math.max(1, rawLethalImpUnclamped));
  } else if (
    isLimb &&
    inp.damageType !== 'non_lethal' &&
    rawNonLethal === 0 &&
    rawDv >= effSoak &&
    (rawDv > 0 || effSoak === 0)
  ) {
    rawLethalImpUnclamped = Math.max(1, 0 + locImpMod + atkImpMod);
    lethalImp = Math.min(maxLocImp, rawLethalImpUnclamped);
  }

  const painIgnore = inp.hasPainTolerance ? wilApt : 0;
  const painIgnored = Math.min(rawNonLethal, painIgnore);
  const effNonLethal = Math.max(0, rawNonLethal - painIgnored);
  const nlLastingImp = effNonLethal > 0 ? Math.min(maxLocImp, Math.ceil(effNonLethal / 10)) : 0;
  const nlTurnImp = effNonLethal > 0 ? Math.min(maxLocImp, Math.max(0, effNonLethal + locImpMod)) : 0;

  const impairment = Math.min(maxLocImp, lethalImp + nlLastingImp);
  const turnImpairment = Math.min(maxLocImp, lethalImp + Math.max(nlLastingImp, nlTurnImp));

  const blowthroughThreshold =
    inp.calledShot === 'eye'
      ? 2
      : inp.calledShot === 'groin'
        ? 3
        : inp.calledShot === 'throat'
          ? 4
          : inp.locationKey === 'head'
            ? 10
            : 5;
  const blowthrough = inp.damageType !== 'non_lethal' && scaledPen >= blowthroughThreshold;
  const blowoff = rawDv > 10 * str;
  const autoKillFromBlowthrough =
    (blowthrough || blowoff) &&
    ((inp.locationKey === 'head' && inp.calledShot !== 'eye') || inp.locationKey === 'torso');

  const baseEvFatalTarget = lethal <= 0 ? 0 : Math.max(0, lethal + locEvFatalMod + atkEvFatalMod);
  const evFatalTarget = blowthrough || blowoff ? Math.max(10, baseEvFatalTarget) : baseEvFatalTarget;

  const baseAutokillTarget =
    baseEvFatalTarget <= 0
      ? 0
      : inp.locationKey === 'head' || inp.calledShot === 'throat'
        ? Math.max(0, baseEvFatalTarget - 3)
        : inp.locationKey === 'torso'
          ? Math.max(0, baseEvFatalTarget - 5)
          : inp.locationKey === 'abdomen' || inp.locationKey === 'wholeBody'
            ? Math.max(0, baseEvFatalTarget - 7)
            : 0;
  const autokillTarget = autoKillFromBlowthrough ? Math.max(10, baseAutokillTarget) : baseAutokillTarget;

  const largestDmg = Math.max(lethal, effNonLethal);
  const koHeadOrGroin =
    inp.locationKey === 'head' ||
    inp.calledShot === 'groin' ||
    inp.calledShot === 'throat' ||
    inp.calledShot === 'eye';
  const koLocMod = koHeadOrGroin ? 1 : isLimb ? -1 : 0;
  const koAtkMod = lethal >= effNonLethal && lethal > 0 ? atkEvFatalMod : 0;
  const evFatalEquivalent = largestDmg > 0 ? Math.max(0, largestDmg + koLocMod + koAtkMod) : 0;
  const koCap = koHeadOrGroin ? 12 : isLimb ? 8 : 10;
  const koDiff = evFatalEquivalent > 0 ? Math.min(koCap, 2 * evFatalEquivalent) : 0;
  const koRoll = koDiff > 0 ? corpsRollTarget(wil, koDiff) : null;

  const brokenBone =
    rawLethalImpUnclamped > maxLocImp ||
    (blowthrough &&
      (isLimb || inp.locationKey === 'torso' || inp.calledShot === 'throat' || inp.calledShot === 'eye'));

  return {
    rawDv,
    damageType: inp.damageType,
    special: inp.special,
    locationKey: inp.locationKey,
    locationLabel: inp.locationLabel,
    calledShot: inp.calledShot,
    baseSoak,
    baseBt,
    effSoak,
    effBt,
    soaked,
    btConverted,
    btBlockedNl,
    lethal,
    nonLethal: effNonLethal,
    rawNonLethal,
    painIgnored,
    impairment,
    turnImpairment,
    koDiff,
    koRoll,
    evFatalTarget,
    autokillTarget,
    blowthrough,
    blowoff,
    autoKillFromBlowthrough,
    brokenBone,
  };
}

// ── PARSERS & MATCHERS ─────────────────────────────────────────────────────────

function tokenizeCommand(raw: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]+)"|'([^']+)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  return tokens;
}

function parseDamageTypeToken(raw: string): CorpsCmdDamageType | null {
  const t = raw.toLowerCase().replace(/[_\s]+/g, '-');
  if (['nl', 'non-lethal', 'nonlethal', 'stun', 'blunt'].includes(t)) return 'non_lethal';
  if (['l', 'lethal', 'lt', 'leth'].includes(t)) return 'lethal';
  if (['comb', 'c', 'combination', 'combo'].includes(t)) return 'combination';
  return null;
}

function parseSpecialToken(raw: string): CorpsCmdDamageSpecial | null {
  const t = raw.toLowerCase().replace(/[_\s]+/g, '-');
  if (['ap', 'armor-piercing', 'armorpiercing'].includes(t)) return 'ap';
  if (['hp', 'hollow-point', 'hollowpoint'].includes(t)) return 'hp';
  if (['none', 'normal', 'std', 'standard'].includes(t)) return 'none';
  return null;
}

interface ParsedLocation {
  key: HitLocKey;
  label: string;
  calledShot: CorpsCmdCalledShot;
}

/** CORPS v1.0 p. 47 Hit Location mapping (1–10, 0/all/whole, or location names) */
export function parseCorpsHitLocation(raw: string): ParsedLocation | null {
  const clean = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!clean) return null;

  // Numeric CORPS 1d10 Hit Location Table (p. 47)
  if (/^\d+$/.test(clean)) {
    const n = parseInt(clean, 10);
    switch (n) {
      case 0:
        return { key: 'wholeBody', label: 'Whole Body (0)', calledShot: 'none' };
      case 1:
        return { key: 'head', label: 'Head (1)', calledShot: 'none' };
      case 2:
        return { key: 'rArm', label: 'Right Arm (2)', calledShot: 'none' };
      case 3:
      case 4:
        return { key: 'torso', label: `Torso/Chest (${n})`, calledShot: 'none' };
      case 5:
        return { key: 'lArm', label: 'Left Arm (5)', calledShot: 'none' };
      case 6:
        return { key: 'abdomen', label: 'Abdomen (6)', calledShot: 'none' };
      case 7:
        return { key: 'rLeg', label: 'Upper Right Leg (7)', calledShot: 'none' };
      case 8:
        return { key: 'lLeg', label: 'Upper Left Leg (8)', calledShot: 'none' };
      case 9:
        return { key: 'rLeg', label: 'Lower Right Leg (9)', calledShot: 'none' };
      case 10:
        return { key: 'lLeg', label: 'Lower Left Leg (10)', calledShot: 'none' };
      default:
        return null;
    }
  }

  const compact = clean.replace(/\s+/g, '');
  if (['all', 'whole', 'wholebody', 'body', 'fullbody'].includes(compact)) {
    return { key: 'wholeBody', label: 'Whole Body', calledShot: 'none' };
  }
  if (['eye', 'eyes'].includes(compact)) {
    return { key: 'head', label: 'Head (Eye)', calledShot: 'eye' };
  }
  if (['throat'].includes(compact)) {
    return { key: 'head', label: 'Head (Throat)', calledShot: 'throat' };
  }
  if (['groin', 'pelvis'].includes(compact)) {
    return { key: 'abdomen', label: 'Abdomen (Groin)', calledShot: 'groin' };
  }
  if (['spine', 'backspine'].includes(compact)) {
    return { key: 'torso', label: 'Torso (Spine)', calledShot: 'spine' };
  }
  if (['head', 'skull', 'face', 'neck', 'hd'].includes(compact)) {
    return { key: 'head', label: compact === 'neck' ? 'Head (Neck)' : 'Head', calledShot: 'none' };
  }
  if (['rarm', 'rightarm', 'ra', 'rhand', 'righthand', 'rshoulder', 'rightshoulder'].includes(compact)) {
    return { key: 'rArm', label: 'Right Arm', calledShot: 'none' };
  }
  if (['larm', 'leftarm', 'la', 'lhand', 'lefthand', 'lshoulder', 'leftshoulder'].includes(compact)) {
    return { key: 'lArm', label: 'Left Arm', calledShot: 'none' };
  }
  if (['torso', 'chest', 'uppertorso', 'back', 't'].includes(compact)) {
    return { key: 'torso', label: 'Torso/Chest', calledShot: 'none' };
  }
  if (['abdomen', 'abd', 'gut', 'stomach', 'belly', 'lowertorso', 'ab'].includes(compact)) {
    return { key: 'abdomen', label: 'Abdomen', calledShot: 'none' };
  }
  if (['urleg', 'upperrightleg', 'rthigh', 'rightthigh'].includes(compact)) {
    return { key: 'rLeg', label: 'Upper Right Leg', calledShot: 'none' };
  }
  if (['lrleg', 'lowerrightleg', 'rshin', 'rightshin', 'rfoot', 'rightfoot'].includes(compact)) {
    return { key: 'rLeg', label: 'Lower Right Leg', calledShot: 'none' };
  }
  if (['rleg', 'rightleg', 'rl'].includes(compact)) {
    return { key: 'rLeg', label: 'Right Leg', calledShot: 'none' };
  }
  if (['ulleg', 'upperleftleg', 'lthigh', 'leftthigh'].includes(compact)) {
    return { key: 'lLeg', label: 'Upper Left Leg', calledShot: 'none' };
  }
  if (['llleg', 'lowerleftleg', 'lshin', 'leftshin', 'lfoot', 'leftfoot'].includes(compact)) {
    return { key: 'lLeg', label: 'Lower Left Leg', calledShot: 'none' };
  }
  if (['lleg', 'leftleg', 'll'].includes(compact)) {
    return { key: 'lLeg', label: 'Left Leg', calledShot: 'none' };
  }
  return null;
}

function scoreNameMatch(candidateName: string, query: string): number {
  const name = candidateName.trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 10;
  if (name === q) return 1000;
  if (name.startsWith(q)) return 800 - Math.min(100, name.length - q.length);
  const words = q.split(/\s+/).filter(Boolean);
  if (name.includes(q)) return 600 - name.indexOf(q);
  if (words.length > 1 && words.every((w) => name.includes(w))) {
    return 450 - Math.min(100, name.length);
  }
  return 0;
}

function parseCountAndQuery(tokens: string[]): { count: number; query: string } {
  if (tokens.length === 0) return { count: 1, query: '' };
  // Pattern A: [X] <item...>
  if (tokens.length >= 2 && /^\d+$/.test(tokens[0])) {
    const n = Math.max(1, Math.min(99, parseInt(tokens[0], 10)));
    return { count: n, query: tokens.slice(1).join(' ').trim() };
  }
  // Pattern B: <item...> [X]
  if (tokens.length >= 2 && /^\d+$/.test(tokens[tokens.length - 1])) {
    const n = Math.max(1, Math.min(99, parseInt(tokens[tokens.length - 1], 10)));
    return { count: n, query: tokens.slice(0, -1).join(' ').trim() };
  }
  return { count: 1, query: tokens.join(' ').trim() };
}

// ── FORGE SEARCH HELPERS ───────────────────────────────────────────────────────

interface ForgeCatalogEntry {
  kind: 'saved_build' | 'core_item';
  name: string;
  sourceLabel: string;
  dv: string;
  init: string;
  rm: string;
  av: string;
  massKg: number;
  size: number;
  tl: string;
  costCr: number;
  notes: string;
  build?: SavedBuild;
  coreItem?: CorpsCoreItem;
}

function formatBuildAv(build: SavedBuild): string {
  const eq = savedBuildToEquipment(build, true, 'free');
  if ((eq.soak ?? 0) > 0 || (eq.bt ?? 0) > 0) {
    return `${eq.soak ?? 0}/${eq.bt ?? 0}`;
  }
  if (eq.av > 0) return String(eq.av);
  if ((eq.weaponAv ?? 0) > 0) return `Wpn AV ${eq.weaponAv}`;
  return '—';
}

function buildForgeCatalog(allBuilds: SavedBuild[]): ForgeCatalogEntry[] {
  const entries: ForgeCatalogEntry[] = [];

  for (const b of allBuilds) {
    // Skip pure CORPS Powers builds when searching equipment/weapons/armor
    if (b.category === 'power') continue;
    const s = b.summary || ({} as SavedBuild['summary']);
    const eq = savedBuildToEquipment(b, true, 'free');
    entries.push({
      kind: 'saved_build',
      name: b.name || 'Unnamed Build',
      sourceLabel: `Saved Forge (${b.subTab || b.category})`,
      dv: eq.dvSummary || s.dvSummary || '—',
      init: eq.initSummary || (eq.initMod >= 0 ? `+${eq.initMod}` : String(eq.initMod)),
      rm: eq.rm !== undefined ? `${eq.rm >= 0 ? `+${eq.rm}` : eq.rm}` : '—',
      av: formatBuildAv(b),
      massKg: eq.massKg,
      size: eq.size,
      tl: String(b.tl ?? eq.tl ?? '—'),
      costCr: eq.costCr,
      notes: (b.notes || eq.notes || '').trim(),
      build: b,
    });
  }

  for (const it of CORPS_CORE_ITEMS) {
    const isArmor =
      it.category === 'armor' ||
      it.soak !== undefined ||
      it.bt !== undefined ||
      Boolean(it.locArmor);
    const avStr = isArmor
      ? `${it.soak ?? 0}/${it.bt ?? 0}${it.hardened ? 'H' : ''}`
      : it.weaponAv !== undefined
        ? `Wpn AV ${it.weaponAv}`
        : '—';
    entries.push({
      kind: 'core_item',
      name: it.name,
      sourceLabel: `CORPS ${getCoreItemSource(it)}`,
      dv: it.dv ? `DV ${it.dv}` : '—',
      init: it.initMod !== undefined ? (it.initMod >= 0 ? `+${it.initMod}` : String(it.initMod)) : '0',
      rm: it.rm !== undefined ? (it.rm >= 0 ? `+${it.rm}` : String(it.rm)) : '—',
      av: avStr,
      massKg: it.massKg,
      size: it.size,
      tl: it.tl || '—',
      costCr: it.costCr,
      notes: (it.notes || '').trim(),
      coreItem: it,
    });
  }

  return entries;
}

function searchForgeEntries(allBuilds: SavedBuild[], query: string): ForgeCatalogEntry[] {
  const catalog = buildForgeCatalog(allBuilds);
  if (!query.trim()) return catalog.slice(0, 8);
  const scored = catalog
    .map((entry) => {
      let score = scoreNameMatch(entry.name, query);
      if (score === 0 && entry.notes.toLowerCase().includes(query.toLowerCase())) {
        score = 200;
      }
      // Slight tie-breaker boost for user's own Saved Forge builds
      if (score > 0 && entry.kind === 'saved_build') score += 25;
      return { entry, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.name.localeCompare(b.entry.name));
  return scored.map((x) => x.entry);
}

// ── COMMAND EXECUTORS ──────────────────────────────────────────────────────────

function runHelpCommand(): CorpsCommandResult {
  return {
    ok: true,
    command: 'help',
    summary: 'CORPS Command Reference (CORPS sheets only)',
    details: [
      'damage <DV> <L|NL|Comb> <Loc 1-10|0|Name> [AP|HP] [@Target]  (alias: dam)',
      '  • Locations: 1 Head, 2 R.Arm, 3-4 Torso, 5 L.Arm, 6 Abdomen, 7/9 R.Leg, 8/10 L.Leg, 0/all Whole Body',
      '  • Examples: dam 8 L 3 ap   |   damage 10 nl head hp   |   dam 9 comb rleg @Marcus',
      'inventory <find|equip|carry|stow> [X] <item>  (alias: inv; count X may be before or after item)',
      '  • Examples: inv find pistol   |   inv equip 2 knife   |   inv carry knife 1   |   inv stow Kevlar',
      'forge <find|equip|carry|stow> [X] <item>  (searches Saved Forge builds + CORPS Core Catalog)',
      '  • Examples: forge find Beretta   |   forge equip 2 Beretta 92F   |   forge stow Kevlar Vest',
    ],
  };
}

function runDamageCommand(args: string[], ctx: CorpsCommandContext): CorpsCommandResult {
  if (args.length < 3) {
    return {
      ok: false,
      command: 'damage',
      summary: 'Usage: damage <X> <L|NL|Comb> <loc 1-10|0|name> [AP|HP] [@Target]',
      details: ['Examples: dam 8 l 3 ap  |  damage 6 nl head hp  |  dam 10 comb rleg'],
    };
  }

  // Extract optional @Target token (supports `@Name` or `@"Multi Word"`)
  let targetQuery = '';
  const cleanArgs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const tok = args[i];
    if (tok.startsWith('@') && tok.length > 1) {
      targetQuery = tok.slice(1).trim();
    } else if (tok === '@' && i + 1 < args.length) {
      targetQuery = args[++i].trim();
    } else {
      cleanArgs.push(tok);
    }
  }

  const dvVal = Number(cleanArgs[0]);
  if (!Number.isFinite(dvVal) || dvVal < 0) {
    return {
      ok: false,
      command: 'damage',
      summary: `Invalid DV "${cleanArgs[0]}". Expected a non-negative number.`,
      details: ['Example: dam 8 l 3 ap'],
    };
  }

  const dmgType = parseDamageTypeToken(cleanArgs[1]);
  if (!dmgType) {
    return {
      ok: false,
      command: 'damage',
      summary: `Invalid damage type "${cleanArgs[1]}". Use Lethal (L), Non-Lethal (NL), or Combination (Comb/C).`,
      details: ['Example: dam 8 L 3  |  dam 6 NL head  |  dam 10 Comb abdomen'],
    };
  }

  // Check if the last token is [special] (AP / HP / none)
  let special: CorpsCmdDamageSpecial = 'none';
  let locTokens = cleanArgs.slice(2);
  if (locTokens.length >= 2) {
    const maybeSpec = parseSpecialToken(locTokens[locTokens.length - 1]);
    if (maybeSpec !== null) {
      special = maybeSpec;
      locTokens = locTokens.slice(0, -1);
    }
  }

  // Try parsing location from locTokens; if trailing token looks like an open character name, detect it
  let parsedLoc = parseCorpsHitLocation(locTokens.join(' '));
  if (!parsedLoc && !targetQuery && locTokens.length >= 2 && ctx.openTargets && ctx.openTargets.length > 0) {
    // Try treating last token as target character name, or first token as location
    const headLoc = parseCorpsHitLocation(locTokens[0]);
    if (headLoc) {
      const restName = locTokens.slice(1).join(' ');
      const maybeSpecFirst = parseSpecialToken(locTokens[1]);
      if (maybeSpecFirst !== null) {
        special = maybeSpecFirst;
        parsedLoc = headLoc;
        targetQuery = locTokens.slice(2).join(' ').trim();
      } else {
        parsedLoc = headLoc;
        targetQuery = restName.trim();
      }
    }
  }

  if (!parsedLoc) {
    return {
      ok: false,
      command: 'damage',
      summary: `Unknown hit location "${locTokens.join(' ')}".`,
      details: [
        'Use 1–10 (1 Head, 2 R.Arm, 3–4 Torso, 5 L.Arm, 6 Abdomen, 7/9 R.Leg, 8/10 L.Leg), 0/all (Whole Body), or a location name.',
      ],
    };
  }

  // Resolve target character
  let targetTabId = ctx.activeTabId;
  let targetChar = ctx.activeCharacter;
  let targetLocked = Boolean(ctx.activeIsLocked);
  let targetName = targetChar.name || 'Active Character';

  if (targetQuery) {
    const candidates = ctx.openTargets || [];
    const ranked = candidates
      .map((c) => ({ c, score: scoreNameMatch(c.name || c.character.name || '', targetQuery) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    if (ranked.length === 0) {
      return {
        ok: false,
        command: 'damage',
        summary: `No open CORPS character matched "@${targetQuery}".`,
        details: [
          candidates.length > 0
            ? `Open CORPS tabs: ${candidates.map((c) => c.name || c.character.name || 'Unnamed').join(', ')}`
            : 'Open another CORPS character tab to target them.',
        ],
      };
    }
    const best = ranked[0].c;
    targetTabId = best.tabId;
    targetChar = best.character;
    targetLocked = Boolean(best.isLocked);
    targetName = best.name || best.character.name || 'Unnamed';
  }

  if (targetLocked) {
    return {
      ok: false,
      command: 'damage',
      summary: `Cannot apply damage to "${targetName}" because that sheet is locked / read-only.`,
      details: ['Unlock the tab or save a personal copy before applying damage.'],
    };
  }

  const derived = calcCharacter(targetChar);
  const locRow = derived.hitLocRows.find((r) => r.key === parsedLoc!.key) || derived.hitLocRows[1];
  const traits = parseToughnessAndPainTraits(targetChar.advDisads, derived.attrApt.WIL);

  const hit = resolveCorpsCommandHit({
    dv: dvVal,
    damageType: dmgType,
    special,
    locationKey: parsedLoc.key,
    locationLabel: parsedLoc.label,
    calledShot: parsedLoc.calledShot,
    soak: locRow?.soak ?? 0,
    bt: locRow?.bt ?? 0,
    wil: derived.effectiveAttrs.WIL,
    wilApt: derived.attrApt.WIL,
    str: derived.effectiveAttrs.STR,
    toughnessMult: traits.toughnessMult,
    hasPainTolerance: traits.hasPainTolerance,
  });

  // Roll Eventually Fatal 1d10 if Lethal > 0 and evFatalTarget > 0
  let bleeder: BleedingWound | undefined;
  let efRollLine = 'Eventually Fatal: None (0 Lethal or EF target 0).';
  if (hit.lethal > 0 && hit.evFatalTarget > 0) {
    const roll =
      ctx.efRollOverride !== undefined && ctx.efRollOverride >= 1 && ctx.efRollOverride <= 10
        ? Math.round(ctx.efRollOverride)
        : Math.floor(Math.random() * 10) + 1;
    const isAutokill = hit.autokillTarget > 0 && roll <= hit.autokillTarget;
    if (roll <= hit.evFatalTarget) {
      bleeder = {
        id: makeLocalId('bld'),
        location: parsedLoc.label,
        damage: hit.lethal,
        evFatalTarget: hit.evFatalTarget,
        rollIntervalMin: roll,
        nextTickMin: roll,
        elapsedMin: 0,
        hltLost: 0,
        status: 'bleeding',
        brokenBone: hit.brokenBone,
      };
      if (isAutokill) {
        efRollLine = `Eventually Fatal (1d10 = ${roll} ≤ Autokill ${Math.min(10, hit.autokillTarget)}): INSTANT AUTOKILL! (EF Target ${hit.evFatalTarget}, bleeder started @ ${roll}m)`;
      } else {
        efRollLine = `Eventually Fatal (1d10 = ${roll} ≤ ${Math.min(10, hit.evFatalTarget)}${hit.evFatalTarget >= 10 ? ' / 100%' : ''}): BLEEDER STARTED — 1st HLT loss @ ${roll}m, 1st Aid Diff ${hit.evFatalTarget}.`;
      }
    } else {
      efRollLine = `Eventually Fatal (1d10 = ${roll} > ${hit.evFatalTarget}): No arterial bleed triggered.`;
    }
  }

  const brokenNote = hit.brokenBone ? `Broken bone — ${parsedLoc.label} (DV ${hit.rawDv})` : undefined;
  const updater = (prev: CorpsCharacter) =>
    applyCorpsHitLocDamage(
      prev,
      parsedLoc!.key,
      hit.nonLethal,
      hit.lethal,
      hit.impairment,
      bleeder,
      brokenNote
    );

  const typeLabel =
    dmgType === 'non_lethal' ? 'Non-Lethal' : dmgType === 'combination' ? 'Combination' : 'Lethal';
  const specLabel = special === 'ap' ? ' [AP]' : special === 'hp' ? ' [HP]' : '';
  const armorModNote =
    special === 'ap'
      ? `AP halves AV ${hit.baseSoak}/${hit.baseBt} → ${hit.effSoak}/${hit.effBt}`
      : special === 'hp'
        ? `HP raises AV ${hit.baseSoak}/${hit.baseBt} → ${hit.effSoak}/${hit.effBt}`
        : `AV ${hit.effSoak}/${hit.effBt}`;

  const koLine =
    hit.koDiff > 0 && hit.koRoll
      ? `KO Check: Diff ${hit.koDiff} vs WIL ${derived.effectiveAttrs.WIL} (${hit.koRoll.label}, ${hit.koRoll.oddsPct}%)`
      : 'KO Check: None required.';

  const details: string[] = [
    `Armor (${parsedLoc.label}): ${armorModNote} — Soaked ${hit.soaked} DV${
      hit.btConverted > 0 ? `, BT converted ${hit.btConverted} LT → NL` : ''
    }${hit.btBlockedNl > 0 ? `, BT absorbed ${hit.btBlockedNl} NL` : ''}${
      hit.painIgnored > 0 ? `, Pain Tolerance ignored ${hit.painIgnored} NL` : ''
    }.`,
    `Damage Taken: ${hit.lethal} Lethal, ${hit.nonLethal} Non-Lethal | Impairment: +${hit.impairment} lasting (+${hit.turnImpairment} this turn).`,
    koLine,
    efRollLine,
  ];
  if (hit.blowoff) {
    details.push('WARNING: BLOWOFF triggered (DV > 10 × STR)! Limb/location catastrophic trauma.');
  } else if (hit.blowthrough) {
    details.push(
      hit.autoKillFromBlowthrough
        ? 'WARNING: BLOWTHROUGH on Head/Torso — AUTOMATIC AUTOKILL!'
        : 'WARNING: BLOWTHROUGH triggered — Automatically Eventually Fatal!'
    );
  }
  if (hit.brokenBone) {
    details.push(`Broken Bone logged on ${parsedLoc.label}.`);
  }

  return {
    ok: true,
    command: 'damage',
    summary: `[${targetName}] ${hit.rawDv} DV ${typeLabel}${specLabel} → ${parsedLoc.label}: ${hit.lethal} LT, ${hit.nonLethal} NL (+${hit.impairment} Imp)`,
    details,
    mutatedTargetTabId: targetTabId,
    mutatedTargetName: targetName,
    updater,
  };
}

function runInventoryCommand(args: string[], ctx: CorpsCommandContext): CorpsCommandResult {
  if (args.length === 0) {
    return {
      ok: false,
      command: 'inventory',
      summary: 'Usage: inventory <find|equip|carry|stow> [X] <item>',
      details: ['Examples: inv find pistol  |  inv equip 2 knife  |  inv carry knife 1  |  inv stow vest'],
    };
  }

  const rawAction = args[0].toLowerCase();
  const actionMap: Record<string, 'find' | 'equip' | 'carry' | 'stow'> = {
    find: 'find',
    search: 'find',
    list: 'find',
    equip: 'equip',
    draw: 'equip',
    wear: 'equip',
    wield: 'equip',
    carry: 'carry',
    stow: 'stow',
    store: 'stow',
    unequip: 'stow',
  };
  const action = actionMap[rawAction];
  if (!action) {
    return {
      ok: false,
      command: 'inventory',
      summary: `Unknown inventory action "${args[0]}". Use find, equip, carry, or stow.`,
      details: ['Example: inv equip 2 knife  |  inv find Kevlar'],
    };
  }

  const { count, query } = parseCountAndQuery(args.slice(1));
  const items = ctx.activeCharacter.equipment || [];

  if (action === 'find') {
    const matches = items
      .map((it) => ({ it, score: scoreNameMatch(it.name, query) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || a.it.name.localeCompare(b.it.name));

    if (matches.length === 0) {
      return {
        ok: false,
        command: 'inventory',
        summary: query
          ? `No inventory items matched "${query}".`
          : 'Character inventory is currently empty.',
        details: ['Use "forge find <item>" to search the CORPS Forge & Core Equipment catalog.'],
      };
    }

    const lines = matches.slice(0, 12).map(({ it }) => {
      const readiness = resolveItemReadiness(it);
      const stateTag =
        readiness === 'drawn' ? `EQUIPPED (${it.slot})` : readiness === 'carried' ? 'CARRIED' : 'STOWED';
      const stats: string[] = [];
      if (it.dvSummary) stats.push(it.dvSummary);
      if ((it.soak ?? 0) > 0 || (it.bt ?? 0) > 0) stats.push(`AV ${it.soak ?? 0}/${it.bt ?? 0}`);
      else if (it.av > 0) stats.push(`AV ${it.av}`);
      stats.push(`${it.massKg}kg`);
      stats.push(`Size ${it.size}`);
      return `• ${it.name} [${stateTag}] — ${stats.join(' · ')}`;
    });
    if (matches.length > 12) {
      lines.push(`…and ${matches.length - 12} more matching items.`);
    }

    return {
      ok: true,
      command: 'inventory',
      summary: `Found ${matches.length} inventory item${matches.length === 1 ? '' : 's'}${
        query ? ` matching "${query}"` : ''
      }.`,
      details: lines,
    };
  }

  // Mutating inventory action: equip | carry | stow
  if (ctx.activeIsLocked) {
    return {
      ok: false,
      command: 'inventory',
      summary: 'Cannot modify inventory on a locked / read-only sheet.',
      details: ['Unlock the tab or save a personal copy to change equipment states.'],
    };
  }

  if (!query) {
    return {
      ok: false,
      command: 'inventory',
      summary: `Specify an item name to ${action}. Example: inv ${action} 1 pistol`,
      details: [],
    };
  }

  const scored = items
    .map((it) => ({
      it,
      score: scoreNameMatch(it.name, query),
      alreadyInState: isItemInActionState(it, action),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => {
      // Prioritize items NOT already in target state, then best name match
      if (a.alreadyInState !== b.alreadyInState) return a.alreadyInState ? 1 : -1;
      return b.score - a.score;
    });

  if (scored.length === 0) {
    return {
      ok: false,
      command: 'inventory',
      summary: `No inventory item matched "${query}".`,
      details: [`Tip: try "forge ${action} ${count > 1 ? `${count} ` : ''}${query}" to add it from the CORPS Forge.`],
    };
  }

  // Restrict to items sharing the best match tier if there are exact/strong matches,
  // while allowing multiple copies of the same item (e.g. 2 Knives) to be toggled together.
  const bestScore = Math.max(...scored.map((x) => x.score));
  const eligible = scored.filter((x) => x.score >= bestScore - 150);
  const toChange = eligible.filter((x) => !x.alreadyInState).slice(0, count);

  if (toChange.length === 0) {
    const sample = eligible[0].it;
    return {
      ok: true,
      command: 'inventory',
      summary: `"${sample.name}" (${eligible.length} in inventory) is already set to ${action}.`,
      details: [],
    };
  }

  const targetIds = new Set(toChange.map((x) => x.it.id));
  const updater = (prev: CorpsCharacter): CorpsCharacter => ({
    ...prev,
    equipment: prev.equipment.map((it) =>
      targetIds.has(it.id) ? applyCorpsReadinessState(it, action) : it
    ),
  });

  // Compute updated encumbrance preview
  const nextChar = updater(ctx.activeCharacter);
  const nextDerived = calcCharacter(nextChar);
  const verbPast = action === 'equip' ? 'Equipped' : action === 'carry' ? 'Set to Carried' : 'Stowed';
  const changedNames = toChange.map((x) => {
    const updated = applyCorpsReadinessState(x.it, action);
    return `${x.it.name} → ${updated.readiness}/${updated.slot}`;
  });

  return {
    ok: true,
    command: 'inventory',
    summary: `${verbPast} ${toChange.length} item${toChange.length === 1 ? '' : 's'} (Carried Mass: ${nextDerived.carriedMassKg.toFixed(2)} kg, Encumbrance: ${nextDerived.encumbrancePenalty}).`,
    details: [
      ...changedNames.map((n) => `• ${n}`),
      ...(toChange.length < count
        ? [`Note: requested ${count}, only ${toChange.length} matching item(s) needed changing.`]
        : []),
    ],
    mutatedTargetTabId: ctx.activeTabId,
    mutatedTargetName: ctx.activeCharacter.name || 'Active Character',
    updater,
  };
}

function runForgeCommand(args: string[], ctx: CorpsCommandContext): CorpsCommandResult {
  if (args.length === 0) {
    return {
      ok: false,
      command: 'forge',
      summary: 'Usage: forge <find|equip|carry|stow> [X] <item>',
      details: ['Examples: forge find Beretta  |  forge equip 2 Beretta 92F  |  forge stow Kevlar Vest'],
    };
  }

  const rawAction = args[0].toLowerCase();
  const actionMap: Record<string, 'find' | 'equip' | 'carry' | 'stow'> = {
    find: 'find',
    search: 'find',
    list: 'find',
    equip: 'equip',
    draw: 'equip',
    wear: 'equip',
    carry: 'carry',
    stow: 'stow',
    store: 'stow',
  };
  const action = actionMap[rawAction];
  if (!action) {
    return {
      ok: false,
      command: 'forge',
      summary: `Unknown forge action "${args[0]}". Use find, equip, carry, or stow.`,
      details: ['Example: forge find Kevlar  |  forge equip Beretta 92F'],
    };
  }

  const { count, query } = parseCountAndQuery(args.slice(1));
  const matches = searchForgeEntries(ctx.allBuilds || [], query);

  if (action === 'find') {
    if (matches.length === 0) {
      return {
        ok: false,
        command: 'forge',
        summary: `No CORPS Forge or Core Catalog items matched "${query}".`,
        details: ['Try a shorter keyword like "pistol", "Beretta", "Kevlar", or "rifle".'],
      };
    }

    const lines = matches.slice(0, 8).map((m) => {
      const parts = [
        `[${m.sourceLabel}]`,
        `DV: ${m.dv}`,
        `Init: ${m.init}`,
        `RM: ${m.rm}`,
        `AV: ${m.av}`,
        `Mass: ${m.massKg}kg`,
        `Size: ${m.size}`,
        `TL: ${m.tl}`,
        `Cost: ${m.costCr} Cr`,
      ];
      return `• ${m.name} — ${parts.join(' | ')}${m.notes ? ` — ${m.notes}` : ''}`;
    });
    if (matches.length > 8) {
      lines.push(`…and ${matches.length - 8} more matches. Narrow your query to filter further.`);
    }

    return {
      ok: true,
      command: 'forge',
      summary: `Found ${matches.length} CORPS Forge item${matches.length === 1 ? '' : 's'}${
        query ? ` matching "${query}"` : ''
      }.`,
      details: lines,
    };
  }

  // Mutating forge action: equip | carry | stow
  if (ctx.activeIsLocked) {
    return {
      ok: false,
      command: 'forge',
      summary: 'Cannot add Forge items to a locked / read-only sheet.',
      details: ['Unlock the tab or save a personal copy first.'],
    };
  }

  if (!query) {
    return {
      ok: false,
      command: 'forge',
      summary: `Specify an item name to pull from Forge. Example: forge ${action} Beretta 92F`,
      details: [],
    };
  }

  if (matches.length === 0) {
    return {
      ok: false,
      command: 'forge',
      summary: `No CORPS Forge or Core Catalog item matched "${query}".`,
      details: ['Run "forge find <keyword>" to inspect available items.'],
    };
  }

  const chosen = matches[0];
  const createdItems: CharEquipmentItem[] = [];
  for (let i = 0; i < count; i++) {
    const baseEq =
      chosen.kind === 'saved_build' && chosen.build
        ? savedBuildToEquipment(chosen.build, action !== 'stow', 'free')
        : coreItemToEquipment(chosen.coreItem!, action !== 'stow', 'free');
    const uniqueEq: CharEquipmentItem = {
      ...baseEq,
      id: makeLocalId('eq'),
    };
    createdItems.push(applyCorpsReadinessState(uniqueEq, action));
  }

  const updater = (prev: CorpsCharacter): CorpsCharacter => ({
    ...prev,
    equipment: [...prev.equipment, ...createdItems],
  });

  const nextChar = updater(ctx.activeCharacter);
  const nextDerived = calcCharacter(nextChar);
  const verbLabel = action === 'equip' ? 'Equipped' : action === 'carry' ? 'Carried' : 'Stowed';

  return {
    ok: true,
    command: 'forge',
    summary: `Added ${count}× "${chosen.name}" (${chosen.sourceLabel}) as ${verbLabel} — Carried Mass: ${nextDerived.carriedMassKg.toFixed(2)} kg, Encumbrance: ${nextDerived.encumbrancePenalty}.`,
    details: [
      `Stats: DV ${chosen.dv} | Init ${chosen.init} | RM ${chosen.rm} | AV ${chosen.av} | Mass ${chosen.massKg}kg | Size ${chosen.size} | TL ${chosen.tl} | Cost ${chosen.costCr} Cr`,
      `Assigned state: ${createdItems[0].readiness} (${createdItems[0].slot}).`,
    ],
    mutatedTargetTabId: ctx.activeTabId,
    mutatedTargetName: ctx.activeCharacter.name || 'Active Character',
    updater,
  };
}

// ── PUBLIC DISPATCHER ──────────────────────────────────────────────────────────

export function executeCorpsCommand(
  rawInput: string,
  ctx: CorpsCommandContext
): CorpsCommandResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      command: 'unknown',
      summary: 'Enter a CORPS command (type "help" for syntax).',
      details: [],
    };
  }

  // Strip optional leading slash or bang (e.g. `/dam ...` or `!inv ...`)
  const normalized = trimmed.replace(/^[/!]+/, '').trim();
  const tokens = tokenizeCommand(normalized);
  if (tokens.length === 0) {
    return {
      ok: false,
      command: 'unknown',
      summary: 'Enter a CORPS command (type "help" for syntax).',
      details: [],
    };
  }

  const cmd = tokens[0].toLowerCase();
  const args = tokens.slice(1);

  if (cmd === 'help' || cmd === '?') {
    return runHelpCommand();
  }
  if (cmd === 'damage' || cmd === 'dam') {
    return runDamageCommand(args, ctx);
  }
  if (cmd === 'inventory' || cmd === 'inv') {
    return runInventoryCommand(args, ctx);
  }
  if (cmd === 'forge') {
    return runForgeCommand(args, ctx);
  }

  return {
    ok: false,
    command: 'unknown',
    summary: `Unknown command "${tokens[0]}". Supported CORPS commands: damage (dam), inventory (inv), forge, help.`,
    details: [
      'Examples: dam 8 L 3 ap  |  inv equip 2 knife  |  forge find Beretta',
    ],
  };
}
