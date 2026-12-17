import type { STDamageClass } from '../engine/spacetimeMath';

export type STForgeSource = 'SpaceTime' | 'Renegade Dreams' | 'TimeLords 2e';

export type STForgeCategory =
  | 'firearm_prewar'
  | 'firearm_postwar'
  | 'firearm_tl_pistol'
  | 'firearm_tl_smg'
  | 'firearm_tl_civ_rifle'
  | 'firearm_tl_mil_rifle'
  | 'firearm_tl_shotgun'
  | 'firearm_tl_mg'
  | 'firearm_tl_bp'
  | 'firearm_tl_archaic'
  | 'heavy_weapon'
  | 'artillery'
  | 'grenade_explosive'
  | 'melee'
  | 'armor'
  | 'equipment'
  | 'cybernetics'
  | 'drug_disease'
  | 'vehicle';

export interface STForgeItem {
  id: string;
  code: string;
  name: string;
  source: STForgeSource;
  pageRef: string;
  category: STForgeCategory;
  // Weapon / Combat stats
  caliber?: string;
  dv?: number;
  dvText?: string;
  dmgClass?: STDamageClass;
  aimRc?: number;
  dmgRc?: number;
  rcText?: string;
  ia?: number;
  init?: number;
  skill?: string;
  clip?: string;
  shots?: number;
  action?: string;
  rof?: string;
  hands?: string;
  clipMassKg?: number;
  lengthM?: number;
  // Armor / Structural stats
  av?: number;
  avTotal?: number;
  avBlunt?: number;
  avText?: string;
  bp?: number;
  locations?: string;
  isBallisticCloth?: boolean;
  // General stats
  massKg: number;
  bulkSize: string;
  tl: number;
  costCr: number;
  costText?: string;
  // Vehicle / Cyberdeck / Drug / Equipment metadata
  capacity?: string;
  rangeText?: string;
  lifeText?: string;
  speedText?: string;
  notes: string;
}

export interface STAmmoCaliberEntry {
  era: 'Pre-War' | 'Post-War' | 'Renegade Dreams';
  caliber: string;
  pistolDv: string;
  smgCarbineDv: string;
  rifleDv: string;
  dmgClass: STDamageClass;
  dmgRc: number;
  roundMassG: number;
  costPer100Cr: number;
  notes: string;
}

export interface STArmorMaterialEntry {
  name: string;
  tl: number;
  avPerMm: string;
  bluntRatio: string;
  massPerM2Kg: number;
  costPerM2Cr: number;
  isBallisticCloth?: boolean;
  notes: string;
}

// ── SPACETIME p. 118 PRE-WAR & POST-WAR AMMO CALIBER DV TABLES ──────────────

export const ST_AMMO_CALIBER_TABLES: STAmmoCaliberEntry[] = [
  // Pre-War Calibers (SpaceTime p. 118)
  { era: 'Pre-War', caliber: '.22 LR (5.6×15mm)', pistolDv: '6', smgCarbineDv: '7', rifleDv: '8', dmgClass: 'II', dmgRc: 2, roundMassG: 3.3, costPer100Cr: 6, notes: 'Rimfire plinking / holdout' },
  { era: 'Pre-War', caliber: '.25 ACP (6.35mm)', pistolDv: '6', smgCarbineDv: '7', rifleDv: '—', dmgClass: 'II', dmgRc: 1, roundMassG: 5.5, costPer100Cr: 15, notes: 'Pocket automatic' },
  { era: 'Pre-War', caliber: '.32 ACP (7.65mm)', pistolDv: '8', smgCarbineDv: '9', rifleDv: '—', dmgClass: 'II', dmgRc: 2, roundMassG: 7.5, costPer100Cr: 18, notes: 'Compact service pistol' },
  { era: 'Pre-War', caliber: '.380 ACP (9mm Short)', pistolDv: '10', smgCarbineDv: '11', rifleDv: '—', dmgClass: 'II', dmgRc: 2, roundMassG: 9.5, costPer100Cr: 20, notes: 'Backup & concealable auto' },
  { era: 'Pre-War', caliber: '.38 Special', pistolDv: '11', smgCarbineDv: '12', rifleDv: '13', dmgClass: 'II', dmgRc: 2, roundMassG: 14.5, costPer100Cr: 22, notes: 'Classic police revolver' },
  { era: 'Pre-War', caliber: '9mm Parabellum (9×19mm)', pistolDv: '14', smgCarbineDv: '16', rifleDv: '17', dmgClass: 'II', dmgRc: 2, roundMassG: 12.0, costPer100Cr: 22, notes: 'Standard pre-war military pistol/SMG' },
  { era: 'Pre-War', caliber: '.357 Magnum', pistolDv: '17', smgCarbineDv: '19', rifleDv: '21', dmgClass: 'II', dmgRc: 3, roundMassG: 16.5, costPer100Cr: 30, notes: 'High-velocity magnum revolver' },
  { era: 'Pre-War', caliber: '.45 ACP (11.43mm)', pistolDv: '15', smgCarbineDv: '16', rifleDv: '17', dmgClass: 'II', dmgRc: 2, roundMassG: 21.0, costPer100Cr: 28, notes: 'Heavy subsonic man-stopper' },
  { era: 'Pre-War', caliber: '.44 Magnum', pistolDv: '21', smgCarbineDv: '23', rifleDv: '25', dmgClass: 'II', dmgRc: 3, roundMassG: 24.5, costPer100Cr: 45, notes: 'Heavy hunting handgun' },
  { era: 'Pre-War', caliber: '5.56mm NATO (.223 Rem)', pistolDv: '22', smgCarbineDv: '27', rifleDv: '31', dmgClass: 'I', dmgRc: 4, roundMassG: 12.0, costPer100Cr: 35, notes: 'Pre-war standard assault rifle (hydrostatic shock)' },
  { era: 'Pre-War', caliber: '7.62×39mm Soviet', pistolDv: '21', smgCarbineDv: '25', rifleDv: '28', dmgClass: 'II', dmgRc: 4, roundMassG: 16.5, costPer100Cr: 32, notes: 'Intermediate AK assault cartridge' },
  { era: 'Pre-War', caliber: '7.62mm NATO (.308 Win)', pistolDv: '28', smgCarbineDv: '33', rifleDv: '37', dmgClass: 'I', dmgRc: 5, roundMassG: 24.0, costPer100Cr: 48, notes: 'Full-power battle rifle & GPMG' },
  { era: 'Pre-War', caliber: '.30-06 Springfield', pistolDv: '—', smgCarbineDv: '34', rifleDv: '39', dmgClass: 'I', dmgRc: 5, roundMassG: 26.5, costPer100Cr: 52, notes: 'Heavy sporting & sniper cartridge' },
  { era: 'Pre-War', caliber: '.50 BMG (12.7×99mm)', pistolDv: '—', smgCarbineDv: '—', rifleDv: '74', dmgClass: 'I', dmgRc: 6, roundMassG: 115.0, costPer100Cr: 320, notes: 'Heavy MG & antimateriel' },
  { era: 'Pre-War', caliber: '12-Gauge Buckshot (00)', pistolDv: '9×8', smgCarbineDv: '10×9', rifleDv: '11×9', dmgClass: 'II', dmgRc: 2, roundMassG: 48.0, costPer100Cr: 45, notes: '9 pellets of 8.4mm buckshot' },
  { era: 'Pre-War', caliber: '12-Gauge Solid Slug', pistolDv: '22', smgCarbineDv: '26', rifleDv: '29', dmgClass: 'II', dmgRc: 3, roundMassG: 46.0, costPer100Cr: 55, notes: 'Heavy rifled lead slug' },

  // Post-War SpaceTime Calibers (p. 118, TL11–14 caseless / high-velocity)
  { era: 'Post-War', caliber: '4mm Caseless (4×22mm)', pistolDv: '12', smgCarbineDv: '15', rifleDv: '18', dmgClass: 'I', dmgRc: 3, roundMassG: 2.6, costPer100Cr: 28, notes: 'High-cap caseless personal defense' },
  { era: 'Post-War', caliber: '5mm Caseless (5×35mm)', pistolDv: '17', smgCarbineDv: '22', rifleDv: '26', dmgClass: 'I', dmgRc: 4, roundMassG: 4.5, costPer100Cr: 36, notes: 'Standard post-war PDW/carbine' },
  { era: 'Post-War', caliber: '6mm Caseless (6×42mm)', pistolDv: '21', smgCarbineDv: '28', rifleDv: '34', dmgClass: 'I', dmgRc: 4, roundMassG: 7.2, costPer100Cr: 45, notes: 'Post-war military assault rifle standard' },
  { era: 'Post-War', caliber: '7mm Caseless (7×50mm)', pistolDv: '—', smgCarbineDv: '34', rifleDv: '42', dmgClass: 'I', dmgRc: 5, roundMassG: 11.5, costPer100Cr: 65, notes: 'Post-war battle rifle / SAW round' },
  { era: 'Post-War', caliber: '8mm Caseless Pistol', pistolDv: '16', smgCarbineDv: '19', rifleDv: '21', dmgClass: 'II', dmgRc: 2, roundMassG: 6.0, costPer100Cr: 30, notes: 'Compact post-war service handgun' },
  { era: 'Post-War', caliber: '10mm Caseless Auto', pistolDv: '20', smgCarbineDv: '23', rifleDv: '26', dmgClass: 'II', dmgRc: 3, roundMassG: 9.5, costPer100Cr: 40, notes: 'Heavy corporate security pistol/SMG' },
  { era: 'Post-War', caliber: '10mm Flechette (Sabot)', pistolDv: '16', smgCarbineDv: '20', rifleDv: '24', dmgClass: 'I', dmgRc: 3, roundMassG: 5.8, costPer100Cr: 55, notes: 'AP dart; 1.5× vs armor, 0.5× after pen' },
  { era: 'Post-War', caliber: '12mm Heavy Caseless', pistolDv: '25', smgCarbineDv: '30', rifleDv: '36', dmgClass: 'II', dmgRc: 3, roundMassG: 16.0, costPer100Cr: 60, notes: 'Heavy magnum / anti-cyborg slug' },
  { era: 'Post-War', caliber: '15mm Riot / Shotgun Caseless', pistolDv: '10×10', smgCarbineDv: '12×10', rifleDv: '34 (slug)', dmgClass: 'II', dmgRc: 3, roundMassG: 26.0, costPer100Cr: 75, notes: '10 flechette/buckshot submunitions or solid slug' },
  { era: 'Post-War', caliber: '5.5mm Gauss Dart (TL13+)', pistolDv: '—', smgCarbineDv: '—', rifleDv: '163', dmgClass: 'I', dmgRc: 6, roundMassG: 8.0, costPer100Cr: 450, notes: 'Renegade Dreams Mi-9 Long Tom hyper-velocity penetrator' },
  { era: 'Post-War', caliber: '35mm Caseless Cannon (AC-3)', pistolDv: '—', smgCarbineDv: '—', rifleDv: 'HEAT 180 / Frag 24×15 / DS 145', dmgClass: 'I', dmgRc: 6, roundMassG: 360.0, costPer100Cr: 6000, notes: 'Renegade Dreams PolSci AC-3 munitions' },
];

