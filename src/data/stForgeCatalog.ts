import {
  STArmorItem,
  STEnhancementItem,
  STGearItem,
  STHthWeapon,
  STRangedWeapon,
  makeStId,
} from '../engine/spacetimeMath';
import { CharEquipmentItem } from '../engine/characterMath';
import {
  ST_AMMO_CALIBER_TABLES,
  ST_ARMOR_MATERIALS,
  ST_RENEGADE_DREAMS_ITEMS,
  ST_SPACETIME_ITEMS,
  STForgeCategory,
  STForgeItem,
  STForgeSource,
} from './stForgeCatalogPart1';
import { ST_TIMELORDS_WEAPONS } from './stForgeCatalogTimeLords1';
import { ST_TIMELORDS_ITEMS_PART2 } from './stForgeCatalogTimeLords2';

export type {
  STForgeItem,
  STForgeSource,
  STForgeCategory,
} from './stForgeCatalogPart1';
export { ST_AMMO_CALIBER_TABLES, ST_ARMOR_MATERIALS };

export const ST_FORGE_CATALOG: STForgeItem[] = [
  ...ST_SPACETIME_ITEMS,
  ...ST_RENEGADE_DREAMS_ITEMS,
  ...ST_TIMELORDS_WEAPONS,
  ...ST_TIMELORDS_ITEMS_PART2,
];

export const ST_FORGE_SOURCE_LABELS: Record<STForgeSource | 'ALL', string> = {
  ALL: 'All Books (SpaceTime · Renegade Dreams · TimeLords 2e)',
  SpaceTime: 'SpaceTime (1988)',
  'Renegade Dreams': 'Renegade Dreams',
  'TimeLords 2e': 'TimeLords 2nd Ed.',
};

export const ST_FORGE_CATEGORY_LABELS: Record<STForgeCategory | 'ALL', string> = {
  ALL: 'All Categories',
  firearm_prewar: 'Pre-War Firearms (1M–5M)',
  firearm_postwar: 'Post-War & Hi-Tech Firearms (1F–12F + RD)',
  firearm_tl_pistol: 'TimeLords Civilian Pistols (#1–30)',
  firearm_tl_smg: 'TimeLords Submachineguns (#31–50)',
  firearm_tl_civ_rifle: 'TimeLords Civilian Rifles (#51–60)',
  firearm_tl_mil_rifle: 'TimeLords Military Rifles (#61–70)',
  firearm_tl_shotgun: 'TimeLords Shotguns (#71–80)',
  firearm_tl_mg: 'TimeLords Machine Guns (#81–85)',
  firearm_tl_bp: 'TimeLords Black Powder (#86–100 + Air)',
  firearm_tl_archaic: 'TimeLords Archaic Ranged (#101–115)',
  heavy_weapon: 'Heavy Weapons & Antitank',
  artillery: 'Artillery & Mortars',
  grenade_explosive: 'Grenades, Explosives & Special Ammo',
  melee: 'Melee Weapons & Shields',
  armor: 'Clothing & Armor',
  equipment: 'Equipment & Special Gear',
  cybernetics: 'Cybernetics, Implants & Cyberdecks',
  drug_disease: 'Drugs, Poisons & Diseases',
  vehicle: 'Vehicles',
};

// ── ENHANCED SENSES / ATTRIBUTES CYBERNETIC CUSTOMIZER (SpaceTime p. 18) ────
// Formula: 10 KCr * delta^2; 0.5x Sight Perception; 0.25x other senses; 2x past human limits.

export type STCyberEnhanceKind =
  | 'attribute'
  | 'sight_perception'
  | 'other_sense';

export interface STCyberEnhanceInput {
  targetName: string; // e.g. STR, DEX, CON, Sight PER, Hearing PER
  kind: STCyberEnhanceKind;
  delta: number; // +1..+10
  pastHumanLimit: boolean; // x2 cost
}

export interface STCyberEnhanceResult {
  baseCostCr: number;
  kindMult: number;
  limitMult: number;
  totalCostCr: number;
  formulaLabel: string;
}

export function calcEnhancedCyberCost(inp: STCyberEnhanceInput): STCyberEnhanceResult {
  const delta = Math.max(1, Math.min(15, Math.round(Number(inp.delta) || 1)));
  const baseCostCr = 10000 * delta * delta; // 10 KCr * delta^2
  const kindMult =
    inp.kind === 'sight_perception' ? 0.5 : inp.kind === 'other_sense' ? 0.25 : 1.0;
  const limitMult = inp.pastHumanLimit ? 2.0 : 1.0;
  const totalCostCr = Math.round(baseCostCr * kindMult * limitMult);
  const parts = [`10,000 × ${delta}²`];
  if (kindMult !== 1) parts.push(`× ${kindMult} (${inp.kind === 'sight_perception' ? 'Sight PER' : 'Other Sense'})`);
  if (limitMult !== 1) parts.push('× 2 (Past Human Limit)');
  return {
    baseCostCr,
    kindMult,
    limitMult,
    totalCostCr,
    formulaLabel: `${parts.join(' ')} = ${totalCostCr.toLocaleString()} Cr`,
  };
}

