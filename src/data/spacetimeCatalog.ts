import {
  STArmorItem,
  STAttrKey,
  STEnhancementItem,
  STGearItem,
  STHthWeapon,
  STRangedWeapon,
  SpaceTimeCharacter,
  createBlankSpaceTimeCharacter,
  makeStId,
} from '../engine/spacetimeMath';

// ── SPACETIME (1988) / TIMELORDS SKILL CATALOG (pp. 32–40) ───────────────────

export interface STSkillCatalogEntry {
  name: string;
  attr: STAttrKey;
  diff: number;
  category: 'Combat' | 'Physical' | 'Vehicle' | 'Technical' | 'Knowledge' | 'Social' | 'Survival';
  note?: string;
}

export const ST_SKILL_CATALOG: STSkillCatalogEntry[] = [
  // Combat
  { name: 'Pistol', attr: 'DEX', diff: 0, category: 'Combat', note: 'Handguns & revolvers' },
  { name: 'Rifle', attr: 'DEX', diff: 0, category: 'Combat', note: 'Rifles, carbines, shotguns' },
  { name: 'Submachinegun', attr: 'DEX', diff: 0, category: 'Combat', note: 'Automatic & burst small arms' },
  { name: 'Heavy Weapons', attr: 'DEX', diff: 2, category: 'Combat', note: 'LMGs, cannons, launchers' },
  { name: 'Energy Weapons', attr: 'DEX', diff: 0, category: 'Combat', note: 'Lasers, masers, plasma' },
  { name: 'Bow', attr: 'DEX', diff: 2, category: 'Combat', note: 'Longbow, recurve, compound' },
  { name: 'Throwing', attr: 'DEX', diff: 0, category: 'Combat', note: 'Grenades, knives, spears' },
  { name: 'Martial Arts', attr: 'DEX', diff: 6, category: 'Combat', note: '+2 effective STR/level for unarmed strikes' },
  { name: 'Brawling / HTH', attr: 'DEX', diff: 0, category: 'Combat', note: 'Unarmed punching, grappling' },
  { name: 'Knife', attr: 'DEX', diff: 0, category: 'Combat', note: 'Daggers & combat blades' },
  { name: 'Sword', attr: 'DEX', diff: 2, category: 'Combat', note: 'Blades, sabers, broadswords' },
  { name: 'Melee Weapon', attr: 'DEX', diff: 0, category: 'Combat', note: 'Clubs, axes, polearms' },
  { name: 'Shield', attr: 'DEX', diff: 0, category: 'Combat', note: 'Active blocking & shield bash' },
  { name: 'Dodge', attr: 'DEX', diff: 0, category: 'Combat', note: 'Evading ranged & melee attacks' },
  { name: 'Quick-Draw', attr: 'DEX', diff: 2, category: 'Combat', note: 'Fast draw & initiative edge' },
  { name: 'Tactics', attr: 'INT', diff: 4, category: 'Combat', note: 'Small-unit & battlefield leadership' },

  // Physical
  { name: 'Climbing', attr: 'DEX', diff: 0, category: 'Physical' },
  { name: 'Catfall', attr: 'DEX', diff: 0, category: 'Physical', note: 'Reduces falling damage' },
  { name: 'Acrobatics', attr: 'DEX', diff: 4, category: 'Physical' },
  { name: 'Stealth', attr: 'DEX', diff: 0, category: 'Physical', note: 'Silent movement & concealment' },
  { name: 'Swimming', attr: 'DEX', diff: 0, category: 'Physical' },
  { name: 'Running', attr: 'STA', diff: 0, category: 'Physical' },
  { name: 'Zero-G Maneuver', attr: 'DEX', diff: 2, category: 'Physical', note: 'Microgravity movement & combat' },
  { name: 'Sleight of Hand', attr: 'DEX', diff: 2, category: 'Physical' },
  { name: 'Lockpicking', attr: 'DEX', diff: 4, category: 'Physical' },

  // Vehicle
  { name: 'Auto-Driving', attr: 'DEX', diff: 0, category: 'Vehicle', note: 'Cars, trucks, wheeled vehicles' },
  { name: 'Motorcycle', attr: 'DEX', diff: 0, category: 'Vehicle' },
  { name: 'Tracked Vehicles', attr: 'DEX', diff: 2, category: 'Vehicle' },
  { name: 'Aircraft Pilot', attr: 'DEX', diff: 4, category: 'Vehicle' },
  { name: 'Helicopter / VTOL', attr: 'DEX', diff: 6, category: 'Vehicle' },
  { name: 'Spacecraft Pilot', attr: 'DEX', diff: 6, category: 'Vehicle', note: 'Orbital & interplanetary craft' },
  { name: 'Powerboat / Watercraft', attr: 'DEX', diff: 0, category: 'Vehicle' },
  { name: 'Riding', attr: 'DEX', diff: 0, category: 'Vehicle' },

  // Technical
  { name: 'Electronics', attr: 'INT', diff: 4, category: 'Technical' },
  { name: 'Computers', attr: 'INT', diff: 4, category: 'Technical' },
  { name: 'Mechanics', attr: 'INT', diff: 2, category: 'Technical' },
  { name: 'Gunsmithing', attr: 'INT', diff: 4, category: 'Technical' },
  { name: 'Demolitions', attr: 'INT', diff: 4, category: 'Technical' },
  { name: 'Security Systems', attr: 'INT', diff: 4, category: 'Technical' },
  { name: 'Sensors / Comms', attr: 'INT', diff: 2, category: 'Technical' },
  { name: 'Astrogation', attr: 'INT', diff: 6, category: 'Technical' },
  { name: 'Medicine', attr: 'INT', diff: 8, category: 'Technical', note: 'Surgery & trauma treatment' },
  { name: 'First Aid', attr: 'INT', diff: 0, category: 'Technical', note: 'Field stabilization & bandaging' },

  // Knowledge
  { name: 'Language (Native / Foreign)', attr: 'INT', diff: -5, category: 'Knowledge', note: '1st native language free at 14' },
  { name: 'Searching', attr: 'PER', diff: 0, category: 'Knowledge' },
  { name: 'Observation', attr: 'PER', diff: 0, category: 'Knowledge' },
  { name: 'Physics / Science', attr: 'INT', diff: 6, category: 'Knowledge' },
  { name: 'Biology / Chemistry', attr: 'INT', diff: 6, category: 'Knowledge' },
  { name: 'History', attr: 'INT', diff: 0, category: 'Knowledge' },
  { name: 'Law / Bureaucracy', attr: 'INT', diff: 2, category: 'Knowledge' },
  { name: 'Cryptography', attr: 'INT', diff: 6, category: 'Knowledge' },

  // Social
  { name: 'Persuasion', attr: 'APP', diff: 0, category: 'Social' },
  { name: 'Streetwise', attr: 'INT', diff: 0, category: 'Social' },
  { name: 'Interrogation', attr: 'WIL', diff: 2, category: 'Social' },
  { name: 'Intimidation', attr: 'BRV', diff: 0, category: 'Social' },
  { name: 'Acting / Disguise', attr: 'INT', diff: 2, category: 'Social' },
  { name: 'Leadership', attr: 'BRV', diff: 2, category: 'Social' },
  { name: 'Seduction', attr: 'APP', diff: 0, category: 'Social' },

  // Survival
  { name: 'Survival', attr: 'INT', diff: 2, category: 'Survival' },
  { name: 'Tracking', attr: 'PER', diff: 2, category: 'Survival' },
  { name: 'Navigation', attr: 'INT', diff: 2, category: 'Survival' },
  { name: 'EVA / Vacuum Suit', attr: 'DEX', diff: 2, category: 'Survival' },
  { name: 'Scrounging', attr: 'PER', diff: 0, category: 'Survival' },
];

