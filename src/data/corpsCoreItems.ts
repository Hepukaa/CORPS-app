import { parseClipToAmmoState, type ChargeSource, type CharEquipmentItem, type EquipSlot, type HitLocKey } from '../engine/characterMath';

export type CoreItemCategory =
  | 'pistol'
  | 'machine_pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'machinegun'
  | 'heavy'
  | 'archaic'
  | 'melee'
  | 'armor'
  | 'equipment'
  | 'vehicle_lifestyle'
  | 'cyberware';

export type CoreItemSource =
  | 'Core'
  | 'Expansion'
  | 'TimeLords'
  | 'Dreamtime'
  | 'Down in Flames'
  | 'Apocalypse';

export const CORE_ITEM_SOURCE_LABELS: Record<CoreItemSource | 'all', string> = {
  all: 'All Books',
  Core: 'CORPS 2E Core',
  Expansion: 'Rules Expansion',
  TimeLords: 'TimeLords',
  Dreamtime: 'Dreamtime',
  'Down in Flames': 'Down in Flames',
  Apocalypse: 'Apocalypse',
};

export const CORE_ITEM_CATEGORY_LABELS: Record<CoreItemCategory, string> = {
  pistol: 'Pistols',
  machine_pistol: 'Machine Pistols',
  smg: 'Submachineguns',
  shotgun: 'Shotguns',
  rifle: 'Rifles',
  machinegun: 'Machineguns',
  heavy: 'Heavy Weapons',
  archaic: 'Bows, Crossbows & Thrown',
  melee: 'Melee Weapons',
  armor: 'Armor & Shields',
  equipment: 'General Equipment & Foci',
  vehicle_lifestyle: 'Vehicles, Housing & Lifestyle',
  cyberware: 'Cybernetics',
};

export interface CorpsCoreItem {
  id: string;
  category: CoreItemCategory;
  source?: CoreItemSource;
  jumpStability?: 1 | 2 | 3 | 4;
  name: string;
  tl: string;
  caliber?: string;
  dv?: string;
  initMod?: number;
  rm?: number;
  size: number;
  massKg: number;
  extraClipKg?: number;
  rof?: string;
  clip?: string;
  weaponAv?: number;
  costCr: number;
  monthlyCostCr?: number;
  origin?: string;
  // Melee fields
  meleeSkillMod?: number;
  damageType?: string;
  meleeLength?: number;
  meleeHands?: string;
  skillPath?: string;
  // Armor fields
  soak?: number;
  bt?: number;
  hardened?: boolean;
  locArmor?: Partial<Record<HitLocKey, { soak: number; bt: number }>>;
  slot: EquipSlot;
  notes: string;
}

export function getCoreItemSource(item: CorpsCoreItem): CoreItemSource {
  if (item.source) return item.source;
  if (item.category === 'cyberware') return 'Expansion';
  return 'Core';
}

function makeLocArmor(
  locs: HitLocKey[],
  soak: number,
  bt: number
): Partial<Record<HitLocKey, { soak: number; bt: number }>> {
  const out: Partial<Record<HitLocKey, { soak: number; bt: number }>> = {};
  for (const k of locs) out[k] = { soak, bt };
  return out;
}

const ALL_BODY_LOCS: HitLocKey[] = ['head', 'torso', 'lArm', 'rArm', 'abdomen', 'lLeg', 'rLeg', 'wholeBody'];
const TORSO_LOCS: HitLocKey[] = ['torso', 'abdomen'];
const ARM_LOCS: HitLocKey[] = ['lArm', 'rArm'];
const LEG_LOCS: HitLocKey[] = ['lLeg', 'rLeg'];
const BODY_NO_HEAD: HitLocKey[] = ['torso', 'lArm', 'rArm', 'abdomen', 'lLeg', 'rLeg'];