// ── CONVERT STForgeItem TO SPACETIME SHEET PAYLOAD ──────────────────────────

export type STSheetItemTarget =
  | { kind: 'ranged'; item: STRangedWeapon }
  | { kind: 'hth'; item: STHthWeapon }
  | { kind: 'armor'; item: STArmorItem }
  | { kind: 'enhancement'; item: STEnhancementItem }
  | { kind: 'gear'; item: STGearItem };

export function forgeItemToSpaceTimeEntry(it: STForgeItem): STSheetItemTarget {
  if (it.category === 'armor') {
    return {
      kind: 'armor',
      item: {
        id: makeStId('arm'),
        name: it.name,
        locations: it.locations || 'Torso',
        avTotal: it.avTotal ?? 0,
        avBlunt: it.avBlunt ?? 0,
        bpPerLoc: it.bp ?? 10,
        massKg: it.massKg,
        tl: it.tl,
        costCr: it.costCr,
        equipped: true,
        carryState: 'equipped',
        isBallisticCloth: Boolean(it.isBallisticCloth),
        notes: `${it.source} ${it.pageRef} · ${it.notes}`,
      },
    };
  }
  if (it.category === 'melee') {
    return {
      kind: 'hth',
      item: {
        id: makeStId('hth'),
        name: it.name,
        dv: it.dv ?? 6,
        dmgClass: it.dmgClass || 'I',
        ia: it.ia ?? 0,
        init: it.init ?? 0,
        skill: it.skill || 'Melee Weapon',
        massKg: it.massKg,
        size: it.bulkSize,
        lengthM: it.lengthM ?? 0.5,
        tl: it.tl,
        costCr: it.costCr,
        hands: it.hands || '1H',
        av: it.avTotal ?? it.av ?? 6,
        bp: it.bp ?? 6,
        equipped: true,
        carryState: 'equipped',
        notes: `${it.source} ${it.pageRef} · ${it.notes}`,
      },
    };
  }
  if (it.category === 'cybernetics') {
    return {
      kind: 'enhancement',
      item: {
        id: makeStId('enh'),
        name: it.name,
        type: it.name.toLowerCase().includes('deck') ? 'Cyberdeck' : 'Cybernetic Implant',
        costCr: it.costCr,
        apCost: 0,
        spCost: 0,
        notes: `${it.source} ${it.pageRef} · ${it.notes}`,
      },
    };
  }
  if (
    it.category.startsWith('firearm_') ||
    it.category === 'heavy_weapon' ||
    it.category === 'artillery'
  ) {
    return {
      kind: 'ranged',
      item: {
        id: makeStId('rng'),
        name: it.name,
        caliber: it.caliber || 'Std',
        aimRc: it.aimRc ?? 3,
        dmgRc: it.dmgRc ?? 3,
        dv: it.dv ?? 10,
        dmgClass: it.dmgClass || 'II',
        ia: it.ia ?? 0,
        init: it.init ?? 0,
        skill: it.skill || 'Rifle',
        massKg: it.massKg,
        size: it.bulkSize,
        tl: it.tl,
        costCr: it.costCr,
        shots: it.shots ?? 10,
        loaded: it.shots ?? 10,
        act: it.action || 'SA',
        maxShots: it.rof || '4',
        hands: it.hands || '2H',
        clipMassKg: it.clipMassKg ?? Math.round(it.massKg * 0.15 * 100) / 100,
        av: it.avTotal ?? it.av ?? 7,
        bp: it.bp ?? 10,
        equipped: true,
        carryState: 'equipped',
        notes: `${it.source} ${it.pageRef}${it.dvText ? ` · DV ${it.dvText}` : ''} · ${it.notes}`,
      },
    };
  }
  return {
    kind: 'gear',
    item: {
      id: makeStId('gear'),
      name: it.name,
      range: it.rangeText || it.speedText || '',
      capacity: it.capacity || it.clip || '',
      life: it.lifeText || '',
      av: it.avTotal ?? it.av ?? 4,
      bp: it.bp ?? 4,
      massKg: it.massKg,
      size: it.bulkSize,
      tl: it.tl,
      costCr: it.costCr,
      location: it.category === 'vehicle' ? 'Garage' : 'Pack',
      equipped: it.category !== 'vehicle' && it.category !== 'drug_disease',
      carryState: it.category === 'vehicle' ? 'stowed' : 'carried',
      notes: `${it.source} ${it.pageRef}${it.dvText ? ` · ${it.dvText}` : it.avText ? ` · ${it.avText}` : ''} · ${it.notes}`,
    },
  };
}