// ── SPACETIME CORE EQUIPMENT CATALOG (pp. 17–18, 118–119) ───────────────────

export const ST_CORE_RANGED: Omit<STRangedWeapon, 'id' | 'equipped' | 'loaded'>[] = [
  { name: '9mm Autopistol (TL10)', caliber: '9mm Para', aimRc: 2, dmgRc: 2, dv: 15, dmgClass: 'II', ia: 0, init: 1, skill: 'Pistol', massKg: 1.0, size: 'S', tl: 10, costCr: 400, shots: 15, act: 'SA', maxShots: '4', hands: '1H', clipMassKg: 0.25, av: 6, bp: 8 },
  { name: '.45 Heavy Autopistol (TL10)', caliber: '.45 ACP', aimRc: 2, dmgRc: 2, dv: 18, dmgClass: 'II', ia: 0, init: 0, skill: 'Pistol', massKg: 1.2, size: 'S', tl: 10, costCr: 550, shots: 8, act: 'SA', maxShots: '3', hands: '1H', clipMassKg: 0.25, av: 6, bp: 9 },
  { name: '10mm Flechette Pistol (TL13)', caliber: '10mm Fl', aimRc: 2, dmgRc: 2, dv: 16, dmgClass: 'I', ia: 1, init: 2, skill: 'Pistol', massKg: 0.8, size: 'S', tl: 13, costCr: 650, shots: 20, act: 'SA/AB', maxShots: '6', hands: '1H', clipMassKg: 0.2, av: 7, bp: 8 },
  { name: '9mm Submachinegun (TL10)', caliber: '9mm Para', aimRc: 3, dmgRc: 2, dv: 16, dmgClass: 'II', ia: 0, init: 0, skill: 'Submachinegun', massKg: 2.8, size: 'M', tl: 10, costCr: 950, shots: 30, act: 'AT+SA', maxShots: '10', hands: '2H', clipMassKg: 0.5, av: 7, bp: 12 },
  { name: '5.56mm Assault Rifle (TL10)', caliber: '5.56mm NATO', aimRc: 4, dmgRc: 4, dv: 26, dmgClass: 'II', ia: 1, init: -1, skill: 'Rifle', massKg: 3.6, size: 'L', tl: 10, costCr: 1100, shots: 30, act: 'AT+SA', maxShots: '10', hands: '2H', clipMassKg: 0.5, av: 8, bp: 15 },
  { name: '7.62mm Battle Rifle (TL10)', caliber: '7.62mm NATO', aimRc: 5, dmgRc: 5, dv: 35, dmgClass: 'II', ia: 1, init: -2, skill: 'Rifle', massKg: 4.5, size: 'L', tl: 10, costCr: 1350, shots: 20, act: 'SA', maxShots: '2', hands: '2H', clipMassKg: 0.65, av: 8, bp: 17 },
  { name: '12-Gauge Combat Shotgun (TL10)', caliber: '12ga Buck', aimRc: 3, dmgRc: 2, dv: 28, dmgClass: 'II', ia: 0, init: -1, skill: 'Rifle', massKg: 3.5, size: 'L', tl: 10, costCr: 650, shots: 8, act: 'PA', maxShots: '2', hands: '2H', clipMassKg: 0.4, av: 7, bp: 14 },
  { name: 'Pulse Laser Pistol (TL14)', caliber: 'Laser', aimRc: 3, dmgRc: 4, dv: 20, dmgClass: 'I', ia: 2, init: 2, skill: 'Energy Weapons', massKg: 1.1, size: 'S', tl: 14, costCr: 1800, shots: 25, act: 'SA', maxShots: '4', hands: '1H', clipMassKg: 0.3, av: 8, bp: 9 },
  { name: 'Assault Laser Rifle (TL14)', caliber: 'Laser', aimRc: 5, dmgRc: 6, dv: 36, dmgClass: 'I', ia: 2, init: -1, skill: 'Energy Weapons', massKg: 3.8, size: 'L', tl: 14, costCr: 3400, shots: 40, act: 'AT+SA', maxShots: '8', hands: '2H', clipMassKg: 0.6, av: 9, bp: 15 },
];