export const CORPS_CORE_ITEMS: CorpsCoreItem[] = [
  // ── PISTOLS (CORPS 2nd Ed p. 128, all 16) ───────────────────────────────────
  { id: 'cr_p_01', category: 'pistol', name: 'Hand cannon', caliber: '12mm', dv: '4', initMod: 1, rm: -1, size: 7, tl: '5', massKg: 2.1, rof: '1', clip: '1i', weaponAv: 9, costCr: 70, origin: 'Germany', slot: 'weapon_hand', notes: 'Early black-powder hand cannon' },
  { id: 'cr_p_02', category: 'pistol', name: 'Cavalry pistol', caliber: '12mm', dv: '5', initMod: 1, rm: 0, size: 5, tl: '6', massKg: 1.5, rof: '1', clip: '1i', weaponAv: 8, costCr: 75, origin: 'Any', slot: 'weapon_hand', notes: 'Flintlock/percussion horse pistol' },
  { id: 'cr_p_03', category: 'pistol', name: 'Derringer', caliber: '11mm', dv: '3', initMod: 2, rm: -1, size: 1, tl: '7', massKg: 0.4, rof: '1', clip: '1i', weaponAv: 7, costCr: 60, origin: 'USA', slot: 'weapon_hand', notes: 'Pocket hideout pistol' },
  { id: 'cr_p_04', category: 'pistol', name: 'Colt 1873', caliber: '.45 Colt', dv: '5', initMod: 1, rm: 1, size: 3, tl: '8-11', massKg: 1.2, rof: '2', clip: '6i', weaponAv: 7, costCr: 160, origin: 'USA', slot: 'weapon_hand', notes: 'Single-action revolver' },
  { id: 'cr_p_05', category: 'pistol', name: 'Government .45', caliber: '.45 ACP', dv: '4', initMod: 1, rm: 1, size: 3, tl: '8-9', massKg: 1.4, extraClipKg: 0.3, rof: '4', clip: '7c', weaponAv: 7, costCr: 280, origin: 'USA', slot: 'weapon_hand', notes: 'M1911 service pistol' },
  { id: 'cr_p_06', category: 'pistol', name: 'Walther P-38', caliber: '9mm', dv: '6', initMod: 1, rm: 2, size: 3, tl: '9-11', massKg: 1.0, extraClipKg: 0.2, rof: '4', clip: '8c', weaponAv: 6, costCr: 660, origin: 'Germany', slot: 'weapon_hand', notes: 'Double-action 9mm military pistol' },
  { id: 'cr_p_07', category: 'pistol', name: "Gov't Longslide", caliber: '.45 ACP', dv: '6', initMod: 1, rm: 2, size: 3, tl: '10-12', massKg: 1.5, extraClipKg: 0.3, rof: '4', clip: '7c', weaponAv: 7, costCr: 690, origin: 'USA', slot: 'weapon_hand', notes: 'Long-barrel match .45' },
  { id: 'cr_p_08', category: 'pistol', name: 'Colt Python', caliber: '.357 Mag', dv: '7', initMod: 1, rm: 2, size: 3, tl: '10-12', massKg: 1.1, rof: '3', clip: '6i', weaponAv: 6, costCr: 395, origin: 'USA', slot: 'weapon_hand', notes: 'Double-action magnum revolver' },
  { id: 'cr_p_09', category: 'pistol', name: 'Beretta 92F', caliber: '9mm', dv: '6', initMod: 1, rm: 2, size: 3, tl: '11-12', massKg: 1.2, extraClipKg: 0.2, rof: '4', clip: '15c', weaponAv: 6, costCr: 720, origin: 'Italy', slot: 'weapon_hand', notes: 'M9 standard service pistol' },
  { id: 'cr_p_10', category: 'pistol', name: 'Calico M-950', caliber: '9mm', dv: '7', initMod: 0, rm: 2, size: 7, tl: '11-12', massKg: 2.6, extraClipKg: 1.6, rof: '4', clip: '100c', weaponAv: 6, costCr: 190, origin: 'USA', slot: 'weapon_hand', notes: 'Helical 100-rd magazine' },
  { id: 'cr_p_11', category: 'pistol', name: 'Grendel P-10', caliber: '9mm short', dv: '4', initMod: 2, rm: -1, size: 2, tl: '11-12', massKg: 0.5, rof: '4', clip: '10i', weaponAv: 4, costCr: 135, origin: 'USA', slot: 'weapon_hand', notes: 'Compact polymer .380 ACP' },
  { id: 'cr_p_12', category: 'pistol', name: 'IMI Eagle', caliber: '.357 Mag', dv: '8', initMod: 1, rm: 2, size: 4, tl: '11-12', massKg: 1.7, extraClipKg: 0.3, rof: '4', clip: '9c', weaponAv: 6, costCr: 860, origin: 'Israel', slot: 'weapon_hand', notes: 'Desert Eagle heavy magnum auto' },
  { id: 'cr_p_13', category: 'pistol', name: 'Glock 19', caliber: '9mm', dv: '6', initMod: 1, rm: 2, size: 3, tl: '12', massKg: 0.9, extraClipKg: 0.3, rof: '4', clip: '17c', weaponAv: 5, costCr: 720, origin: 'Austria', slot: 'weapon_hand', notes: 'Compact polymer service auto' },
  { id: 'cr_p_14', category: 'pistol', name: 'FN P96', caliber: '5.7mm', dv: '8', initMod: 1, rm: 1, size: 3, tl: '12', massKg: 1.1, extraClipKg: 0.2, rof: '4', clip: '25c', weaponAv: 5, costCr: 450, origin: 'Belgium', slot: 'weapon_hand', notes: 'High-velocity PDW pistol' },
  { id: 'cr_p_15', category: 'pistol', name: 'Entires C9', caliber: '4mm railgun', dv: '10', initMod: 1, rm: 1, size: 4, tl: '14', massKg: 1.7, extraClipKg: 0.6, rof: '4', clip: '100c', weaponAv: 4, costCr: 1050, origin: '-', slot: 'weapon_hand', notes: 'TL14 electromagnetic rail pistol' },
  { id: 'cr_p_16', category: 'pistol', name: 'Punisher (impact stun)', caliber: '20mm', dv: '10 (NL stun)', initMod: 1, rm: -1, size: 3, tl: '15', massKg: 1.3, extraClipKg: 0.2, rof: '4', clip: '5c', weaponAv: 4, costCr: 280, origin: '-', slot: 'weapon_hand', notes: 'TL15 20mm non-lethal impact stunner' },

  // ── MACHINE PISTOLS (p. 128, all 7) ─────────────────────────────────────────
  { id: 'cr_mp_01', category: 'machine_pistol', name: 'Vz-61 Skorpion', caliber: '.32 ACP', dv: '4', initMod: 1, rm: 1, size: 4, tl: '10-11', massKg: 2.0, extraClipKg: 0.4, rof: '20', clip: '20c', weaponAv: 5, costCr: 360, origin: 'Czech.', slot: 'weapon_hand', notes: 'Folding stock Size 4(7)' },
  { id: 'cr_mp_02', category: 'machine_pistol', name: 'Beretta 93R', caliber: '9mm', dv: '7', initMod: 0, rm: 2, size: 3, tl: '11-12', massKg: 1.2, extraClipKg: 0.3, rof: '6', clip: '20c', weaponAv: 6, costCr: 1130, origin: 'Italy', slot: 'weapon_hand', notes: '3-rd burst; Size 3(6) w/ stock' },
  { id: 'cr_mp_03', category: 'machine_pistol', name: 'MAC-10', caliber: '9mm', dv: '7', initMod: 1, rm: 0, size: 5, tl: '11-12', massKg: 3.5, extraClipKg: 0.6, rof: '18', clip: '32c', weaponAv: 6, costCr: 245, origin: 'USA', slot: 'weapon_hand', notes: 'Size 5(8) w/ wire stock' },
  { id: 'cr_mp_04', category: 'machine_pistol', name: 'MAC-11', caliber: '9mm short', dv: '5', initMod: 1, rm: 0, size: 5, tl: '11-12', massKg: 2.1, extraClipKg: 0.5, rof: '20', clip: '32c', weaponAv: 5, costCr: 190, origin: 'USA', slot: 'weapon_hand', notes: 'Size 5(8) w/ wire stock' },
  { id: 'cr_mp_05', category: 'machine_pistol', name: 'Ares FMG', caliber: '9mm', dv: '7', initMod: 0, rm: 1, size: 3, tl: '12', massKg: 2.2, extraClipKg: 0.3, rof: '11', clip: '20c', weaponAv: 5, costCr: 510, origin: 'USA', slot: 'weapon_hand', notes: 'Folding machine gun; Size 3(7)' },
  { id: 'cr_mp_06', category: 'machine_pistol', name: 'PolSci CQuel (stun)', caliber: '5mm', dv: '5 (NL stun)', initMod: 2, rm: 0, size: 1, tl: '13', massKg: 0.6, extraClipKg: 0.1, rof: '12', clip: '300c', weaponAv: 2, costCr: 1100, origin: '-', slot: 'weapon_hand', notes: 'TL13 rapid-fire stunner' },
  { id: 'cr_mp_07', category: 'machine_pistol', name: 'Synerg 12/2 (+1 to hit)', caliber: '12mm', dv: '16', initMod: 1, rm: 2, size: 5, tl: '14', massKg: 2.0, extraClipKg: 0.2, rof: '6', clip: '15c', weaponAv: 4, costCr: 900, origin: '-', slot: 'weapon_hand', notes: 'TL14 smart-aimed (+1 to hit)' },

  // ── SUBMACHINEGUNS (p. 128, all 9) ──────────────────────────────────────────
  { id: 'cr_smg_01', category: 'smg', name: 'Sten', caliber: '9mm', dv: '6', initMod: 0, rm: 0, size: 10, tl: '9', massKg: 3.5, extraClipKg: 0.7, rof: '9', clip: '32c', weaponAv: 7, costCr: 110, origin: 'England', slot: 'weapon_hand', notes: 'WWII stamped-steel SMG' },
  { id: 'cr_smg_02', category: 'smg', name: 'Thompson', caliber: '.45 ACP', dv: '6', initMod: -1, rm: 2, size: 11, tl: '9-12', massKg: 7.2, extraClipKg: 2.3, rof: '12', clip: '50c', weaponAv: 6, costCr: 430, origin: 'USA', slot: 'weapon_hand', notes: 'Drum mag; Size 11(14)' },
  { id: 'cr_smg_03', category: 'smg', name: 'Uzi', caliber: '9mm', dv: '7', initMod: 0, rm: 2, size: 8, tl: '10-12', massKg: 4.1, extraClipKg: 0.6, rof: '10', clip: '32c', weaponAv: 6, costCr: 270, origin: 'Israel', slot: 'weapon_hand', notes: 'Folding stock Size 8(11)' },
  { id: 'cr_smg_04', category: 'smg', name: 'Beretta 12S', caliber: '9mm', dv: '7', initMod: 0, rm: 2, size: 8, tl: '10-11', massKg: 3.8, extraClipKg: 0.6, rof: '9', clip: '32c', weaponAv: 6, costCr: 245, origin: 'Italy', slot: 'weapon_hand', notes: 'Size 8(11) w/ stock' },
  { id: 'cr_smg_05', category: 'smg', name: 'Ilarco 180', caliber: '.22LR', dv: '5', initMod: 0, rm: 3, size: 14, tl: '11-12', massKg: 4.3, extraClipKg: 0.9, rof: '20', clip: '165c', weaponAv: 6, costCr: 410, origin: 'USA', slot: 'weapon_hand', notes: 'American-180 high-ROF swarm drum' },
  { id: 'cr_smg_06', category: 'smg', name: 'Spectre', caliber: '9mm', dv: '6', initMod: 0, rm: 2, size: 5, tl: '11-12', massKg: 3.6, extraClipKg: 0.7, rof: '14', clip: '50c', weaponAv: 6, costCr: 470, origin: 'Italy', slot: 'weapon_hand', notes: 'Quad-stack 50-rd; Size 5(8)' },
  { id: 'cr_smg_07', category: 'smg', name: 'Reaper', caliber: '10mm', dv: '5(+1)', initMod: 1, rm: 3, size: 5, tl: '12', massKg: 3.0, extraClipKg: 0.7, rof: '10', clip: '40c', weaponAv: 6, costCr: 1300, origin: 'Italy', slot: 'weapon_hand', notes: 'Size 5(8); 10mm tactical SMG' },
  { id: 'cr_smg_08', category: 'smg', name: 'FN P-90', caliber: '5.7mm', dv: '9', initMod: 1, rm: 3, size: 7, tl: '12', massKg: 3.2, extraClipKg: 0.4, rof: '15', clip: '50c', weaponAv: 5, costCr: 320, origin: 'Belgium', slot: 'weapon_hand', notes: 'Bullpup top-fed PDW' },
  { id: 'cr_smg_09', category: 'smg', name: 'Sauer-Bosk (+1 to hit)', caliber: '3mm rail', dv: '16', initMod: 1, rm: 3, size: 8, tl: '15', massKg: 3.0, extraClipKg: 1.0, rof: '10', clip: '100c', weaponAv: 4, costCr: 1750, origin: '-', slot: 'weapon_hand', notes: 'TL15 3mm rail SMG (+1 to hit)' },

  // ── SHOTGUNS (Civilian p. 128 [5] + Military p. 129 [3] = all 8) ───────────
  { id: 'cr_sg_01', category: 'shotgun', name: 'Blunderbuss', caliber: '12ga', dv: '8 (Slug) / 3(+0) 00 Buck', initMod: 0, rm: 0, size: 9, tl: '6-7', massKg: 2.6, rof: '1', clip: '1i', weaponAv: 10, costCr: 55, origin: 'Any', slot: 'weapon_hand', notes: '00 Buck: DV 3(+0), RM 0' },
  { id: 'cr_sg_02', category: 'shotgun', name: 'Winchester 1901', caliber: '10ga', dv: '10 (Slug) / 3(+1) 00 Buck', initMod: 0, rm: 2, size: 15, tl: '8-9', massKg: 4.1, rof: '1', clip: '5i', weaponAv: 9, costCr: 195, origin: 'USA', slot: 'weapon_hand', notes: 'Lever-action 10ga; 00 Buck: DV 3(+1), RM 1' },
  { id: 'cr_sg_03', category: 'shotgun', name: 'Remington 870', caliber: '12ga', dv: '10 (Slug) / 4(+0) 00 Buck', initMod: 0, rm: 2, size: 13, tl: '10-12', massKg: 4.1, rof: '2', clip: '7i', weaponAv: 8, costCr: 410, origin: 'USA', slot: 'weapon_hand', notes: 'Pump-action; 00 Buck: DV 4(+0), RM 1' },
  { id: 'cr_sg_04', category: 'shotgun', name: 'SPAS 12', caliber: '12ga', dv: '11 (Slug) / 4(+0) 00 Buck', initMod: 0, rm: 2, size: 13, tl: '11-12', massKg: 4.8, rof: '4', clip: '7i', weaponAv: 7, costCr: 635, origin: 'Italy', slot: 'weapon_hand', notes: 'Dual pump/semi; 00 Buck: DV 4(+0), RM 1' },
  { id: 'cr_sg_05', category: 'shotgun', name: 'Striker', caliber: '12ga', dv: '10 (Slug) / 4(+0) 00 Buck', initMod: 0, rm: 1, size: 14, tl: '11-12', massKg: 5.0, rof: '2', clip: '12i', weaponAv: 7, costCr: 145, origin: 'S.Africa', slot: 'weapon_hand', notes: 'Revolving cylinder; 00 Buck: DV 4(+0), RM 1' },
  { id: 'cr_sg_06', category: 'shotgun', name: 'USAS-12', caliber: '12ga', dv: '11 (Slug) / 4(+0) 00 Buck', initMod: -1, rm: 1, size: 16, tl: '11-12', massKg: 6.5, extraClipKg: 2.0, rof: '6', clip: '28c', weaponAv: 7, costCr: 1200, origin: 'USA', slot: 'weapon_hand', notes: 'Full-auto military shotgun; 00 Buck: DV 4(+0), RM 1' },
  { id: 'cr_sg_07', category: 'shotgun', name: 'Witness Protection', caliber: '12ga', dv: '10 (Slug) / 4(+0) 00 Buck', initMod: 0, rm: 1, size: 7, tl: '11-12', massKg: 2.1, rof: '1', clip: '3i', weaponAv: 7, costCr: 500, origin: 'USA', slot: 'weapon_hand', notes: 'Short-barrel concealable 12ga; 00 Buck: DV 4(+0), RM 1' },
  { id: 'cr_sg_08', category: 'shotgun', name: 'Eisensturm (+1 to hit)', caliber: '16mm', dv: '18 (Slug) / 8(+0) Flechette', initMod: 0, rm: 2, size: 10, tl: '14', massKg: 3.8, extraClipKg: 0.9, rof: '6', clip: '50c', weaponAv: 5, costCr: 655, origin: '-', slot: 'weapon_hand', notes: 'TL14 combat shotgun; Flechette: DV 8(+0), RM 2, 4.5kg (1.5kg clip)' },

  // ── RIFLES (Civilian [8] + Military [14] = all 22, p. 129) ──────────────────
  { id: 'cr_rf_01', category: 'rifle', name: 'Matchlock musket', caliber: '16mm', dv: '8', initMod: -1, rm: 1, size: 16, tl: '5', massKg: 6.1, rof: '1', clip: '1i', weaponAv: 11, costCr: 120, origin: 'Any', slot: 'weapon_hand', notes: 'Civilian/archaic smoothbore' },
  { id: 'cr_rf_02', category: 'rifle', name: 'Kentucky Rifle', caliber: '12mm', dv: '10', initMod: 0, rm: 3, size: 17, tl: '6-7', massKg: 4.1, rof: '1', clip: '1i', weaponAv: 10, costCr: 140, origin: 'USA', slot: 'weapon_hand', notes: 'Long-barrel black-powder rifle' },
  { id: 'cr_rf_03', category: 'rifle', name: 'Sharps 1874', caliber: '.50-70', dv: '12', initMod: 0, rm: 2, size: 15, tl: '8', massKg: 4.0, rof: '1', clip: '1i', weaponAv: 9, costCr: 180, origin: 'USA', slot: 'weapon_hand', notes: 'Falling-block buffalo rifle' },
  { id: 'cr_rf_04', category: 'rifle', name: 'Weatherby Mk.V', caliber: '.460 Mag', dv: '26', initMod: 0, rm: 5, size: 15, tl: '10-12', massKg: 4.8, rof: '1', clip: '2i', weaponAv: 9, costCr: 1980, origin: 'USA', slot: 'weapon_hand', notes: 'Big-game safari bolt rifle' },
  { id: 'cr_rf_05', category: 'rifle', name: 'Ruger 10/22', caliber: '.22LR', dv: '6', initMod: 0, rm: 2, size: 13, tl: '11-12', massKg: 2.5, extraClipKg: 0.2, rof: '4', clip: '50c', weaponAv: 5, costCr: 165, origin: 'USA', slot: 'weapon_hand', notes: 'Light civilian rimfire rifle' },
  { id: 'cr_rf_06', category: 'rifle', name: 'Ruger Mini-14', caliber: '5.56mm', dv: '16', initMod: 0, rm: 4, size: 13, tl: '11-12', massKg: 3.3, extraClipKg: 0.4, rof: '4', clip: '30c', weaponAv: 7, costCr: 600, origin: 'USA', slot: 'weapon_hand', notes: 'Semi-auto ranch/police carbine' },
  { id: 'cr_rf_07', category: 'rifle', name: 'Browning M78', caliber: '6mm', dv: '20', initMod: 0, rm: 5, size: 13, tl: '11-12', massKg: 3.9, rof: '1', clip: '1i', weaponAv: 7, costCr: 820, origin: 'USA', slot: 'weapon_hand', notes: 'Single-shot precision hunting rifle' },
  { id: 'cr_rf_08', category: 'rifle', name: 'Remington BR7', caliber: '7mm/c', dv: '21', initMod: 0, rm: 5, size: 10, tl: '13', massKg: 4.0, extraClipKg: 0.2, rof: '4', clip: '10c', weaponAv: 6, costCr: 1890, origin: 'USA', slot: 'weapon_hand', notes: 'TL13 caseless civilian sporting rifle' },
  { id: 'cr_rf_09', category: 'rifle', name: 'M-14', caliber: '7.62mm', dv: '17', initMod: -1, rm: 4, size: 15, tl: '9-12', massKg: 5.1, extraClipKg: 0.7, rof: '11', clip: '20c', weaponAv: 8, costCr: 800, origin: 'USA', slot: 'weapon_hand', notes: 'Military battle rifle' },
  { id: 'cr_rf_10', category: 'rifle', name: 'Colt M-16A3', caliber: '5.56mm', dv: '16', initMod: 0, rm: 4, size: 14, tl: '11-12', massKg: 3.9, extraClipKg: 0.5, rof: '6', clip: '30c', weaponAv: 6, costCr: 870, origin: 'USA', slot: 'weapon_hand', notes: 'Standard military assault rifle' },
  { id: 'cr_rf_11', category: 'rifle', name: 'Ultimax 100', caliber: '5.56mm', dv: '16', initMod: -1, rm: 4, size: 16, tl: '11-12', massKg: 6.2, extraClipKg: 1.8, rof: '9', clip: '100c', weaponAv: 6, costCr: 750, origin: 'Singapore', slot: 'weapon_hand', notes: 'Constant-recoil squad automatic' },
  { id: 'cr_rf_12', category: 'rifle', name: 'Steyr AUG', caliber: '5.56mm', dv: '16', initMod: 0, rm: 4, size: 10, tl: '11-12', massKg: 4.0, extraClipKg: 0.7, rof: '11', clip: '42c', weaponAv: 6, costCr: 750, origin: 'Austria', slot: 'weapon_hand', notes: 'Bullpup assault rifle' },
  { id: 'cr_rf_13', category: 'rifle', name: 'H&K G3A3', caliber: '7.62mm', dv: '18', initMod: 0, rm: 4, size: 13, tl: '11-12', massKg: 5.2, extraClipKg: 0.8, rof: '10', clip: '20c', weaponAv: 8, costCr: 910, origin: 'Germany', slot: 'weapon_hand', notes: 'Roller-delayed 7.62 NATO battle rifle' },
  { id: 'cr_rf_14', category: 'rifle', name: 'FN-FAL', caliber: '7.62mm', dv: '17', initMod: 0, rm: 5, size: 15, tl: '10-12', massKg: 5.0, extraClipKg: 0.8, rof: '11', clip: '20c', weaponAv: 8, costCr: 860, origin: 'Belgium', slot: 'weapon_hand', notes: 'Classic 7.62 NATO battle rifle' },
  { id: 'cr_rf_15', category: 'rifle', name: 'H&K G-11', caliber: '4.73mm/c', dv: '15', initMod: 0, rm: 4, size: 10, tl: '12', massKg: 4.3, extraClipKg: 0.4, rof: '10', clip: '50c', weaponAv: 6, costCr: 900, origin: 'Germany', slot: 'weapon_hand', notes: 'Caseless hyper-burst rifle' },
  { id: 'cr_rf_16', category: 'rifle', name: 'AK-47', caliber: '7.62mm', dv: '14', initMod: 0, rm: 3, size: 10, tl: '10-12', massKg: 5.3, extraClipKg: 0.9, rof: '10', clip: '30c', weaponAv: 8, costCr: 400, origin: 'CIS', slot: 'weapon_hand', notes: 'Size 10(13) w/ folding stock' },
  { id: 'cr_rf_17', category: 'rifle', name: 'AK-74', caliber: '5.56mm', dv: '14', initMod: 0, rm: 3, size: 14, tl: '11-12', massKg: 4.2, extraClipKg: 0.6, rof: '11', clip: '30c', weaponAv: 6, costCr: 300, origin: 'CIS', slot: 'weapon_hand', notes: '5.45/5.56mm service rifle' },
  { id: 'cr_rf_18', category: 'rifle', name: 'Walther WA2000', caliber: '.300 Mag', dv: '23', initMod: -1, rm: 6, size: 16, tl: '11-12', massKg: 8.3, extraClipKg: 0.4, rof: '4', clip: '6c', weaponAv: 8, costCr: 4430, origin: 'Germany', slot: 'weapon_hand', notes: 'Precision semi-auto bullpup sniper' },
  { id: 'cr_rf_19', category: 'rifle', name: 'H&K OICW', caliber: '5.56mm + 20mm HE', dv: '16 / 2E (20mm)', initMod: -1, rm: 4, size: 16, tl: '12', massKg: 7.3, extraClipKg: 0.5, rof: '6 / 1', clip: '30c + 6c', weaponAv: 6, costCr: 14000, origin: 'USA', slot: 'weapon_hand', notes: 'Dual 5.56mm (30c) + 20mm airburst 2E (ROF 1, 6c, 0.5kg)' },
  { id: 'cr_rf_20', category: 'rifle', name: 'Kalashnikov AK-9', caliber: '7mm', dv: '20', initMod: 0, rm: 3, size: 10, tl: '12', massKg: 6.5, extraClipKg: 1.1, rof: '10', clip: '70c', weaponAv: 6, costCr: 550, origin: 'CIS', slot: 'weapon_hand', notes: 'Heavy 7mm military assault rifle' },
  { id: 'cr_rf_21', category: 'rifle', name: 'Aratech 7c', caliber: '7mm/c', dv: '21', initMod: 0, rm: 4, size: 9, tl: '13', massKg: 4.2, extraClipKg: 0.6, rof: '10', clip: '50c', weaponAv: 6, costCr: 1160, origin: '-', slot: 'weapon_hand', notes: 'TL13 compact caseless military rifle' },
  { id: 'cr_rf_22', category: 'rifle', name: 'Novafire II', caliber: '7mm laser', dv: '34', initMod: 0, rm: 4, size: 9, tl: '15', massKg: 7.3, extraClipKg: 4.0, rof: '10', clip: '50c', weaponAv: 3, costCr: 7000, origin: '-', slot: 'weapon_hand', notes: 'TL15 military pulse laser rifle' },

  // ── MACHINEGUNS (p. 129, all 6) ─────────────────────────────────────────────
  { id: 'cr_mg_01', category: 'machinegun', name: '.45/70 Gatling', caliber: '.45-70', dv: '11', initMod: -2, rm: 3, size: 18, tl: '8', massKg: 38.1, extraClipKg: 7.2, rof: '10', clip: '200e', weaponAv: 8, costCr: 970, origin: 'USA', slot: 'stowed', notes: 'Hand-cranked rotary gun' },
  { id: 'cr_mg_02', category: 'machinegun', name: 'Lewis Gun', caliber: '.303', dv: '17', initMod: -1, rm: 4, size: 18, tl: '8-9', massKg: 11.8, extraClipKg: 1.3, rof: '9', clip: '40c', weaponAv: 9, costCr: 800, origin: 'England', slot: 'weapon_hand', notes: 'WWI pan-fed light MG' },
  { id: 'cr_mg_03', category: 'machinegun', name: 'MG-34', caliber: '7.92mm', dv: '19', initMod: -1, rm: 4, size: 18, tl: '9-10', massKg: 18.0, extraClipKg: 6.0, rof: '15', clip: '200e', weaponAv: 8, costCr: 1040, origin: 'Germany', slot: 'weapon_hand', notes: 'Belt-fed general purpose MG' },
  { id: 'cr_mg_04', category: 'machinegun', name: 'M60 LMG', caliber: '7.62mm', dv: '19', initMod: -1, rm: 4, size: 18, tl: '10-11', massKg: 16.3, extraClipKg: 5.8, rof: '9', clip: '200e', weaponAv: 8, costCr: 970, origin: 'USA', slot: 'weapon_hand', notes: 'Belt-fed 7.62 NATO GPMG' },
  { id: 'cr_mg_05', category: 'machinegun', name: 'Browning M2', caliber: '12.7mm', dv: '36', initMod: -2, rm: 10, size: 36, tl: '9-12', massKg: 60.0, extraClipKg: 20.0, rof: '10', clip: '200e', weaponAv: 10, costCr: 2500, origin: 'USA', slot: 'stowed', notes: '.50 BMG heavy machinegun (mount/tripod)' },
  { id: 'cr_mg_06', category: 'machinegun', name: 'Maskei 15mm', caliber: '15mm', dv: '69', initMod: -3, rm: 6, size: 27, tl: '13', massKg: 81.5, extraClipKg: 63.7, rof: '10', clip: '200e', weaponAv: 9, costCr: 4330, origin: 'USA', slot: 'stowed', notes: 'TL13 anti-materiel heavy autocannon/MG' },

  // ── HEAVY WEAPONS (p. 129, all 5) ───────────────────────────────────────────
  { id: 'cr_hw_01', category: 'heavy', name: 'RPG-7', caliber: '85mm', dv: '427/7E', initMod: -1, rm: 1, size: 14, tl: '10-11', massKg: 9.3, extraClipKg: 2.3, rof: '1', clip: '1i', weaponAv: 7, costCr: 135, origin: 'CIS', slot: 'weapon_hand', notes: 'HEAT shaped-charge (427 AP) / 7E blast' },
  { id: 'cr_hw_02', category: 'heavy', name: 'LAW 80', caliber: '94mm', dv: '513/8E', initMod: -1, rm: 2, size: 19, tl: '11-12', massKg: 8.8, rof: '1', clip: '1-shot', weaponAv: 5, costCr: 250, origin: 'England', slot: 'weapon_hand', notes: 'Disposable AT launcher (513 AP / 8E)' },
  { id: 'cr_hw_03', category: 'heavy', name: 'Stinger (skill 1)', caliber: '70mm', dv: '22E', initMod: -2, rm: 7, size: 22, tl: '11', massKg: 18.3, extraClipKg: 13.4, rof: '1', clip: '1i', weaponAv: 8, costCr: 2000, origin: 'USA', slot: 'weapon_hand', notes: 'IR-homing MANPADS (inherent skill 1)' },
  { id: 'cr_hw_04', category: 'heavy', name: 'Oerlikon KAA (AP)', caliber: '20mm', dv: '57', initMod: -3, rm: 26, size: 36, tl: '11', massKg: 109.0, extraClipKg: 21.0, rof: '17', clip: '50c', weaponAv: 11, costCr: 7820, origin: 'Switz.', slot: 'stowed', notes: 'Mounted 20mm AP autocannon' },
  { id: 'cr_hw_05', category: 'heavy', name: 'Tronskaal (skill 1)', caliber: '95mm', dv: '590/9E', initMod: -1, rm: 4, size: 12, tl: '14', massKg: 7.1, rof: '1', clip: '1-shot', weaponAv: 6, costCr: 650, origin: '-', slot: 'weapon_hand', notes: 'TL14 guided AT missile (inherent skill 1)' },

  // ── ARCHAIC BOWS & CROSSBOWS (p. 129, all 5) ────────────────────────────────
  { id: 'cr_ar_01', category: 'archaic', name: 'Bow (STR 4)', dv: '2', initMod: 1, rm: 2, size: 9, tl: '5', massKg: 0.9, extraClipKg: 0.1, rof: '1', clip: '1i', weaponAv: 4, costCr: 60, origin: 'Any', slot: 'weapon_hand', notes: 'Hold ready 10s +10s/extra STR' },
  { id: 'cr_ar_02', category: 'archaic', name: 'Bow (STR 5)', dv: '3', initMod: 1, rm: 2, size: 9, tl: '5', massKg: 1.2, extraClipKg: 0.1, rof: '1', clip: '1i', weaponAv: 4, costCr: 75, origin: 'Any', slot: 'weapon_hand', notes: 'Hold ready 10s +10s/extra STR' },
  { id: 'cr_ar_03', category: 'archaic', name: 'Bow (STR 6)', dv: '4', initMod: 0, rm: 2, size: 9, tl: '5', massKg: 1.5, extraClipKg: 0.1, rof: '1', clip: '1i', weaponAv: 4, costCr: 100, origin: 'Any', slot: 'weapon_hand', notes: 'Hold ready 10s +10s/extra STR' },
  { id: 'cr_ar_04', category: 'archaic', name: 'Crossbow (STR 8, TL5)', dv: '8', initMod: -1, rm: 3, size: 13, tl: '5', massKg: 3.2, extraClipKg: 0.05, rof: '1', clip: '1i', weaponAv: 4, costCr: 360, origin: 'Any', slot: 'weapon_hand', notes: 'Reload Diff STR+3 (11) using extra time' },
  { id: 'cr_ar_05', category: 'archaic', name: 'Crossbow (STR 8, TL10)', dv: '8', initMod: 0, rm: 3, size: 13, tl: '10', massKg: 2.2, extraClipKg: 0.05, rof: '1', clip: '1i', weaponAv: 3, costCr: 360, origin: 'Any', slot: 'weapon_hand', notes: 'Modern compound crossbow; reload Diff 11' },

  // ── MELEE WEAPONS (CORPS 2nd Ed p. 130, all 15) ─────────────────────────────
  { id: 'cr_ml_01', category: 'melee', name: 'Small knife', meleeSkillMod: -1, damageType: 'Lethal (c/p)', dv: '+0/+0', initMod: 0, meleeLength: 2, meleeHands: '1H', size: 0, tl: '6', massKg: 0.1, skillPath: 'Melee / Knife', weaponAv: 4, costCr: 5, origin: 'Any', slot: 'weapon_hand', notes: 'Init +0/+0, Skill -1' },
  { id: 'cr_ml_02', category: 'melee', name: 'Hunting knife', meleeSkillMod: 0, damageType: 'Lethal (c/p)', dv: '+1/+0', initMod: 0, meleeLength: 2, meleeHands: '1H', size: 1, tl: '3', massKg: 0.3, skillPath: 'Melee / Knife', weaponAv: 4, costCr: 35, origin: 'Any', slot: 'weapon_hand', notes: 'Init +0/+0, Skill +0' },
  { id: 'cr_ml_03', category: 'melee', name: 'Short sword', meleeSkillMod: 0, damageType: 'Lethal (c/p)', dv: '+2/+2', initMod: -2, meleeLength: 4, meleeHands: '1H', size: 4, tl: '3', massKg: 1.1, skillPath: 'Melee / Sword', weaponAv: 10, costCr: 145, origin: 'Any', slot: 'weapon_hand', notes: 'Init -2(cut)/-1(thrust)' },
  { id: 'cr_ml_04', category: 'melee', name: 'Broadsword', meleeSkillMod: 0, damageType: 'Lethal (c/p)', dv: '+3/+2', initMod: -2, meleeLength: 4, meleeHands: '1H', size: 5, tl: '3', massKg: 1.6, skillPath: 'Melee / Sword', weaponAv: 10, costCr: 195, origin: 'Any', slot: 'weapon_hand', notes: 'Init -2/-2' },
  { id: 'cr_ml_05', category: 'melee', name: 'Katana', meleeSkillMod: 1, damageType: 'Lethal (c/p)', dv: '+3/+2', initMod: -2, meleeLength: 4, meleeHands: '1H/2H', size: 6, tl: '4', massKg: 1.3, skillPath: 'Melee / Sword', weaponAv: 10, costCr: 1750, origin: 'Japan', slot: 'weapon_hand', notes: 'Skill +1; Init -2(cut)/-1(thrust)' },
  { id: 'cr_ml_06', category: 'melee', name: 'Greatsword', meleeSkillMod: 0, damageType: 'Lethal (c/p)', dv: '+4/+4', initMod: -3, meleeLength: 5, meleeHands: '2H', size: 13, tl: '4', massKg: 3.6, skillPath: 'Melee / Sword', weaponAv: 11, costCr: 450, origin: 'Any', slot: 'weapon_hand', notes: 'Two-handed; Init -3/-3' },
  { id: 'cr_ml_07', category: 'melee', name: 'Epee', meleeSkillMod: 0, damageType: 'Lethal (c/p)', dv: '+0/+1', initMod: -1, meleeLength: 4, meleeHands: '1H', size: 4, tl: '5', massKg: 0.5, skillPath: 'Melee / Sword', weaponAv: 4, costCr: 80, origin: 'Any', slot: 'weapon_hand', notes: 'Fencing rapier/epee; Init -1/-1' },
  { id: 'cr_ml_08', category: 'melee', name: 'Hand ax', meleeSkillMod: -1, damageType: 'Lethal (c)', dv: '+2', initMod: -1, meleeLength: 3, meleeHands: '1H', size: 4, tl: '3', massKg: 0.7, skillPath: 'Melee / Ax', weaponAv: 8, costCr: 30, origin: 'Any', slot: 'weapon_hand', notes: 'AV 8(head)/2(haft)' },
  { id: 'cr_ml_09', category: 'melee', name: 'Battle ax', meleeSkillMod: 0, damageType: 'Lethal (c)', dv: '+3', initMod: -3, meleeLength: 4, meleeHands: '1H/2H', size: 7, tl: '3', massKg: 2.0, skillPath: 'Melee / Ax', weaponAv: 14, costCr: 255, origin: 'Any', slot: 'weapon_hand', notes: 'AV 14(head)/7(haft)' },
  { id: 'cr_ml_10', category: 'melee', name: 'Mace', meleeSkillMod: 0, damageType: 'Lethal (b/p)', dv: '+3/+3', initMod: -2, meleeLength: 4, meleeHands: '1H', size: 4, tl: '3', massKg: 1.6, skillPath: 'Melee / Club', weaponAv: 11, costCr: 195, origin: 'Any', slot: 'weapon_hand', notes: 'AV 11(head)/6(haft)' },
  { id: 'cr_ml_11', category: 'melee', name: 'War hammer', meleeSkillMod: 0, damageType: 'Lethal (b/p)', dv: '+2/+2', initMod: -2, meleeLength: 4, meleeHands: '1H', size: 5, tl: '4', massKg: 1.0, skillPath: 'Melee / Club', weaponAv: 10, costCr: 225, origin: 'Any', slot: 'weapon_hand', notes: 'AV 10(head)/5(haft)' },
  { id: 'cr_ml_12', category: 'melee', name: 'Billy club', meleeSkillMod: 0, damageType: 'Comb (b)', dv: '+1', initMod: -1, meleeLength: 4, meleeHands: '1H', size: 3, tl: '3', massKg: 0.3, skillPath: 'Melee / Club', weaponAv: 2, costCr: 65, origin: 'Any', slot: 'weapon_hand', notes: 'Police baton / nightstick' },
  { id: 'cr_ml_13', category: 'melee', name: 'Large wrench', meleeSkillMod: -1, damageType: 'Comb (b)', dv: '+2', initMod: -3, meleeLength: 4, meleeHands: '1H/2H', size: 9, tl: '5', massKg: 5.0, skillPath: 'Melee / Club', weaponAv: 14, costCr: 30, origin: 'Any', slot: 'weapon_hand', notes: 'Improvised heavy pipe wrench' },
  { id: 'cr_ml_14', category: 'melee', name: 'Brass knuckles', meleeSkillMod: 0, damageType: 'Comb (b)', dv: '+0', initMod: 0, meleeLength: 1, meleeHands: '1H', size: 1, tl: '4', massKg: 0.3, skillPath: 'Unarmed / Punch', weaponAv: 4, costCr: 20, origin: 'Any', slot: 'weapon_hand', notes: 'Converts punch to Combination damage' },
  { id: 'cr_ml_15', category: 'melee', name: 'Sap glove', meleeSkillMod: 0, damageType: 'Non-Lethal (b)', dv: '+1', initMod: 0, meleeLength: 1, meleeHands: '1H', size: 1, tl: '8', massKg: 0.3, skillPath: 'Unarmed / Punch', weaponAv: 2, costCr: 30, origin: 'Any', slot: 'weapon_hand', notes: 'Lead-weighted non-lethal punch glove' },

  // ── ARMOR (CORPS 2nd Ed p. 130, all 16 armors + piecewise) ──────────────────
  { id: 'cr_ar_001', category: 'armor', name: 'Heavy clothing (Full)', tl: '2+', soak: 0, bt: 1, locArmor: makeLocArmor(BODY_NO_HEAD, 0, 1), massKg: 1.2, size: 0, costCr: 80, slot: 'full_suit', notes: 'All but face & hands; thrust/puncture count as AP' },
  { id: 'cr_ar_001t', category: 'armor', name: 'Heavy clothing (Torso)', tl: '2+', soak: 0, bt: 1, locArmor: makeLocArmor(TORSO_LOCS, 0, 1), massKg: 0.3, size: 0, costCr: 20, slot: 'torso', notes: 'Torso only; thrust/puncture AP' },
  { id: 'cr_ar_001a', category: 'armor', name: 'Heavy clothing (Arms)', tl: '2+', soak: 0, bt: 1, locArmor: makeLocArmor(ARM_LOCS, 0, 1), massKg: 0.3, size: 0, costCr: 25, slot: 'arms', notes: 'Arms only; thrust/puncture AP' },
  { id: 'cr_ar_001l', category: 'armor', name: 'Heavy clothing (Legs)', tl: '2+', soak: 0, bt: 1, locArmor: makeLocArmor(LEG_LOCS, 0, 1), massKg: 0.4, size: 0, costCr: 30, slot: 'legs', notes: 'Legs only; thrust/puncture AP' },
  { id: 'cr_ar_002', category: 'armor', name: 'Padded cloth (Full)', tl: '3+', soak: 1, bt: 2, locArmor: makeLocArmor(ALL_BODY_LOCS, 1, 2), massKg: 6.2, size: 0, costCr: 120, slot: 'full_suit', notes: 'All but face; thrust/puncture count as AP' },
  { id: 'cr_ar_002t', category: 'armor', name: 'Padded cloth (Torso)', tl: '3+', soak: 1, bt: 2, locArmor: makeLocArmor(TORSO_LOCS, 1, 2), massKg: 1.5, size: 12, costCr: 30, slot: 'torso', notes: 'Torso only; Size 12' },
  { id: 'cr_ar_002a', category: 'armor', name: 'Padded cloth (Arms)', tl: '3+', soak: 1, bt: 2, locArmor: makeLocArmor(ARM_LOCS, 1, 2), massKg: 1.2, size: 8, costCr: 40, slot: 'arms', notes: 'Arms only; Size 8' },
  { id: 'cr_ar_002l', category: 'armor', name: 'Padded cloth (Legs)', tl: '3+', soak: 1, bt: 2, locArmor: makeLocArmor(LEG_LOCS, 1, 2), massKg: 1.8, size: 8, costCr: 40, slot: 'legs', notes: 'Legs only; Size 8' },
  { id: 'cr_ar_003', category: 'armor', name: 'Hardened leather (Full)', tl: '3+', soak: 2, bt: 2, locArmor: makeLocArmor(ALL_BODY_LOCS, 2, 2), massKg: 4.6, size: 0, costCr: 300, slot: 'full_suit', notes: 'All but face; lethal thrust/puncture AP' },
  { id: 'cr_ar_003t', category: 'armor', name: 'Hardened leather (Torso)', tl: '3+', soak: 2, bt: 2, locArmor: makeLocArmor(TORSO_LOCS, 2, 2), massKg: 1.1, size: 6, costCr: 70, slot: 'torso', notes: 'Torso only; Size 6' },
  { id: 'cr_ar_003a', category: 'armor', name: 'Hardened leather (Arms)', tl: '3+', soak: 2, bt: 2, locArmor: makeLocArmor(ARM_LOCS, 2, 2), massKg: 1.2, size: 4, costCr: 100, slot: 'arms', notes: 'Arms only; Size 4' },
  { id: 'cr_ar_003l', category: 'armor', name: 'Hardened leather (Legs)', tl: '3+', soak: 2, bt: 2, locArmor: makeLocArmor(LEG_LOCS, 2, 2), massKg: 1.4, size: 4, costCr: 100, slot: 'legs', notes: 'Legs only; Size 4' },
  { id: 'cr_ar_004', category: 'armor', name: 'Mail (Full)', tl: '4+', soak: 2, bt: 4, locArmor: makeLocArmor(ALL_BODY_LOCS, 2, 4), massKg: 31.0, size: 0, costCr: 1200, slot: 'full_suit', notes: 'All but face; all thrust/puncture count as AP' },
  { id: 'cr_ar_004t', category: 'armor', name: 'Mail (Torso)', tl: '4+', soak: 2, bt: 4, locArmor: makeLocArmor(TORSO_LOCS, 2, 4), massKg: 7.0, size: 6, costCr: 300, slot: 'torso', notes: 'Hauberk torso only; Size 6' },
  { id: 'cr_ar_004a', category: 'armor', name: 'Mail (Arms)', tl: '4+', soak: 2, bt: 4, locArmor: makeLocArmor(ARM_LOCS, 2, 4), massKg: 8.0, size: 4, costCr: 400, slot: 'arms', notes: 'Mail sleeves; Size 4' },
  { id: 'cr_ar_004l', category: 'armor', name: 'Mail (Legs)', tl: '4+', soak: 2, bt: 4, locArmor: makeLocArmor(LEG_LOCS, 2, 4), massKg: 9.0, size: 4, costCr: 400, slot: 'legs', notes: 'Mail chausses; Size 4' },
  { id: 'cr_ar_005', category: 'armor', name: 'Plate (Full)', tl: '4+', soak: 3, bt: 4, locArmor: makeLocArmor(ALL_BODY_LOCS, 3, 4), massKg: 44.0, size: 0, costCr: 600, slot: 'full_suit', notes: 'Full plate harness; all bullets count as AP' },
  { id: 'cr_ar_005t', category: 'armor', name: 'Plate (Torso)', tl: '4+', soak: 3, bt: 4, locArmor: makeLocArmor(TORSO_LOCS, 3, 4), massKg: 10.0, size: 0, costCr: 150, slot: 'torso', notes: 'Breastplate/cuirass; bullets count as AP' },
  { id: 'cr_ar_005a', category: 'armor', name: 'Plate (Arms)', tl: '4+', soak: 3, bt: 4, locArmor: makeLocArmor(ARM_LOCS, 3, 4), massKg: 11.2, size: 0, costCr: 200, slot: 'arms', notes: 'Plate vambraces/pauldrons' },
  { id: 'cr_ar_005l', category: 'armor', name: 'Plate (Legs)', tl: '4+', soak: 3, bt: 4, locArmor: makeLocArmor(LEG_LOCS, 3, 4), massKg: 12.6, size: 0, costCr: 200, slot: 'legs', notes: 'Plate greaves/cuisses' },
  { id: 'cr_ar_006', category: 'armor', name: 'Flak jacket', tl: '9+', soak: 2, bt: 2, locArmor: makeLocArmor(TORSO_LOCS, 2, 2), massKg: 3.8, size: 14, costCr: 80, slot: 'torso', notes: 'Torso only; all melee thrust count as AP' },
  { id: 'cr_ar_007', category: 'armor', name: 'Level I vest', tl: '10+', soak: 2, bt: 3, locArmor: makeLocArmor(TORSO_LOCS, 2, 3), massKg: 1.1, size: 3, costCr: 150, slot: 'torso', notes: 'Concealable torso vest; melee thrust AP' },
  { id: 'cr_ar_008', category: 'armor', name: 'Level II vest', tl: '10+', soak: 5, bt: 5, locArmor: makeLocArmor(TORSO_LOCS, 5, 5), massKg: 2.5, size: 4, costCr: 500, slot: 'torso', notes: 'Police concealable vest; melee thrust AP' },
  { id: 'cr_ar_009', category: 'armor', name: 'Level III vest', tl: '10+', soak: 18, bt: 3, locArmor: makeLocArmor(TORSO_LOCS, 18, 3), massKg: 8.4, size: 7, costCr: 800, slot: 'torso', notes: 'Rifle-plate tactical vest (Torso)' },
  { id: 'cr_ar_010', category: 'armor', name: 'Level IV vest', tl: '10+', soak: 18, bt: 3, hardened: true, locArmor: makeLocArmor(['torso', 'abdomen', 'lLeg', 'rLeg'], 18, 3), massKg: 11.5, size: 14, costCr: 1000, slot: 'torso', notes: '18/3H Hardened vs AP; protects Torso & upper legs' },
  { id: 'cr_ar_011', category: 'armor', name: 'Motorcycle helmet', tl: '10+', soak: 3, bt: 1, locArmor: { head: { soak: 3, bt: 1 } }, massKg: 1.0, size: 0, costCr: 80, slot: 'head', notes: 'Head 3/1 (2/0 on face); all bullets count as AP' },
  { id: 'cr_ar_012', category: 'armor', name: 'Metal helmet', tl: '8+', soak: 4, bt: 1, locArmor: { head: { soak: 4, bt: 1 } }, massKg: 0.9, size: 0, costCr: 20, slot: 'head', notes: 'Head (not face)' },
  { id: 'cr_ar_013', category: 'armor', name: 'PAGST helmet', tl: '11+', soak: 8, bt: 1, hardened: true, locArmor: { head: { soak: 8, bt: 1 } }, massKg: 0.7, size: 0, costCr: 60, slot: 'head', notes: '8/1H Hardened vs AP; Head (not face)' },
  { id: 'cr_ar_014', category: 'armor', name: 'Vacc suit', tl: '11+', soak: 2, bt: 3, locArmor: makeLocArmor(ALL_BODY_LOCS, 2, 3), massKg: 35.0, size: 0, costCr: 20000, slot: 'full_suit', notes: 'Sealed space suit; melee thrust count as AP' },
  { id: 'cr_sh_01', category: 'armor', name: 'Small shield (Buckler)', tl: '3+', soak: 3, bt: 0, locArmor: makeLocArmor(['lArm'], 3, 0), massKg: 1.2, size: 11, costCr: 30, slot: 'arms', notes: 'CORPS p. 62 · +1 Modified Defense (Shield/Melee); AV 3/0; Packing Size 11 / Material Size 1; bullets count as AP' },
  { id: 'cr_sh_02', category: 'armor', name: 'Medium shield (Viking / Kite)', tl: '3+', soak: 4, bt: 0, locArmor: makeLocArmor(['lArm'], 4, 0), massKg: 4.5, size: 51, costCr: 75, slot: 'arms', notes: 'CORPS p. 62 · +2 Modified Defense (Shield/Melee); AV 4/0; Packing Size 51 / Material Size 4; bullets count as AP' },
  { id: 'cr_sh_03', category: 'armor', name: 'Large shield (Tower / Pavise)', tl: '3+', soak: 5, bt: 0, locArmor: makeLocArmor(['lArm'], 5, 0), massKg: 7.5, size: 128, costCr: 120, slot: 'arms', notes: 'CORPS p. 62 · +3 Modified Defense (Shield/Melee); AV 5/0; Packing Size 128 / Material Size 7; bullets count as AP' },
  { id: 'cr_ar_015', category: 'armor', name: 'Armored vacc suit', tl: '12+', soak: 4, bt: 3, hardened: true, locArmor: makeLocArmor(ALL_BODY_LOCS, 4, 3), massKg: 40.0, size: 0, costCr: 40000, slot: 'full_suit', notes: '4/3H Full value vs most attacks; sealed' },
  { id: 'cr_ar_016', category: 'armor', name: 'Battle dress (Full Suit)', tl: '13+', soak: 25, bt: 3, hardened: true, locArmor: makeLocArmor(ALL_BODY_LOCS, 25, 3), massKg: 35.0, size: 0, costCr: 7500, slot: 'full_suit', notes: '25/3H Light powered armor (Torso+Head+Arms+Legs)' },
  { id: 'cr_ar_016t', category: 'armor', name: 'Battle dress (Torso)', tl: '13+', soak: 25, bt: 3, hardened: true, locArmor: makeLocArmor(TORSO_LOCS, 25, 3), massKg: 10.0, size: 0, costCr: 2000, slot: 'torso', notes: '25/3H Hardened Torso' },
  { id: 'cr_ar_016h', category: 'armor', name: 'Battle dress (Head)', tl: '13+', soak: 25, bt: 3, hardened: true, locArmor: { head: { soak: 25, bt: 3 } }, massKg: 2.0, size: 0, costCr: 500, slot: 'head', notes: '25/3H Hardened Helmet' },
  { id: 'cr_ar_016a', category: 'armor', name: 'Battle dress (Arms)', tl: '13+', soak: 25, bt: 3, hardened: true, locArmor: makeLocArmor(ARM_LOCS, 25, 3), massKg: 11.0, size: 0, costCr: 2500, slot: 'arms', notes: '25/3H Hardened Arms' },
  { id: 'cr_ar_016l', category: 'armor', name: 'Battle dress (Legs)', tl: '13+', soak: 25, bt: 3, hardened: true, locArmor: makeLocArmor(LEG_LOCS, 25, 3), massKg: 12.0, size: 0, costCr: 2500, slot: 'legs', notes: '25/3H Hardened Legs' },

  // ── GENERAL EQUIPMENT (CORPS 2nd Ed p. 131, all 37+ items) ──────────────────
  { id: 'cr_eq_01', category: 'equipment', name: 'Small pack (TL4+)', tl: '4+', massKg: 1.5, size: 12, weaponAv: 1, costCr: 20, slot: 'carried', notes: 'Holds up to Size 10 of items' },
  { id: 'cr_eq_01b', category: 'equipment', name: 'Small pack (TL9+)', tl: '9+', massKg: 1.0, size: 12, weaponAv: 1, costCr: 40, slot: 'carried', notes: 'Holds up to Size 10 of items (lightweight)' },
  { id: 'cr_eq_02', category: 'equipment', name: 'Medium pack (TL4+)', tl: '4+', massKg: 4.0, size: 50, weaponAv: 1, costCr: 60, slot: 'carried', notes: 'Holds up to Size 45 of items' },
  { id: 'cr_eq_02b', category: 'equipment', name: 'Medium pack (TL9+)', tl: '9+', massKg: 2.5, size: 50, weaponAv: 1, costCr: 100, slot: 'carried', notes: 'Holds up to Size 45 of items (lightweight)' },
  { id: 'cr_eq_03', category: 'equipment', name: 'Large pack (TL4+)', tl: '4+', massKg: 6.0, size: 100, weaponAv: 1, costCr: 80, slot: 'carried', notes: 'Holds up to Size 90 of items' },
  { id: 'cr_eq_03b', category: 'equipment', name: 'Large pack (TL9+)', tl: '9+', massKg: 4.0, size: 100, weaponAv: 1, costCr: 130, slot: 'carried', notes: 'Holds up to Size 90 of items (lightweight)' },
  { id: 'cr_eq_04', category: 'equipment', name: 'Camping sundries (TL4+)', tl: '4+', massKg: 1.0, size: 10, weaponAv: 1, costCr: 35, slot: 'carried', notes: 'Toiletries, mirror, etc. for 30 days' },
  { id: 'cr_eq_04b', category: 'equipment', name: 'Camping sundries (TL9+)', tl: '9+', massKg: 0.5, size: 5, weaponAv: 1, costCr: 35, slot: 'carried', notes: 'Compact toiletries/mirror for 30 days' },
  { id: 'cr_eq_05', category: 'equipment', name: 'Waterskin, 4 liter', tl: '2+', massKg: 4.4, size: 5, weaponAv: 1, costCr: 15, slot: 'carried', notes: 'Lasts an average person 1–2 days' },
  { id: 'cr_eq_06', category: 'equipment', name: 'Trail food, 1 day (TL4+)', tl: '4+', massKg: 1.0, size: 10, weaponAv: 1, costCr: 10, slot: 'carried', notes: 'Can be stretched twice as far if resting' },
  { id: 'cr_eq_06b', category: 'equipment', name: 'Trail food, 1 day (TL9+)', tl: '9+', massKg: 0.8, size: 8, weaponAv: 1, costCr: 10, slot: 'carried', notes: 'Dehydrated/MRE ration; 2× if resting' },
  { id: 'cr_eq_07', category: 'equipment', name: 'Oil lamp (rating 2)', tl: '3+', massKg: 0.6, size: 5, weaponAv: 1, costCr: 15, slot: 'carried', notes: 'Holds 0.2L oil, burns 4 hours' },
  { id: 'cr_eq_08', category: 'equipment', name: 'Carbide lamp (rating 4)', tl: '8+', massKg: 0.3, size: 5, weaponAv: 1, costCr: 20, slot: 'carried', notes: 'Holds 0.1kg carbide, burns 10 hours' },
  { id: 'cr_eq_09', category: 'equipment', name: 'Flashlight (rating TL/3)', tl: '8+', massKg: 0.6, size: 5, weaponAv: 1, costCr: 20, slot: 'carried', notes: '0.3kg batteries, burns for TL hours' },
  { id: 'cr_eq_10', category: 'equipment', name: 'Lightstick (rating 2)', tl: '11+', massKg: 0.1, size: 2, weaponAv: 1, costCr: 2, slot: 'carried', notes: 'Loses 1 rating each 3 hours' },
  { id: 'cr_eq_11', category: 'equipment', name: 'Blanket', tl: '2+', massKg: 1.2, size: 5, weaponAv: 2, costCr: 15, slot: 'carried', notes: 'Provides a 5°C temperature shift' },
  { id: 'cr_eq_12', category: 'equipment', name: 'Sleeping bag (TL8+)', tl: '8+', massKg: 3.0, size: 15, weaponAv: 3, costCr: 50, slot: 'carried', notes: 'Provides a 10°C temperature shift' },
  { id: 'cr_eq_13', category: 'equipment', name: 'Sleeping bag (TL10+)', tl: '10+', massKg: 2.5, size: 10, weaponAv: 2, costCr: 150, slot: 'carried', notes: 'Provides a 20°C temperature shift' },
  { id: 'cr_eq_14', category: 'equipment', name: 'Emergency blanket', tl: '11+', massKg: 0.1, size: 2, weaponAv: 0, costCr: 10, slot: 'carried', notes: 'Mylar space blanket: 5°C temperature shift' },
  { id: 'cr_eq_15', category: 'equipment', name: 'Mess kit (TL4+)', tl: '4+', massKg: 0.7, size: 10, weaponAv: 3, costCr: 15, slot: 'carried', notes: 'Suitable for cooking for 2 people' },
  { id: 'cr_eq_16', category: 'equipment', name: 'Mess kit (TL9+)', tl: '9+', massKg: 0.4, size: 5, weaponAv: 2, costCr: 15, slot: 'carried', notes: 'Lightweight camp cookware for 2' },
  { id: 'cr_eq_17', category: 'equipment', name: '2 person tent (TL6+)', tl: '6+', massKg: 6.0, size: 20, weaponAv: 3, costCr: 40, slot: 'carried', notes: 'Minimal protection from weather' },
  { id: 'cr_eq_18', category: 'equipment', name: '2 person tent (TL10+)', tl: '10+', massKg: 2.0, size: 10, weaponAv: 2, costCr: 150, slot: 'carried', notes: 'Fully floored and waterproofed' },
  { id: 'cr_eq_19', category: 'equipment', name: 'Portable computer', tl: '12', massKg: 3.0, size: 5, weaponAv: 1, costCr: 2000, slot: 'carried', notes: 'Capable of executing programs of skill 6' },
  { id: 'cr_eq_20', category: 'equipment', name: 'Automobile tools', tl: '9+', massKg: 10.0, size: 20, weaponAv: 5, costCr: 200, slot: 'stowed', notes: 'Adequate tools for most parts replacement' },
  { id: 'cr_eq_21', category: 'equipment', name: 'Electronic tools', tl: '10+', massKg: 2.0, size: 8, weaponAv: 1, costCr: 200, slot: 'carried', notes: 'Adequate tools for most electronics repair' },
  { id: 'cr_eq_22', category: 'equipment', name: 'Lockpicks', tl: '5+', massKg: 0.1, size: 2, weaponAv: 1, costCr: 100, slot: 'carried', notes: 'Suitable for locks of its own Tech Level' },
  { id: 'cr_eq_23', category: 'equipment', name: 'First aid kit', tl: '7+', massKg: 1.0, size: 8, weaponAv: 1, costCr: 100, slot: 'carried', notes: 'Adequate for 5 First Aid rolls' },
  { id: 'cr_eq_24', category: 'equipment', name: 'Disguise kit', tl: '4+', massKg: 2.0, size: 10, weaponAv: 1, costCr: 200, slot: 'carried', notes: 'Sophistication varies with Tech Level' },
  { id: 'cr_eq_25', category: 'equipment', name: 'Multi-tool', tl: '9+', massKg: 0.2, size: 3, weaponAv: 2, costCr: 70, slot: 'carried', notes: 'Inadequate tool for almost anything' },
  { id: 'cr_eq_26', category: 'equipment', name: 'Rope, 50m (TL3+)', tl: '3+', massKg: 4.5, size: 15, weaponAv: 1, costCr: 25, slot: 'carried', notes: 'Holds up to 150 kg safely' },
  { id: 'cr_eq_27', category: 'equipment', name: 'Rope, 50m (TL9+)', tl: '9+', massKg: 3.5, size: 15, weaponAv: 2, costCr: 150, slot: 'carried', notes: 'Synthetic climbing rope; holds up to 1000 kg safely' },
  { id: 'cr_eq_28', category: 'equipment', name: 'Large book', tl: '4+', massKg: 4.0, size: 25, weaponAv: 6, costCr: 200, slot: 'carried', notes: 'Large spellbook, illuminated Bible, etc.' },
  { id: 'cr_eq_29', category: 'equipment', name: 'Medium book', tl: '7+', massKg: 1.0, size: 5, weaponAv: 2, costCr: 50, slot: 'carried', notes: 'Textbook, reference book' },
  { id: 'cr_eq_30', category: 'equipment', name: 'Small book', tl: '7+', massKg: 0.3, size: 2, weaponAv: 1, costCr: 10, slot: 'carried', notes: 'Novel, small role-playing game' },
  { id: 'cr_eq_31', category: 'equipment', name: 'Writing tools', tl: '4+', massKg: 0.1, size: 1, weaponAv: 0, costCr: 10, slot: 'carried', notes: 'Pens, pencils' },
  { id: 'cr_eq_32', category: 'equipment', name: 'Saddle & tack', tl: '5+', massKg: 25.0, size: 70, weaponAv: 2, costCr: 400, slot: 'stowed', notes: 'Styles and accouterments may vary' },
  { id: 'cr_eq_33', category: 'equipment', name: 'Saddlebags', tl: '5+', massKg: 10.0, size: 35, weaponAv: 2, costCr: 100, slot: 'stowed', notes: 'Holds up to Size 15 in each of two pockets' },
  { id: 'cr_eq_34', category: 'equipment', name: 'Formal clothing', tl: '3+', massKg: 3.0, size: 20, weaponAv: 1, costCr: 500, slot: 'carried', notes: 'Suitable for most formal outings' },
  { id: 'cr_eq_35', category: 'equipment', name: 'Work clothing', tl: '3+', massKg: 2.0, size: 10, weaponAv: 1, costCr: 80, slot: 'carried', notes: 'Denims, T-shirt, sneakers, etc.' },
  { id: 'cr_eq_36', category: 'equipment', name: 'Personal sundries', tl: '2+', massKg: 0.3, size: 3, weaponAv: 1, costCr: 100, slot: 'carried', notes: 'Wristwatch, wallet, keys, etc.' },
  { id: 'cr_eq_37', category: 'equipment', name: 'Binoculars', tl: '7+', massKg: 1.0, size: 5, weaponAv: 1, costCr: 100, slot: 'carried', notes: 'Bonus to AWR for spotting things' },
  { id: 'cr_eq_38', category: 'equipment', name: 'Rifle scope', tl: '8+', massKg: 0.4, size: 3, weaponAv: 1, costCr: 200, slot: 'carried', notes: 'Variable 3× to 8× power' },
  { id: 'cr_eq_39', category: 'equipment', name: 'Night vision goggles', tl: '11+', massKg: 0.9, size: 5, weaponAv: 2, costCr: 7000, slot: 'head', notes: 'Cuts off peripheral vision (count as rear hexes)' },
  { id: 'cr_eq_40', category: 'equipment', name: 'Night vision glasses', tl: '13+', massKg: 0.3, size: 2, weaponAv: 1, costCr: 500, slot: 'head', notes: 'Negates all darkness penalties' },
  { id: 'cr_eq_41', category: 'equipment', name: 'Small electronic gadget', tl: '10+', massKg: 0.2, size: 3, weaponAv: 0, costCr: 50, slot: 'carried', notes: 'Calculator, small radio, tape player' },
  { id: 'cr_eq_42', category: 'equipment', name: 'Medium electronic gadget', tl: '9+', massKg: 1.0, size: 8, weaponAv: 1, costCr: 150, slot: 'carried', notes: 'Handheld transceiver / walkie-talkie' },
  { id: 'cr_eq_43', category: 'equipment', name: 'Large electronic gadget', tl: '8+', massKg: 5.0, size: 20, weaponAv: 1, costCr: 300, slot: 'carried', notes: 'Shortwave radio / portable scanner' },
  { id: 'cr_eq_44', category: 'equipment', name: 'Suitcase', tl: '8+', massKg: 5.0, size: 50, weaponAv: 2, costCr: 50, slot: 'carried', notes: 'Lockable, holds up to Size 45 of items' },
  { id: 'cr_eq_45', category: 'equipment', name: 'Steamer trunk', tl: '8+', massKg: 10.0, size: 110, weaponAv: 2, costCr: 100, slot: 'stowed', notes: 'Lockable, holds up to Size 100 of items' },

  // ── VEHICLES, HOUSING & LIFESTYLE ASSETS (CORPS pp. 29 & 72) ────────────────
  { id: 'cr_vl_01', category: 'vehicle_lifestyle', name: 'Economy Car (10k Cr)', tl: '11-12', massKg: 1100, size: -2, weaponAv: 6, costCr: 10000, monthlyCostCr: 250, slot: 'stowed', notes: 'CORPS p.29/72: Size -2 (4-15 hexes), Body AV 6, Engine AV 10, Glass AV 2. Financed 250 Cr/mo (paid-off ins. ×0.25 = 63 Cr/mo).' },
  { id: 'cr_vl_02', category: 'vehicle_lifestyle', name: 'Normal Car (20k Cr)', tl: '11-12', massKg: 1400, size: -2, weaponAv: 6, costCr: 20000, monthlyCostCr: 500, slot: 'stowed', notes: 'CORPS p.29/72: Size -2, Body AV 6, Controls/Tires AV 4, Engine AV 10, Window AV 2. Financed 500 Cr/mo (paid-off ins. 125 Cr/mo).' },
  { id: 'cr_vl_03', category: 'vehicle_lifestyle', name: 'Executive / Sports Car (30k Cr)', tl: '11-12', massKg: 1550, size: -2, weaponAv: 6, costCr: 30000, monthlyCostCr: 750, slot: 'stowed', notes: 'CORPS p.29: 750 Cr/mo base (Sports car ×1.5 = 1,125 Cr/mo; bad driving/high-accident city ×1.5 each; paid-off ×0.25).' },
  { id: 'cr_vl_04', category: 'vehicle_lifestyle', name: 'Luxury Car (40k Cr)', tl: '11-12', massKg: 1850, size: -2, weaponAv: 7, costCr: 40000, monthlyCostCr: 1000, slot: 'stowed', notes: 'CORPS p.29: 1,000 Cr/mo financed (paid-off ins. 250 Cr/mo; Sports ×1.5).' },
  { id: 'cr_vl_05', category: 'vehicle_lifestyle', name: 'Apartment (Housing)', tl: '10+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 400, slot: 'stowed', notes: 'CORPS p.29: 400 Cr/mo base. Quality: Cheap ×0.75 / Luxury ×1.5. Location: Bad ×0.5 / Good ×2 / Prime ×5 / Major City ×2.' },
  { id: 'cr_vl_06', category: 'vehicle_lifestyle', name: 'Townhouse (Housing)', tl: '10+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 700, slot: 'stowed', notes: 'CORPS p.29: 700 Cr/mo rent/mortgage + ins. Edit upfront Cost Cr if purchased outright; apply Quality & Location multipliers.' },
  { id: 'cr_vl_07', category: 'vehicle_lifestyle', name: 'House (Housing)', tl: '10+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 1000, slot: 'stowed', notes: 'CORPS p.29: 1,000 Cr/mo base. Set Cost Cr if bought outright AND keep monthly tax/ins./upkeep.' },
  { id: 'cr_vl_08', category: 'vehicle_lifestyle', name: 'Mansion (Housing)', tl: '10+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 2000, slot: 'stowed', notes: 'CORPS p.29: 2,000 Cr/mo base (×1.5 Luxury, ×2 Good / ×5 Prime / ×2 Major City).' },
  { id: 'cr_vl_09', category: 'vehicle_lifestyle', name: 'Food: Fixed at Home', tl: '1+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 150, slot: 'stowed', notes: 'CORPS p.29: 150 Cr/mo (Cheap ×0.75, Luxury ×2.0).' },
  { id: 'cr_vl_10', category: 'vehicle_lifestyle', name: 'Food: Restaurant 1×/week', tl: '5+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 200, slot: 'stowed', notes: 'CORPS p.29: 200 Cr/mo (Cheap ×0.75, Luxury ×2.0).' },
  { id: 'cr_vl_11', category: 'vehicle_lifestyle', name: 'Food: Restaurant 2×/week', tl: '5+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 250, slot: 'stowed', notes: 'CORPS p.29: 250 Cr/mo (Cheap ×0.75, Luxury ×2.0).' },
  { id: 'cr_vl_12', category: 'vehicle_lifestyle', name: 'Food: Restaurant 1×/day', tl: '5+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 400, slot: 'stowed', notes: 'CORPS p.29: 400 Cr/mo (Cheap ×0.75, Luxury ×2.0).' },
  { id: 'cr_vl_13', category: 'vehicle_lifestyle', name: 'Food: Restaurant All the Time', tl: '5+', massKg: 0, size: 0, costCr: 0, monthlyCostCr: 750, slot: 'stowed', notes: 'CORPS p.29: 750 Cr/mo (Cheap ×0.75, Luxury ×2.0).' },
  { id: 'cr_vl_14', category: 'vehicle_lifestyle', name: 'Horse & Boarding (Monthly)', tl: '1+', massKg: 500, size: -1, costCr: 2000, monthlyCostCr: 750, slot: 'stowed', notes: 'CORPS p.29: Riding horse (~500 kg) with 750 Cr/mo stabling & feed.' },

  // ── CYBERNETICS CATALOG (CORPS Rules Expansion pp. 36–46, TL 12+) ──────────
  { id: 'cr_cy_01', category: 'cyberware', name: 'Acoustic Enhancer (ACE 1–3)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 18000, slot: 'head', notes: 'Exp p.36: Hearing booster ADD(AWR), up to AWR Apt. ACE 1: 1 AP/16 SP (18k Cr, +1 AWR, AV 4); ACE 2: 4 AP/16 SP (24k Cr, +2); ACE 3: 9 AP/16 SP (34k Cr, +3, AV 5).' },
  { id: 'cr_cy_02', category: 'cyberware', name: 'AI Companion (AIC 1)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 13, costCr: 206000, slot: 'head', notes: 'Exp p.36: Neural AI (AWR 4, WIL 4, Loyalty 5+); takes over when KO’d or desired. AIC 1: 36 AP / 134 SP (72k+134k Cr, POW 2, AV 13). Higher tiers AIC 2–5 up to POW 10.' },
  { id: 'cr_cy_03', category: 'cyberware', name: 'Artificial Muscle (AMU 1–3)', tl: '12+', massKg: 0, size: 0, weaponAv: 4, costCr: 26000, slot: 'torso', notes: 'Exp p.37: Full-body ADD(STR), drains above POW Apt; recalc body mass using STR + half max bonus. AMU 1: 4 AP/18 SP (26k Cr, +1/+2 STR); AMU 2: 36 AP/18 SP (90k Cr, +2/+6); AMU 3: 100 AP/18 SP (218k Cr, +3/+10).' },
  { id: 'cr_cy_04', category: 'cyberware', name: 'Auto-chrome Eyes (ACH 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 3, costCr: 18000, slot: 'head', notes: 'Exp p.37: PROTECT vs blinding flashes (Skill = POW). ACH 2: 4 AP/10 SP (18k Cr, AV 3); ACH 4: 16 AP/10 SP (42k Cr, AV 5); ACH 6: 36 AP/10 SP (82k Cr, AV 7).' },
  { id: 'cr_cy_05', category: 'cyberware', name: 'Bio-status Monitor (BIM 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 26000, slot: 'torso', notes: 'Exp p.37: Vital signs monitor; medic adds implant POW Apt (+1/+2/+3) to medical skill. BIM 2: 4 AP/18 SP (26k Cr, +1); BIM 6: 36 AP/18 SP (90k Cr, +2); BIM 10: 100 AP/18 SP (218k Cr, +3).' },
  { id: 'cr_cy_06', category: 'cyberware', name: 'Body Plating (BOP 4, AV 2/2)', tl: '12+', massKg: 3.0, size: 4, soak: 2, bt: 2, hardened: true, locArmor: makeLocArmor(ALL_BODY_LOCS, 2, 2), costCr: 47000, slot: 'torso', notes: 'Exp p.37: Grafted full-body armor (16 AP/15 SP = 47k Cr). BOP 1–10 scales from AV 1/0 (17k Cr) to AV 5/5 (215k Cr); reduce SP/cost for partial coverage.' },
  { id: 'cr_cy_07', category: 'cyberware', name: 'Boosted Reflexes (BOR 1–3)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 4, costCr: 26000, slot: 'torso', notes: 'Exp p.38: ADD(AGL) conscious, drains above POW Apt. BOR 1: 4 AP/18 SP (26k Cr, AGL +1/+2); BOR 2: 36 AP/18 SP (90k Cr, AGL +2/+6); BOR 3: 100 AP/18 SP (218k Cr, AGL +3/+10).' },
  { id: 'cr_cy_08', category: 'cyberware', name: 'Brain Bomb (BRB 1–5)', tl: '12+', massKg: 0.1, size: 1, dv: '8–40 (L+NL)', weaponAv: 10, costCr: 102000, slot: 'head', notes: 'Exp p.38: Cerebellum explosive triggered upon death (Both Lethal & NL bomb area). BRB 1: 1 AP/100 SP (102k Cr, DV 8); BRB 3: 9 AP/100 SP (118k Cr, DV 24); BRB 5: 25 AP/100 SP (150k Cr, DV 40).' },
  { id: 'cr_cy_09', category: 'cyberware', name: 'Brain Lock (BRL 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 23000, slot: 'head', notes: 'Exp p.38: DOMINATE behavioral lock triggered by preset conditions (2 × POW Apt conditions). BRL 2: 4 AP/15 SP (23k Cr); BRL 6: 36 AP/15 SP (87k Cr).' },
  { id: 'cr_cy_10', category: 'cyberware', name: 'Brain Rewire (BRW 1–5)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 20000, slot: 'head', notes: 'Exp p.38: Constant automatic ADD(AWR). BRW 1: 1 AP/18 SP (20k Cr, +1 AWR); BRW 2: 4 AP/18 SP (26k Cr, +2); BRW 3: 9 AP/18 SP (36k Cr, +3); BRW 5: 25 AP/18 SP (68k Cr, +5).' },
  { id: 'cr_cy_11', category: 'cyberware', name: 'Cellular Skill Implant (CSI 2–10)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 7, costCr: 63000, slot: 'head', notes: 'Exp p.39: Downloads skills live from cellular database (21 SP/skill). CSI 2: 8 AP/47 SP (63k Cr, 1 skill); CSI 4: 32 AP/68 SP (132k Cr, 2 skills); CSI 6: 72 AP/89 SP (233k Cr, 3 skills).' },
  { id: 'cr_cy_12', category: 'cyberware', name: 'Chemical Analyzer (CHA 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 5, costCr: 28000, slot: 'head', notes: 'Exp p.39: DETECT(Chemicals) for inhaled/ingested/injected substances. CHA 2: 4 AP/20 SP (28k Cr, AWR 2); CHA 6: 36 AP/20 SP (92k Cr, AWR 6).' },
  { id: 'cr_cy_13', category: 'cyberware', name: 'Cyber-Claws / Knuckle Blades (CLA/KNB)', tl: '12+', massKg: 0.4, size: 2, dv: 'STR+3 L', meleeLength: 0, meleeHands: '1H', damageType: 'Cutting (Retractable)', skillPath: 'Melee Weapons: Cybernetic Weapons', weaponAv: 5, costCr: 38000, slot: 'weapon_hand', notes: 'Exp p.40: Retractable forearm blades. KNB/SCN: 1 AP/20 SP (22k Cr, STR+1 L); TAL: 4 AP/20 SP (28k Cr, STR+2 L); CLA/ELS/ARB/HNS: 9 AP/20 SP (38k Cr, STR+3 L). Mono-edge AP: +5 SP/+5k Cr.' },
  { id: 'cr_cy_14', category: 'cyberware', name: 'Cyber-Limb Replacement (CBL 1–3)', tl: '12+', massKg: 2.5, size: 6, weaponAv: 3, costCr: 18000, slot: 'arms', notes: 'Exp p.40: Electromechanical arm/leg ADD(STR) single limb (+5 SP/+5k Cr for Lethal unarmed). CBL 1: 4 AP/10 SP (18k Cr, STR +1/+2); CBL 2: 36 AP/10 SP (82k Cr, STR +2/+6); CBL 3: 100 AP/10 SP (210k Cr, STR +3/+10).' },
  { id: 'cr_cy_15', category: 'cyberware', name: 'Cyber-Whip (CBW)', tl: '12+', massKg: 0.6, size: 3, dv: 'STR+1 L', meleeLength: 4, meleeHands: '1H', damageType: 'Slashing (4m reach)', skillPath: 'Melee Weapons: Cybernetic Weapons', weaponAv: 7, costCr: 47000, slot: 'weapon_hand', notes: 'Exp p.41: 4m forearm alloy whip; Backfires on miss. 1 AP / 45 SP (47k Cr, AV 7).' },
  { id: 'cr_cy_16', category: 'cyberware', name: 'Implanted Armor (IMA 2, AV 0/2)', tl: '12+', massKg: 2.0, size: 2, soak: 0, bt: 2, hardened: false, locArmor: makeLocArmor(ALL_BODY_LOCS, 0, 2), costCr: 90000, slot: 'torso', notes: 'Exp p.43: Invisible subdermal armor (all Blunt Trauma; AV = POW Apt). IMA 1: 0/1 (26k Cr); IMA 2: 0/2 (90k Cr); IMA 3: 0/3 (218k Cr); IMA 5: 0/5 (666k Cr).' },
  { id: 'cr_cy_17', category: 'cyberware', name: 'Laser Finger (LSF)', tl: '12+', massKg: 0.1, size: 1, dv: '1/3 L', rm: 2, rof: '1', weaponAv: 5, costCr: 35000, slot: 'weapon_hand', notes: 'Exp p.43: Cybernetic finger laser (RM 2, Max POW 3, drains >Apt; Projectile: Cybernetic Weapons). 9 AP / 17 SP (35k Cr, AV 5).' },
  { id: 'cr_cy_18', category: 'cyberware', name: 'Light Amplification Eyes (LAM 1–3)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 3, costCr: 15000, slot: 'head', notes: 'Exp p.43: Starlight night-vision ADD(AWR), visible glowing eyes. LAM 1: 1 AP/13 SP (15k Cr, +1 AWR); LAM 2: 4 AP/13 SP (21k Cr, +2); LAM 3: 9 AP/13 SP (31k Cr, +3).' },
  { id: 'cr_cy_19', category: 'cyberware', name: 'Nano-Surgeons (NAS 1–5)', tl: '12+', massKg: 0, size: 0, weaponAv: 4, costCr: 20000, slot: 'torso', notes: 'Exp p.44: Constant automatic ADD(HLT) for healing & trauma. NAS 1: 1 AP/18 SP (20k Cr, +1 HLT); NAS 2: 4 AP/18 SP (26k Cr, +2); NAS 3: 9 AP/18 SP (36k Cr, +3); NAS 5: 25 AP/18 SP (68k Cr, +5).' },
  { id: 'cr_cy_20', category: 'cyberware', name: 'Optical Readout / HUD (OPR 1–3)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 23000, slot: 'head', notes: 'Exp p.44: Retinal HUD displaying cyberware, weapon links & bio-monitor (1–3 systems). OPR 1: 1 AP/21 SP (23k Cr); OPR 3: 9 AP/21 SP (39k Cr).' },
  { id: 'cr_cy_21', category: 'cyberware', name: 'Oxygen Extractor (OXE 1–5)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 3, costCr: 15000, slot: 'torso', notes: 'Exp p.44: Activates when HLT drops to HLT Apt from exertion; adds +1 to +5 HLT (Exertion only). OXE 1: 1 AP/13 SP (15k Cr); OXE 3: 9 AP/13 SP (31k Cr); OXE 5: 25 AP/13 SP (63k Cr).' },
  { id: 'cr_cy_22', category: 'cyberware', name: 'Radar / Sonar Sense (RSS 2–10)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 5, costCr: 27000, slot: 'head', notes: 'Exp p.45: Ranged DETECT objects/motion/distance. RSS 2: 4 AP/19 SP (27k Cr, AWR 2); RSS 6: 36 AP/19 SP (91k Cr, AWR 6).' },
  { id: 'cr_cy_23', category: 'cyberware', name: 'Reflex Coordinator (RXC 1–5)', tl: '12+', massKg: 0.2, size: 1, weaponAv: 4, costCr: 17000, slot: 'torso', notes: 'Exp p.45: Constant automatic ADD(AGL) without drain. RXC 1: 1 AP/15 SP (17k Cr, +1 AGL); RXC 2: 4 AP/15 SP (23k Cr, +2); RXC 3: 9 AP/15 SP (33k Cr, +3); RXC 5: 25 AP/15 SP (65k Cr, +5).' },
  { id: 'cr_cy_24', category: 'cyberware', name: 'Smart Link (SML 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 5, costCr: 38000, slot: 'arms', notes: 'Exp p.46: Interface cable linking smart weapons/vehicles (Wireless: +6 SP / +6k Cr). SML 2: 4 AP/30 SP (38k Cr, POW 2); SML 6: 36 AP/30 SP (102k Cr, POW 6).' },
  { id: 'cr_cy_25', category: 'cyberware', name: 'Sound Damper (SND 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 3, costCr: 21000, slot: 'head', notes: 'Exp p.46: Automatic PROTECT vs deafening blasts/loud noises. SND 2: 4 AP/13 SP (21k Cr, Skill 2); SND 6: 36 AP/13 SP (85k Cr, Skill 6).' },
  { id: 'cr_cy_26', category: 'cyberware', name: 'Thermograph / UV Vision (TUV 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 4, costCr: 29000, slot: 'head', notes: 'Exp p.47: DETECT heat/IR or UV light. TUV 2: 4 AP/21 SP (29k Cr, AWR 2); TUV 6: 36 AP/21 SP (93k Cr, AWR 6).' },
  { id: 'cr_cy_27', category: 'cyberware', name: 'VR Jack / Datajack (VRJ 2–10)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 3, costCr: 21000, slot: 'head', notes: 'Exp p.47: 1m neural interface cable into computer networks (CLAIRSENTIENCE, AWR = POW). VRJ 2: 4 AP/13 SP (21k Cr); VRJ 6: 36 AP/13 SP (85k Cr).' },
  { id: 'cr_cy_28', category: 'cyberware', name: 'Wetware Data Storage (WTW 1–11)', tl: '12+', massKg: 0.1, size: 1, weaponAv: 6, costCr: 51000, slot: 'head', notes: 'Exp p.48: EMP/rad-shielded neural memory (Skill² × 5 GB; hack Diff = Skill + 6). WTW 1: 16 AP/19 SP (51k Cr, 5 GB); WTW 5: 16 AP/43 SP (75k Cr, 125 GB); WTW 9: 16 AP/99 SP (131k Cr, 405 GB).' },

  // ═══════════════════════════════════════════════════════════════════════════
  // TIMELORDS (BTRC #7106, pp. 49, 130–135)
  // ═══════════════════════════════════════════════════════════════════════════
  { id: 'tl_p_01', category: 'pistol', source: 'TimeLords', jumpStability: 2, name: 'Colt Police Revolver', caliber: '.32 Colt', dv: '3', initMod: 1, rm: 1, size: 2, tl: '8-9', massKg: 0.7, rof: '3', clip: '6i', weaponAv: 8, costCr: 120, origin: 'USA', slot: 'weapon_hand', notes: 'TimeLords p.132 · Jump Stability 2 (minor spring damage / ammo ignites).' },
  { id: 'tl_p_02', category: 'pistol', source: 'TimeLords', jumpStability: 2, name: 'Casull .454', caliber: '.454 Casull', dv: '12', initMod: 1, rm: 2, size: 3, tl: '11-12', massKg: 1.5, rof: '2', clip: '5i', weaponAv: 7, costCr: 780, origin: 'USA', slot: 'weapon_hand', notes: 'TimeLords p.132 · Heavy magnum single-action revolver · Jump Stability 2.' },
  { id: 'tl_p_03', category: 'pistol', source: 'TimeLords', jumpStability: 2, name: 'H&K USP', caliber: '.40 S&W', dv: '8', initMod: 1, rm: 2, size: 3, tl: '12', massKg: 1.1, extraClipKg: 0.3, rof: '4', clip: '13c', weaponAv: 7, costCr: 860, origin: 'Germany', slot: 'weapon_hand', notes: 'TimeLords p.132 (DiF p.46 compact variant: DV 7, 1.0/.2kg, AV 5, 660Cr) · Jump Stability 2.' },
  { id: 'tl_mp_01', category: 'machine_pistol', source: 'TimeLords', jumpStability: 2, name: 'Glock 18', caliber: '9mm', dv: '7', initMod: 1, rm: 2, size: 3, tl: '12', massKg: 1.2, extraClipKg: 0.6, rof: '20', clip: '33c', weaponAv: 5, costCr: 980, origin: 'Austria', slot: 'weapon_hand', notes: 'TimeLords p.132 · Selective-fire machine pistol · Jump Stability 2.' },
  { id: 'tl_smg_01', category: 'smg', source: 'TimeLords', jumpStability: 2, name: 'H&K MP5/10', caliber: '10mm', dv: '8', initMod: 0, rm: 3, size: 8, tl: '11-12', massKg: 3.5, extraClipKg: 0.7, rof: '15', clip: '30c', weaponAv: 7, costCr: 590, origin: 'Germany', slot: 'weapon_hand', notes: 'TimeLords p.132 (Sz 8 folded / 11 extended; DiF p.46 semi/burst variant: 3.3/.5kg, RoF 6, AV 6, 900Cr) · Jump Stability 2.' },
  { id: 'tl_sg_01', category: 'shotgun', source: 'TimeLords', jumpStability: 3, name: 'Fowling piece', caliber: '12ga', dv: '8 (00 Buck: 3+0)', initMod: 0, rm: 1, size: 15, tl: '6-7', massKg: 5.0, rof: '2', clip: '2i', weaponAv: 9, costCr: 315, origin: 'Any', slot: 'weapon_hand', notes: 'TimeLords p.132 · Double-barrel black-powder fowling shotgun · Jump Stability 3 (unload powder before Jump).' },
  { id: 'tl_me_01', category: 'melee', source: 'TimeLords', jumpStability: 4, name: 'Bowie knife', tl: '3', dv: 'STR/4 +1/+1', initMod: -1, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 3, meleeHands: '1H', size: 3, massKg: 0.4, weaponAv: 5, costCr: 65, origin: 'Any', skillPath: 'Melee: Knife', slot: 'weapon_hand', notes: 'TimeLords p.134 · Heavy fighting knife · Jump Stability 4.' },
  { id: 'tl_me_02', category: 'melee', source: 'TimeLords', jumpStability: 4, name: 'Scimitar', tl: '3', dv: 'STR/4 +3/+2', initMod: -2, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 4, meleeHands: '1H', size: 5, massKg: 1.6, weaponAv: 10, costCr: 195, origin: 'Any', skillPath: 'Melee: Sword', slot: 'weapon_hand', notes: 'TimeLords p.134 · Curved cavalry/dueling saber · Jump Stability 4.' },
  { id: 'tl_me_03', category: 'melee', source: 'TimeLords', jumpStability: 4, name: 'Rapier', tl: '5', dv: 'STR/4 +2/+2', initMod: -2, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 4, meleeHands: '1H', size: 5, massKg: 0.7, weaponAv: 5, costCr: 120, origin: 'Any', skillPath: 'Melee: Sword: Fencing', slot: 'weapon_hand', notes: 'TimeLords p.134 (Init -2 cut / -1 thrust; Apocalypse p.123 variant: +0/+2, -1, AV 4) · Jump Stability 4.' },
  { id: 'tl_me_04', category: 'melee', source: 'TimeLords', jumpStability: 4, name: 'Flail (2H)', tl: '3', dv: 'STR/4 +4', initMod: -3, meleeSkillMod: 0, damageType: 'comb.(b)', meleeLength: 4, meleeHands: '2H', size: 5, massKg: 2.7, weaponAv: 10, costCr: 325, origin: 'Any', skillPath: 'Melee: Flail', slot: 'weapon_hand', notes: 'TimeLords p.134 · AV 10 head / 5 haft · Jump Stability 4.' },
  { id: 'tl_ar_01', category: 'armor', source: 'TimeLords', jumpStability: 4, name: 'Bioarmor (Guardian Living Suit)', tl: '15', soak: 6, bt: 6, hardened: false, locArmor: makeLocArmor(ALL_BODY_LOCS, 6, 6), size: 0, massKg: 0, costCr: 0, slot: 'torso', notes: 'TimeLords p.49: Guardian bio-engineered composite exoskeleton; survives Temporal Jumps & null fields! Grants +8 net STR, HLT 6 exertion (runs days on stomach), air filtration, climate control, night biolamps, ultrasonic comms. Loses 1 STR per 2 pts impairment wearer takes through armor. Must be worn naked; susceptible to disease/poisons.' },
  { id: 'tl_eq_01', category: 'equipment', source: 'TimeLords', jumpStability: 4, name: 'Matrix (Designer Temporal Device)', tl: '26', size: 2, massKg: 0.5, weaponAv: 30, costCr: 0, slot: 'stowed', notes: 'TimeLords pp.35–40: Fist-sized Designer dodecahedron; immune to temporal Jump side effects. Bare-skin activation by Lucifer-descended genetic key; Base Jump Diff 12 (10s, WIL Matrix skill), ~6m spherical jump field.' },

  // ═══════════════════════════════════════════════════════════════════════════
  // DREAMTIME (TL1 Aboriginal Fantasy, pp. 22, 50)
  // ═══════════════════════════════════════════════════════════════════════════
  { id: 'dt_ar_01', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Thrown rock (TL1)', dv: 'STR/4(n)', initMod: 1, rm: -1, size: 2, tl: '1', massKg: 0.4, rof: '1', weaponAv: 2, costCr: 0, origin: 'Dreamtime', damageType: 'comb.(b)', skillPath: 'Projectile: Rocks', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Fist-sized throwing stone (barter value 0).' },
  { id: 'dt_ar_02', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Thrown spear (TL1)', dv: 'STR/4(n)+2', initMod: -3, rm: 0, size: 7, tl: '1', massKg: 1.5, rof: '1', weaponAv: 2, costCr: 12, origin: 'Dreamtime', damageType: 'lethal(p)', skillPath: 'Projectile: Spears', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Flint-tipped hunting javelin (barter value 12).' },
  { id: 'dt_ar_03', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Thrown axe (TL1)', dv: 'STR/4(n)+2', initMod: -3, rm: -1, size: 3, tl: '1', massKg: 1.2, rof: '1', weaponAv: 4, costCr: 12, origin: 'Dreamtime', damageType: 'lethal(c)', skillPath: 'Projectile: Thrown Axe', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Stone-headed throwing axe, AV 4/2 (barter value 12).' },
  { id: 'dt_ar_04', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Bow (STR 4, TL1)', dv: '2', initMod: 1, rm: 0, size: 5, tl: '1', massKg: 0.7, rof: '1', weaponAv: 1, costCr: 5, origin: 'Dreamtime', damageType: 'lethal(p)', skillPath: 'Projectile: Bows', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Simple hardwood bow (barter value 5).' },
  { id: 'dt_ar_05', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Bow (STR 5, TL1)', dv: '3', initMod: 1, rm: 1, size: 6, tl: '1', massKg: 1.3, rof: '1', weaponAv: 1, costCr: 6, origin: 'Dreamtime', damageType: 'lethal(p)', skillPath: 'Projectile: Bows', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Simple hardwood bow (barter value 6).' },
  { id: 'dt_ar_06', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Bow (STR 6, TL1)', dv: '4', initMod: 0, rm: 1, size: 7, tl: '1', massKg: 1.9, rof: '1', weaponAv: 1, costCr: 7, origin: 'Dreamtime', damageType: 'lethal(p)', skillPath: 'Projectile: Bows', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Heavy hardwood bow (barter value 7).' },
  { id: 'dt_ar_07', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Bow (STR 7, TL1)', dv: '6', initMod: 0, rm: 2, size: 8, tl: '1', massKg: 3.0, rof: '1', weaponAv: 1, costCr: 9, origin: 'Dreamtime', damageType: 'lethal(p)', skillPath: 'Projectile: Bows', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Heroic warbow (barter value 9).' },
  { id: 'dt_ar_08', category: 'archaic', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Arrows (6, TL1)', size: 3, tl: '1', massKg: 0.6, weaponAv: 1, costCr: 3, origin: 'Dreamtime', slot: 'stowed', notes: 'Dreamtime p.50 · Six flint-tipped arrows (barter value 3).' },
  { id: 'dt_me_01', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Stone Small knife (TL1)', tl: '1', dv: 'STR/4 +0', initMod: 1, meleeSkillMod: -1, damageType: 'lethal(c/p)', meleeLength: 2, meleeHands: '1H', size: 1, massKg: 0.3, weaponAv: 2, costCr: 4, origin: 'Dreamtime', skillPath: 'Melee: Knife', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Chipped flint blade with leather wrap (barter value 4).' },
  { id: 'dt_me_02', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Stone Large knife (TL1)', tl: '1', dv: 'STR/4 +1', initMod: 0, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 2, meleeHands: '1H', size: 2, massKg: 0.6, weaponAv: 2, costCr: 6, origin: 'Dreamtime', skillPath: 'Melee: Knife', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Long flint hunting blade (barter value 6).' },
  { id: 'dt_me_03', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Stone Hand axe (TL1)', tl: '1', dv: 'STR/4 +2', initMod: -3, meleeSkillMod: 0, damageType: 'lethal(c)', meleeLength: 2, meleeHands: '1H', size: 3, massKg: 1.2, weaponAv: 4, costCr: 12, origin: 'Dreamtime', skillPath: 'Melee: Axe', slot: 'weapon_hand', notes: 'Dreamtime p.50 · AV 4 head / 2 haft (barter value 12).' },
  { id: 'dt_me_04', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Stone Large axe (TL1)', tl: '1', dv: 'STR/4 +3', initMod: -4, meleeSkillMod: 0, damageType: 'lethal(c)', meleeLength: 3, meleeHands: '2H', size: 5, massKg: 2.0, weaponAv: 5, costCr: 20, origin: 'Dreamtime', skillPath: 'Melee: Axe', slot: 'weapon_hand', notes: 'Dreamtime p.50 · AV 5 head / 3 haft (barter value 20).' },
  { id: 'dt_me_05', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Club (TL1)', tl: '1', dv: 'STR/4 +3', initMod: -4, meleeSkillMod: 0, damageType: 'comb.(b)', meleeLength: 4, meleeHands: '1H/2H', size: 9, massKg: 2.5, weaponAv: 4, costCr: 20, origin: 'Dreamtime', skillPath: 'Melee: Club', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Heavy hardwood war club (barter value 20).' },
  { id: 'dt_me_06', category: 'melee', source: 'Dreamtime', jumpStability: 4, name: 'Primitive Spear (TL1)', tl: '1', dv: 'STR/4 +2', initMod: -3, meleeSkillMod: 0, damageType: 'lethal(p)', meleeLength: 5, meleeHands: '2H', size: 7, massKg: 1.5, weaponAv: 2, costCr: 12, origin: 'Dreamtime', skillPath: 'Melee: Spear', slot: 'weapon_hand', notes: 'Dreamtime p.50 · Stone-tipped hunting spear (barter value 12).' },
  { id: 'dt_arm_01', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Skins (Torso, TL1)', tl: '1', soak: 1, bt: 1, locArmor: makeLocArmor(TORSO_LOCS, 1, 1), size: 0, massKg: 0.7, costCr: 10, slot: 'torso', notes: 'Dreamtime p.50 · Tanned hides (barter value 10); applies normally vs most weapons. Arms 0.5kg (val 5), Lower legs 0.7kg (val 5).' },
  { id: 'dt_arm_02', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Skins (Arms, TL1)', tl: '1', soak: 1, bt: 1, locArmor: makeLocArmor(ARM_LOCS, 1, 1), size: 0, massKg: 0.5, costCr: 5, slot: 'arms', notes: 'Dreamtime p.50 · Tanned hide sleeves/bracers (barter value 5).' },
  { id: 'dt_arm_03', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Skins (Lower legs, TL1)', tl: '1', soak: 1, bt: 1, locArmor: makeLocArmor(LEG_LOCS, 1, 1), size: 0, massKg: 0.7, costCr: 5, slot: 'legs', notes: 'Dreamtime p.50 · Tanned hide leggings/moccasins (barter value 5).' },
  { id: 'dt_arm_04', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Winter skins (Torso & Arms, TL1)', tl: '1', soak: 2, bt: 2, locArmor: makeLocArmor([...TORSO_LOCS, ...ARM_LOCS], 2, 2), size: 0, massKg: 3.5, costCr: 20, slot: 'torso', notes: 'Dreamtime p.50 · Heavy winter furs (barter value 20); applies normally vs most weapons.' },
  { id: 'dt_arm_05', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Winter skins (Legs, TL1)', tl: '1', soak: 2, bt: 2, locArmor: makeLocArmor(LEG_LOCS, 2, 2), size: 0, massKg: 2.0, costCr: 10, slot: 'legs', notes: 'Dreamtime p.50 · Heavy winter leg furs (barter value 10).' },
  { id: 'dt_arm_06', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Animal skull helmet (TL1)', tl: '1', soak: 3, bt: 1, locArmor: makeLocArmor(['head'], 3, 1), size: 0, massKg: 2.0, costCr: 20, slot: 'head', notes: 'Dreamtime p.50 · Protects head & neck, not face (barter value 20).' },
  { id: 'dt_arm_07', category: 'armor', source: 'Dreamtime', jumpStability: 4, name: 'Fur cap (TL1)', tl: '1', soak: 0, bt: 1, locArmor: makeLocArmor(['head'], 0, 1), size: 0, massKg: 0.5, costCr: 3, slot: 'head', notes: 'Dreamtime p.50 · Protects head & neck, not face (barter value 3).' },
  { id: 'dt_eq_01', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Jewelry (Dreamtime beads/bone)', tl: '1', massKg: 0.3, size: 2, weaponAv: 1, costCr: 10, slot: 'stowed', notes: 'Dreamtime p.50 · Ornamental/status jewelry (barter value 10).' },
  { id: 'dt_eq_02', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Waterskin (Dreamtime, 1 day)', tl: '1', massKg: 2.0, size: 3, weaponAv: 1, costCr: 2, slot: 'stowed', notes: 'Dreamtime p.50 · Holds 1 day water (barter value 2).' },
  { id: 'dt_eq_03', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Carrying sack (TL1)', tl: '1', massKg: 2.0, size: 50, weaponAv: 1, costCr: 2, slot: 'carried', notes: 'Dreamtime p.50 · Holds up to Size 40 of items (barter value 2).' },
  { id: 'dt_eq_04', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Armory tools (TL1 flint-knapping)', tl: '1', massKg: 1.0, size: 3, weaponAv: 2, costCr: 20, slot: 'stowed', notes: 'Dreamtime p.50 · Antler hammers, stone abraders, sinew tools for crafting weapons (barter value 20).' },
  { id: 'dt_eq_05', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Wicker carrying basket (TL1)', tl: '1', massKg: 1.0, size: 50, weaponAv: 1, costCr: 5, slot: 'carried', notes: 'Dreamtime p.50 · Holds up to Size 45 of items (barter value 5).' },
  { id: 'dt_eq_06', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Belt pouch (TL1)', tl: '1', massKg: 0.2, size: 5, weaponAv: 1, costCr: 1, slot: 'carried', notes: 'Dreamtime p.50 · Holds up to Size 4 of items (barter value 1).' },
  { id: 'dt_eq_07', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Leather rope, 10m (TL1)', tl: '1', massKg: 5.0, size: 5, weaponAv: 2, costCr: 10, slot: 'stowed', notes: 'Dreamtime p.50 · Braided hide rope supporting a large person (barter value 10).' },
  { id: 'dt_eq_08', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Hut, per person (TL1)', tl: '1', massKg: 30, size: 200, weaponAv: 2, costCr: 100, slot: 'stowed', notes: 'Dreamtime p.50 · Portable wooden frame & hide dwelling (barter value 100).' },
  { id: 'dt_eq_09', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Sleeping mat (TL1)', tl: '1', massKg: 1.0, size: 10, weaponAv: 1, costCr: 2, slot: 'stowed', notes: 'Dreamtime p.50 · Rolled grass/hide travel mat (barter value 2).' },
  { id: 'dt_eq_10', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Fur blanket (TL1)', tl: '1', massKg: 2.0, size: 10, weaponAv: 1, costCr: 5, slot: 'stowed', notes: 'Dreamtime p.50 · Provides 10°C temperature shift (barter value 5).' },
  { id: 'dt_eq_11', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Pohnee sledge (TL1)', tl: '1', massKg: 15, size: 200, weaponAv: 3, costCr: 20, slot: 'stowed', notes: 'Dreamtime p.50 · Travois pulled by Pohnee; can transport injured person (barter value 20).' },
  { id: 'dt_eq_12', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Talisman: Sunstone', tl: '1', massKg: 0.4, size: 2, weaponAv: 6, costCr: 0, slot: 'stowed', notes: 'Dreamtime p.22 · Glows with eternal light; speaking words of power unleashes blinding/burning Sun shakt burst (may crack stone and blind wielder).' },
  { id: 'dt_eq_13', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Talisman: Black Tear', tl: '1', massKg: 0.2, size: 1, weaponAv: 4, costCr: 0, slot: 'stowed', notes: 'Dreamtime p.22 · Fallen black glass containing 10 SP for visual scrying (-1 SP per use until it crumbles; Moon shakt sees everything viewed through it).' },
  { id: 'dt_eq_14', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Talisman: Pointed Rock', tl: '1', massKg: 0.5, size: 2, weaponAv: 5, costCr: 0, slot: 'stowed', notes: 'Dreamtime p.22 · Conical sky-stone; breaking it during casting grants 1 free Multiple of any type for the duration of that spell.' },
  { id: 'dt_eq_15', category: 'equipment', source: 'Dreamtime', jumpStability: 4, name: 'Talisman: Motherstone', tl: '1', massKg: 1.0, size: 2, weaponAv: 15, costCr: 0, slot: 'stowed', notes: 'Dreamtime p.22 · Rippled black meteoric iron ovoid; can be hammered into a legendary knife/spearhead that shatters stone and pierces hide like metal.' },

  // ═══════════════════════════════════════════════════════════════════════════
  // DOWN IN FLAMES (BTRC #7105, pp. 8, 16, 24, 29, 40, 46)
  // ═══════════════════════════════════════════════════════════════════════════
  { id: 'dif_p_01', category: 'pistol', source: 'Down in Flames', name: 'Astra 680 revolver', caliber: '.38 Spec.', dv: '6', initMod: 1, rm: 1, size: 3, tl: '11', massKg: 0.6, rof: '2', clip: '6i', weaponAv: 5, costCr: 200, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.8 · Snub-nose .38 Special revolver.' },
  { id: 'dif_p_02', category: 'pistol', source: 'Down in Flames', name: 'Old revolver .22LR', caliber: '.22LR', dv: '4', initMod: 2, rm: 1, size: 3, tl: '9', massKg: 0.7, rof: '3', clip: '9i', weaponAv: 6, costCr: 135, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.29 · 9-shot .22LR revolver.' },
  { id: 'dif_p_03', category: 'pistol', source: 'Down in Flames', name: 'Makarov', caliber: '9mm Sov.', dv: '5', initMod: 2, rm: 0, size: 2, tl: '11', massKg: 0.8, extraClipKg: 0.2, rof: '4', clip: '8c', weaponAv: 6, costCr: 290, origin: 'Russia', slot: 'weapon_hand', notes: 'Down in Flames p.40 · 9×18mm Makarov service pistol.' },
  { id: 'dif_p_04', category: 'pistol', source: 'Down in Flames', name: 'Beretta 96', caliber: '.40 S&W', dv: '7', initMod: 1, rm: 2, size: 3, tl: '11', massKg: 1.1, extraClipKg: 0.2, rof: '4', clip: '13c', weaponAv: 6, costCr: 600, origin: 'Italy', slot: 'weapon_hand', notes: 'Down in Flames p.46 · .40 S&W service pistol.' },
  { id: 'dif_p_05', category: 'pistol', source: 'Down in Flames', name: 'Sig P226', caliber: '.357 Sig', dv: '8', initMod: 1, rm: 2, size: 3, tl: '11', massKg: 1.1, extraClipKg: 0.3, rof: '4', clip: '15c', weaponAv: 6, costCr: 800, origin: 'Switz.', slot: 'weapon_hand', notes: 'Down in Flames p.46 · Federal agency .357 Sig sidearm.' },
  { id: 'dif_p_06', category: 'pistol', source: 'Down in Flames', name: 'Glock 29', caliber: '10mm', dv: '7', initMod: 2, rm: 1, size: 2, tl: '12', massKg: 0.9, extraClipKg: 0.2, rof: '4', clip: '10c', weaponAv: 6, costCr: 600, origin: 'Austria', slot: 'weapon_hand', notes: 'Down in Flames p.46 · Subcompact 10mm concealed pistol.' },
  { id: 'dif_p_07', category: 'pistol', source: 'Down in Flames', name: 'Pepper spray (large)', caliber: 'OC Spray', dv: 'Special (blind/pain)', initMod: 2, rm: 0, size: 3, tl: '11', massKg: 0.4, rof: '2', clip: '10', weaponAv: 2, costCr: 40, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.29 · Non-lethal chemical irritant spray.' },
  { id: 'dif_smg_01', category: 'smg', source: 'Down in Flames', name: 'H&K MP5', caliber: '9mm', dv: '7', initMod: 1, rm: 2, size: 7, tl: '11', massKg: 3.2, extraClipKg: 0.5, rof: '15', clip: '30c', weaponAv: 6, costCr: 1200, origin: 'Germany', slot: 'weapon_hand', notes: 'Down in Flames p.29 · Tactical 9mm submachinegun.' },
  { id: 'dif_smg_02', category: 'smg', source: 'Down in Flames', name: 'Bizon-1', caliber: '9mm Sov.', dv: '6', initMod: 0, rm: 1, size: 6, tl: '11', massKg: 3.0, extraClipKg: 0.5, rof: '10', clip: '66c', weaponAv: 6, costCr: 220, origin: 'Russia', slot: 'weapon_hand', notes: 'Down in Flames p.40 · Helical-mag SMG (RM 1 folded / 2 ext; Sz 6 folded / 9 ext).' },
  { id: 'dif_sg_01', category: 'shotgun', source: 'Down in Flames', name: 'Mossberg 500', caliber: '12ga', dv: '11 (Shot: 4+0)', initMod: 0, rm: 2, size: 13, tl: '11', massKg: 3.4, rof: '2', clip: '8i', weaponAv: 7, costCr: 400, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.46 · Pump-action 12ga (Slug DV 11 RM 2; Buckshot DV 4(+0) RM 1).' },
  { id: 'dif_r_01', category: 'rifle', source: 'Down in Flames', name: 'M-16 HBAR', caliber: '5.56mm', dv: '16', initMod: 0, rm: 5, size: 14, tl: '11', massKg: 4.1, extraClipKg: 0.5, rof: '6', clip: '30c', weaponAv: 6, costCr: 1510, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.16 · Heavy-barrel match/designated marksman M-16.' },
  { id: 'dif_r_02', category: 'rifle', source: 'Down in Flames', name: 'FAMAS', caliber: '5.56mm', dv: '16', initMod: 0, rm: 4, size: 10, tl: '11', massKg: 4.0, extraClipKg: 0.4, rof: '15', clip: '25c', weaponAv: 6, costCr: 840, origin: 'France', slot: 'weapon_hand', notes: 'Down in Flames p.24 · French bullpup assault rifle.' },
  { id: 'dif_ar_01', category: 'archaic', source: 'Down in Flames', name: 'Spear gun', dv: '4', initMod: 0, rm: 1, size: 11, tl: '11', massKg: 2.5, extraClipKg: 0.4, rof: '1', clip: '1i', weaponAv: 3, costCr: 200, origin: 'USA', slot: 'weapon_hand', notes: 'Down in Flames p.8 · Underwater/short-range spear launcher.' },
  { id: 'dif_me_01', category: 'melee', source: 'Down in Flames', name: 'Machete', tl: '9', dv: 'STR/4 +2', initMod: -2, meleeSkillMod: -1, damageType: 'lethal(c)', meleeLength: 4, meleeHands: '1H', size: 5, massKg: 0.9, weaponAv: 6, costCr: 30, origin: 'Any', skillPath: 'Melee: Sword: Machete', slot: 'weapon_hand', notes: 'Down in Flames p.8 (p.46 light variant: +1, Init -1, 0.4kg, AV 5, 20Cr).' },
  { id: 'dif_me_02', category: 'melee', source: 'Down in Flames', name: 'Rock hammer', tl: '9', dv: 'STR/4 +2', initMod: -1, meleeSkillMod: -1, damageType: 'lethal(p)', meleeLength: 3, meleeHands: '1H', size: 5, massKg: 0.9, weaponAv: 6, costCr: 50, origin: 'Any', skillPath: 'Melee: Club: Hammer', slot: 'weapon_hand', notes: 'Down in Flames p.8 (p.40 heavy geological variant: lethal(b/p), Init -2, Sz 3, AV 12, 25Cr).' },
  { id: 'dif_me_03', category: 'melee', source: 'Down in Flames', name: 'Crowbar', tl: '5', dv: 'STR/4 +2', initMod: -3, meleeSkillMod: -1, damageType: 'comb.(b)', meleeLength: 4, meleeHands: '1H/2H', size: 9, massKg: 4.0, weaponAv: 14, costCr: 30, origin: 'Any', skillPath: 'Melee: Club', slot: 'weapon_hand', notes: 'Down in Flames pp.16, 24, 29, 40 · Heavy prybar/improvised weapon.' },
  { id: 'dif_me_04', category: 'melee', source: 'Down in Flames', name: 'Dress saber', tl: '5', dv: 'STR/4 +2/+2', initMod: -2, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 4, meleeHands: '1H', size: 4, massKg: 1.4, weaponAv: 10, costCr: 170, origin: 'Any', skillPath: 'Melee: Sword: Saber', slot: 'weapon_hand', notes: 'Down in Flames p.16 · Init -2 cut / -1 thrust.' },
  { id: 'dif_me_05', category: 'melee', source: 'Down in Flames', name: 'Diving knife', tl: '5', dv: 'STR/4 +1', initMod: 0, meleeSkillMod: 0, damageType: 'lethal(c)', meleeLength: 2, meleeHands: '1H', size: 1, massKg: 0.3, weaponAv: 4, costCr: 40, origin: 'Any', skillPath: 'Melee: Knife', slot: 'weapon_hand', notes: 'Down in Flames p.24 · Stainless steel serrated dive blade.' },
  { id: 'dif_me_06', category: 'melee', source: 'Down in Flames', name: 'Flick knife', tl: '11', dv: 'STR/4 +0/+0', initMod: 0, meleeSkillMod: 0, damageType: 'lethal(c/p)', meleeLength: 2, meleeHands: '1H', size: 0, massKg: 0.2, weaponAv: 4, costCr: 10, origin: 'Any', skillPath: 'Melee: Knife', slot: 'weapon_hand', notes: 'Down in Flames p.29 · Concealable switchblade/folding knife.' },
  { id: 'dif_me_07', category: 'melee', source: 'Down in Flames', name: 'Baseball bat', tl: '9', dv: 'STR/4 +2', initMod: -2, meleeSkillMod: 0, damageType: 'comb.(b)', meleeLength: 4, meleeHands: '2H', size: 9, massKg: 0.9, weaponAv: 3, costCr: 30, origin: 'USA', skillPath: 'Melee: Club', slot: 'weapon_hand', notes: 'Down in Flames p.29 · Hardwood or aluminum bat.' },
  { id: 'dif_arm_01', category: 'armor', source: 'Down in Flames', name: 'Hiking boots', tl: '11', soak: 1, bt: 1, locArmor: makeLocArmor(LEG_LOCS, 1, 1), size: 0, massKg: 1.5, costCr: 150, slot: 'legs', notes: 'Down in Flames p.8 · Feet & lower legs; may add +1 to kick damage.' },
  { id: 'dif_arm_02', category: 'armor', source: 'Down in Flames', name: 'PAGST vest', tl: '11+', soak: 4, bt: 3, locArmor: makeLocArmor(TORSO_LOCS, 4, 3), size: 7, massKg: 4.0, costCr: 100, slot: 'torso', notes: 'Down in Flames p.16 · Torso, neck, shoulders; halved vs melee thrust.' },
  { id: 'dif_arm_03', category: 'armor', source: 'Down in Flames', name: 'Riot helmet (TL10)', tl: '10', soak: 4, bt: 1, locArmor: makeLocArmor(['head'], 4, 1), size: 0, massKg: 0.5, costCr: 60, slot: 'head', notes: 'Down in Flames p.24 · Head & face; halved vs gunfire.' },
  { id: 'dif_arm_04', category: 'armor', source: 'Down in Flames', name: 'Riot shield (TL10)', tl: '10', soak: 3, bt: 1, locArmor: makeLocArmor(['lArm'], 3, 1), size: 50, massKg: 1.0, costCr: 100, slot: 'arms', notes: 'Down in Flames p.24 · Transparent polycarbonate; covers arm + any 2 adjacent areas; halved vs gunfire.' },
  { id: 'dif_arm_05', category: 'armor', source: 'Down in Flames', name: 'Heavy gloves', tl: '9', soak: 1, bt: 1, locArmor: makeLocArmor(ARM_LOCS, 1, 1), size: 2, massKg: 0.4, costCr: 30, slot: 'arms', notes: 'Down in Flames p.29 · Hands & forearms; reinforced palms for climbing.' },
  { id: 'dif_arm_06', category: 'armor', source: 'Down in Flames', name: 'Riot helmet (TL11)', tl: '11', soak: 3, bt: 1, locArmor: makeLocArmor(['head'], 3, 1), size: 0, massKg: 1.2, costCr: 100, slot: 'head', notes: 'Down in Flames p.29 · Head, face & neck with flip-up visor.' },
  { id: 'dif_arm_07', category: 'armor', source: 'Down in Flames', name: 'Riot shield (TL11)', tl: '11', soak: 3, bt: 0, locArmor: makeLocArmor(['lArm'], 3, 0), size: 40, massKg: 1.6, costCr: 200, slot: 'arms', notes: 'Down in Flames p.29 · Black polycarbonate with viewing window; covers any 2 body areas.' },
  { id: 'dif_arm_08', category: 'armor', source: 'Down in Flames', name: 'Winter coat', tl: '8+', soak: 1, bt: 2, locArmor: makeLocArmor([...TORSO_LOCS, ...ARM_LOCS], 1, 2), size: 0, massKg: 4.0, costCr: 100, slot: 'torso', notes: 'Down in Flames p.40 · Neck, torso, arms, upper legs; halved vs punctures or thrusts.' },
  { id: 'dif_arm_09', category: 'armor', source: 'Down in Flames', name: 'Heavy boots', tl: '12', soak: 1, bt: 2, locArmor: makeLocArmor(LEG_LOCS, 1, 2), size: 0, massKg: 1.6, costCr: 150, slot: 'legs', notes: 'Down in Flames p.46 (p.40 TL9 variant: 2.2kg, 100Cr) · Feet (half of lower leg); halved vs punctures/thrusts.' },
  { id: 'dif_arm_10', category: 'armor', source: 'Down in Flames', name: 'Heavy BP vest (Steel Plates)', tl: '10+', soak: 12, bt: 2, locArmor: makeLocArmor(TORSO_LOCS, 12, 2), size: 14, massKg: 9.8, costCr: 200, slot: 'torso', notes: 'Down in Flames p.40 · Steel plate carrier; full AV vs all attacks.' },
  { id: 'dif_arm_11', category: 'armor', source: 'Down in Flames', name: 'Level IIIA BP vest (concealed)', tl: '12', soak: 8, bt: 4, locArmor: makeLocArmor(TORSO_LOCS, 8, 4), size: 10, massKg: 4.7, costCr: 1000, slot: 'torso', notes: 'Down in Flames p.46 · Concealable tactical vest; halved vs punctures or thrusts.' },
  { id: 'dif_arm_12', category: 'armor', source: 'Down in Flames', name: 'Anti-slash vest', tl: '12', soak: 2, bt: 4, locArmor: makeLocArmor(TORSO_LOCS, 2, 4), size: 4, massKg: 2.5, costCr: 600, slot: 'torso', notes: 'Down in Flames p.46 · Full AV vs melee; halved vs firearms.' },
  { id: 'dif_eq_01', category: 'equipment', source: 'Down in Flames', name: 'Solar panel (rigid, 50W)', tl: '12', massKg: 10, size: 100, weaponAv: 2, costCr: 300, slot: 'stowed', notes: 'Down in Flames p.8 · Produces ~50 watts power.' },
  { id: 'dif_eq_02', category: 'equipment', source: 'Down in Flames', name: 'Spare batteries', tl: '12', massKg: 0.3, size: 3, weaponAv: 1, costCr: 10, slot: 'stowed', notes: 'Down in Flames p.8 · Standard battery pack.' },
  { id: 'dif_eq_03', category: 'equipment', source: 'Down in Flames', name: 'Mosquito netting', tl: '12', massKg: 0.1, size: 3, weaponAv: 0, costCr: 20, slot: 'stowed', notes: 'Down in Flames p.8 · Covers one person.' },
  { id: 'dif_eq_04', category: 'equipment', source: 'Down in Flames', name: 'Portable oxy-acetylene torch', tl: '12', massKg: 10, size: 40, weaponAv: 5, costCr: 300, slot: 'stowed', notes: 'Down in Flames p.16 · ~20 minutes of light cutting.' },
  { id: 'dif_eq_05', category: 'equipment', source: 'Down in Flames', name: 'Paramedic kit', tl: '12', massKg: 5.0, size: 40, weaponAv: 2, costCr: 2000, slot: 'stowed', notes: 'Down in Flames p.16 · Adequate for emergencies and minor surgery.' },
  { id: 'dif_eq_06', category: 'equipment', source: 'Down in Flames', name: 'Cellular phone', tl: '12', massKg: 0.4, size: 3, weaponAv: 1, costCr: 500, slot: 'stowed', notes: 'Down in Flames p.24 · 18 hrs standby, 2 hrs talk time.' },
  { id: 'dif_eq_07', category: 'equipment', source: 'Down in Flames', name: 'GPS unit', tl: '12', massKg: 0.4, size: 3, weaponAv: 1, costCr: 250, slot: 'stowed', notes: 'Down in Flames p.24 · Accuracy within 20m anywhere on Earth.' },
  { id: 'dif_eq_08', category: 'equipment', source: 'Down in Flames', name: 'SCUBA outfit', tl: '12', massKg: 10, size: 50, weaponAv: 3, costCr: 800, slot: 'carried', notes: 'Down in Flames p.24 · Good for ~1 hour underwater use.' },
  { id: 'dif_eq_09', category: 'equipment', source: 'Down in Flames', name: 'Goggles & swim fins', tl: '12', massKg: 1.0, size: 20, weaponAv: 1, costCr: 100, slot: 'stowed', notes: 'Down in Flames p.24 · Doubles swimming speed (to ~2m/sec).' },
  { id: 'dif_eq_10', category: 'equipment', source: 'Down in Flames', name: 'Day pack', tl: '10+', massKg: 0.7, size: 30, weaponAv: 5, costCr: 30, slot: 'carried', notes: 'Down in Flames p.24 (p.29 TL11 ultralight: 0.2kg, holds Size 45, 40Cr) · Holds up to Size 25.' },
  { id: 'dif_eq_11', category: 'equipment', source: 'Down in Flames', name: 'Spray paint can', tl: '11', massKg: 0.4, size: 3, weaponAv: 2, costCr: 5, slot: 'stowed', notes: 'Down in Flames p.29 · Choice of colors.' },
  { id: 'dif_eq_12', category: 'equipment', source: 'Down in Flames', name: 'Grappling hook (folding)', tl: '11', massKg: 1.0, size: 6, weaponAv: 5, costCr: 20, slot: 'stowed', notes: 'Down in Flames p.29 · Folds for concealability.' },
  { id: 'dif_eq_13', category: 'equipment', source: 'Down in Flames', name: 'Bolt cutters', tl: '11', massKg: 3.0, size: 7, weaponAv: 6, costCr: 40, slot: 'stowed', notes: 'Down in Flames p.29 · Cuts up to AV of STR+3 (max 9).' },
  { id: 'dif_eq_14', category: 'equipment', source: 'Down in Flames', name: 'Heavy bike lock', tl: '11', massKg: 1.0, size: 6, weaponAv: 9, costCr: 40, slot: 'stowed', notes: 'Down in Flames p.29 · Mostly impervious to bolt cutters (AV 9).' },
  { id: 'dif_eq_15', category: 'equipment', source: 'Down in Flames', name: 'Pager', tl: '11', massKg: 0.1, size: 1, weaponAv: 1, costCr: 50, slot: 'carried', notes: 'Down in Flames p.29 · Silent vibrate alert option.' },
  { id: 'dif_eq_16', category: 'equipment', source: 'Down in Flames', name: 'Portable CD player', tl: '11', massKg: 0.2, size: 3, weaponAv: 1, costCr: 100, slot: 'stowed', notes: 'Down in Flames p.29 · Personal music player.' },
  { id: 'dif_eq_17', category: 'equipment', source: 'Down in Flames', name: 'Disposable camera', tl: '11', massKg: 0.1, size: 2, weaponAv: 1, costCr: 15, slot: 'stowed', notes: 'Down in Flames p.29 · Built-in flash, 20 exposures.' },
  { id: 'dif_eq_18', category: 'equipment', source: 'Down in Flames', name: 'Camcorder (TL11)', tl: '11', massKg: 1.8, size: 8, weaponAv: 1, costCr: 500, slot: 'stowed', notes: 'Down in Flames p.40 · 10× zoom, 2-hour tape per charge.' },
  { id: 'dif_eq_19', category: 'equipment', source: 'Down in Flames', name: 'Digital camcorder (TL12)', tl: '12', massKg: 0.6, size: 3, weaponAv: 1, costCr: 2500, slot: 'stowed', notes: 'Down in Flames p.46 · Digital video + stills, 2hr tape.' },
  { id: 'dif_eq_20', category: 'equipment', source: 'Down in Flames', name: 'Night vision binoculars', tl: '11', massKg: 1.1, size: 6, weaponAv: 1, costCr: 300, slot: 'stowed', notes: 'Down in Flames p.40 · Mediocre resolution NV optics.' },
  { id: 'dif_eq_21', category: 'equipment', source: 'Down in Flames', name: 'Box of lab glassware', tl: '9', massKg: 10, size: 90, weaponAv: 1, costCr: 200, slot: 'stowed', notes: 'Down in Flames p.40 · Flasks, Bunsen burner, portable chemistry glassware.' },
  { id: 'dif_eq_22', category: 'equipment', source: 'Down in Flames', name: 'Heavy chain, 10m', tl: '9', massKg: 25, size: 30, weaponAv: 7, costCr: 20, slot: 'stowed', notes: 'Down in Flames p.40 · Hooks at each end, 5000kg strength.' },
  { id: 'dif_eq_23', category: 'equipment', source: 'Down in Flames', name: 'M973 Night vision goggles', tl: '11', massKg: 0.7, size: 6, weaponAv: 1, costCr: 4000, slot: 'head', notes: 'Down in Flames p.46 · Restricts visibility to front arc.' },
  { id: 'dif_eq_24', category: 'equipment', source: 'Down in Flames', name: 'Portable gas chromatograph', tl: '11', massKg: 6.0, size: 20, weaponAv: 1, costCr: 8000, slot: 'carried', notes: 'Down in Flames p.46 · Backpack-worn chemical/trace detector ("demon sniffer").' },
  { id: 'dif_eq_25', category: 'equipment', source: 'Down in Flames', name: 'Head box (Warded Containment)', tl: '11', massKg: 3.0, size: 20, weaponAv: 3, costCr: 1000, slot: 'stowed', notes: 'Down in Flames p.46 · Warded box preventing Incarnate regeneration from severed head.' },
  { id: 'dif_eq_26', category: 'equipment', source: 'Down in Flames', name: 'Parabolic microphone', tl: '9', massKg: 1.0, size: 30, weaponAv: 1, costCr: 1000, slot: 'stowed', notes: 'Down in Flames p.46 · Divides listening range by 20, filters background noise.' },
  { id: 'dif_eq_27', category: 'equipment', source: 'Down in Flames', name: 'Handcuffs', tl: '9', massKg: 0.5, size: 2, weaponAv: 6, costCr: 50, slot: 'carried', notes: 'Down in Flames p.46 · High-quality steel cuffs (AV 6).' },
  { id: 'dif_eq_28', category: 'equipment', source: 'Down in Flames', name: 'Concealed video transmitter', tl: '12', massKg: 0.1, size: 1, weaponAv: 1, costCr: 1000, slot: 'stowed', notes: 'Down in Flames p.46 · Power 0 (~few hundred meters range).' },
  { id: 'dif_eq_29', category: 'equipment', source: 'Down in Flames', name: 'Police band radio (Power 1)', tl: '11', massKg: 0.8, size: 5, weaponAv: 2, costCr: 600, slot: 'carried', notes: 'Down in Flames p.46 · Basic scrambling to thwart eavesdropping.' },
  { id: 'dif_vh_01', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'HMMWV (Military Utility)', tl: '11', massKg: 0, size: -2, weaponAv: 2, costCr: 45000, slot: 'stowed', notes: 'Down in Flames p.16 · Armor 2 all (Win 1, Ctrl 5, Eng 6); Max 37m/s (134kph), Acc/Dec 5/6, Turn 5; Pass 6, Cargo 400 (1.6t), Fuel 95L (22L/hr), Tough ×0.5, Terrain 3; Roof M2 mount, winch, R2 transceiver.' },
  { id: 'dif_vh_02', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'M35A2 Cargo Truck', tl: '10', massKg: 0, size: -3, weaponAv: 3, costCr: 60000, slot: 'stowed', notes: 'Down in Flames p.16 · Armor 3 all (Win 1, Ctrl 6, Eng 10); Max 25m/s (90kph), Acc/Dec 2/3, Turn 3; Pass 3, Cargo 1300 (2.6t), Fuel 189L (30L/hr), Tough ×0.25, Terrain 3; Open cargo bed, winch, R2 transceiver.' },
  { id: 'dif_vh_03', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Athenean Queen (Sailboat)', tl: '11', massKg: 0, size: -4, weaponAv: 6, costCr: 150000, slot: 'stowed', notes: 'Down in Flames p.24 · Armor 6 hull / 4 top (Win 2, Ctrl 8, Eng 9); Max 5m/s (18kph sail, ×0.5 aux engine), Acc/Dec 0.4/3, Turn 3; Pass 13 (8+crew), Cargo 1400 (7t), Fuel 500L (5L/hr), Tough ×0.13; R2 radio, R2 radar, GPS.' },
  { id: 'dif_vh_04', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Generic Junker Sedan', tl: '10', massKg: 0, size: -2, weaponAv: 3, costCr: 3000, slot: 'stowed', notes: 'Down in Flames p.29 · Armor 3 all (Win 1, Ctrl 7, Eng 6); Max 42m/s (151kph), Acc/Dec 4/5, Turn 6; Pass 4, Cargo 150 (150kg), Fuel 60L (15L/hr), Tough ×0.5, Terrain 1.' },
  { id: 'dif_vh_05', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Motor Scooter', tl: '10', massKg: 0, size: -1, weaponAv: 2, costCr: 1200, slot: 'stowed', notes: 'Down in Flames p.29 · Armor 2 all (Ctrl 3, Eng 2); Max 19m/s (68kph), Acc/Dec 3/6, Turn 6; Pass 2, Cargo 25 (25kg), Fuel 10L (30L/hr), Tough ×1.0, Terrain 1, riders unprotected.' },
  { id: 'dif_vh_06', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Trabant 601 Sedan', tl: '10', massKg: 0, size: -2, weaponAv: 2, costCr: 1500, slot: 'stowed', notes: 'Down in Flames p.40 · Armor 2 all (Win 1, Ctrl 3, Eng 4); Max 27m/s (97kph), Acc/Dec 2/5, Turn 4; Pass 4, Cargo 100 (0.2t), Fuel 22L (5L/hr), Tough ×0.5, Terrain 1; No fuel gauge, 1-in-10 fail to start.' },
  { id: 'dif_vh_07', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Izhmash 27156 Delivery Truck', tl: '10', massKg: 0, size: -2, weaponAv: 3, costCr: 6500, slot: 'stowed', notes: 'Down in Flames p.40 · Armor 3 all (Win 1, Ctrl 3, Eng 5); Max 35m/s (126kph), Acc/Dec 3/5, Turn 5; Pass 3, Cargo 600 (0.6t), Fuel 75L (15L/hr), Tough ×0.5, Terrain 1.' },
  { id: 'dif_vh_08', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Chevrolet Suburban (Upgraded)', tl: '12', massKg: 0, size: -2, weaponAv: 3, costCr: 55000, slot: 'stowed', notes: 'Down in Flames p.46 · Armor 3 all + shatter-resistant glass (Win 3, Ctrl 5, Eng 7); Max 56m/s (204kph), Acc/Dec 5/4, Turn 5; Pass 6, Cargo 600 (0.6t), Fuel 152L (40L/hr), Tough ×0.5, Terrain 2; R2 radio, R1 phone, R2 data computer.' },
  { id: 'dif_vh_09', category: 'vehicle_lifestyle', source: 'Down in Flames', name: 'Porsche 968 Boxster', tl: '12', massKg: 0, size: -2, weaponAv: 2, costCr: 48000, slot: 'stowed', notes: 'Down in Flames p.46 · Armor 2 (Top 1, Win 2, Ctrl 4, Eng 5); Max 64m/s (230kph), Acc/Dec 7/7, Turn 7; Pass 2, Cargo 100 (0.2t), Fuel 100L (42L/hr), Tough ×0.5, Terrain 1, convertible.' },

  // ═══════════════════════════════════════════════════════════════════════════
  // APOCALYPSE (BTRC #7104, pp. 45–46, 122–125)
  // ═══════════════════════════════════════════════════════════════════════════
  { id: 'ap_p_01', category: 'pistol', source: 'Apocalypse', name: 'Browning Hi-Power', caliber: '9mm', dv: '6', initMod: 1, rm: 2, size: 3, tl: '9', massKg: 1.1, extraClipKg: 0.2, rof: '4', clip: '13c', weaponAv: 6, costCr: 630, origin: 'USA', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Classic 13-rd 9mm military pistol.' },
  { id: 'ap_p_02', category: 'pistol', source: 'Apocalypse', name: 'Derringer .22LR', caliber: '.22LR', dv: '3', initMod: 2, rm: -1, size: 1, tl: '9', massKg: 0.3, rof: '2', clip: '2i', weaponAv: 5, costCr: 85, origin: 'P.I.T.', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Twin-barrel hideout pistol.' },
  { id: 'ap_p_03', category: 'pistol', source: 'Apocalypse', name: 'Lebel 1892', caliber: '8mm', dv: '4', initMod: 1, rm: 1, size: 2, tl: '8', massKg: 0.8, rof: '3', clip: '6i', weaponAv: 6, costCr: 120, origin: 'France', slot: 'weapon_hand', notes: 'Apocalypse p.123 · French service revolver.' },
  { id: 'ap_p_04', category: 'pistol', source: 'Apocalypse', name: 'Luger P08', caliber: '9mm', dv: '6', initMod: 1, rm: 2, size: 3, tl: '9', massKg: 1.1, extraClipKg: 0.2, rof: '4', clip: '8c', weaponAv: 7, costCr: 600, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Toggle-lock Reich officer sidearm.' },
  { id: 'ap_p_05', category: 'pistol', source: 'Apocalypse', name: 'Nambu 1925', caliber: '8mm', dv: '4', initMod: 1, rm: 1, size: 2, tl: '8', massKg: 0.9, extraClipKg: 0.1, rof: '4', clip: '8c', weaponAv: 6, costCr: 250, origin: 'Ris. Sun', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Empire of the Rising Sun sidearm.' },
  { id: 'ap_p_06', category: 'pistol', source: 'Apocalypse', name: 'Sawed-off shotgun', caliber: '12ga', dv: '9 (Shot: 3+0)', initMod: 0, rm: -1, size: 7, tl: '9', massKg: 2.7, rof: '2', clip: '2i', weaponAv: 7, costCr: 180, origin: 'P.I.T.', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Short-barrel double 12ga (Slug DV 9 RM -1; Buckshot DV 3(+0) RM -1).' },
  { id: 'ap_p_07', category: 'pistol', source: 'Apocalypse', name: 'Tokarev TT-33', caliber: '7.63mm', dv: '5', initMod: 1, rm: 1, size: 3, tl: '9', massKg: 1.0, extraClipKg: 0.1, rof: '4', clip: '8c', weaponAv: 6, costCr: 290, origin: 'USSR', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Surplus Eastern Front pistol.' },
  { id: 'ap_p_08', category: 'pistol', source: 'Apocalypse', name: 'Walther PPK', caliber: '7.65mm', dv: '3', initMod: 2, rm: 0, size: 1, tl: '9', massKg: 0.6, extraClipKg: 0.1, rof: '4', clip: '7c', weaponAv: 6, costCr: 250, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Compact Reich detective/agent pistol.' },
  { id: 'ap_p_09', category: 'pistol', source: 'Apocalypse', name: 'Webley .455', caliber: '.455', dv: '4', initMod: 1, rm: 1, size: 3, tl: '9', massKg: 1.1, rof: '2', clip: '6i', weaponAv: 7, costCr: 130, origin: 'England', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Top-break British service revolver.' },
  { id: 'ap_p_10', category: 'pistol', source: 'Apocalypse', name: 'Zip gun', caliber: '9mm', dv: '5', initMod: 2, rm: -2, size: 1, tl: '9', massKg: 0.7, rof: '1', clip: '1i', weaponAv: 5, costCr: 10, origin: 'P.I.T.', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Crude improvised single-shot pipe pistol.' },
  { id: 'ap_smg_01', category: 'smg', source: 'Apocalypse', name: 'MP-40', caliber: '9mm', dv: '6', initMod: 0, rm: 1, size: 9, tl: '9', massKg: 4.5, extraClipKg: 0.5, rof: '8', clip: '32c', weaponAv: 7, costCr: 240, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Standard Kaiser Reich submachinegun.' },
  { id: 'ap_r_01', category: 'rifle', source: 'Apocalypse', name: 'Arisaka 1905', caliber: '6.5mm', dv: '15', initMod: 0, rm: 4, size: 13, tl: '8', massKg: 4.2, rof: '1', clip: '5i', weaponAv: 9, costCr: 360, origin: 'Ris. Sun', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Empire of the Rising Sun bolt-action rifle.' },
  { id: 'ap_r_02', category: 'rifle', source: 'Apocalypse', name: 'Carcano 91/41', caliber: '6.5mm', dv: '15', initMod: 0, rm: 4, size: 11, tl: '8', massKg: 3.9, rof: '1', clip: '6i', weaponAv: 9, costCr: 340, origin: 'Italy', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Italian bolt-action infantry rifle.' },
  { id: 'ap_sg_01', category: 'shotgun', source: 'Apocalypse', name: 'Hunting shotgun (TL8)', caliber: '12ga', dv: '9 (Shot: 3+0)', initMod: 0, rm: 2, size: 15, tl: '8', massKg: 4.3, rof: '2', clip: '2i', weaponAv: 8, costCr: 360, origin: 'Any', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Double-barrel 12ga (Slug DV 9 RM 2; Buckshot DV 3(+0) RM 1).' },
  { id: 'ap_r_03', category: 'rifle', source: 'Apocalypse', name: 'Enfield No.4', caliber: '.303', dv: '15', initMod: 0, rm: 4, size: 11, tl: '9', massKg: 4.4, extraClipKg: 0.3, rof: '1', clip: '10c', weaponAv: 8, costCr: 380, origin: 'England', slot: 'weapon_hand', notes: 'Apocalypse p.123 · British .303 bolt-action rifle.' },
  { id: 'ap_r_04', category: 'rifle', source: 'Apocalypse', name: 'Karabiner 98K', caliber: '7.92mm', dv: '19', initMod: -1, rm: 4, size: 13, tl: '9', massKg: 4.4, rof: '1', clip: '5i', weaponAv: 9, costCr: 540, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Standard Reich bolt-action Mauser.' },
  { id: 'ap_r_05', category: 'rifle', source: 'Apocalypse', name: 'MAS 1936', caliber: '7.54mm', dv: '18', initMod: 0, rm: 4, size: 13, tl: '9', massKg: 4.1, rof: '1', clip: '5i', weaponAv: 8, costCr: 480, origin: 'France', slot: 'weapon_hand', notes: 'Apocalypse p.123 · French bolt-action infantry rifle.' },
  { id: 'ap_r_06', category: 'rifle', source: 'Apocalypse', name: 'RSC 1918/35', caliber: '8mm Lebel', dv: '17', initMod: -1, rm: 4, size: 13, tl: '9', massKg: 4.8, rof: '4', clip: '5i', weaponAv: 8, costCr: 620, origin: 'France', slot: 'weapon_hand', notes: 'Apocalypse p.123 · French semi-auto battle rifle.' },
  { id: 'ap_r_07', category: 'rifle', source: 'Apocalypse', name: 'Sturmgewehr 74', caliber: '8mm Kurz', dv: '13', initMod: 0, rm: 4, size: 11, tl: '9', massKg: 5.2, extraClipKg: 0.6, rof: '9', clip: '30c', weaponAv: 8, costCr: 490, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Kaiser Reich selective-fire assault rifle.' },
  { id: 'ap_mg_01', category: 'machinegun', source: 'Apocalypse', name: '.30 BAR', caliber: '.30-06', dv: '19', initMod: -1, rm: 4, size: 16, tl: '8', massKg: 9.5, extraClipKg: 0.7, rof: '9', clip: '20c', weaponAv: 8, costCr: 980, origin: 'USA', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Browning Automatic Rifle.' },
  { id: 'ap_mg_02', category: 'machinegun', source: 'Apocalypse', name: 'MG-34S', caliber: '7.92mm', dv: '19', initMod: -1, rm: 4, size: 18, tl: '9', massKg: 15.5, extraClipKg: 5.5, rof: '12', clip: '200e', weaponAv: 8, costCr: 1040, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Lightened Kaiser Reich general-purpose MG.' },
  { id: 'ap_hv_01', category: 'heavy', source: 'Apocalypse', name: 'Flamenpistole (Incendiary)', caliber: '20mm', dv: '3 (1L fire/turn ×10t)', initMod: 1, rm: 0, size: 3, tl: '10', massKg: 0.8, extraClipKg: 0.3, rof: '4', clip: '10c', weaponAv: 5, costCr: 480, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Fires 20mm incendiary shells; deals 1 lethal fire/turn for 10 turns & burns -1 flammable armor/turn.' },
  { id: 'ap_hv_02', category: 'heavy', source: 'Apocalypse', name: 'Grenade (Frag -1)', caliber: 'Thrown', dv: '9/2E', initMod: 1, rm: -1, size: 1, tl: '9', massKg: 0.6, rof: '1', weaponAv: 4, costCr: 5, origin: 'Reich', slot: 'carried', notes: 'Apocalypse p.123 · Standard fragmentation hand grenade.' },
  { id: 'ap_hv_03', category: 'heavy', source: 'Apocalypse', name: 'Panzerschreck 2', caliber: '66mm', dv: '336/6E', initMod: 0, rm: 2, size: 9, tl: '10', massKg: 4.6, extraClipKg: 2.3, rof: '1', clip: '1i', weaponAv: 8, costCr: 170, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Lightened Reich anti-armor rocket launcher.' },
  { id: 'ap_hv_04', category: 'heavy', source: 'Apocalypse', name: 'M20 Bazooka', caliber: '89mm', dv: '420/7E', initMod: -1, rm: 1, size: 22, tl: '9', massKg: 9.6, extraClipKg: 4.1, rof: '1', clip: '1i', weaponAv: 9, costCr: 150, origin: 'USA', slot: 'weapon_hand', notes: 'Apocalypse p.123 · 3.5-inch Super Bazooka anti-tank launcher.' },
  { id: 'ap_hv_05', category: 'heavy', source: 'Apocalypse', name: 'Mortar 81mm', caliber: '81mm', dv: '10E', initMod: -1, rm: 2, size: 15, tl: '9', massKg: 16.8, extraClipKg: 3.4, rof: '1', clip: '1i', weaponAv: 9, costCr: 500, origin: 'Any', slot: 'stowed', notes: 'Apocalypse p.123 · Crew-served indirect fire mortar.' },
  { id: 'ap_hv_06', category: 'heavy', source: 'Apocalypse', name: 'Recoilless rifle 57mm', caliber: '57mm', dv: '362/5E', initMod: -1, rm: 3, size: 15, tl: '9', massKg: 7.4, extraClipKg: 1.6, rof: '1', clip: '1i', weaponAv: 9, costCr: 640, origin: 'Reich', slot: 'weapon_hand', notes: 'Apocalypse p.123 · Shoulder/tripod anti-armor recoilless rifle.' },
  { id: 'ap_arm_01', category: 'armor', source: 'Apocalypse', name: 'Advanced flak vest', tl: '10', soak: 2, bt: 3, locArmor: makeLocArmor(TORSO_LOCS, 2, 3), size: 5, massKg: 1.5, costCr: 200, slot: 'torso', notes: 'Apocalypse p.124 · Torso; adds +3°C to felt temperature.' },
  { id: 'ap_arm_02', category: 'armor', source: 'Apocalypse', name: 'Aluminum chain mail', tl: '10', soak: 2, bt: 3, locArmor: makeLocArmor(TORSO_LOCS, 2, 3), size: 6, massKg: 2.7, costCr: 600, slot: 'torso', notes: 'Apocalypse p.124 · Lightweight mail torso; halved vs punctures or thrusts.' },
  { id: 'ap_arm_03', category: 'armor', source: 'Apocalypse', name: 'Elite armor (Torso)', tl: '10', soak: 7, bt: 6, locArmor: makeLocArmor(TORSO_LOCS, 7, 6), size: 0, massKg: 5.5, costCr: 600, slot: 'torso', notes: 'Apocalypse p.124 · Kaiser Reich elite plate + nylon; adds +6°C to felt temperature.' },
  { id: 'ap_arm_04', category: 'armor', source: 'Apocalypse', name: 'Elite armor (Arms)', tl: '10', soak: 5, bt: 6, locArmor: makeLocArmor(ARM_LOCS, 5, 6), size: 0, massKg: 4.5, costCr: 800, slot: 'arms', notes: 'Apocalypse p.124 · Kaiser Reich elite limb armor.' },
  { id: 'ap_arm_05', category: 'armor', source: 'Apocalypse', name: 'Elite armor (Legs)', tl: '10', soak: 5, bt: 6, locArmor: makeLocArmor(LEG_LOCS, 5, 6), size: 0, massKg: 5.0, costCr: 800, slot: 'legs', notes: 'Apocalypse p.124 · Kaiser Reich elite leg armor.' },
  { id: 'ap_arm_06', category: 'armor', source: 'Apocalypse', name: 'Elite armor (Head)', tl: '10', soak: 7, bt: 1, locArmor: makeLocArmor(['head'], 7, 1), size: 0, massKg: 0.9, costCr: 100, slot: 'head', notes: 'Apocalypse p.124 · Kaiser Reich elite combat helmet.' },
  { id: 'ap_arm_07', category: 'armor', source: 'Apocalypse', name: 'Quilted silk (Full Suit)', tl: '5', soak: 1, bt: 2, locArmor: makeLocArmor(ALL_BODY_LOCS, 1, 2), size: 10, massKg: 3.5, costCr: 280, slot: 'torso', notes: 'Apocalypse p.124 · Torso 1.0kg (60Cr), Arms 0.8kg (80Cr), Legs 1.3kg (80Cr), Head 0.4kg (60Cr). Wearable under other armor; halved vs firearms; +2°C.' },
  { id: 'ap_arm_08', category: 'armor', source: 'Apocalypse', name: 'Lacquered bamboo (Full Suit)', tl: '5', soak: 3, bt: 1, locArmor: makeLocArmor(ALL_BODY_LOCS, 3, 1), size: 0, massKg: 10.5, costCr: 840, slot: 'torso', notes: 'Apocalypse p.124 · Rising Sun samurai armor (Torso 3.0kg/180Cr, Arms 2.4kg/240Cr, Legs 3.9kg/240Cr, Head 1.2kg/180Cr); halved vs punctures/thrusts & firearms; +1°C.' },
  { id: 'ap_arm_09', category: 'armor', source: 'Apocalypse', name: 'Leather shield', tl: '4', soak: 3, bt: 0, locArmor: makeLocArmor(['lArm'], 3, 0), size: 0, massKg: 1.5, costCr: 100, slot: 'arms', notes: 'Apocalypse p.124 · Obscurarri rawhide war shield; halved vs punctures/thrusts & firearms.' },
  { id: 'ap_eq_01', category: 'equipment', source: 'Apocalypse', name: 'Lunarri camp setup', tl: '9', massKg: 25, size: 100, weaponAv: 4, costCr: 300, slot: 'stowed', notes: 'Apocalypse p.124 · 4-person tent, cot, blankets, lights, etc.' },
  { id: 'ap_eq_02', category: 'equipment', source: 'Apocalypse', name: 'Portable transceiver (TL9)', tl: '9', massKg: 1.0, size: 8, weaponAv: 1, costCr: 150, slot: 'stowed', notes: 'Apocalypse p.124 · Output Power 1, batteries last 10 hours.' },
  { id: 'ap_eq_03', category: 'equipment', source: 'Apocalypse', name: 'Manpack radio (TL9)', tl: '9', massKg: 10, size: 20, weaponAv: 1, costCr: 300, slot: 'carried', notes: 'Apocalypse p.124 · Output Power 5, batteries last 20 hours.' },
  { id: 'ap_eq_04', category: 'equipment', source: 'Apocalypse', name: 'Runestone (Nordic Power Focus)', tl: '5', massKg: 1.0, size: 4, weaponAv: 8, costCr: 0, slot: 'stowed', notes: 'Apocalypse p.45 · Inscribed stone holding 1+ instant paranormal powers; activated by POW 2+ user reading/tracing runes (1 sec/pt of effect; user pays drain). Illegal in Fatherland.' },
  { id: 'ap_eq_05', category: 'equipment', source: 'Apocalypse', name: 'Mana root (Dose)', tl: '1', massKg: 0.1, size: 1, weaponAv: 1, costCr: 500, slot: 'stowed', notes: 'Apocalypse p.46 · Dark purple root; grants +5 POW for 1 hour (onset 10s), then POW capped at -1 below normal for ~1 day. Storm-grown roots may carry imprinted powers.' },
  { id: 'ap_eq_06', category: 'equipment', source: 'Apocalypse', name: 'Cacao beans (Apocalypse Psi-Enhancer)', tl: '1', massKg: 0.2, size: 1, weaponAv: 1, costCr: 100, slot: 'stowed', notes: 'Apocalypse p.81 · Addictive power-enhancing stimulant traded by South American Indomitarri & Obscurarri cartels.' },
  { id: 'ap_cy_01', category: 'cyberware', source: 'Apocalypse', name: 'Alfar Psi-Booster Cyberware (+1 to +5)', tl: '14+', massKg: 0.2, size: 1, weaponAv: 6, costCr: 0, slot: 'head', notes: 'Apocalypse p.46 · Ultra-rare Atlantean/Alfar psi implant enhancing 1 specific psionic power by +1 to +5 POW or mutating it at no SP cost. Finite charge (goes inert or self-destructs after limited uses).' },
  { id: 'ap_vh_01', category: 'vehicle_lifestyle', source: 'Apocalypse', name: 'Panzerkampfwagen 6 (Light Tank)', tl: '9', massKg: 0, size: -4, weaponAv: 350, costCr: 90000, slot: 'stowed', notes: 'Apocalypse p.125 · Armor 350F/90S/60R/20T/40B (Ctrl 28, Eng 14); Max 21m/s loaded / 23m/s empty (76/83kph), Acc/Dec 3/8, Turn 5; Crew 3, Fuel 600L diesel (20hr), Susp 4; 40mm autocannon (DV95, RM 35, 400rd) + 7.92mm MG (DV20, RM 5, 400rd).' },
  { id: 'ap_vh_02', category: 'vehicle_lifestyle', source: 'Apocalypse', name: 'BMW 750 Motorcycle', tl: '9', massKg: 0, size: -1, weaponAv: 3, costCr: 3500, slot: 'stowed', notes: 'Apocalypse p.125 · Armor 3 all (Win 1, Ctrl 3, Eng 4); Max 29m/s loaded / 35m/s empty (104/125kph), Acc/Dec 6/5, Turn 5; Pass 2, Cargo 0.5m³ panniers, Fuel 28L petrol (3hr), Susp 2 (light off-road); optional sidecar.' },
  { id: 'ap_vh_03', category: 'vehicle_lifestyle', source: 'Apocalypse', name: 'Kubelwagen 3', tl: '9', massKg: 0, size: -2, weaponAv: 3, costCr: 7500, slot: 'stowed', notes: 'Apocalypse p.125 · Armor 3 all (Win 1, Ctrl 4, Eng 5); Max 26m/s loaded / 30m/s empty (94/110kph), Acc/Dec 4/5, Turn 5; Pass 5, Cargo 1m³, Fuel 45L petrol (5hr), Susp 2; Roll bar mounts LMG/recoilless rifle.' },
  { id: 'ap_vh_04', category: 'vehicle_lifestyle', source: 'Apocalypse', name: 'Unimog 3 (6×6 Heavy Truck)', tl: '9', massKg: 0, size: -3, weaponAv: 3, costCr: 30000, slot: 'stowed', notes: 'Apocalypse p.125 · Armor 3 all (Win 1, Ctrl 6, Eng 10); Max 23m/s loaded / 31m/s empty (83/112kph), Acc/Dec 3/4 (4/5 empty), Turn 3; Crew 3 + 20 troops or 4t cargo (20m³), Fuel 150L diesel (8hr), Susp 2.' },
];

export function coreItemToEquipment(
  item: CorpsCoreItem,
  equipNow: boolean,
  chargeTo: ChargeSource = 'free',
  chargeMonthly: boolean = Boolean(item.monthlyCostCr && item.monthlyCostCr > 0),
  customMonthlyCr?: number,
  customUpfrontCr?: number
): CharEquipmentItem {
  const soak = item.soak ?? 0;
  const bt = item.bt ?? 0;
  const isArmor = item.category === 'armor';
  const rm = item.rm;
  const effRangeM = rm !== undefined ? Math.pow(Math.max(0, rm) + 8, 2) : 0;
  const monthlyVal = customMonthlyCr !== undefined ? Math.max(0, Math.round(customMonthlyCr)) : Math.max(0, item.monthlyCostCr || 0);
  const upfrontVal = customUpfrontCr !== undefined ? Math.max(0, Math.round(customUpfrontCr)) : Math.max(0, item.costCr || 0);

  const summaryParts: string[] = [];
  if (item.caliber) summaryParts.push(item.caliber);
  if (item.dv) summaryParts.push(`DV ${item.dv}`);
  if (rm !== undefined) summaryParts.push(`RM ${rm}`);
  if (item.initMod !== undefined) summaryParts.push(`Init ${item.initMod >= 0 ? `+${item.initMod}` : item.initMod}`);
  if (item.rof) summaryParts.push(`ROF ${item.rof}`);
  if (item.clip) summaryParts.push(`Clip ${item.clip}`);
  if (item.meleeLength !== undefined) summaryParts.push(`Len ${item.meleeLength}`);
  if (item.meleeSkillMod !== undefined) summaryParts.push(`Skill ${item.meleeSkillMod >= 0 ? `+${item.meleeSkillMod}` : item.meleeSkillMod}`);
  if (item.damageType) summaryParts.push(item.damageType);
  if (isArmor) summaryParts.push(`AV ${soak}/${bt}${item.hardened ? 'H' : ''}`);
  else if (item.weaponAv !== undefined) summaryParts.push(`Item AV ${item.weaponAv}`);

  const resolvedSlot: EquipSlot =
    equipNow && item.slot !== 'stowed'
      ? item.slot
      : !equipNow
        ? 'stowed'
        : item.slot;

  // Estimate cartridge mass (g) for internal/revolver Core Book weapons lacking an external clip column
  const estimateCoreRoundMassG = (): number | undefined => {
    if (item.extraClipKg && item.extraClipKg > 0 && item.clip) {
      const m = item.clip.match(/(\d+)/);
      const cap = m ? Math.max(1, parseInt(m[1], 10)) : 1;
      // Single-shot / arrows / rockets: extraClipKg IS the single round/projectile weight
      if (cap === 1) return Math.round(item.extraClipKg * 1000 * 10) / 10;
      return Math.round(((item.extraClipKg * 1000 * 0.85) / cap) * 10) / 10;
    }
    const cal = (item.caliber || '').toLowerCase();
    if (!cal) return undefined;
    if (cal.includes('10ga')) return 52;
    if (cal.includes('12ga')) return 45;
    if (cal.includes('.460')) return 55;
    if (cal.includes('.50-70')) return 44;
    if (cal.includes('.45')) return 21;
    if (cal.includes('.357')) return 16;
    if (cal.includes('9mm short') || cal.includes('.380')) return 9.5;
    if (cal.includes('9mm')) return 12;
    if (cal.includes('6mm')) return 22;
    if (cal.includes('16mm')) return 35;
    if (cal.includes('12mm')) return 25;
    if (cal.includes('11mm')) return 18;
    return undefined;
  };

  return {
    id: `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    sourceCategory: `core:${item.category}`,
    name: item.name,
    tl: item.tl,
    summaryText: summaryParts.join(' · ') || item.notes,
    size: item.size,
    massKg: item.massKg,
    costCr: upfrontVal,
    chargeTo,
    monthlyCostCr: monthlyVal,
    chargeMonthlyTo: monthlyVal > 0 && chargeMonthly ? 'income' : 'none',
    equipped: equipNow && resolvedSlot !== 'stowed',
    slot: resolvedSlot,
    av: isArmor ? soak + bt : 0,
    soak: isArmor ? soak : 0,
    bt: isArmor ? bt : 0,
    hardened: item.hardened,
    locArmor: item.locArmor ? { ...item.locArmor } : undefined,
    weaponAv: !isArmor ? (item.weaponAv ?? 0) : 0,
    avPer10mm: 0,
    avPer1mm: 0,
    armorMm: 0,
    volMult: 0,
    dvSummary: item.dv ? `DV ${item.dv}` : '',
    rm,
    rmM: effRangeM,
    rof: item.rof || '',
    clip: item.clip || '',
    initMod: item.initMod ?? 0,
    meleeLength: item.meleeLength,
    meleeHands: item.meleeHands,
    meleeSkillMod: item.meleeSkillMod,
    damageType: item.damageType,
    ammo: parseClipToAmmoState(
      item.clip,
      item.extraClipKg,
      item.category === 'shotgun' ? 'Buckshot' : item.category === 'archaic' ? 'Arrow/Bolt' : 'Ball',
      estimateCoreRoundMassG(),
      item.massKg
    ),
    imageData: '',
    notes: `${item.notes}${item.jumpStability ? ` · Jump Stability ${item.jumpStability}` : ''}${item.extraClipKg ? ` · Extra clip ${item.extraClipKg}kg` : ''}${item.skillPath ? ` · Skill: ${item.skillPath}` : ''}${item.origin && item.origin !== '-' ? ` · ${item.origin}` : ''}`,
  };
}
