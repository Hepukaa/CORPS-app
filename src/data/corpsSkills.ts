import type { CharAttrKey } from '../engine/characterMath';

export type SkillTreeGenre =
  | 'modern_2001'
  | 'space_opera'
  | 'high_fantasy'
  | 'expansion'
  | 'timelords'
  | 'dreamtime'
  | 'apocalypse';

export const SKILL_TREE_GENRE_LABELS: Record<SkillTreeGenre | 'all', string> = {
  all: 'All Trees',
  modern_2001: '2001 / Modern (p.10)',
  space_opera: 'Space Opera (p.9)',
  high_fantasy: 'High Fantasy (p.11)',
  expansion: 'Rules Expansion (pp.19, 23)',
  timelords: 'TimeLords (pp.21–22)',
  dreamtime: 'Dreamtime (pp.9–12)',
  apocalypse: 'Apocalypse (pp.28–31)',
};

export interface SkillSubCatalogEntry {
  name: string;
  costShift?: number;
  /** CORPS p. 8: parenthesized secondary skills can be taken standalone as a Primary at -1 Difficulty */
  standaloneAllowed?: boolean;
  notes?: string;
  tertiary?: {
    name: string;
    costShift?: number;
    notes?: string;
  }[];
}

export interface SkillCatalogEntry {
  id: string;
  genre: SkillTreeGenre;
  group: string;
  name: string;
  attr: CharAttrKey;
  altAttr?: CharAttrKey;
  costShift: number;
  averaging?: boolean;
  notes?: string;
  secondary?: SkillSubCatalogEntry[];
}