export const ST_CORE_HTH: Omit<STHthWeapon, 'id' | 'equipped'>[] = [
  { name: 'Combat Knife', dv: 9, dmgClass: 'I', ia: 0, init: 2, skill: 'Knife', massKg: 0.4, size: 'VS', lengthM: 0.25, tl: 7, costCr: 45, hands: '1H', av: 8, bp: 6 },
  { name: 'Monofilament Blade (TL14)', dv: 18, dmgClass: 'I', ia: 1, init: 2, skill: 'Knife', massKg: 0.4, size: 'VS', lengthM: 0.3, tl: 14, costCr: 950, hands: '1H', av: 12, bp: 7 },
  { name: 'Telescoping Stun Baton', dv: 12, dmgClass: 'V', ia: 0, init: 1, skill: 'Melee Weapon', massKg: 0.6, size: 'S', lengthM: 0.55, tl: 12, costCr: 220, hands: '1H', av: 7, bp: 8 },
  { name: 'Katana / Longsword', dv: 18, dmgClass: 'I', ia: 1, init: 0, skill: 'Sword', massKg: 1.3, size: 'M', lengthM: 1.0, tl: 5, costCr: 450, hands: '1/2H', av: 10, bp: 12 },
  { name: 'Tactical Hatchet / Axe', dv: 16, dmgClass: 'II', ia: -1, init: -1, skill: 'Melee Weapon', massKg: 1.2, size: 'S', lengthM: 0.5, tl: 5, costCr: 120, hands: '1H', av: 9, bp: 11 },
  { name: 'Brass Knuckles / Hard Gloves', dv: 6, dmgClass: 'III', ia: 0, init: 3, skill: 'Brawling / HTH', massKg: 0.2, size: 'VS', lengthM: 0.1, tl: 7, costCr: 30, hands: '1H', av: 8, bp: 5 },
];