// ── SPACETIME p. 69 ARMOR MATERIALS REFERENCE TABLE ──────────────────────────

export const ST_ARMOR_MATERIALS: STArmorMaterialEntry[] = [
  { name: 'Heavy Cloth / Quilted Padding', tl: 2, avPerMm: '0.3', bluntRatio: '1/1', massPerM2Kg: 1.2, costPerM2Cr: 20, notes: 'Absorbs minor blunt & scrapes' },
  { name: 'Hardened Leather / Cuir Bouilli', tl: 3, avPerMm: '0.6', bluntRatio: '1/2', massPerM2Kg: 2.8, costPerM2Cr: 55, notes: 'Flexible low-tech protection' },
  { name: 'Bronze / Iron Plate', tl: 4, avPerMm: '2.5', bluntRatio: '1/2', massPerM2Kg: 14.0, costPerM2Cr: 180, notes: 'Rigid archaic metal armor' },
  { name: 'Steel Plate (TL5–8)', tl: 6, avPerMm: '4.0', bluntRatio: '1/2', massPerM2Kg: 15.6, costPerM2Cr: 240, notes: 'Standard hardened steel plate' },
  { name: 'Titanium / Alloy Plate (TL9–11)', tl: 10, avPerMm: '5.5', bluntRatio: '1/2', massPerM2Kg: 9.0, costPerM2Cr: 850, notes: 'Lightweight rigid metallic plate' },
  { name: 'Ballistic Cloth / Kevlar (TL10)', tl: 10, avPerMm: '2.2', bluntRatio: '1/4', massPerM2Kg: 2.4, costPerM2Cr: 350, isBallisticCloth: true, notes: '1/4(u) AV vs sharp thrusting/puncturing weapons (p. 69)' },
  { name: 'Advanced Ballistic Weave (TL12–13)', tl: 12, avPerMm: '3.5', bluntRatio: '1/3', massPerM2Kg: 2.0, costPerM2Cr: 750, isBallisticCloth: true, notes: 'Spectra / aramid-nanoweave; 1/4(u) AV vs sharp thrusts' },
  { name: 'Ceramic Composite Plate (TL11–12)', tl: 11, avPerMm: '7.5', bluntRatio: '1/2', massPerM2Kg: 7.5, costPerM2Cr: 1100, notes: 'Shatters on heavy hit (-1 AV/penetration), superior AP stop' },
  { name: 'Laminate Carbon-Carbide (TL13–14)', tl: 13, avPerMm: '10.0', bluntRatio: '1/2', massPerM2Kg: 6.2, costPerM2Cr: 2400, notes: 'SpaceTime military hardsuit standard (Devastator/Mongo II)' },
  { name: 'Super-Dense Crystal-Alloy (TL15)', tl: 15, avPerMm: '14.0', bluntRatio: '3/5', massPerM2Kg: 5.5, costPerM2Cr: 6500, notes: 'Ultra-tech battle dress laminate' },
];

// ── SPACETIME (1988) COMPLETE CATALOG (pp. 18, 69, 75–79, 93–95, 105–107, 114, 117–119) ──