/** Convert any SpaceTime/TimeLords/Renegade Dreams Forge item into a CORPS 2e CharEquipmentItem */
export function forgeItemToCorpsEquipment(it: STForgeItem): CharEquipmentItem {
  const isWeapon =
    it.category.startsWith('firearm_') ||
    it.category === 'heavy_weapon' ||
    it.category === 'artillery' ||
    it.category === 'melee' ||
    it.category === 'grenade_explosive';
  const isArmor = it.category === 'armor';
  const corpsDv = it.dv ? Math.max(1, Math.floor(it.dv / 3)) : undefined;
  const corpsSoak = it.avTotal ? Math.max(1, Math.round(it.avTotal / 3)) : undefined;
  const corpsBt = it.avBlunt ? Math.max(0, Math.round(it.avBlunt / 3)) : undefined;
  const corpsRm = it.aimRc ? it.aimRc * 2 : 0;

  return {
    id: `stf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    sourceCategory: isArmor ? 'armor' : it.category === 'melee' ? 'melee' : isWeapon ? 'conventional' : it.category === 'vehicle' ? 'vehicle' : 'systems',
    name: `${it.name} [${it.source}]`,
    tl: it.tl,
    massKg: it.massKg,
    costCr: it.costCr,
    chargeTo: 'free',
    equipped: isArmor || isWeapon,
    readiness: isWeapon ? 'drawn' : isArmor ? 'carried' : 'stowed',
    slot: isArmor ? 'torso' : isWeapon ? 'weapon_hand' : 'carried',
    av: corpsSoak ?? 0,
    soak: corpsSoak,
    bt: corpsBt,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 1,
    dvSummary: corpsDv ? `DV ${corpsDv} (3G3 ${it.dv}${it.dmgClass || ''})` : it.dvText || '',
    rm: corpsRm || undefined,
    rmM: corpsRm ? Math.pow(corpsRm + 8, 2) : 0,
    rof: it.rof || '1',
    clip: it.clip,
    initMod: Math.ceil((it.init ?? 0) / 2),
    size: it.massKg < 0.5 ? 0 : it.massKg < 2 ? 1 : it.massKg < 5 ? 2 : 3,
    summaryText: `${it.source} ${it.pageRef} (3G3→CORPS) · ${it.dvText || (it.dv ? `TL DV ${it.dv}${it.dmgClass || ''}` : it.avText || (it.avTotal ? `TL AV ${it.avTotal}/${it.avBlunt ?? 0}` : it.bulkSize))} · ${it.notes}`,
    imageData: '',
    notes: it.notes,
  };
}

export function formatSTForgeItemSpec(it: STForgeItem): string {
  const tokens: string[] = [
    `**${it.name}** (${it.code} · ${it.source} ${it.pageRef} · TL${it.tl})`,
  ];
  const stats: string[] = [];
  if (it.caliber) stats.push(`Cal: ${it.caliber}`);
  if (it.dvText || it.dv !== undefined) stats.push(`DV: ${it.dvText || `${it.dv}${it.dmgClass || ''}`}`);
  if (it.aimRc !== undefined || it.dmgRc !== undefined) stats.push(`RC: ${it.aimRc ?? '—'}/${it.dmgRc ?? '—'}`);
  if (it.ia !== undefined) stats.push(`IA: ${it.ia >= 0 ? `+${it.ia}` : it.ia}`);
  if (it.init !== undefined) stats.push(`Init: ${it.init >= 0 ? `+${it.init}` : it.init}`);
  if (it.skill) stats.push(`Skill: ${it.skill}`);
  if (it.clip) stats.push(`Clip: ${it.clip}`);
  if (it.action) stats.push(`Act: ${it.action}`);
  if (it.rof) stats.push(`ROF: ${it.rof}`);
  if (it.hands) stats.push(`Hands: ${it.hands}`);
  if (it.avText) stats.push(it.avText);
  else if (it.avTotal !== undefined) stats.push(`AV: ${it.avTotal}/${it.avBlunt ?? 0}${it.isBallisticCloth ? ' (BC)' : ''}`);
  else if (it.av !== undefined) stats.push(`AV: ${it.av}`);
  if (it.bp !== undefined) stats.push(`BP: ${it.bp}`);
  if (it.locations) stats.push(`Loc: ${it.locations}`);
  if (it.speedText) stats.push(`Speed: ${it.speedText}`);
  if (it.capacity) stats.push(`Cap: ${it.capacity}`);
  if (it.rangeText) stats.push(`Range: ${it.rangeText}`);
  if (it.lifeText) stats.push(`Life: ${it.lifeText}`);
  stats.push(`Mass: ${it.massKg} kg`, `Bulk: ${it.bulkSize}`, `Cost: ${it.costCr.toLocaleString()} Cr`);
  tokens.push(stats.join(' · '));
  if (it.notes) tokens.push(`Notes: ${it.notes}`);
  return tokens.join('\n');
}