export const ST_CORE_ARMOR: Omit<STArmorItem, 'id' | 'equipped'>[] = [
  { name: 'Armored Leather Jacket', locations: 'Torso, Arms', avTotal: 4, avBlunt: 1, bpPerLoc: 6, massKg: 2.2, tl: 7, costCr: 200 },
  { name: 'Concealable Kevlar Vest (TL10)', locations: 'Torso', avTotal: 10, avBlunt: 3, bpPerLoc: 14, massKg: 2.0, tl: 10, costCr: 450 },
  { name: 'Tactical Ballistic Vest + Plates (TL11)', locations: 'Torso', avTotal: 18, avBlunt: 9, bpPerLoc: 24, massKg: 6.5, tl: 11, costCr: 1100 },
  { name: 'Ballistic Helmet (TL11)', locations: 'Head', avTotal: 14, avBlunt: 7, bpPerLoc: 16, massKg: 1.4, tl: 11, costCr: 320 },
  { name: 'Hostile Environment Vac-Suit (TL13)', locations: 'All', avTotal: 16, avBlunt: 8, bpPerLoc: 22, massKg: 11.0, tl: 13, costCr: 4200 },
  { name: 'SpaceTime Combat Hardsuit (TL14)', locations: 'All', avTotal: 28, avBlunt: 16, bpPerLoc: 38, massKg: 16.0, tl: 14, costCr: 12000 },
];

export const ST_CORE_GEAR: Omit<STGearItem, 'id' | 'equipped'>[] = [
  { name: 'Personal Communicator (TL12)', range: '5 km', life: '72 hr', av: 4, bp: 3, massKg: 0.2, size: 'VS', tl: 12, costCr: 150, location: 'Belt' },
  { name: 'Medkit / Field Trauma Kit', capacity: '5 uses', av: 3, bp: 5, massKg: 1.5, size: 'S', tl: 11, costCr: 250, location: 'Pack' },
  { name: 'Night-Vision Goggles', range: '200 m', life: '24 hr', av: 4, bp: 4, massKg: 0.6, size: 'VS', tl: 11, costCr: 800, location: 'Head' },
  { name: 'Pocket Computer / Deck (TL13)', life: '48 hr', av: 5, bp: 4, massKg: 0.5, size: 'VS', tl: 13, costCr: 900, location: 'Pocket' },
  { name: 'Tactical Backpack (30L)', capacity: '30 kg', av: 3, bp: 8, massKg: 1.2, size: 'M', tl: 10, costCr: 90, location: 'Back' },
  { name: 'Grapnel & 30m Micro-Line', range: '30 m', av: 6, bp: 8, massKg: 1.4, size: 'S', tl: 11, costCr: 180, location: 'Belt' },
];