export const ST_SPACETIME_ITEMS: STForgeItem[] = [
  // ── PRE-WAR FIREARMS (1M–5M, p. 118) ──
  {
    id: 'st_1m', code: '1M', name: 'Pre-War Holdout / Pocket Pistol (.25/.32)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_prewar', caliber: '.32 ACP', dv: 8, dmgClass: 'II', aimRc: 1, dmgRc: 2, ia: -1, init: 2,
    skill: 'Pistol', massKg: 0.45, bulkSize: 'VS (1)', tl: 9, costCr: 180, clip: '7C', shots: 7, action: 'SA',
    rof: '4', hands: '1H', clipMassKg: 0.1, av: 5, bp: 5, notes: 'Easily concealed pre-war pocket automatic',
  },
  {
    id: 'st_2m', code: '2M', name: 'Pre-War Service Autopistol (9mm / .45)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_prewar', caliber: '9mm Para', dv: 14, dmgClass: 'II', aimRc: 2, dmgRc: 2, ia: 0, init: 1,
    skill: 'Pistol', massKg: 1.0, bulkSize: 'S (2)', tl: 9, costCr: 380, clip: '15C', shots: 15, action: 'SA',
    rof: '4', hands: '1H', clipMassKg: 0.25, av: 6, bp: 8, notes: 'Classic pre-war military/police sidearm',
  },
  {
    id: 'st_3m', code: '3M', name: 'Pre-War Submachinegun (9mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_prewar', caliber: '9mm Para', dv: 16, dmgClass: 'II', aimRc: 3, dmgRc: 2, ia: 0, init: 0,
    skill: 'Submachinegun', massKg: 2.9, bulkSize: 'M (4)', tl: 9, costCr: 850, clip: '30C', shots: 30, action: 'AT+SA',
    rof: '10', hands: '2H', clipMassKg: 0.5, av: 7, bp: 12, notes: 'Folding stock compact SMG',
  },
  {
    id: 'st_4m', code: '4M', name: 'Pre-War Assault Rifle (5.56mm NATO)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_prewar', caliber: '5.56mm NATO', dv: 31, dmgClass: 'I', aimRc: 4, dmgRc: 4, ia: 1, init: -1,
    skill: 'Rifle', massKg: 3.7, bulkSize: 'L (6)', tl: 10, costCr: 1150, clip: '30C', shots: 30, action: 'AT+SA',
    rof: '10', hands: '2H', clipMassKg: 0.5, av: 8, bp: 15, notes: 'Cased military assault rifle; hydrostatic shock',
  },
  {
    id: 'st_5m', code: '5M', name: 'Pre-War Combat Shotgun (12-Gauge)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_prewar', caliber: '12ga Buck (00)', dv: 11, dvText: '11×9 (29 slug)', dmgClass: 'II', aimRc: 3, dmgRc: 2, ia: 0, init: -1,
    skill: 'Shotgun', massKg: 3.6, bulkSize: 'L (6)', tl: 9, costCr: 600, clip: '8I', shots: 8, action: 'PA',
    rof: '1', hands: '2H', clipMassKg: 0.4, av: 7, bp: 14, notes: '9 pellets DV 11 each at close range, or single DV 29 slug',
  },

  // ── POST-WAR FIREARMS (1F–12F, p. 118) ──
  {
    id: 'st_1f', code: '1F', name: 'Holdout Micro-Caseless (4mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '4mm Caseless', dv: 12, dmgClass: 'I', aimRc: 2, dmgRc: 3, ia: 0, init: 3,
    skill: 'Pistol', massKg: 0.35, bulkSize: 'VS (1)', tl: 12, costCr: 320, clip: '20C', shots: 20, action: 'SA',
    rof: '4', hands: '1H', clipMassKg: 0.08, av: 5, bp: 4, notes: 'Polymer-frame ultra-concealable caseless pistol',
  },
  {
    id: 'st_2f', code: '2F', name: 'Light Caseless Autopistol (8mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '8mm Caseless', dv: 16, dmgClass: 'II', aimRc: 2, dmgRc: 2, ia: 0, init: 2,
    skill: 'Pistol', massKg: 0.75, bulkSize: 'S (2)', tl: 12, costCr: 480, clip: '18C', shots: 18, action: 'SA',
    rof: '4', hands: '1H', clipMassKg: 0.14, av: 6, bp: 7, notes: 'Standard post-war civilian/corporate pistol',
  },
  {
    id: 'st_3f', code: '3F', name: 'Heavy Caseless Pistol (10mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '10mm Caseless', dv: 20, dmgClass: 'II', aimRc: 2, dmgRc: 3, ia: 0, init: 1,
    skill: 'Pistol', massKg: 1.1, bulkSize: 'S (2)', tl: 12, costCr: 650, clip: '15C', shots: 15, action: 'SA',
    rof: '4', hands: '1H', clipMassKg: 0.18, av: 7, bp: 9, notes: 'High-impact corporate security handgun',
  },
  {
    id: 'st_4f', code: '4F', name: 'Flechette Machine Pistol (10mm Fl)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '10mm Flechette', dv: 16, dmgClass: 'I', aimRc: 2, dmgRc: 3, ia: 1, init: 2,
    skill: 'Pistol', massKg: 0.9, bulkSize: 'S (2)', tl: 13, costCr: 820, clip: '25C', shots: 25, action: 'AB+SA',
    rof: '6 (3-rd burst)', hands: '1H', clipMassKg: 0.18, av: 7, bp: 8, notes: 'Armor-piercing sabot flechettes (1.5× vs armor / 0.5× pen)',
  },
  {
    id: 'st_5f', code: '5F', name: 'Magnum Caseless Handgun (12mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '12mm Caseless', dv: 25, dmgClass: 'II', aimRc: 3, dmgRc: 3, ia: 1, init: 0,
    skill: 'Pistol', massKg: 1.45, bulkSize: 'S (2)', tl: 12, costCr: 950, clip: '10C', shots: 10, action: 'SA',
    rof: '3', hands: '1/2H', clipMassKg: 0.22, av: 8, bp: 10, notes: 'Heavy hand cannon; RC3 requires 2H',
  },
  {
    id: 'st_6f', code: '6F', name: 'Caseless Personal Defense SMG (5mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '5mm Caseless', dv: 22, dmgClass: 'I', aimRc: 3, dmgRc: 4, ia: 1, init: 1,
    skill: 'Submachinegun', massKg: 2.1, bulkSize: 'M (3)', tl: 12, costCr: 1100, clip: '50C', shots: 50, action: 'AT+SA',
    rof: '12', hands: '2H', clipMassKg: 0.28, av: 7, bp: 11, notes: 'Bullpup high-cap caseless SMG',
  },
  {
    id: 'st_7f', code: '7F', name: 'Heavy Tactical SMG (10mm Caseless)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '10mm Caseless', dv: 23, dmgClass: 'II', aimRc: 3, dmgRc: 3, ia: 0, init: 0,
    skill: 'Submachinegun', massKg: 2.6, bulkSize: 'M (4)', tl: 12, costCr: 1250, clip: '40C', shots: 40, action: 'AT+SA',
    rof: '10', hands: '2H', clipMassKg: 0.45, av: 8, bp: 12, notes: 'Integral suppressor mount; CQB staple',
  },
  {
    id: 'st_8f', code: '8F', name: 'Post-War Assault Carbine (6mm Caseless)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '6mm Caseless', dv: 34, dmgClass: 'I', aimRc: 4, dmgRc: 4, ia: 1, init: 0,
    skill: 'Rifle', massKg: 3.1, bulkSize: 'M (5)', tl: 13, costCr: 1550, clip: '45C', shots: 45, action: 'AT+AB+SA',
    rof: '12', hands: '2H', clipMassKg: 0.38, av: 8, bp: 14, notes: 'Standard post-war military bullpup rifle',
  },
  {
    id: 'st_9f', code: '9F', name: 'Heavy Battle Rifle / DMR (7mm Caseless)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '7mm Caseless', dv: 42, dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 2, init: -1,
    skill: 'Rifle', massKg: 4.1, bulkSize: 'L (6)', tl: 13, costCr: 2200, clip: '30C', shots: 30, action: 'AB+SA',
    rof: '8', hands: '2H', clipMassKg: 0.42, av: 9, bp: 17, notes: 'Precision marksman / squad battle rifle',
  },
  {
    id: 'st_10f', code: '10F', name: 'Caseless Combat Shotgun (15mm)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '15mm Caseless', dv: 12, dvText: '12×10 (34 slug)', dmgClass: 'II', aimRc: 3, dmgRc: 3, ia: 0, init: -1,
    skill: 'Shotgun', massKg: 3.4, bulkSize: 'L (5)', tl: 12, costCr: 1350, clip: '12C', shots: 12, action: 'SA/AT',
    rof: '5', hands: '2H', clipMassKg: 0.38, av: 8, bp: 14, notes: 'Box-fed automatic riot/breaching shotgun',
  },
  {
    id: 'st_11f', code: '11F', name: 'Squad Automatic Weapon (7mm Caseless)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '7mm Caseless', dv: 42, dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 1, init: -2,
    skill: 'Heavy Weapons', massKg: 6.4, bulkSize: 'L (7)', tl: 13, costCr: 3400, clip: '150C', shots: 150, action: 'AT',
    rof: '15', hands: '2H/Bipod', clipMassKg: 1.9, av: 10, bp: 22, notes: 'Integral bipod; sustained fire support',
  },
  {
    id: 'st_12f', code: '12F', name: 'Pulse Laser Rifle (TL14)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'firearm_postwar', caliber: '5mm Laser', dv: 36, dmgClass: 'I', aimRc: 5, dmgRc: 6, ia: 2, init: -1,
    skill: 'Energy Weapons', massKg: 3.8, bulkSize: 'L (6)', tl: 14, costCr: 4200, clip: '40P', shots: 40, action: 'AT+SA',
    rof: '8', hands: '2H', clipMassKg: 0.65, av: 9, bp: 15, notes: 'Zero recoil; halved in heavy smoke/fog',
  },

  // ── MAN-PORTABLE ANTITANK (TL9–15, p. 79) ──
  {
    id: 'st_at_tl9', code: 'AT-9', name: 'Man-Portable Antitank Rocket (TL9)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '66mm HEAT', dv: 160, dmgClass: 'I', aimRc: 4, dmgRc: 4, ia: -1, init: -3,
    skill: 'Heavy Weapons', massKg: 3.0, bulkSize: 'L (6)', tl: 9, costCr: 1200, clip: '1 Disp', shots: 1, action: 'SS',
    rof: '1', hands: '2H', av: 5, bp: 10, notes: 'Disposable LAW-class unguided HEAT rocket; backblast 5m',
  },
  {
    id: 'st_at_tl10', code: 'AT-10', name: 'Man-Portable Antitank Launcher (TL10)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '84mm HEAT', dv: 240, dmgClass: 'I', aimRc: 4, dmgRc: 5, ia: 0, init: -3,
    skill: 'Heavy Weapons', massKg: 8.5, bulkSize: 'XL (8)', tl: 10, costCr: 4500, clip: '1 RL', shots: 1, action: 'SS',
    rof: '1/4', hands: '2H', clipMassKg: 2.8, av: 8, bp: 18, notes: 'Reloadable recoilless/rocket ATGM; backblast 8m',
  },
  {
    id: 'st_at_tl11', code: 'AT-11', name: 'Wire/Laser-Guided ATGM (TL11)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '100mm HEAT', dv: 320, dmgClass: 'I', aimRc: 5, dmgRc: 6, ia: 2, init: -4,
    skill: 'Heavy Weapons', massKg: 11.5, bulkSize: 'XL (9)', tl: 11, costCr: 9500, clip: '1 Tube', shots: 1, action: 'SS',
    rof: '1/5', hands: '2H/Tripod', clipMassKg: 6.0, av: 8, bp: 20, notes: 'SACLOS guided (+4 skill within 1s flight time)',
  },
  {
    id: 'st_at_tl12', code: 'AT-12', name: 'Smart Top-Attack ATGM (TL12)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '110mm Tandem HEAT', dv: 400, dmgClass: 'I', aimRc: 6, dmgRc: 6, ia: 3, init: -3,
    skill: 'Heavy Weapons', massKg: 10.0, bulkSize: 'XL (8)', tl: 12, costCr: 16000, clip: '1 Tube', shots: 1, action: 'SS',
    rof: '1/4', hands: '2H', clipMassKg: 5.5, av: 9, bp: 18, notes: 'Fire-and-forget IR seeker; ignores ERA',
  },
  {
    id: 'st_at_tl13', code: 'AT-13', name: 'Hyper-Velocity AT Missile (TL13)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '95mm KE/HEAT', dv: 500, dmgClass: 'I', aimRc: 6, dmgRc: 7, ia: 3, init: -3,
    skill: 'Heavy Weapons', massKg: 9.0, bulkSize: 'XL (8)', tl: 13, costCr: 25000, clip: '1 Tube', shots: 1, action: 'SS',
    rof: '1/3', hands: '2H', clipMassKg: 4.5, av: 10, bp: 18, notes: 'Soft-launch enclosed-space safe; Mach 4 dart',
  },
  {
    id: 'st_at_tl14', code: 'AT-14', name: 'Plasma/Fusion-Tip AT Launcher (TL14)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '90mm Plasma', dv: 650, dmgClass: 'I', aimRc: 6, dmgRc: 7, ia: 4, init: -2,
    skill: 'Heavy Weapons', massKg: 8.0, bulkSize: 'L (7)', tl: 14, costCr: 42000, clip: '2 Tube', shots: 2, action: 'SA',
    rof: '1', hands: '2H', clipMassKg: 3.5, av: 11, bp: 18, notes: 'Smart dual-mode thermal/radar homing',
  },
  {
    id: 'st_at_tl15', code: 'AT-15', name: 'Anti-Armor Grav-Micro-Missile (TL15)', source: 'SpaceTime', pageRef: 'p. 79',
    category: 'heavy_weapon', caliber: '75mm Smart', dv: 850, dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 5, init: -2,
    skill: 'Heavy Weapons', massKg: 7.0, bulkSize: 'L (6)', tl: 15, costCr: 75000, clip: '4 Pod', shots: 4, action: 'SA',
    rof: '2', hands: '2H', clipMassKg: 3.0, av: 12, bp: 18, notes: 'Autonomous hunter-killer micro-warheads',
  },

  // ── ARTILLERY (TL8–15, p. 78) ──
  {
    id: 'st_art_tl8', code: 'ART-8', name: 'Field Howitzer 105mm (TL8)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '105mm HE', dv: 180, dvText: '180 Blast / 18×25 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 0, init: -8,
    skill: 'Artillery / Gunnery', massKg: 2200, bulkSize: 'Towed', tl: 8, costCr: 45000, clip: '1 Breech', shots: 1, action: 'SS',
    rof: '1/10s', hands: 'Crew 4', av: 24, bp: 180, rangeText: '11 km', notes: 'Indirect fire (-10 base, +1 aiming RC w/ spotter)',
  },
  {
    id: 'st_art_tl9', code: 'ART-9', name: 'Medium Howitzer 155mm (TL9)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '155mm HE', dv: 280, dvText: '280 Blast / 22×35 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 1, init: -8,
    skill: 'Artillery / Gunnery', massKg: 4200, bulkSize: 'Towed', tl: 9, costCr: 95000, clip: '1 Breech', shots: 1, action: 'SS',
    rof: '1/15s', hands: 'Crew 5', av: 28, bp: 260, rangeText: '18 km', notes: 'Standard divisional tube artillery',
  },
  {
    id: 'st_art_tl10', code: 'ART-10', name: 'Self-Propelled 155mm RAP (TL10)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '155mm RAP/DPICM', dv: 320, dvText: '320 Blast / 24×40 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 2, init: -6,
    skill: 'Artillery / Gunnery', massKg: 5000, bulkSize: 'Turret', tl: 10, costCr: 180000, clip: '30 Mag', shots: 30, action: 'Autoload',
    rof: '1/8s', hands: 'Crew 3', av: 32, bp: 300, rangeText: '30 km', notes: 'Rocket-assisted & laser-guided Copperhead rounds',
  },
  {
    id: 'st_art_tl11', code: 'ART-11', name: 'Liquid-Propellant 155mm Gun (TL11)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '155mm Smart HE', dv: 380, dvText: '380 Blast / 26×45 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 3, init: -5,
    skill: 'Artillery / Gunnery', massKg: 4400, bulkSize: 'Turret', tl: 11, costCr: 280000, clip: '40 Auto', shots: 40, action: 'Autoload',
    rof: '1/5s', hands: 'Crew 2', av: 34, bp: 280, rangeText: '42 km', notes: 'Variable-velocity MRSI fire computer',
  },
  {
    id: 'st_art_tl12', code: 'ART-12', name: 'ETC Long-Range Cannon (TL12)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '140mm ETC Smart', dv: 450, dvText: '450 Blast / 30×50 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 3, init: -5,
    skill: 'Artillery / Gunnery', massKg: 4000, bulkSize: 'Turret', tl: 12, costCr: 420000, clip: '50 Auto', shots: 50, action: 'Autoload',
    rof: '1/4s', hands: 'Crew 2', av: 38, bp: 280, rangeText: '60 km', notes: 'Electrothermal-chemical precision barrage',
  },
  {
    id: 'st_art_tl13', code: 'ART-13', name: 'Heavy Gauss Artillery 100mm (TL13)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '100mm Gauss HE', dv: 560, dvText: '560 KE / 32×50 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 4, init: -4,
    skill: 'Artillery / Gunnery', massKg: 3800, bulkSize: 'Turret', tl: 13, costCr: 650000, clip: '60 Auto', shots: 60, action: 'Autoload',
    rof: '1/3s', hands: 'Crew 2', av: 42, bp: 300, rangeText: '90 km', notes: 'Hyper-velocity electromagnetic indirect/direct cannon',
  },
  {
    id: 'st_art_tl14', code: 'ART-14', name: 'Orbital-Capable Rail Artillery (TL14)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '100mm Rail Smart', dv: 720, dvText: '720 KE / 40×50 Frag', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 5, init: -4,
    skill: 'Artillery / Gunnery', massKg: 3600, bulkSize: 'Turret', tl: 14, costCr: 1100000, clip: '80 Auto', shots: 80, action: 'Autoload',
    rof: '1/2s', hands: 'Crew 1', av: 46, bp: 320, rangeText: '150 km', notes: 'Terminal-guided sub-orbital artillery',
  },
  {
    id: 'st_art_tl15', code: 'ART-15', name: 'Plasma/Antimatter Micro-Barrage (TL15)', source: 'SpaceTime', pageRef: 'p. 78',
    category: 'artillery', caliber: '80mm Plasma', dv: 1000, dvText: '1000 Blast / 50×50', dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 6, init: -3,
    skill: 'Artillery / Gunnery', massKg: 3200, bulkSize: 'Turret', tl: 15, costCr: 2200000, clip: '100 Auto', shots: 100, action: 'Autoload',
    rof: '1/s', hands: 'Crew 1', av: 52, bp: 340, rangeText: '250 km', notes: 'Ultra-tech precision fire support',
  },

  // ── GRENADES (p. 76) & EXPLOSIVES (p. 75) ──
  {
    id: 'st_gren_improv', code: 'GR-0', name: 'Improvised Pipe / Molotov Grenade', source: 'SpaceTime', pageRef: 'p. 76',
    category: 'grenade_explosive', dv: 18, dvText: '18 Blast / 8×10 Frag (or 6I Fire)', dmgClass: 'II', aimRc: 1, dmgRc: 1, ia: -2, init: 0,
    skill: 'Throwing', massKg: 0.7, bulkSize: 'VS (1)', tl: 6, costCr: 5, action: 'Thrown', rof: '1', hands: '1H',
    av: 3, bp: 3, notes: 'Unreliable fuse; Molotov ignites 2m radius (6I/phase)',
  },
  {
    id: 'st_gren_tl89', code: 'GR-8', name: 'Fragmentation Grenade (TL8–9)', source: 'SpaceTime', pageRef: 'p. 76',
    category: 'grenade_explosive', dv: 30, dvText: '30 Blast (1m) / 14×15 Frag', dmgClass: 'I', aimRc: 1, dmgRc: 1, ia: 0, init: 0,
    skill: 'Throwing', massKg: 0.5, bulkSize: 'VS (1)', tl: 9, costCr: 25, action: 'Thrown', rof: '1', hands: '1H',
    av: 6, bp: 5, notes: 'Cast-iron/notched-wire frag; 4s fuse',
  },
  {
    id: 'st_gren_tl1012', code: 'GR-10', name: 'Pre-Fragmented Hand Grenade (TL10–12)', source: 'SpaceTime', pageRef: 'p. 76',
    category: 'grenade_explosive', dv: 38, dvText: '38 Blast (1m) / 16×20 Frag', dmgClass: 'I', aimRc: 1, dmgRc: 1, ia: 0, init: 0,
    skill: 'Throwing', massKg: 0.4, bulkSize: 'VS (1)', tl: 10, costCr: 45, action: 'Thrown', rof: '1', hands: '1H',
    av: 6, bp: 5, notes: 'Select-fuse (impact or 1–5s timer); uniform steel pellets',
  },
  {
    id: 'st_gren_tl1314', code: 'GR-13', name: 'Smart Micro-Frag / Concussion Grenade (TL13–14)', source: 'SpaceTime', pageRef: 'p. 76',
    category: 'grenade_explosive', dv: 50, dvText: '50 Blast (1m) / 20×25 Frag', dmgClass: 'I', aimRc: 1, dmgRc: 1, ia: 1, init: 1,
    skill: 'Throwing', massKg: 0.3, bulkSize: 'VS (1)', tl: 13, costCr: 120, action: 'Thrown', rof: '1', hands: '1H',
    av: 7, bp: 5, notes: 'Programmable airburst/proximity/IFF-safe fuse',
  },
  {
    id: 'st_gren_tl15', code: 'GR-15', name: 'Hyper-Plasma / Flechette Grenade (TL15)', source: 'SpaceTime', pageRef: 'p. 76',
    category: 'grenade_explosive', dv: 75, dvText: '75 Blast (1m) / 28×30 Frag', dmgClass: 'I', aimRc: 1, dmgRc: 1, ia: 1, init: 1,
    skill: 'Throwing', massKg: 0.25, bulkSize: 'VS (1)', tl: 15, costCr: 350, action: 'Thrown', rof: '1', hands: '1H',
    av: 8, bp: 5, notes: 'Directional micro-shaped charge burst; zero dud rate',
  },
  {
    id: 'st_exp_bp', code: 'EXP-1', name: 'Black Powder (per 1 kg)', source: 'SpaceTime', pageRef: 'p. 75',
    category: 'grenade_explosive', dv: 35, dvText: '35I at 1m (÷dist²)', dmgClass: 'II', skill: 'Demolitions',
    massKg: 1.0, bulkSize: 'S (1)', tl: 5, costCr: 15, av: 2, bp: 3, notes: 'Low-velocity deflagrating explosive; sensitive to spark/moisture',
  },
  {
    id: 'st_exp_dyn', code: 'EXP-2', name: 'Dynamite (per 1 kg)', source: 'SpaceTime', pageRef: 'p. 75',
    category: 'grenade_explosive', dv: 70, dvText: '70I at 1m (÷dist²)', dmgClass: 'I', skill: 'Demolitions',
    massKg: 1.0, bulkSize: 'S (1)', tl: 8, costCr: 40, av: 2, bp: 3, notes: 'Nitroglycerin sticks; unstable if aged/sweating',
  },
  {
    id: 'st_exp_plas', code: 'EXP-3', name: 'Plastique / C-4 (per 1 kg)', source: 'SpaceTime', pageRef: 'p. 75',
    category: 'grenade_explosive', dv: 100, dvText: '100I at 1m (÷dist²)', dmgClass: 'I', skill: 'Demolitions',
    massKg: 1.0, bulkSize: 'S (1)', tl: 10, costCr: 120, av: 3, bp: 4, notes: 'Moldable military high explosive; requires blasting cap',
  },
  {
    id: 'st_exp_pulv', code: 'EXP-4', name: 'Pulverite (TL13+ High Explosive, per 1 kg)', source: 'SpaceTime', pageRef: 'p. 75',
    category: 'grenade_explosive', dv: 160, dvText: '160I at 1m (÷dist²)', dmgClass: 'I', skill: 'Demolitions',
    massKg: 1.0, bulkSize: 'S (1)', tl: 13, costCr: 450, av: 4, bp: 4, notes: 'SpaceTime post-war hyper-explosive; ultra-stable, electronic detonator',
  },

  // ── SPACETIME MELEE WEAPONS (#1–8, p. 118) ──
  {
    id: 'st_mel_1', code: 'M1', name: 'Combat / Survival Knife', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 9, dmgClass: 'I', ia: 0, init: 2, skill: 'Knife', massKg: 0.4, bulkSize: 'VS (1)',
    lengthM: 0.25, tl: 7, costCr: 45, hands: '1H', av: 8, bp: 6, notes: 'Standard steel utility/combat dagger',
  },
  {
    id: 'st_mel_2', code: 'M2', name: 'Vibroblade Knife (TL13)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 15, dmgClass: 'I', ia: 0, init: 2, skill: 'Knife', massKg: 0.5, bulkSize: 'VS (1)',
    lengthM: 0.28, tl: 13, costCr: 450, hands: '1H', av: 10, bp: 7, lifeText: '2 hr active', notes: 'Ultrasonic oscillating edge; halves soft armor AV',
  },
  {
    id: 'st_mel_3', code: 'M3', name: 'Monofilament Blade (TL14)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 20, dmgClass: 'I', ia: 1, init: 2, skill: 'Knife', massKg: 0.4, bulkSize: 'VS (1)',
    lengthM: 0.35, tl: 14, costCr: 1100, hands: '1H', av: 12, bp: 7, notes: 'Molecular-edge blade; devastating vs armor',
  },
  {
    id: 'st_mel_4', code: 'M4', name: 'Sword / Katana (Alloy)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 18, dmgClass: 'I', ia: 1, init: 0, skill: 'Sword', massKg: 1.2, bulkSize: 'M (4)',
    lengthM: 1.0, tl: 10, costCr: 550, hands: '1/2H', av: 11, bp: 12, notes: 'Balanced carbon-alloy blade',
  },
  {
    id: 'st_mel_5', code: 'M5', name: 'Nightstick / Telescoping Baton', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 10, dmgClass: 'IV', ia: 0, init: 1, skill: 'Melee Weapon', massKg: 0.6, bulkSize: 'S (2)',
    lengthM: 0.55, tl: 9, costCr: 40, hands: '1H', av: 7, bp: 8, notes: 'Standard security baton',
  },
  {
    id: 'st_mel_6', code: 'M6', name: 'Shock / Stun Baton (TL12)', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 14, dmgClass: 'V', ia: 0, init: 1, skill: 'Melee Weapon', massKg: 0.7, bulkSize: 'S (2)',
    lengthM: 0.6, tl: 12, costCr: 280, hands: '1H', av: 7, bp: 8, clip: '20 charges', shots: 20, notes: 'High-voltage non-lethal shock (Type V stun)',
  },
  {
    id: 'st_mel_7', code: 'M7', name: 'Tactical Hatchet / Breaching Axe', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 16, dmgClass: 'II', ia: -1, init: -1, skill: 'Melee Weapon', massKg: 1.3, bulkSize: 'S (2)',
    lengthM: 0.5, tl: 9, costCr: 110, hands: '1H', av: 10, bp: 12, notes: 'Heavy chopping tool & emergency breacher',
  },
  {
    id: 'st_mel_8', code: 'M8', name: 'Brass Knuckles / Weighted Combat Gloves', source: 'SpaceTime', pageRef: 'p. 118',
    category: 'melee', dv: 6, dmgClass: 'III', ia: 0, init: 3, skill: 'Brawling / HTH', massKg: 0.25, bulkSize: 'VS (1)',
    lengthM: 0.1, tl: 8, costCr: 35, hands: '1H', av: 8, bp: 5, notes: 'Adds +2 DV to unarmed punch & shifts class IV->III',
  },

  // ── SPACETIME CLOTHING & ARMOR (#1–20, p. 119) ──
  {
    id: 'st_arm_1', code: 'A1', name: 'Ordinary Street Clothes', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 1, avBlunt: 1, bp: 2, locations: 'Torso, Arms, Legs', massKg: 1.2, bulkSize: 'Worn',
    tl: 7, costCr: 60, notes: 'Everyday civilian attire',
  },
  {
    id: 'st_arm_2', code: 'A2', name: 'Heavy Winter Coat / Parka', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 2, avBlunt: 2, bp: 4, locations: 'Torso, Arms', massKg: 2.2, bulkSize: 'Worn',
    tl: 8, costCr: 140, notes: 'Insulated cold-weather gear (+15°C comfort)',
  },
  {
    id: 'st_arm_3', code: 'A3', name: 'Heavy Leather Jacket', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 3, avBlunt: 1, bp: 5, locations: 'Torso, Arms', massKg: 2.0, bulkSize: 'Worn',
    tl: 7, costCr: 180, notes: 'Biker/street leather protection',
  },
  {
    id: 'st_arm_4', code: 'A4', name: 'Reinforced Armored Jacket', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 6, avBlunt: 2, bp: 9, locations: 'Torso, Arms', massKg: 2.6, bulkSize: 'Worn',
    tl: 11, costCr: 450, isBallisticCloth: true, notes: 'Ballistic cloth liner inside street jacket',
  },
  {
    id: 'st_arm_5', code: 'A5', name: 'Concealable Ballistic Vest (Light)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 8, avBlunt: 2, bp: 11, locations: 'Torso', massKg: 1.6, bulkSize: 'Worn',
    tl: 10, costCr: 380, isBallisticCloth: true, notes: 'Under-shirt soft Kevlar; 1/4(u) AV vs sharp thrusts',
  },
  {
    id: 'st_arm_6', code: 'A6', name: 'Concealable Ballistic Vest (Heavy)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 12, avBlunt: 3, bp: 15, locations: 'Torso', massKg: 2.4, bulkSize: 'Worn',
    tl: 11, costCr: 620, isBallisticCloth: true, notes: 'High-grade aramid weave; 1/4(u) AV vs sharp thrusts',
  },
  {
    id: 'st_arm_7', code: 'A7', name: 'Ballistic Cloth Trenchcoat / Duster', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 9, avBlunt: 2, bp: 13, locations: 'Torso, Arms, Legs', massKg: 3.4, bulkSize: 'Worn',
    tl: 11, costCr: 880, isBallisticCloth: true, notes: 'Full-length armored coat; 1/4(u) AV vs sharp thrusts',
  },
  {
    id: 'st_arm_8', code: 'A8', name: 'Armored Business Suit (TL12)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 10, avBlunt: 3, bp: 12, locations: 'Torso, Arms, Legs', massKg: 2.5, bulkSize: 'Worn',
    tl: 12, costCr: 1650, isBallisticCloth: true, notes: 'Tailored corporate ballistic weave; indistinguishable from fine cloth',
  },
  {
    id: 'st_arm_9', code: 'A9', name: 'Flak Vest (Military)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 14, avBlunt: 5, bp: 18, locations: 'Torso', massKg: 4.5, bulkSize: 'Worn',
    tl: 10, costCr: 550, notes: 'Fragmentation & pistol protection',
  },
  {
    id: 'st_arm_10', code: 'A10', name: 'Tactical Ceramic Plate Carrier', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 20, avBlunt: 10, bp: 26, locations: 'Torso', massKg: 6.8, bulkSize: 'Worn',
    tl: 11, costCr: 1250, notes: 'Rigid rifle-rated trauma plates over ballistic vest',
  },
  {
    id: 'st_arm_11', code: 'A11', name: 'Riot Gear Suit (Polycarbonate)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 12, avBlunt: 8, bp: 18, locations: 'All', massKg: 7.5, bulkSize: 'Worn',
    tl: 10, costCr: 950, notes: 'High blunt resistance vs clubs/thrown objects; visor helmet',
  },
  {
    id: 'st_arm_12', code: 'A12', name: 'Kevlar Combat Helmet (PASGT)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 14, avBlunt: 7, bp: 16, locations: 'Head', massKg: 1.4, bulkSize: 'Worn',
    tl: 10, costCr: 320, notes: 'Covers skull & upper head (locs 1–2)',
  },
  {
    id: 'st_arm_13', code: 'A13', name: 'Full-Face Tactical Helmet (TL12)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 18, avBlunt: 9, bp: 20, locations: 'Head', massKg: 1.8, bulkSize: 'Worn',
    tl: 12, costCr: 780, notes: 'Sealed visor, integrated radio & anti-flash optics',
  },
  {
    id: 'st_arm_14', code: 'A14', name: 'Arm & Leg Ballistic Greaves/Vambraces', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 12, avBlunt: 6, bp: 14, locations: 'Arms, Legs', massKg: 3.0, bulkSize: 'Worn',
    tl: 11, costCr: 520, notes: 'Rigid laminate limb guards',
  },
  {
    id: 'st_arm_15', code: 'A15', name: 'Firefighter / Thermal Proximity Suit', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 8, avBlunt: 4, bp: 12, locations: 'All', massKg: 6.5, bulkSize: 'Worn',
    tl: 10, costCr: 1100, notes: '3× effective AV vs Flame/Burns; 30 min air tank',
  },
  {
    id: 'st_arm_16', code: 'A16', name: 'NBC / Hazmat Sealed Suit', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 4, avBlunt: 2, bp: 6, locations: 'All', massKg: 4.0, bulkSize: 'Worn',
    tl: 10, costCr: 850, notes: 'Sealed vs chemical/biological agents & fallout',
  },
  {
    id: 'st_arm_17', code: 'A17', name: 'Standard Orbital Vacc-Suit (TL13)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 10, avBlunt: 5, bp: 16, locations: 'All', massKg: 9.5, bulkSize: 'Worn',
    tl: 13, costCr: 3600, lifeText: '12 hr air', notes: 'Vacuum-sealed micrometeoroid skin; self-sealing punctures',
  },
  {
    id: 'st_arm_18', code: 'A18', name: 'Cargomat Industrial Exosuit', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 18, avBlunt: 12, bp: 35, locations: 'All', massKg: 42.0, bulkSize: 'Powered',
    tl: 13, costCr: 14500, lifeText: '8 hr power', notes: 'Industrial loader frame; sets effective STR 24 for lifting, -2 DEX',
  },
  {
    id: 'st_arm_19', code: 'A19', name: 'Mongo II Combat Hardsuit (TL13)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 28, avBlunt: 16, bp: 40, locations: 'All', massKg: 18.0, bulkSize: 'Worn',
    tl: 13, costCr: 16000, lifeText: '6 hr sealed', notes: 'Heavy corporate/mercenary sealed laminate battle armor; HUD & comms',
  },
  {
    id: 'st_arm_20', code: 'A20', name: 'Devastator Powered Battle Armor (TL14)', source: 'SpaceTime', pageRef: 'p. 119',
    category: 'armor', avTotal: 42, avBlunt: 24, bp: 65, locations: 'All', massKg: 58.0, bulkSize: 'Powered',
    tl: 14, costCr: 65000, lifeText: '24 hr fusion cell', notes: 'Assisted servo frame (+8 STR, negates own weight); full NBC/vac seal, IR/radar HUD',
  },

  // ── SPACETIME EQUIPMENT (#1–24, p. 119) ──
  { id: 'st_eq_1', code: 'E1', name: 'Backpack / Tactical Rucksack', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 1.2, bulkSize: 'M', tl: 9, costCr: 85, capacity: '35 kg', av: 3, bp: 8, notes: 'Waterproof frame pack' },
  { id: 'st_eq_2', code: 'E2', name: 'Sleeping Bag / Thermal Blanket', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 1.4, bulkSize: 'M', tl: 10, costCr: 95, av: 2, bp: 5, notes: 'Rated to -20°C' },
  { id: 'st_eq_3', code: 'E3', name: '2-Person Dome Tent (Thermal)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 2.8, bulkSize: 'M', tl: 11, costCr: 220, av: 3, bp: 8, notes: 'IR-baffled shelter fabric' },
  { id: 'st_eq_4', code: 'E4', name: 'Field Rations (1 Week)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 3.5, bulkSize: 'S', tl: 10, costCr: 45, capacity: '21 meals', av: 2, bp: 4, notes: 'Self-heating compact MREs' },
  { id: 'st_eq_5', code: 'E5', name: 'Water Purifier & Canteen (2L)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.6, bulkSize: 'S', tl: 11, costCr: 75, capacity: '2 L', av: 4, bp: 5, notes: 'Filters microbes & heavy metals' },
  { id: 'st_eq_6', code: 'E6', name: 'LED Tactical Flashlight', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.3, bulkSize: 'VS', tl: 11, costCr: 35, rangeText: '120 m', lifeText: '40 hr', av: 5, bp: 4, notes: 'Visible & IR beam switch' },
  { id: 'st_eq_7', code: 'E7', name: 'Binoculars (Electronic 12×)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.7, bulkSize: 'S', tl: 11, costCr: 340, rangeText: '2 km', lifeText: '30 hr', av: 4, bp: 5, notes: 'Laser rangefinder & light amplification' },
  { id: 'st_eq_8', code: 'E8', name: 'Night-Vision / IR Goggles', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.6, bulkSize: 'S', tl: 11, costCr: 950, rangeText: '250 m', lifeText: '24 hr', av: 4, bp: 4, notes: 'Eliminates darkness penalties; thermal toggle' },
  { id: 'st_eq_9', code: 'E9', name: 'Personal Communicator / Radio', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.25, bulkSize: 'VS', tl: 12, costCr: 180, rangeText: '10 km', lifeText: '72 hr', av: 4, bp: 3, notes: 'Encrypted frequency-hopping handset' },
  { id: 'st_eq_10', code: 'E10', name: 'Long-Range Satellite Transceiver', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 2.4, bulkSize: 'M', tl: 12, costCr: 1800, rangeText: 'Orbital/Global', lifeText: '48 hr', av: 6, bp: 8, notes: 'Burst-transmission orbital relay' },
  { id: 'st_eq_11', code: 'E11', name: 'Pocket Computer / Data Slate', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.45, bulkSize: 'VS', tl: 12, costCr: 650, lifeText: '48 hr', av: 5, bp: 4, notes: 'Encrypted storage, maps, wireless link' },
  { id: 'st_eq_12', code: 'E12', name: 'Field Trauma Medkit (TL12)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 1.8, bulkSize: 'S', tl: 12, costCr: 380, capacity: '6 uses', av: 4, bp: 6, notes: '+2 First Aid / Medicine; hemostatic foam & auto-suture' },
  { id: 'st_eq_13', code: 'E13', name: 'Surgical / Cyber-Repair Kit (TL13)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 4.5, bulkSize: 'M', tl: 13, costCr: 2400, capacity: '10 ops', av: 6, bp: 10, notes: 'Required for field surgery & cyberware servicing' },
  { id: 'st_eq_14', code: 'E14', name: 'Mechanical Toolkit', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 4.0, bulkSize: 'M', tl: 10, costCr: 220, av: 7, bp: 12, notes: 'Wrenches, drivers, pullers for vehicle/weapon repair' },
  { id: 'st_eq_15', code: 'E15', name: 'Electronics Diagnostic Kit', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 2.2, bulkSize: 'S', tl: 12, costCr: 680, av: 5, bp: 7, notes: 'Multimeter, micro-solder, logic analyzer (+2 Electronics)' },
  { id: 'st_eq_16', code: 'E16', name: 'Lockpick & Bypass Set (Mech + Elec)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.5, bulkSize: 'VS', tl: 12, costCr: 540, av: 5, bp: 4, notes: 'Tension wrenches, picks, mag-stripe & keypad sequencer' },
  { id: 'st_eq_17', code: 'E17', name: 'Climbing Kit (50m Micro-Rope + Pitons)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 2.5, bulkSize: 'M', tl: 11, costCr: 190, rangeText: '50 m', av: 5, bp: 10, notes: '500 kg tensile aramid rope, harness & ascenders' },
  { id: 'st_eq_18', code: 'E18', name: 'Grapnel Launcher (Compressed Gas)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 1.8, bulkSize: 'S', tl: 11, costCr: 360, rangeText: '40 m', av: 6, bp: 8, notes: 'Fires magnetic/hooked grapnel line' },
  { id: 'st_eq_19', code: 'E19', name: 'Laser Cutting Torch / Thermal Lance', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 2.2, bulkSize: 'S', tl: 13, costCr: 920, lifeText: '15 min burn', av: 7, bp: 9, notes: 'Cuts 20mm steel plate per minute; 10I melee contact' },
  { id: 'st_eq_20', code: 'E20', name: 'Geiger / Radiation & Bio-Chem Sensor', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.8, bulkSize: 'VS', tl: 12, costCr: 480, rangeText: '20 m', lifeText: '100 hr', av: 5, bp: 5, notes: 'Detects radiation, nerve agents & bio-aerosols' },
  { id: 'st_eq_21', code: 'E21', name: 'Handcuffs / Flex-Restraints (Alloy)', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.3, bulkSize: 'VS', tl: 10, costCr: 45, av: 12, bp: 10, notes: 'STR 22 required to break' },
  { id: 'st_eq_22', code: 'E22', name: 'Portable Motion / Perimeter Sensor', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 0.6, bulkSize: 'VS', tl: 12, costCr: 420, rangeText: '50 m', lifeText: '72 hr', av: 4, bp: 4, notes: 'Alerts linked communicator on intrusion' },
  { id: 'st_eq_23', code: 'E23', name: 'SCUBA / Rebreather Unit', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 8.5, bulkSize: 'M', tl: 11, costCr: 1250, lifeText: '4 hr', av: 6, bp: 12, notes: 'Bubbleless closed-circuit oxygen rebreather' },
  { id: 'st_eq_24', code: 'E24', name: 'Signal Jammer / Bug Sweeper', source: 'SpaceTime', pageRef: 'p. 119', category: 'equipment', massKg: 1.1, bulkSize: 'S', tl: 12, costCr: 1400, rangeText: '100 m', lifeText: '12 hr', av: 5, bp: 6, notes: 'Detects hidden transmitters & jams unencrypted comms' },

  // ── SPACETIME CYBERNETIC AUGMENTS & IMPLANTS (p. 18) ──
  { id: 'st_cyb_1', code: 'CYB-1', name: 'Brain Implant (Cyberspace Interface)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', massKg: 0.1, bulkSize: 'Implant', tl: 13, costCr: 15000, notes: '+2 INT; required for direct neural deck & smartgun link' },
  { id: 'st_cyb_2', code: 'CYB-2', name: 'Intensifier Sunglasses (Cyber-Optic)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', massKg: 0.15, bulkSize: 'Implant/Wear', tl: 12, costCr: 1200, notes: 'Light amplification + anti-flash polarization; eliminates low-light penalties' },
  { id: 'st_cyb_3', code: 'CYB-3', name: 'Finger Blade (Retractable)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', dv: 5, dmgClass: 'I', ia: 0, init: 2, skill: 'Knife', massKg: 0.1, bulkSize: 'Implant', tl: 13, costCr: 1800, hands: '1H', av: 9, bp: 4, notes: 'Concealed sub-dermal razor claw; +0 Init ambush' },
  { id: 'st_cyb_4', code: 'CYB-4', name: 'Forearm Blade (Retractable)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', dv: 11, dmgClass: 'I', ia: 0, init: 2, skill: 'Knife', massKg: 0.4, bulkSize: 'Implant', tl: 13, costCr: 3500, hands: '1H', av: 10, bp: 7, notes: 'Spring-deployed 25cm alloy blade inside forearm' },
  { id: 'st_cyb_5', code: 'CYB-5', name: 'Forearm Gun (Implanted 4mm/8mm)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', caliber: '8mm Caseless', dv: 15, dmgClass: 'II', aimRc: 2, dmgRc: 2, ia: -1, init: 2, skill: 'Pistol', massKg: 0.8, bulkSize: 'Implant', tl: 13, costCr: 6500, clip: '8I', shots: 8, action: 'SA', rof: '4', hands: '1H', av: 7, bp: 7, notes: 'Concealed wrist-barrel firearm; fires via neural/muscle trigger' },
  { id: 'st_cyb_6', code: 'CYB-6', name: 'Biomonitor w/ Radio', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', massKg: 0.05, bulkSize: 'Implant', tl: 12, costCr: 1500, rangeText: '5 km', notes: 'Tracks vitals/trauma & transmits emergency medical beacon automatically' },
  { id: 'st_cyb_7', code: 'CYB-7', name: 'Power 2 Transceiver (Sub-Dermal Radio)', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', massKg: 0.1, bulkSize: 'Implant', tl: 13, costCr: 3200, rangeText: '20 km', notes: 'Sub-vocal throat mic & cochlear receiver; encrypted' },
  { id: 'st_cyb_8', code: 'CYB-8', name: 'Palm Stunner', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', dv: 12, dmgClass: 'V', ia: 0, init: 2, skill: 'Brawling / HTH', massKg: 0.2, bulkSize: 'Implant', tl: 13, costCr: 2800, clip: '10 charges', shots: 10, hands: '1H', notes: 'Contact electroshock discharge on grapple/touch (Type V stun)' },
  { id: 'st_cyb_9', code: 'CYB-9', name: 'Implanted Subdermal Armor', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', avTotal: 8, avBlunt: 3, bp: 12, locations: 'Torso', massKg: 2.0, bulkSize: 'Implant', tl: 13, costCr: 9000, notes: 'Under-skin ballistic mesh; stacks with worn armor (500 Cr/location to extend)' },
  { id: 'st_cyb_10', code: 'CYB-10', name: 'Optic Nerve HUD', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', massKg: 0.05, bulkSize: 'Implant', tl: 13, costCr: 4500, notes: 'Overlay targeting reticle (+1 aimed fire), ammo count, compass & deck telemetry' },
  { id: 'st_cyb_11', code: 'CYB-11', name: 'Alloy Vibroteeth', source: 'SpaceTime', pageRef: 'p. 18', category: 'cybernetics', dv: 8, dmgClass: 'I', ia: 0, init: 1, skill: 'Brawling / HTH', massKg: 0.1, bulkSize: 'Implant', tl: 13, costCr: 2400, hands: 'Bite', av: 12, bp: 5, notes: 'Ultrasonic alloy dentition; can sever thin cables/restraints' },

  // ── SPACETIME DRUGS & DISEASES (pp. 93–95, 117) ──
  { id: 'st_drg_1', code: 'DRG-1', name: 'Maldemerol (Combat Painkiller)', source: 'SpaceTime', pageRef: 'pp. 93, 117', category: 'drug_disease', massKg: 0.05, bulkSize: 'Dose', tl: 12, costCr: 45, notes: 'Suppresses up to -10 impairment for 4 hr; adds +2 drug impairment (1/10th rule); risk of over-exerting wounds' },
  { id: 'st_drg_2', code: 'DRG-2', name: 'Nudain (Reflex Stimulant)', source: 'SpaceTime', pageRef: 'pp. 93, 117', category: 'drug_disease', massKg: 0.05, bulkSize: 'Dose', tl: 13, costCr: 120, notes: '+2 DEX & +2 Physical Speed for 1 hr; causes 4 Stamina Loss crash afterwards; addictive' },
  { id: 'st_drg_3', code: 'DRG-3', name: 'Deflexol (Muscle Relaxant / Sedative)', source: 'SpaceTime', pageRef: 'pp. 93, 117', category: 'drug_disease', massKg: 0.05, bulkSize: 'Dose', tl: 12, costCr: 35, notes: 'CON roll -6 or -6 DEX/STR & drowsiness for 3 hr; used in interrogation or anesthesia' },
  { id: 'st_drg_4', code: 'DRG-4', name: 'Macromicin (Broad-Spectrum Antibiotic)', source: 'SpaceTime', pageRef: 'pp. 94, 117', category: 'drug_disease', massKg: 0.05, bulkSize: 'Course', tl: 12, costCr: 80, notes: '+6 CON vs bacterial infections/diseases; halves infection recovery time' },
  { id: 'st_drg_5', code: 'DRG-5', name: 'Blue Angel (Street Euphoric / Hallucinogen)', source: 'SpaceTime', pageRef: 'pp. 94, 117', category: 'drug_disease', massKg: 0.02, bulkSize: 'Dose', tl: 12, costCr: 30, notes: '-4 INT/PER, +4 BRV for 4 hr; strong psychological dependency' },
  { id: 'st_drg_6', code: 'DRG-6', name: 'Corcodone (Heavy Narcotic Analgesic)', source: 'SpaceTime', pageRef: 'pp. 94, 117', category: 'drug_disease', massKg: 0.05, bulkSize: 'Dose', tl: 11, costCr: 60, notes: 'Suppresses up to -15 pain impairment; -4 DEX/INT; overdose causes respiratory arrest' },
  { id: 'st_dis_1', code: 'DIS-1', name: 'Tastru Flu (Viral)', source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 12, costCr: 0, notes: 'Onset 2d; CON roll vs -4 daily; fever & -4 all stats for 5–10 days; potentially fatal if untreated in poor care' },
  { id: 'st_dis_2', code: 'DIS-2', name: 'Common Cold', source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 1, costCr: 0, notes: 'Onset 1–2d; -1 to -2 STA & PER for 3–5 days; non-lethal' },
  { id: 'st_dis_3', code: 'DIS-3', name: 'Anthrax (Bacterial Bioweapon)', source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 9, costCr: 0, notes: 'Onset 1–3d; severe CON -10 checks; 10–20 BP/day internal necrosis; fatal within 48–72 hr without Macromicin' },
  { id: 'st_dis_4', code: 'DIS-4', name: 'Brain Rot (Neuro-Degenerative)', source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 13, costCr: 0, notes: 'Slow onset 1–2 wks; -1 INT & WIL per week; requires TL13+ antiviral therapy to halt permanent loss' },
  { id: 'st_dis_5', code: 'DIS-5', name: "Montezuma's Revenge (Dysentery)", source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 1, costCr: 0, notes: 'Waterborne; onset 12 hr; rapid dehydration (-2 STA/day, -3 all tasks) for 3–7 days' },
  { id: 'st_dis_6', code: 'DIS-6', name: 'Firedance (Hemorrhagic Fever)', source: 'SpaceTime', pageRef: 'pp. 95, 117', category: 'drug_disease', massKg: 0, bulkSize: 'Pathogen', tl: 13, costCr: 0, notes: 'High fever & delirium; CON -8 daily; causes lethal internal bleeding (EF check on failure); quarantine required' },

  // ── SPACETIME VEHICLES (p. 114) ──
  {
    id: 'st_veh_1', code: 'V1', name: 'PolSci Brickbat (Armored Security Van)', source: 'SpaceTime', pageRef: 'p. 114',
    category: 'vehicle', avTotal: 22, avBlunt: 12, avText: 'AV 22/12 (Front 28)', bp: 190, massKg: 4200,
    bulkSize: '5.4m × 2.1m', tl: 12, costCr: 52000, speedText: '140 km/h (39 m/s)', capacity: '2 crew + 8 troops',
    notes: 'Run-flat tires, roof turret ring, gun ports, NBC cabin seal',
  },
  {
    id: 'st_veh_2', code: 'V2', name: 'Peugeot 909 (Executive Sports Sedan)', source: 'SpaceTime', pageRef: 'p. 114',
    category: 'vehicle', avTotal: 8, avBlunt: 4, avText: 'AV 8/4 (Body)', bp: 95, massKg: 1350,
    bulkSize: '4.6m × 1.8m', tl: 12, costCr: 28000, speedText: '240 km/h (67 m/s)', capacity: '4 passengers',
    notes: 'High-acceleration hydrogen-electric touring car; +1 Auto-Driving handling',
  },
  {
    id: 'st_veh_3', code: 'V3', name: 'Hyundatsu L-3 (Economy City Compact)', source: 'SpaceTime', pageRef: 'p. 114',
    category: 'vehicle', avTotal: 5, avBlunt: 2, avText: 'AV 5/2 (Body)', bp: 70, massKg: 880,
    bulkSize: '3.7m × 1.6m', tl: 12, costCr: 9500, speedText: '135 km/h (38 m/s)', capacity: '4 passengers',
    notes: 'Ubiquitous urban commuter; 600 km battery range',
  },
  {
    id: 'st_veh_4', code: 'V4', name: 'Braun 300 (Utility Cargo Truck)', source: 'SpaceTime', pageRef: 'p. 114',
    category: 'vehicle', avTotal: 10, avBlunt: 5, avText: 'AV 10/5 (Cab)', bp: 165, massKg: 3400,
    bulkSize: '6.2m × 2.2m', tl: 12, costCr: 24000, speedText: '125 km/h (35 m/s)', capacity: '2 crew + 3,000 kg cargo',
    notes: 'Heavy-duty multi-fuel commercial flatbed/box hauler',
  },
];

// ── RENEGADE DREAMS COMPLETE CATALOG (pp. 2, 24–26) ─────────────────────────

export const ST_RENEGADE_DREAMS_ITEMS: STForgeItem[] = [
  // Weapons & Specialized Munitions
  {
    id: 'rd_vpz121', code: 'RD-W1', name: 'VPz 121 60mm Smart Grenade Launcher', source: 'Renegade Dreams', pageRef: 'p. 24',
    category: 'heavy_weapon', caliber: '60mm Smart Grenade', dv: 45, dvText: 'By round (45I–85I)', dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 1, init: -2,
    skill: 'Heavy Weapons', massKg: 6.2, bulkSize: 'L (6)', tl: 13, costCr: 5800, clip: '6 Drum', shots: 6, action: 'SA',
    rof: '2', hands: '2H', clipMassKg: 2.1, av: 9, bp: 18, notes: 'Programmable smart micro-mortar / direct launcher; compatible with Flame-seeker, Body heat & Large metal seekers',
  },
  {
    id: 'rd_vpz_flame', code: 'RD-A1', name: '60mm Flame-Seeker Smart Grenade (VPz 121)', source: 'Renegade Dreams', pageRef: 'p. 24',
    category: 'grenade_explosive', caliber: '60mm Smart', dv: 65, dvText: '65I Blast / 18×20 Frag', dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 3, init: 0,
    skill: 'Heavy Weapons', massKg: 0.35, bulkSize: 'VS (1)', tl: 13, costCr: 260, notes: 'Hunts open exhaust/muzzle flashes/fires (+4 homing guidance)',
  },
  {
    id: 'rd_vpz_body', code: 'RD-A2', name: '60mm Body-Heat Smart Grenade (VPz 121)', source: 'Renegade Dreams', pageRef: 'p. 24',
    category: 'grenade_explosive', caliber: '60mm Smart', dv: 55, dvText: '55I Blast / 20×25 Frag', dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 3, init: 0,
    skill: 'Heavy Weapons', massKg: 0.35, bulkSize: 'VS (1)', tl: 13, costCr: 320, notes: 'Anti-personnel IR seeker locks onto 37°C human heat signatures (+4 homing)',
  },
  {
    id: 'rd_vpz_metal', code: 'RD-A3', name: '60mm Large-Metal-Object Grenade (VPz 121)', source: 'Renegade Dreams', pageRef: 'p. 24',
    category: 'grenade_explosive', caliber: '60mm Smart HEAT', dv: 140, dvText: '140I Top-Attack HEAT', dmgClass: 'I', aimRc: 5, dmgRc: 5, ia: 3, init: 0,
    skill: 'Heavy Weapons', massKg: 0.38, bulkSize: 'VS (1)', tl: 13, costCr: 380, notes: 'Magnetic/millimeter-wave seeker targets vehicles & powered armor (+4 homing)',
  },
  {
    id: 'rd_ac3', code: 'RD-W2', name: 'PolSci AC-3 35mm Caseless Assault Cannon', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'heavy_weapon', caliber: '35mm Caseless', dv: 180, dvText: 'HEAT 180I / Frag 24×15 / DS 145I', dmgClass: 'I', aimRc: 5, dmgRc: 6, ia: 1, init: -3,
    skill: 'Heavy Weapons', massKg: 14.5, bulkSize: 'XL (8)', tl: 13, costCr: 12500, clip: '10C', shots: 10, action: 'SA/AT',
    rof: '4', hands: '2H/Powered/Tripod', clipMassKg: 4.2, av: 14, bp: 34, notes: 'Heavy anti-armor assault cannon; requires STR 18+ or bipod/powered armor',
  },
  {
    id: 'rd_ac3_heat', code: 'RD-A4', name: '35mm HEAT Round (PolSci AC-3)', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'grenade_explosive', caliber: '35mm Caseless', dv: 180, dmgClass: 'I', aimRc: 5, dmgRc: 6,
    massKg: 0.36, bulkSize: 'VS', tl: 13, costCr: 65, notes: 'Shaped-charge anti-vehicle round for PolSci AC-3',
  },
  {
    id: 'rd_ac3_frag', code: 'RD-A5', name: '35mm Frag Round (PolSci AC-3)', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'grenade_explosive', caliber: '35mm Caseless', dv: 24, dvText: '40I Blast / 24×15 Frag', dmgClass: 'I', aimRc: 5, dmgRc: 6,
    massKg: 0.36, bulkSize: 'VS', tl: 13, costCr: 55, notes: 'Airburst anti-infantry fragmentation shell for PolSci AC-3',
  },
  {
    id: 'rd_ac3_ds', code: 'RD-A6', name: '35mm Discarding Sabot (DS) Round (PolSci AC-3)', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'grenade_explosive', caliber: '35mm Sabot', dv: 145, dmgClass: 'I', aimRc: 6, dmgRc: 6,
    massKg: 0.34, bulkSize: 'VS', tl: 13, costCr: 80, notes: 'Hyper-velocity tungsten KE dart (AP: 1.5× vs armor / 0.5× after pen)',
  },
  {
    id: 'rd_novafire', code: 'RD-W3', name: 'Tori Novafire 5mm Heavy Laser', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'firearm_postwar', caliber: '5mm Laser', dv: 86, dvText: '86I / 43I / 21I', dmgClass: 'I', aimRc: 6, dmgRc: 6, ia: 2, init: -2,
    skill: 'Energy Weapons', massKg: 7.4, bulkSize: 'L (7)', tl: 14, costCr: 19500, clip: '12P (Full)', shots: 12, action: 'SA',
    rof: '2', hands: '2H', clipMassKg: 1.8, av: 11, bp: 22, notes: 'Selectable output: Full 86I (12 shots), Half 43I (24 shots), Quarter 21I (48 shots)',
  },
  {
    id: 'rd_longtom', code: 'RD-W4', name: 'Mitushi Mi-9 "Long Tom" 5.5mm Gauss Sniper', source: 'Renegade Dreams', pageRef: 'p. 25',
    category: 'firearm_postwar', caliber: '5.5mm Gauss', dv: 163, dmgClass: 'I', aimRc: 7, dmgRc: 7, ia: 4, init: -3,
    skill: 'Rifle', massKg: 9.8, bulkSize: 'XL (8)', tl: 14, costCr: 28000, clip: '10C + Cell', shots: 10, action: 'SA',
    rof: '1', hands: '2H/Bipod', clipMassKg: 1.2, av: 12, bp: 26, notes: 'Electromagnetic antimateriel sniper rifle; extreme range & armor penetration',
  },
  {
    id: 'rd_fireball1', code: 'RD-W5', name: 'Fireball 30mm Incendiary Pistol/Launcher', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'firearm_postwar', caliber: '30mm Incendiary', dv: 6, dvText: '6I/phase Fire (2m)', dmgClass: 'I', aimRc: 2, dmgRc: 2, ia: -1, init: 0,
    skill: 'Pistol', massKg: 1.6, bulkSize: 'S (2)', tl: 12, costCr: 750, clip: '4I', shots: 4, action: 'SA',
    rof: '2', hands: '1H', clipMassKg: 0.4, av: 6, bp: 9, notes: 'Fires thickened thermite-gel incendiary capsules (Flame rules p. 77)',
  },
  {
    id: 'rd_fireball2', code: 'RD-W6', name: 'Fireball 2 30mm Heavy Incendiary', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'firearm_postwar', caliber: '30mm Incendiary', dv: 6, dvText: '6I/phase Fire (4m)', dmgClass: 'I', aimRc: 3, dmgRc: 3, ia: 0, init: -1,
    skill: 'Heavy Weapons', massKg: 3.4, bulkSize: 'M (4)', tl: 13, costCr: 1450, clip: '12C', shots: 12, action: 'SA/AT',
    rof: '4', hands: '2H', clipMassKg: 1.1, av: 8, bp: 14, notes: 'Sustained-fire incendiary carbine; sticks & burns 6 phases (6I/phase)',
  },

  // Cyberdeck
  {
    id: 'rd_yorix', code: 'RD-D1', name: 'Yorix K-76 Cyberdeck', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'cybernetics', massKg: 1.4, bulkSize: 'S (2)', tl: 13, costCr: 19000,
    capacity: '4 ports', lifeText: '15 hr battery', av: 6, bp: 8,
    notes: 'Deck INT 6 (adds to user INT when jacked in); 4 neural/data ports; 19 KCr; 15 hr runtime',
  },

  // Renegade Dreams Vehicles (pp. 2, 26)
  {
    id: 'rd_juno', code: 'RD-V1', name: 'PeTraSys Juno (Urban Hover/Grav Coupe)', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'vehicle', avTotal: 10, avBlunt: 5, avText: 'AV 10/5', bp: 105, massKg: 1450,
    bulkSize: '4.4m × 1.9m', tl: 13, costCr: 44000, speedText: '210 km/h (58 m/s)', capacity: '4 passengers',
    notes: 'Quiet ducted-fan urban executive transport; 1m hover clearance',
  },
  {
    id: 'rd_zip', code: 'RD-V2', name: 'Hyundatsu Zip (Micro-Cycle / City Pod)', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'vehicle', avTotal: 4, avBlunt: 2, avText: 'AV 4/2', bp: 45, massKg: 320,
    bulkSize: '2.3m × 1.1m', tl: 12, costCr: 4200, speedText: '115 km/h (32 m/s)', capacity: '1–2 riders',
    notes: 'Ultra-nimble enclosed city trike (+2 tight alley driving)',
  },
  {
    id: 'rd_lyonesse', code: 'RD-V3', name: 'Gibson Lyonesse (Luxury Grand Tourer)', source: 'Renegade Dreams', pageRef: 'p. 26',
    category: 'vehicle', avTotal: 14, avBlunt: 7, avText: 'AV 14/7 (Armored)', bp: 130, massKg: 1950,
    bulkSize: '5.1m × 2.0m', tl: 13, costCr: 78000, speedText: '265 km/h (74 m/s)', capacity: '4 passengers',
    notes: 'Corporate VIP armored limo-coupe with onboard deck uplink & run-flats',
  },
  {
    id: 'rd_toucan', code: 'RD-V4', name: 'Peugeot 2KN "Toucan" (VTOL Cargo/Utility)', source: 'Renegade Dreams', pageRef: 'pp. 2, 26',
    category: 'vehicle', avTotal: 16, avBlunt: 8, avText: 'AV 16/8', bp: 210, massKg: 3900,
    bulkSize: '7.2m × 3.4m', tl: 13, costCr: 135000, speedText: '310 km/h (86 m/s)', capacity: '2 crew + 6 troops / 1,500 kg',
    notes: 'Vectored-thrust short-range courier & extraction VTOL',
  },
];