export const CORPS_SKILL_CATALOG: SkillCatalogEntry[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 2001 / MODERN ADVENTURE SKILL TREE (CORPS 2nd Ed p. 10)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm_proj',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Projectile weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Pistols' },
      { name: 'Longarms' },
      { name: 'Crossbows' },
      {
        name: 'Launchers',
        tertiary: [
          { name: 'Grenade launchers' },
          { name: 'Anti-tank missiles' },
          { name: 'Flamethrowers' },
        ],
      },
    ],
  },
  {
    id: 'm_auto',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Autoweapons',
    attr: 'AGL',
    costShift: 0,
    averaging: true,
    notes: 'Averaging skill with Projectile weapons for burst/full-auto recoil control.',
  },
  {
    id: 'm_melee',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Melee weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Knife' },
      { name: 'Club' },
      { name: 'Sword' },
      { name: 'Polearm' },
    ],
  },
  {
    id: 'm_thrown',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Thrown weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Grenades' }, { name: 'Knives' }, { name: 'Other' }],
  },
  {
    id: 'm_unarmed',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Unarmed combat',
    attr: 'AGL',
    costShift: 0,
    notes: 'Brawling / street fighting; does NOT add skill to Punch/Kick DV.',
    secondary: [{ name: 'Punch' }, { name: 'Kick' }, { name: 'Hold' }, { name: 'Block' }],
  },
  {
    id: 'm_ma',
    genre: 'modern_2001',
    group: 'Combat',
    name: 'Martial Arts',
    attr: 'AGL',
    costShift: 1,
    notes: '+1 Difficulty; adds skill to STR for Punch/Kick DV.',
    secondary: [
      { name: 'Punch' },
      { name: 'Kick' },
      { name: 'Hold' },
      { name: 'Block' },
      { name: 'Dodge' },
      { name: 'Throw' },
      { name: 'Lethal blow' },
    ],
  },
  {
    id: 'm_land',
    genre: 'modern_2001',
    group: 'Vehicle Operation',
    name: 'Land vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Automobile' },
      { name: 'Motorcycle' },
      { name: 'Tracked vehicle' },
      { name: 'Hovercraft' },
    ],
  },
  {
    id: 'm_water',
    genre: 'modern_2001',
    group: 'Vehicle Operation',
    name: 'Water vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Sailboat' }, { name: 'Speedboat' }],
  },
  {
    id: 'm_air',
    genre: 'modern_2001',
    group: 'Vehicle Operation',
    name: 'Air vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Ultralight' },
      { name: 'Light' },
      { name: 'Commercial' },
      { name: 'High performance', costShift: 1 },
      { name: 'Helicopter', costShift: 1 },
    ],
  },
  {
    id: 'm_equest',
    genre: 'modern_2001',
    group: 'Vehicle Operation',
    name: 'Equestrian',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Equestrian sports' }],
  },
  { id: 'm_firstaid', genre: 'modern_2001', group: 'Medical', name: 'First aid', attr: 'AWR', costShift: 0 },
  { id: 'm_med', genre: 'modern_2001', group: 'Medical', name: 'Medicine', attr: 'AWR', costShift: 1 },
  { id: 'm_vet', genre: 'modern_2001', group: 'Medical', name: 'Veterinary', attr: 'AWR', costShift: 1 },
  { id: 'm_carp', genre: 'modern_2001', group: 'Trades (AGL)', name: 'Carpenter', attr: 'AGL', costShift: 0 },
  { id: 'm_jewel', genre: 'modern_2001', group: 'Trades (AGL)', name: 'Jeweler', attr: 'AGL', costShift: 0 },
  {
    id: 'm_lock',
    genre: 'modern_2001',
    group: 'Trades (AGL)',
    name: 'Locksmith',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Lockpicking', standaloneAllowed: true }],
  },
  {
    id: 'm_mach',
    genre: 'modern_2001',
    group: 'Trades (AGL)',
    name: 'Machinist',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Weapon repair' }],
  },
  {
    id: 'm_cook',
    genre: 'modern_2001',
    group: 'Trades (AWR)',
    name: 'Cook',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Cuisine type' }],
  },
  {
    id: 'm_elec',
    genre: 'modern_2001',
    group: 'Trades (AWR)',
    name: 'Electrician',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Security systems', standaloneAllowed: true },
      { name: 'Bomb disposal', standaloneAllowed: true },
    ],
  },
  { id: 'm_farm', genre: 'modern_2001', group: 'Trades (AWR)', name: 'Farmer', attr: 'AWR', costShift: 0 },
  {
    id: 'm_mech',
    genre: 'modern_2001',
    group: 'Trades (AWR)',
    name: 'Mechanic',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Automobiles' }],
  },
  { id: 'm_aero', genre: 'modern_2001', group: 'Sciences', name: 'Aerospace', attr: 'AWR', costShift: 0 },
  {
    id: 'm_astro',
    genre: 'modern_2001',
    group: 'Sciences',
    name: 'Astronomy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Astrology', standaloneAllowed: true }],
  },
  {
    id: 'm_chem',
    genre: 'modern_2001',
    group: 'Sciences',
    name: 'Chemistry',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Explosives', standaloneAllowed: true }],
  },
  {
    id: 'm_civil',
    genre: 'modern_2001',
    group: 'Sciences',
    name: 'Civil engineering',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Demolitions' }],
  },
  {
    id: 'm_cs',
    genre: 'modern_2001',
    group: 'Sciences',
    name: 'Computer science',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Hacking' }],
  },
  {
    id: 'm_electronics',
    genre: 'modern_2001',
    group: 'Sciences',
    name: 'Electronics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Electronic countermeasures' }],
  },
  { id: 'm_mecheng', genre: 'modern_2001', group: 'Sciences', name: 'Mechanical engineering', attr: 'AWR', costShift: 0 },
  { id: 'm_nuceng', genre: 'modern_2001', group: 'Sciences', name: 'Nuclear engineering', attr: 'AWR', costShift: 0 },
  { id: 'm_ocean', genre: 'modern_2001', group: 'Sciences', name: 'Oceanics', attr: 'AWR', costShift: 0 },
  {
    id: 'm_art',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Art',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Forgery' }],
  },
  {
    id: 'm_bio',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Biology',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Pharmacy' }],
  },
  {
    id: 'm_econ',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Economics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Bribery', standaloneAllowed: true }],
  },
  {
    id: 'm_lang',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Foreign language',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Spoken/written only', costShift: -2 },
      { name: 'Related language', costShift: -1 },
    ],
  },
  {
    id: 'm_hist',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'History',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Secret societies', costShift: 1, standaloneAllowed: true }],
  },
  {
    id: 'm_inv',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Investigative research',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Forensics' },
      { name: 'Library use' },
      { name: 'Streetwise', standaloneAllowed: true },
    ],
  },
  {
    id: 'm_law',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Law',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Nationality', tertiary: [{ name: 'Criminal law' }] }],
  },
  {
    id: 'm_math',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Mathematics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Cryptography' }],
  },
  {
    id: 'm_milsci',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Military science',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Tactics' }],
  },
  {
    id: 'm_music',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Music',
    attr: 'AWR',
    altAttr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Specific instrument' }, { name: 'Composition' }],
  },
  {
    id: 'm_phil',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Philosophy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Arcane religions', standaloneAllowed: true }],
  },
  {
    id: 'm_psych',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Psychology',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Influence', standaloneAllowed: true },
      { name: 'Interrogation', standaloneAllowed: true },
      { name: 'Seduction', standaloneAllowed: true },
    ],
  },
  {
    id: 'm_theater',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Theater',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Disguise', standaloneAllowed: true },
      { name: 'Catfall', standaloneAllowed: true },
      { name: 'Pickpocket', standaloneAllowed: true },
    ],
  },
  {
    id: 'm_writing',
    genre: 'modern_2001',
    group: 'Liberal Arts',
    name: 'Writing',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Journalism' }],
  },
  { id: 'm_ak_vl', genre: 'modern_2001', group: 'Area Knowledge', name: 'Area Knowledge: Very Large (World)', attr: 'AWR', costShift: 2 },
  { id: 'm_ak_l', genre: 'modern_2001', group: 'Area Knowledge', name: 'Area Knowledge: Large (Nation/US)', attr: 'AWR', costShift: 1 },
  { id: 'm_ak_m', genre: 'modern_2001', group: 'Area Knowledge', name: 'Area Knowledge: Medium (State/Province)', attr: 'AWR', costShift: 0 },
  { id: 'm_ak_s', genre: 'modern_2001', group: 'Area Knowledge', name: 'Area Knowledge: Small (Large city)', attr: 'AWR', costShift: -1 },
  { id: 'm_ak_vs', genre: 'modern_2001', group: 'Area Knowledge', name: 'Area Knowledge: Very Small (Small city)', attr: 'AWR', costShift: -2 },
  {
    id: 'm_surv',
    genre: 'modern_2001',
    group: 'Environment (AWR)',
    name: 'Survival',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Warm' }, { name: 'Cold' }, { name: 'Dry' }, { name: 'Urban' }],
  },
  {
    id: 'm_hunt',
    genre: 'modern_2001',
    group: 'Environment (AWR)',
    name: 'Hunting',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Stealth', standaloneAllowed: true },
      { name: 'Tracking', standaloneAllowed: true },
    ],
  },
  { id: 'm_drink', genre: 'modern_2001', group: 'Environment (HLT)', name: 'Drinking', attr: 'HLT', costShift: 0 },
  { id: 'm_run', genre: 'modern_2001', group: 'Environment (HLT)', name: 'Running', attr: 'HLT', costShift: 0 },
  { id: 'm_swim', genre: 'modern_2001', group: 'Environment (HLT)', name: 'Swimming', attr: 'HLT', costShift: 0 },
  { id: 'm_climb', genre: 'modern_2001', group: 'Environment (HLT)', name: 'Climbing', attr: 'HLT', costShift: 0 },
  { id: 'm_sports', genre: 'modern_2001', group: 'Other', name: 'Sports', attr: 'AGL', altAttr: 'HLT', costShift: 0 },
  { id: 'm_hobbies', genre: 'modern_2001', group: 'Other', name: 'Hobbies', attr: 'AWR', altAttr: 'AGL', costShift: -2 },

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. SPACE OPERA SKILL TREE (CORPS 2nd Ed p. 9)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 's_proj',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Projectile weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Pistols' },
      { name: 'Longarms' },
      { name: 'Launchers' },
      { name: 'Crew-served weapons' },
    ],
  },
  {
    id: 's_auto',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Autoweapons',
    attr: 'AGL',
    costShift: 0,
    averaging: true,
    notes: 'Averaging skill with Projectile weapons for burst/autofire.',
  },
  {
    id: 's_melee',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Melee weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Knife' }, { name: 'Sword' }, { name: 'Club' }],
  },
  {
    id: 's_thrown',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Thrown weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Grenades' }, { name: 'Knives' }, { name: 'Other' }],
  },
  {
    id: 's_unarmed',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Unarmed combat',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Punch' }, { name: 'Kick' }, { name: 'Hold' }, { name: 'Block' }],
  },
  {
    id: 's_ma',
    genre: 'space_opera',
    group: 'Combat',
    name: 'Martial Arts',
    attr: 'AGL',
    costShift: 1,
    secondary: [
      { name: 'Punch' },
      { name: 'Kick' },
      { name: 'Hold' },
      { name: 'Block' },
      { name: 'Dodge' },
      { name: 'Throw' },
      { name: 'Lethal blow' },
    ],
  },
  {
    id: 's_land',
    genre: 'space_opera',
    group: 'Vehicle Operation',
    name: 'Land vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Cycles' },
      { name: 'Automobile/truck' },
      { name: 'Tracked vehicle' },
      { name: 'Ground effect vehicle' },
    ],
  },
  {
    id: 's_water',
    genre: 'space_opera',
    group: 'Vehicle Operation',
    name: 'Water vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Powerboat' }, { name: 'Powerski' }, { name: 'Minisub' }],
  },
  {
    id: 's_air',
    genre: 'space_opera',
    group: 'Vehicle Operation',
    name: 'Air vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Winged vehicles' },
      { name: 'Helicopters', costShift: 1 },
      { name: 'Grav vehicles' },
    ],
  },
  {
    id: 's_space',
    genre: 'space_opera',
    group: 'Vehicle Operation',
    name: 'Space vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Fighters', costShift: 1 },
      { name: 'Cargo tugs' },
    ],
  },
  {
    id: 's_equest',
    genre: 'space_opera',
    group: 'Vehicle Operation',
    name: 'Equestrian',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Particular beast type' }],
  },
  {
    id: 's_firstaid',
    genre: 'space_opera',
    group: 'Medical',
    name: 'First aid',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Each alien race' }],
  },
  {
    id: 's_med',
    genre: 'space_opera',
    group: 'Medical',
    name: 'Medicine',
    attr: 'AWR',
    costShift: 1,
    secondary: [{ name: 'Biomechanics' }, { name: 'Each alien race' }],
  },
  { id: 's_mech', genre: 'space_opera', group: 'Trades (AWR)', name: 'Mechanic', attr: 'AWR', costShift: 0 },
  {
    id: 's_cook',
    genre: 'space_opera',
    group: 'Trades (AWR)',
    name: 'Cook',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Cuisine type' }],
  },
  { id: 's_prog', genre: 'space_opera', group: 'Trades (AWR)', name: 'Programmer', attr: 'AWR', costShift: 0 },
  {
    id: 's_elec',
    genre: 'space_opera',
    group: 'Trades (AWR)',
    name: 'Electronics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Security systems', standaloneAllowed: true }],
  },
  {
    id: 's_ent',
    genre: 'space_opera',
    group: 'Trades (AGL)',
    name: 'Entertainer',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Particular field' }],
  },
  {
    id: 's_astro',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Astronomy',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Astrogation', standaloneAllowed: true },
      { name: 'Astrophysics' },
    ],
  },
  {
    id: 's_art',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Art',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Particular art form' }],
  },
  {
    id: 's_arch',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Archaeology',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Alien ruins' }],
  },
  {
    id: 's_bio',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Biology',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Xenobiology' }],
  },
  {
    id: 's_cs',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Computer science',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Hacking' }, { name: 'Artificial Intelligence' }],
  },
  {
    id: 's_econ',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Economics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Bribery', standaloneAllowed: true }],
  },
  {
    id: 's_lang',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Foreign language',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Spoken/written only', costShift: -1 },
      { name: 'Related language' },
    ],
  },
  {
    id: 's_hist',
    genre: 'space_opera',
    group: 'Academics',
    name: 'History',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Secret societies', costShift: 1, standaloneAllowed: true }],
  },
  {
    id: 's_inv',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Investigative research',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Database research' }, { name: 'Bureaucratics' }, { name: 'Streetwise' }],
  },
  {
    id: 's_law',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Law',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Nationality' }],
  },
  {
    id: 's_math',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Mathematics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Cryptography', standaloneAllowed: true }],
  },
  {
    id: 's_milsci',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Military science',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Unit tactics' }, { name: 'Starship tactics' }],
  },
  {
    id: 's_phil',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Philosophy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Alien religions' }],
  },
  {
    id: 's_phys',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Physics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Starship maintenance', standaloneAllowed: true }],
  },
  {
    id: 's_psych',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Psychology',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Xenopsychology' },
      { name: 'Influence', standaloneAllowed: true },
      { name: 'Interrogation', standaloneAllowed: true },
      { name: 'Seduction', standaloneAllowed: true },
    ],
  },
  {
    id: 's_theater',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Theater',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Disguise', standaloneAllowed: true },
      { name: 'Catfall', standaloneAllowed: true },
      { name: 'Pickpocket', standaloneAllowed: true },
    ],
  },
  {
    id: 's_writing',
    genre: 'space_opera',
    group: 'Academics',
    name: 'Writing',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Journalism', standaloneAllowed: true }],
  },
  { id: 's_ak_vl', genre: 'space_opera', group: 'Area Knowledge', name: 'Area Knowledge: Very Large (Known space)', attr: 'AWR', costShift: 2 },
  { id: 's_ak_l', genre: 'space_opera', group: 'Area Knowledge', name: 'Area Knowledge: Large (Subsector)', attr: 'AWR', costShift: 1 },
  { id: 's_ak_m', genre: 'space_opera', group: 'Area Knowledge', name: 'Area Knowledge: Medium (Planetary)', attr: 'AWR', costShift: 0 },
  { id: 's_ak_s', genre: 'space_opera', group: 'Area Knowledge', name: 'Area Knowledge: Small (Country)', attr: 'AWR', costShift: -1 },
  { id: 's_ak_vs', genre: 'space_opera', group: 'Area Knowledge', name: 'Area Knowledge: Very Small (City)', attr: 'AWR', costShift: -2 },
  {
    id: 's_surv',
    genre: 'space_opera',
    group: 'Environment (AWR)',
    name: 'Survival',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Warm' },
      { name: 'Cold' },
      { name: 'Dry' },
      { name: 'Urban' },
      { name: 'Low gravity' },
      { name: 'High gravity' },
      { name: 'Vacuum w/suit' },
    ],
  },
  {
    id: 's_hunt',
    genre: 'space_opera',
    group: 'Environment (AWR)',
    name: 'Hunting',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Stealth', standaloneAllowed: true },
      { name: 'Tracking', standaloneAllowed: true },
    ],
  },
  { id: 's_drink', genre: 'space_opera', group: 'Environment (HLT)', name: 'Drinking', attr: 'HLT', costShift: 0 },
  { id: 's_run', genre: 'space_opera', group: 'Environment (HLT)', name: 'Running', attr: 'HLT', costShift: 0 },
  { id: 's_swim', genre: 'space_opera', group: 'Environment (HLT)', name: 'Swimming', attr: 'HLT', costShift: 0 },
  { id: 's_climb', genre: 'space_opera', group: 'Environment (HLT)', name: 'Climbing', attr: 'HLT', costShift: 0 },
  { id: 's_sports', genre: 'space_opera', group: 'Other', name: 'Sports', attr: 'AGL', altAttr: 'HLT', costShift: 0 },
  { id: 's_hobbies', genre: 'space_opera', group: 'Other', name: 'Hobbies', attr: 'AWR', altAttr: 'AGL', costShift: -2 },
  {
    id: 's_music',
    genre: 'space_opera',
    group: 'Other',
    name: 'Music',
    attr: 'AWR',
    altAttr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Instrument' }],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. HIGH FANTASY / MEDIEVAL SKILL TREE (CORPS 2nd Ed p. 11)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'f_proj',
    genre: 'high_fantasy',
    group: 'Combat',
    name: 'Projectile weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Bows' }, { name: 'Crossbows' }, { name: 'Slings' }],
  },
  {
    id: 'f_melee',
    genre: 'high_fantasy',
    group: 'Combat',
    name: 'Melee weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [
      { name: 'Knife' },
      { name: 'Sword' },
      { name: 'Mace/Club' },
      { name: 'Polearm' },
      { name: 'Staff' },
    ],
  },
  {
    id: 'f_thrown',
    genre: 'high_fantasy',
    group: 'Combat',
    name: 'Thrown weapons',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Axes' }, { name: 'Knives' }, { name: 'Spears' }, { name: 'Other' }],
  },
  {
    id: 'f_unarmed',
    genre: 'high_fantasy',
    group: 'Combat',
    name: 'Unarmed combat',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Punch' }, { name: 'Kick' }, { name: 'Hold' }, { name: 'Block' }],
  },
  {
    id: 'f_ma',
    genre: 'high_fantasy',
    group: 'Combat',
    name: 'Martial Arts',
    attr: 'AGL',
    costShift: 1,
    secondary: [
      { name: 'Punch' },
      { name: 'Kick' },
      { name: 'Hold' },
      { name: 'Block' },
      { name: 'Dodge' },
      { name: 'Throw' },
      { name: 'Lethal blow' },
    ],
  },
  {
    id: 'f_land',
    genre: 'high_fantasy',
    group: 'Vehicle Operation',
    name: 'Land vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Wagon' }],
  },
  {
    id: 'f_water',
    genre: 'high_fantasy',
    group: 'Vehicle Operation',
    name: 'Water vehicles',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Sail ship' }, { name: 'Oared ship' }],
  },
  {
    id: 'f_equest',
    genre: 'high_fantasy',
    group: 'Vehicle Operation',
    name: 'Equestrian',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Particular beast type' }],
  },
  { id: 'f_firstaid', genre: 'high_fantasy', group: 'Medical', name: 'First aid', attr: 'AWR', costShift: 0 },
  { id: 'f_med', genre: 'high_fantasy', group: 'Medical', name: 'Medicine', attr: 'AWR', costShift: 1 },
  { id: 'f_vet', genre: 'high_fantasy', group: 'Medical', name: 'Veterinary', attr: 'AWR', costShift: 1 },
  {
    id: 'f_breed',
    genre: 'high_fantasy',
    group: 'Trades (AWR)',
    name: 'Animal breeder',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Purpose/type' }],
  },
  {
    id: 'f_armorer',
    genre: 'high_fantasy',
    group: 'Trades (AWR)',
    name: 'Armorer',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Armor/weapon type' }],
  },
  {
    id: 'f_cook',
    genre: 'high_fantasy',
    group: 'Trades (AWR)',
    name: 'Cook',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Nationality/cuisine' }],
  },
  { id: 'f_farm', genre: 'high_fantasy', group: 'Trades (AWR)', name: 'Farmer', attr: 'AWR', costShift: 0 },
  { id: 'f_mech', genre: 'high_fantasy', group: 'Trades (AWR)', name: 'Mechanic', attr: 'AWR', costShift: 0 },
  { id: 'f_ship', genre: 'high_fantasy', group: 'Trades (AWR)', name: 'Shipwright', attr: 'AWR', costShift: 0 },
  { id: 'f_smith', genre: 'high_fantasy', group: 'Trades (AGL)', name: 'Blacksmith', attr: 'AGL', costShift: 0 },
  { id: 'f_carp', genre: 'high_fantasy', group: 'Trades (AGL)', name: 'Carpenter', attr: 'AGL', costShift: 0 },
  { id: 'f_jewel', genre: 'high_fantasy', group: 'Trades (AGL)', name: 'Jeweler', attr: 'AGL', costShift: 0 },
  { id: 'f_mason', genre: 'high_fantasy', group: 'Trades (AGL)', name: 'Stonemason', attr: 'AGL', costShift: 0 },
  {
    id: 'f_lock',
    genre: 'high_fantasy',
    group: 'Trades (AGL)',
    name: 'Locksmith',
    attr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Lockpicking', standaloneAllowed: true }],
  },
  {
    id: 'f_alch',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Alchemy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Poisons' }],
  },
  {
    id: 'f_arch',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Architecture',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Fortifications' }],
  },
  {
    id: 'f_art',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Art',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Painting' }, { name: 'Sculpture' }],
  },
  {
    id: 'f_astro',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Astronomy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Astrology', standaloneAllowed: true }],
  },
  {
    id: 'f_bio',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Biology',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Herbalism', standaloneAllowed: true }],
  },
  {
    id: 'f_econ',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Economics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Bribery', standaloneAllowed: true }],
  },
  {
    id: 'f_lang',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Foreign language',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Spoken/written only', costShift: -2 },
      { name: 'Related language', costShift: -1 },
    ],
  },
  {
    id: 'f_hist',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'History',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Secret societies', costShift: 1, standaloneAllowed: true }],
  },
  {
    id: 'f_inv',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Investigative research',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Library research' },
      { name: 'Bureaucratics' },
      { name: 'Streetwise', standaloneAllowed: true },
    ],
  },
  {
    id: 'f_law',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Law',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Nationality' }, { name: 'Religious law' }],
  },
  {
    id: 'f_math',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Mathematics',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Cryptography', standaloneAllowed: true }],
  },
  {
    id: 'f_milsci',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Military science',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Unit tactics' }, { name: 'Siege tactics' }],
  },
  {
    id: 'f_music',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Music',
    attr: 'AWR',
    altAttr: 'AGL',
    costShift: 0,
    secondary: [{ name: 'Instrument', standaloneAllowed: true }],
  },
  {
    id: 'f_phil',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Philosophy',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Arcane religions' }],
  },
  {
    id: 'f_psych',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Psychology',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Influence', standaloneAllowed: true },
      { name: 'Interrogation', standaloneAllowed: true },
      { name: 'Seduction', standaloneAllowed: true },
    ],
  },
  {
    id: 'f_sorcery',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Sorcery',
    attr: 'AWR',
    altAttr: 'WIL',
    costShift: 0,
    secondary: [{ name: 'Sorcery type' }],
  },
  {
    id: 'f_theater',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Theater',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Disguise', standaloneAllowed: true },
      { name: 'Catfall', standaloneAllowed: true },
      { name: 'Pickpocket', standaloneAllowed: true },
    ],
  },
  {
    id: 'f_writing',
    genre: 'high_fantasy',
    group: 'Academics',
    name: 'Writing',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Illumination' }],
  },
  { id: 'f_ak_vl', genre: 'high_fantasy', group: 'Area Knowledge', name: 'Area Knowledge: Very Large (Known world)', attr: 'AWR', costShift: 2 },
  { id: 'f_ak_l', genre: 'high_fantasy', group: 'Area Knowledge', name: 'Area Knowledge: Large (Continental)', attr: 'AWR', costShift: 1 },
  { id: 'f_ak_m', genre: 'high_fantasy', group: 'Area Knowledge', name: 'Area Knowledge: Medium (Country)', attr: 'AWR', costShift: 0 },
  { id: 'f_ak_s', genre: 'high_fantasy', group: 'Area Knowledge', name: 'Area Knowledge: Small (City-state)', attr: 'AWR', costShift: -1 },
  { id: 'f_ak_vs', genre: 'high_fantasy', group: 'Area Knowledge', name: 'Area Knowledge: Very Small (City)', attr: 'AWR', costShift: -2 },
  {
    id: 'f_surv',
    genre: 'high_fantasy',
    group: 'Environment (AWR)',
    name: 'Survival',
    attr: 'AWR',
    costShift: 0,
    secondary: [{ name: 'Warm' }, { name: 'Cold' }, { name: 'Dry' }, { name: 'Urban' }],
  },
  {
    id: 'f_hunt',
    genre: 'high_fantasy',
    group: 'Environment (AWR)',
    name: 'Hunting',
    attr: 'AWR',
    costShift: 0,
    secondary: [
      { name: 'Stealth', standaloneAllowed: true },
      { name: 'Tracking', standaloneAllowed: true },
    ],
  },
  { id: 'f_drink', genre: 'high_fantasy', group: 'Environment (HLT)', name: 'Drinking', attr: 'HLT', costShift: 0 },
  { id: 'f_run', genre: 'high_fantasy', group: 'Environment (HLT)', name: 'Running', attr: 'HLT', costShift: 0 },
  { id: 'f_swim', genre: 'high_fantasy', group: 'Environment (HLT)', name: 'Swimming', attr: 'HLT', costShift: 0 },
  { id: 'f_climb', genre: 'high_fantasy', group: 'Environment (HLT)', name: 'Climbing', attr: 'HLT', costShift: 0 },
  { id: 'f_sports', genre: 'high_fantasy', group: 'Other', name: 'Sports', attr: 'AGL', altAttr: 'HLT', costShift: 0 },
  { id: 'f_hobbies', genre: 'high_fantasy', group: 'Other', name: 'Hobbies', attr: 'AWR', altAttr: 'AGL', costShift: -2 },

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. RULES EXPANSION SKILLS (pp. 19 & 23)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'e_zg_move',
    genre: 'expansion',
    group: 'Environment (Gravity)',
    name: 'Zero Gravity Movement',
    attr: 'AGL',
    costShift: 0,
    averaging: true,
    notes: 'Exp p. 19 (Averaging): Average with active movement/physical skill (round down) in 0G/Low-G, or offset Zero-G penalty point-for-point.',
    secondary: [{ name: 'Delicate' }, { name: 'Fast' }],
  },
  {
    id: 'e_hg_move',
    genre: 'expansion',
    group: 'Environment (Gravity)',
    name: 'High Gravity Movement',
    attr: 'AGL',
    costShift: 0,
    averaging: true,
    notes: 'Exp p. 20 (Averaging): Average with active movement/physical skill (round down) in High-G, or offset High-G encumbrance penalty point-for-point.',
    secondary: [{ name: 'Delicate' }, { name: 'Fast' }],
  },
  {
    id: 'e_zg_combat',
    genre: 'expansion',
    group: 'Environment (Gravity)',
    name: 'Zero Gravity Combat',
    attr: 'AGL',
    costShift: 1,
    averaging: true,
    notes: 'Exp p. 19 (Averaging, +1 Diff): Average with weapon/combat skill (round down) in 0G; stabilizes recoil & melee.',
    secondary: [{ name: 'Projectile Weapon Use' }, { name: 'Melee' }, { name: 'Hand to hand' }],
  },
  {
    id: 'e_hg_combat',
    genre: 'expansion',
    group: 'Environment (Gravity)',
    name: 'High Gravity Combat',
    attr: 'AGL',
    costShift: 1,
    averaging: true,
    notes: 'Exp p. 20 (Averaging, +1 Diff): Average with weapon/combat skill (round down) in >1G; compensates weapon weight & arc.',
    secondary: [{ name: 'Projectile Weapon Use' }, { name: 'Melee' }, { name: 'Hand to hand' }],
  },
  {
    id: 'e_religion',
    genre: 'expansion',
    group: 'Magical / Divine',
    name: 'Religion (specify)',
    attr: 'WIL',
    costShift: 0,
    notes: 'Exp p. 23: Faith-based divine magic & miracles. Roll vs Diff = ceil(sqrt(ceil((AP + SP) / 2))); requires Belief Psych Lim ≥ ceil(max POW / 2), 10s prayer, Holy Symbol.',
    secondary: [
      {
        name: 'Miracles',
        tertiary: [
          { name: 'Blast' },
          { name: 'Teleport' },
          { name: 'Protect / Heal' },
          { name: 'Detect' },
          { name: 'Subtract' },
          { name: 'Add' },
          { name: 'Ward' },
        ],
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. TIMELORDS SKILLS (BTRC #7106, pp. 21–22)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'tl_knowing',
    genre: 'timelords',
    group: 'Temporal / Designer',
    name: 'Knowing',
    attr: 'AWR',
    costShift: 0,
    notes: 'TimeLords p.21: Sense nearby time/dimension travel distortions. Ranged combat Diff substituting km for m; 1 attempt per event.',
  },
  {
    id: 'tl_feeling',
    genre: 'timelords',
    group: 'Temporal / Designer',
    name: 'Feeling',
    attr: 'AWR',
    costShift: 0,
    notes: 'TimeLords p.21: Sense nearby Designer technology (Matrices/devices). Ranged Diff km-for-m, 10s base; +2 Diff senses adjacent timelines.',
  },
  {
    id: 'tl_matrix',
    genre: 'timelords',
    group: 'Temporal / Designer',
    name: 'Matrix',
    attr: 'WIL',
    costShift: 0,
    notes: 'TimeLords p.22: Operate a Matrix or Designer tech. No out-of-combat bonus until Familiarity is gained.',
    secondary: [
      {
        name: 'Particular Matrix',
        tertiary: [{ name: 'Particular destination' }],
      },
      { name: 'Particular Matrix trick' },
      {
        name: 'Particular timeline',
        tertiary: [{ name: 'Particular destination' }],
      },
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. DREAMTIME SKILLS (pp. 9–12)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'dt_armorer',
    genre: 'dreamtime',
    group: 'Trades (AWR)',
    name: 'Armorer',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.9: Craft TL1 stone, wood, bone, and sinew weapons.',
    secondary: [{ name: 'Knives' }, { name: 'Bows' }, { name: 'Spears' }],
  },
  {
    id: 'dt_leather',
    genre: 'dreamtime',
    group: 'Trades (AWR)',
    name: 'Leatherworking',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.9: Cure & work hides into armor/gear (1 hit location = 5 hr, Diff 2).',
  },
  {
    id: 'dt_animal',
    genre: 'dreamtime',
    group: 'Trades (AWR)',
    name: 'Animal handling',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.9: Care for Pohnee (Diff 3) or train Dog to attack on command (Diff 3).',
  },
  {
    id: 'dt_basket',
    genre: 'dreamtime',
    group: 'Trades (AWR)',
    name: 'Basketweaving',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.9: Craft wicker/grass baskets and Pohnee saddle-baskets.',
  },
  {
    id: 'dt_pottery',
    genre: 'dreamtime',
    group: 'Trades (AWR)',
    name: 'Pottery',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.9: Shape stone pots (Diff 2), clay urns (Diff 3), and fired beads (Diff 2).',
  },
  {
    id: 'dt_dance',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Dance',
    attr: 'AGL',
    costShift: 0,
    notes: 'Dreamtime p.10: Ritual and ceremonial movement; complementary bonus to magic or seduction.',
  },
  {
    id: 'dt_ceremony',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Ceremony',
    attr: 'AGL',
    costShift: 0,
    notes: 'Dreamtime p.10: Non-magical tribal rites, bloodletting, coal-walking, and coming-of-age ceremonies.',
  },
  {
    id: 'dt_legends',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Legends',
    attr: 'AWR',
    costShift: -1,
    notes: 'Dreamtime p.10: Oral Clan history, myth, and practical ancestral wisdom (Diff -1).',
    secondary: [{ name: 'Own Clan' }, { name: 'Other Clan' }],
  },
  {
    id: 'dt_singing',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Singing',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.10: Melodious voice and rhythm for rituals and charming lesser shakt.',
  },
  {
    id: 'dt_poetry',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Poetry',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime pp.10, 20: Compose & recite verse to work Poetic Magic (1s=Diff 1, 2–4s=2, 5–9s=3, 10–16s=4, 1m=7, 10m=11, 1h=14).',
  },
  {
    id: 'dt_spirit',
    genre: 'dreamtime',
    group: 'Ritual & Lore',
    name: 'Spirit knowledge',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime p.10: Names, homes, taboos, and coaxing of shakt; base skill for all Shamanic rituals.',
  },
  {
    id: 'dt_herbalism',
    genre: 'dreamtime',
    group: 'Environment (AWR)',
    name: 'Biology',
    attr: 'AWR',
    costShift: 0,
    notes: 'Dreamtime pp.11–12: Includes Herbalism (Stip grass, Bac grass, Marion berries, Shaktbane, Fire eyes, Gonzoroot, Visionroot).',
    secondary: [{ name: 'Herbalism', standaloneAllowed: true }],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. APOCALYPSE SKILLS (BTRC #7104, pp. 28–31)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'ap_aero',
    genre: 'apocalypse',
    group: 'Vehicle Operation',
    name: 'Aeronautics',
    attr: 'AWR',
    costShift: 0,
    notes: 'Apocalypse p.28: Dirigibles, biplanes, storm-sky piloting, and airship design/maintenance.',
  },
  {
    id: 'ap_popctrl',
    genre: 'apocalypse',
    group: 'Academics',
    name: 'Population control',
    attr: 'AWR',
    costShift: 0,
    notes: 'Apocalypse p.29: P.I.T. mandatory birth-petition bureaucracy, bribery, and evasion.',
  },
  {
    id: 'ap_necro',
    genre: 'apocalypse',
    group: 'Academics',
    name: 'Necrology',
    attr: 'AWR',
    costShift: 0,
    notes: 'Apocalypse p.30: Study of the Living Dead; making a Necrology check at the called-shot Diff adds +1 DV vs undead.',
  },
  {
    id: 'ap_arcanerel',
    genre: 'apocalypse',
    group: 'Academics',
    name: 'Arcane religions',
    attr: 'AWR',
    costShift: 0,
    notes: 'Apocalypse p.30: Knowledge and hierarchy of Eternal, Fallen, and Diaboli cults and churches.',
  },
  {
    id: 'ap_psionics',
    genre: 'apocalypse',
    group: 'Paranormal',
    name: 'Psionics',
    attr: 'POW',
    costShift: 1,
    notes: 'Apocalypse p.31: Theoretical & practical psionics (Diff +1). Uses higher of Psionics skill or AWR for Initiative vs non-psionics.',
    secondary: [{ name: 'Psionic type' }],
  },
  {
    id: 'ap_sorcery',
    genre: 'apocalypse',
    group: 'Paranormal',
    name: 'Sorcery',
    attr: 'POW',
    costShift: 1,
    notes: 'Apocalypse p.31: Magical theory & ritual casting (Diff +1). Uses higher of Sorcery skill or AWR for Initiative vs non-paranormals.',
    secondary: [
      { name: 'Evocation' },
      { name: 'Conjuration' },
      { name: 'Elemental' },
      { name: 'Spirit' },
      { name: 'Devotional' },
      { name: 'Necromancy' },
    ],
  },
];

// ═════════════════════════════════════════════════════════════════════════════
// CUSTOM SKILL TREES & UNIFIED FUSED SKILL CATALOG
// ═════════════════════════════════════════════════════════════════════════════

export interface CustomSkillTree {
  id: string;
  name: string;
  description: string;
  skills: SkillCatalogEntry[];
  storage?: 'local' | 'cloud' | 'party';
  ownerId?: string;
  ownerName?: string;
  partyId?: string;
  updatedAtMs: number;
}

export interface FusedTertiaryEntry {
  name: string;
  costShift?: number;
  notes?: string;
  /** Tree/genre IDs where this tertiary skill appears (built-in SkillTreeGenre or 'custom:<id>') */
  trees: string[];
}

export interface FusedSecondaryEntry {
  name: string;
  costShift?: number;
  standaloneAllowed?: boolean;
  notes?: string;
  trees: string[];
  tertiary: FusedTertiaryEntry[];
}

export interface FusedSkillCatalogEntry {
  /** Stable fused key derived from normalized primary skill name */
  id: string;
  name: string;
  group: string;
  attr: CharAttrKey;
  altAttr?: CharAttrKey;
  costShift: number;
  averaging?: boolean;
  notes?: string;
  /** All tree/genre IDs containing this primary skill */
  trees: string[];
  secondary: FusedSecondaryEntry[];
}

const normalizeSkillKey = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function getTreeShortLabel(treeId: string, customTrees: CustomSkillTree[] = []): string {
  if (treeId === 'modern_2001') return 'Modern';
  if (treeId === 'space_opera') return 'Space';
  if (treeId === 'high_fantasy') return 'Fantasy';
  if (treeId === 'expansion') return 'Exp';
  if (treeId === 'timelords') return 'TimeLords';
  if (treeId === 'dreamtime') return 'Dreamtime';
  if (treeId === 'apocalypse') return 'Apocalypse';
  if (treeId.startsWith('custom:')) {
    const rawId = treeId.slice('custom:'.length);
    const found = customTrees.find((t) => t.id === rawId);
    return found ? found.name : 'Custom';
  }
  return treeId;
}

/**
 * Fuses duplicate Primary skills across genres & custom skill trees into single
 * Primary entries with unified Secondary/Tertiary lists tagged by source tree.
 */
export function buildFusedSkillCatalog(customTrees: CustomSkillTree[] = []): FusedSkillCatalogEntry[] {
  const byPrimary = new Map<string, FusedSkillCatalogEntry>();
  const ordered: FusedSkillCatalogEntry[] = [];

  const mergeEntry = (entry: SkillCatalogEntry, treeId: string) => {
    const pKey = normalizeSkillKey(entry.name);
    if (!pKey) return;

    let fused = byPrimary.get(pKey);
    if (!fused) {
      fused = {
        id: `fused_${pKey.replace(/[^a-z0-9]+/g, '_')}`,
        name: entry.name.trim(),
        group: entry.group || 'General',
        attr: entry.attr,
        altAttr: entry.altAttr,
        costShift: entry.costShift ?? 0,
        averaging: entry.averaging,
        notes: entry.notes,
        trees: [treeId],
        secondary: [],
      };
      byPrimary.set(pKey, fused);
      ordered.push(fused);
    } else {
      if (!fused.trees.includes(treeId)) fused.trees.push(treeId);
      if (!fused.altAttr && entry.altAttr) fused.altAttr = entry.altAttr;
      if (!fused.averaging && entry.averaging) fused.averaging = true;
      if (entry.notes && (!fused.notes || !fused.notes.includes(entry.notes))) {
        fused.notes = fused.notes ? `${fused.notes} • ${entry.notes}` : entry.notes;
      }
    }

    for (const sec of entry.secondary ?? []) {
      const sKey = normalizeSkillKey(sec.name);
      if (!sKey) continue;
      let fSec = fused.secondary.find((s) => normalizeSkillKey(s.name) === sKey);
      if (!fSec) {
        fSec = {
          name: sec.name.trim(),
          costShift: sec.costShift,
          standaloneAllowed: sec.standaloneAllowed,
          notes: sec.notes,
          trees: [treeId],
          tertiary: [],
        };
        fused.secondary.push(fSec);
      } else {
        if (!fSec.trees.includes(treeId)) fSec.trees.push(treeId);
        if (sec.standaloneAllowed) fSec.standaloneAllowed = true;
        if (sec.costShift !== undefined && fSec.costShift === undefined) fSec.costShift = sec.costShift;
        if (sec.notes && (!fSec.notes || !fSec.notes.includes(sec.notes))) {
          fSec.notes = fSec.notes ? `${fSec.notes} • ${sec.notes}` : sec.notes;
        }
      }

      for (const ter of sec.tertiary ?? []) {
        const tKey = normalizeSkillKey(ter.name);
        if (!tKey) continue;
        let fTer = fSec.tertiary.find((t) => normalizeSkillKey(t.name) === tKey);
        if (!fTer) {
          fTer = {
            name: ter.name.trim(),
            costShift: ter.costShift,
            notes: ter.notes,
            trees: [treeId],
          };
          fSec.tertiary.push(fTer);
        } else {
          if (!fTer.trees.includes(treeId)) fTer.trees.push(treeId);
          if (ter.costShift !== undefined && fTer.costShift === undefined) fTer.costShift = ter.costShift;
          if (ter.notes && (!fTer.notes || !fTer.notes.includes(ter.notes))) {
            fTer.notes = fTer.notes ? `${fTer.notes} • ${ter.notes}` : ter.notes;
          }
        }
      }
    }
  };

  for (const entry of CORPS_SKILL_CATALOG) {
    mergeEntry(entry, entry.genre);
  }
  for (const tree of customTrees) {
    const treeId = `custom:${tree.id}`;
    for (const entry of tree.skills ?? []) {
      mergeEntry(entry, treeId);
    }
  }

  return ordered;
}

/**
 * Strictly filters the fused catalog by selected tree ('all' or a genre/custom tree ID)
 * and optional search query. When a specific tree is selected, only Secondary & Tertiary
 * entries belonging to that tree are included.
 */
export function filterFusedSkillCatalog(
  fusedCatalog: FusedSkillCatalogEntry[],
  treeFilter: string,
  searchQuery: string
): FusedSkillCatalogEntry[] {
  const q = searchQuery.trim().toLowerCase();
  const res: FusedSkillCatalogEntry[] = [];

  for (const entry of fusedCatalog) {
    if (treeFilter !== 'all' && !entry.trees.includes(treeFilter)) continue;

    // Filter sub-skills strictly to the selected tree (if not 'all')
    const treeFilteredSec = entry.secondary
      .filter((s) => treeFilter === 'all' || s.trees.includes(treeFilter))
      .map((s) => ({
        ...s,
        tertiary: s.tertiary.filter((t) => treeFilter === 'all' || t.trees.includes(treeFilter)),
      }));

    if (!q) {
      res.push({ ...entry, secondary: treeFilteredSec });
      continue;
    }

    const primaryMatch =
      entry.name.toLowerCase().includes(q) ||
      entry.group.toLowerCase().includes(q) ||
      entry.attr.toLowerCase().includes(q) ||
      (entry.notes || '').toLowerCase().includes(q);

    const matchingSec = treeFilteredSec.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.notes || '').toLowerCase().includes(q) ||
        s.tertiary.some((t) => t.name.toLowerCase().includes(q))
    );

    if (primaryMatch || matchingSec.length > 0) {
      res.push({
        ...entry,
        secondary: primaryMatch ? treeFilteredSec : matchingSec,
      });
    }
  }

  return res;
}