export const ST_CORE_ENHANCEMENTS: Omit<STEnhancementItem, 'id'>[] = [
  { name: 'Cybernetic Eye (Low-Light + Zoom)', type: 'Enhanced Senses', costCr: 3500, apCost: 0, spCost: 0, notes: '+2 PER for vision; ignores dim lighting' },
  { name: 'Subdermal Mesh Armor', type: 'Subdermal', costCr: 6000, apCost: 0, spCost: 0, notes: 'Innate AV 6/2 on Torso' },
  { name: 'Reflex Booster (Neural Wire)', type: 'Brain Implant', costCr: 9500, apCost: 0, spCost: 0, notes: '+2 DEX Adj for Initiative & Physical Speed' },
  { name: 'Datajack & Skill Chip Interface', type: 'Brain Implant', costCr: 2500, apCost: 0, spCost: 0, notes: 'Direct computer & smartlink interface' },
];

// ── QUICK CHARACTER TEMPLATES ────────────────────────────────────────────────

export interface STTemplateDef {
  id: string;
  name: string;
  subtitle: string;
  build: () => SpaceTimeCharacter;
}

export const ST_CHARACTER_TEMPLATES: STTemplateDef[] = [
  {
    id: 'karissa_wireframe',
    name: 'Karissa Hepuka (Wireframe Example)',
    subtitle: '400 AP / 800 SP · Martial Artist & Wheelwoman · Exact match to reference sheet',
    build: () => {
      const maId = makeStId('sk');
      return createBlankSpaceTimeCharacter({
        name: 'Karissa Hepuka',
        background: '',
        age: '22 Years old',
        heightRoll: 5,
        heightMod: 0,
        heightPool: 'A',
        weightMod: 0,
        weightPool: 'A',
        startingAp: 400,
        startingSp: 800,
        skillCostMode: 'timelords_2e',
        useOptionalDiff: true,
        initSkillId: maId,
        attrs: {
          STR: { base: 11, adj: 0, bank: 0 },
          DEX: { base: 20, adj: 0, bank: 0 },
          CON: { base: 12, adj: 0, bank: 0 },
          INT: { base: 13, adj: 0, bank: 0 },
          WIL: { base: 17, adj: 0, bank: 0 },
          BRV: { base: 10, adj: 0, bank: 0 },
          PER: { base: 12, adj: 0, bank: 0 },
          APP: { base: 12, adj: 0, bank: 0 },
          STA: { base: 12, adj: 0, bank: 0 },
          POW: { base: 0, adj: 0, bank: 0 },
        },
        traits: [
          { id: makeStId('tr'), name: '18 max on STR', value: -4, pool: 'A' },
          { id: makeStId('tr'), name: 'Impulsive-2', value: -2, pool: 'A' },
          { id: makeStId('tr'), name: 'Overconfident-4', value: -4, pool: 'A' },
          { id: makeStId('tr'), name: 'Stubborn-3', value: -3, pool: 'A' },
        ],
        skills: [
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', level: 14, skillDiff: 0, bank: 0 },
          { id: maId, name: 'Martial Arts (DEX)(+6)', attr: 'DEX', level: 22, skillDiff: 6, bank: 0 },
          { id: makeStId('sk'), name: 'Auto-Driving (DEX)(+0)', attr: 'DEX', level: 12, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Knife (DEX)(+0)', attr: 'DEX', level: 13, skillDiff: 0, bank: 3 },
          { id: makeStId('sk'), name: 'Korean (INT)(-5)', attr: 'INT', level: 12, skillDiff: -5, bank: 0 },
          { id: makeStId('sk'), name: 'English (INT)(-5)', attr: 'INT', level: 12, skillDiff: -5, bank: 0 },
          { id: makeStId('sk'), name: 'Climbing (DEX)(+0)', attr: 'DEX', level: 15, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Catfall (DEX)(+0)', attr: 'DEX', level: 14, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Searching (INT)', attr: 'INT', level: 10, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Stealth (DEX)(+0)', attr: 'DEX', level: 18, skillDiff: 0, customApt: 3, bank: 0 },
        ],
      });
    },
  },
  {
    id: 'brock_wilson',
    name: 'Brock Wilson (SpaceTime p. 25)',
    subtitle: '300 AP / 600 SP · Classic SpaceTime Spacer / Troubleshooter',
    build: () => {
      const pistolId = makeStId('sk');
      return createBlankSpaceTimeCharacter({
        name: 'Brock Wilson',
        background: 'Freelance Spacer / Mercenary',
        age: '28',
        heightRoll: 6,
        heightMod: 0,
        heightPool: 'A',
        weightMod: 0,
        weightPool: 'A',
        startingAp: 300,
        startingSp: 600,
        skillCostMode: 'spacetime_raw',
        useOptionalDiff: true,
        initSkillId: pistolId,
        attrs: {
          STR: { base: 12, adj: 0, bank: 0 },
          DEX: { base: 14, adj: 0, bank: 0 },
          CON: { base: 12, adj: 0, bank: 0 },
          INT: { base: 11, adj: 0, bank: 0 },
          WIL: { base: 12, adj: 0, bank: 0 },
          BRV: { base: 13, adj: 0, bank: 0 },
          PER: { base: 12, adj: 0, bank: 0 },
          APP: { base: 10, adj: 0, bank: 0 },
          STA: { base: 12, adj: 0, bank: 0 },
          POW: { base: 0, adj: 0, bank: 0 },
        },
        traits: [
          { id: makeStId('tr'), name: 'Corporate Enemy (Minor)', value: -10, pool: 'A' },
          { id: makeStId('tr'), name: 'Stubborn-4', value: -4, pool: 'A' },
        ],
        skills: [
          { id: pistolId, name: 'Pistol (DEX)(+0)', attr: 'DEX', level: 13, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Rifle (DEX)(+0)', attr: 'DEX', level: 11, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Brawling / HTH (DEX)(+0)', attr: 'DEX', level: 11, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Zero-G Maneuver (DEX)(+2)', attr: 'DEX', level: 10, skillDiff: 2, bank: 0 },
          { id: makeStId('sk'), name: 'EVA / Vacuum Suit (DEX)(+2)', attr: 'DEX', level: 10, skillDiff: 2, bank: 0 },
          { id: makeStId('sk'), name: 'Streetwise (INT)(+0)', attr: 'INT', level: 10, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'English (INT)(-5)', attr: 'INT', level: 14, skillDiff: -5, bank: 0, isFreeNative: true },
        ],
        rangedWeapons: [
          { ...ST_CORE_RANGED[0], id: makeStId('rng'), loaded: 15, equipped: true },
        ],
        armors: [
          { ...ST_CORE_ARMOR[1], id: makeStId('arm'), equipped: true },
        ],
      });
    },
  },
  {
    id: 'st_merc',
    name: 'Quick Mercenary (300 AP / 600 SP)',
    subtitle: 'Heavy combat specialist with Assault Rifle & Tactical Vest',
    build: () => {
      const rifleId = makeStId('sk');
      return createBlankSpaceTimeCharacter({
        name: 'Vance Reyes',
        background: 'Orbital Mercenary',
        age: '31',
        heightRoll: 6,
        startingAp: 300,
        startingSp: 600,
        skillCostMode: 'spacetime_raw',
        initSkillId: rifleId,
        attrs: {
          STR: { base: 14, adj: 0, bank: 0 },
          DEX: { base: 14, adj: 0, bank: 0 },
          CON: { base: 13, adj: 0, bank: 0 },
          INT: { base: 10, adj: 0, bank: 0 },
          WIL: { base: 11, adj: 0, bank: 0 },
          BRV: { base: 13, adj: 0, bank: 0 },
          PER: { base: 12, adj: 0, bank: 0 },
          APP: { base: 9, adj: 0, bank: 0 },
          STA: { base: 13, adj: 0, bank: 0 },
          POW: { base: 0, adj: 0, bank: 0 },
        },
        traits: [{ id: makeStId('tr'), name: 'Cold-Blooded / Code of Honor', value: -6, pool: 'A' }],
        skills: [
          { id: rifleId, name: 'Rifle (DEX)(+0)', attr: 'DEX', level: 14, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', level: 12, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Knife (DEX)(+0)', attr: 'DEX', level: 11, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'Tactics (INT)(+4)', attr: 'INT', level: 10, skillDiff: 4, bank: 0 },
          { id: makeStId('sk'), name: 'First Aid (INT)(+0)', attr: 'INT', level: 10, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'English (INT)(-5)', attr: 'INT', level: 14, skillDiff: -5, bank: 0, isFreeNative: true },
        ],
        rangedWeapons: [{ ...ST_CORE_RANGED[4], id: makeStId('rng'), loaded: 30, equipped: true }],
        hthWeapons: [{ ...ST_CORE_HTH[0], id: makeStId('hth'), equipped: true }],
        armors: [{ ...ST_CORE_ARMOR[2], id: makeStId('arm'), equipped: true }],
      });
    },
  },
  {
    id: 'st_tech',
    name: 'Quick Technician / Decker (300 AP / 600 SP)',
    subtitle: 'High-INT electronics, computers & security specialist',
    build: () =>
      createBlankSpaceTimeCharacter({
        name: 'Elena Cho',
        background: 'Systems Engineer',
        age: '26',
        heightRoll: 4,
        startingAp: 300,
        startingSp: 600,
        skillCostMode: 'spacetime_raw',
        attrs: {
          STR: { base: 9, adj: 0, bank: 0 },
          DEX: { base: 12, adj: 0, bank: 0 },
          CON: { base: 10, adj: 0, bank: 0 },
          INT: { base: 16, adj: 0, bank: 0 },
          WIL: { base: 13, adj: 0, bank: 0 },
          BRV: { base: 10, adj: 0, bank: 0 },
          PER: { base: 14, adj: 0, bank: 0 },
          APP: { base: 11, adj: 0, bank: 0 },
          STA: { base: 10, adj: 0, bank: 0 },
          POW: { base: 0, adj: 0, bank: 0 },
        },
        skills: [
          { id: makeStId('sk'), name: 'Computers (INT)(+4)', attr: 'INT', level: 15, skillDiff: 4, bank: 0 },
          { id: makeStId('sk'), name: 'Electronics (INT)(+4)', attr: 'INT', level: 14, skillDiff: 4, bank: 0 },
          { id: makeStId('sk'), name: 'Security Systems (INT)(+4)', attr: 'INT', level: 12, skillDiff: 4, bank: 0 },
          { id: makeStId('sk'), name: 'Mechanics (INT)(+2)', attr: 'INT', level: 11, skillDiff: 2, bank: 0 },
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', level: 10, skillDiff: 0, bank: 0 },
          { id: makeStId('sk'), name: 'English (INT)(-5)', attr: 'INT', level: 14, skillDiff: -5, bank: 0, isFreeNative: true },
        ],
        equipment: [{ ...ST_CORE_GEAR[3], id: makeStId('gear'), equipped: true }],
      }),
  },
  {
    id: 'st_blank',
    name: 'Blank Standard Character (300 AP / 600 SP)',
    subtitle: 'Fresh SpaceTime (1988) / TimeLords starting sheet',
    build: () => createBlankSpaceTimeCharacter(),
  },
];
