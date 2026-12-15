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
  | 'vehicle_lifestyle';

export const CORE_ITEM_CATEGORY_LABELS: Record<CoreItemCategory, string> = {
  pistol: 'Pistols (16)',
  machine_pistol: 'Machine Pistols (7)',
  smg: 'Submachineguns (9)',
  shotgun: 'Shotguns (8)',
  rifle: 'Rifles (22)',
  machinegun: 'Machineguns (6)',
  heavy: 'Heavy Weapons (5)',
  archaic: 'Bows & Crossbows (5)',
  melee: 'Melee Weapons (15)',
  armor: 'Armor (16+)',
  equipment: 'General Equipment (37+)',
  vehicle_lifestyle: 'Vehicles, Housing & Lifestyle',
};

export interface CorpsCoreItem {
  id: string;
  category: CoreItemCategory;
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
    notes: `${item.notes}${item.extraClipKg ? ` · Extra clip ${item.extraClipKg}kg` : ''}${item.skillPath ? ` · Skill: ${item.skillPath}` : ''}${item.origin && item.origin !== '-' ? ` · ${item.origin}` : ''}`,
  };
}
