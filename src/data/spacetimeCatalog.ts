import {
  STArmorItem,
  STAttrKey,
  STCloseGroup,
  STDisadCategory,
  STEnhancementItem,
  STGearItem,
  STHthWeapon,
  STPoolType,
  STRangedWeapon,
  SpaceTimeCharacter,
  createBlankSpaceTimeCharacter,
  isElectricianTradeSkill,
  makeStId,
} from '../engine/spacetimeMath';

// ── SPACETIME (1988) & TIMELORDS (2ND ED.) COMPLETE SKILL CATALOG ──────────────

export type STSkillCategory =
  | 'Combat: Modern Projectile'
  | 'Combat: Archaic Projectile'
  | 'Combat: Hand-to-Hand'
  | 'Combat Related & Vehicle'
  | 'Trades & Repair'
  | 'Outdoors & Social'
  | 'Engineering'
  | 'Arts, Sciences & Law'
  | 'Languages'
  | 'Medical'
  | 'Criminal & Special';

export interface STSkillSystemSpec {
  /** Governing attributes (empty [] for Matrix Operation which has NO governing attribute) */
  attrs: STAttrKey[];
  /** Skill-inherent difficulty rating */
  diff: number;
  /** Book page reference (e.g. 'ST p. 33', 'TL p. 18') */
  page: string;
  /** Optional system-specific abbreviation override (e.g. SURA vs SURC, ANGL vs ENGL) */
  abbr?: string;
  /** Optional system-specific rule note */
  note?: string;
}

export interface STSkillCatalogEntry {
  id: string;
  name: string;
  /** Official rulebook abbreviation (e.g. PIST, SWRD, WOUN; '' when none in book) */
  abbr: string;
  /** Primary governing attribute (SpaceTime default or TimeLords fallback, for backward compatibility) */
  attr: STAttrKey;
  /** Primary governing attributes (empty [] for Matrix Operation) */
  attrs?: STAttrKey[];
  /** Primary difficulty (SpaceTime default or TimeLords fallback) */
  diff: number;
  category: STSkillCategory;
  /** SpaceTime p. 32 Skill Relations Closely Related Box (undefined for unrelated Trade skills like Electrician) */
  closeGroup?: STCloseGroup;
  /** SpaceTime (1988) exact specification (undefined if TimeLords-only) */
  spacetime?: STSkillSystemSpec;
  /** TimeLords (2nd Ed.) exact specification (undefined if SpaceTime-only) */
  timelords?: STSkillSystemSpec;
  requiresReading?: boolean;
  /** Wounding (WOUN) & Matrix Operation: NO Aptitude (always bought from 0) */
  noAptitude?: boolean;
  /** Matrix Operation (TL p. 11): NO Governing Attribute, NO Difficulty, and NO Aptitude */
  noGovAttr?: boolean;
  /** Optional Renegade Dreams / rulebook Specific Skills under this parent skill */
  suggestedSpecifics?: string[];
  /** Combined book citation string */
  pageRef: string;
  note?: string;
}

export interface STResolvedSkillCatalogSpec {
  availableInSystem: boolean;
  sourceSystem: 'spacetime' | 'timelords';
  spec: STSkillSystemSpec;
  abbr: string;
  attrs: STAttrKey[];
  diff: number;
  page: string;
  note?: string;
  formattedName: string;
}

/** Resolve exact governing attrs, difficulty, abbreviation, and formatted sheet name for active ruleset */
export function resolveSkillForSystem(
  entry: STSkillCatalogEntry,
  system: 'spacetime' | 'timelords'
): STResolvedSkillCatalogSpec {
  const preferred = system === 'timelords' ? entry.timelords : entry.spacetime;
  const fallback = system === 'timelords' ? entry.spacetime : entry.timelords;
  const spec: STSkillSystemSpec = preferred || fallback || {
    attrs: entry.noGovAttr ? [] : (entry.attrs && entry.attrs.length > 0 ? entry.attrs : [entry.attr]),
    diff: entry.diff,
    page: entry.pageRef,
  };
  const availableInSystem = Boolean(preferred);
  const sourceSystem: 'spacetime' | 'timelords' = preferred
    ? system
    : system === 'timelords'
      ? 'spacetime'
      : 'timelords';
  const abbr = spec.abbr !== undefined ? spec.abbr : entry.abbr;
  const attrs = entry.noGovAttr ? [] : spec.attrs;
  const diff = entry.noGovAttr ? 0 : spec.diff;
  const sign = diff >= 0 ? `+${diff}` : `${diff}`;
  const abbrTag = abbr ? ` [${abbr}]` : '';
  const attrTag = entry.noGovAttr ? 'No Attr' : attrs.join('/');
  const formattedName = `${entry.name}${abbrTag} (${attrTag})(${sign})`;
  return {
    availableInSystem,
    sourceSystem,
    spec,
    abbr,
    attrs,
    diff,
    page: spec.page,
    note: spec.note || entry.note,
    formattedName,
  };
}

/** Helper to keep catalog entries concise while preserving every exact ST & TL field */
function mkSkill(def: {
  id: string;
  name: string;
  abbr: string;
  category: STSkillCategory;
  closeGroup?: STCloseGroup;
  st?: [STAttrKey[], number, string, string?, string?];
  tl?: [STAttrKey[], number, string, string?, string?];
  requiresReading?: boolean;
  noAptitude?: boolean;
  noGovAttr?: boolean;
  suggestedSpecifics?: string[];
  note?: string;
}): STSkillCatalogEntry {
  const spacetime: STSkillSystemSpec | undefined = def.st
    ? {
        attrs: def.st[0],
        diff: def.st[1],
        page: def.st[2],
        ...(def.st[3] ? { abbr: def.st[3] } : {}),
        ...(def.st[4] ? { note: def.st[4] } : {}),
      }
    : undefined;
  const timelords: STSkillSystemSpec | undefined = def.tl
    ? {
        attrs: def.tl[0],
        diff: def.tl[1],
        page: def.tl[2],
        ...(def.tl[3] ? { abbr: def.tl[3] } : {}),
        ...(def.tl[4] ? { note: def.tl[4] } : {}),
      }
    : undefined;
  const primary = spacetime || timelords!;
  const pageParts = [spacetime?.page, timelords?.page].filter(Boolean);
  return {
    id: def.id,
    name: def.name,
    abbr: def.abbr,
    attr: primary.attrs[0] || 'INT',
    attrs: def.noGovAttr ? [] : primary.attrs,
    diff: primary.diff,
    category: def.category,
    ...(def.closeGroup ? { closeGroup: def.closeGroup } : {}),
    ...(spacetime ? { spacetime } : {}),
    ...(timelords ? { timelords } : {}),
    ...(def.requiresReading ? { requiresReading: true } : {}),
    ...(def.noAptitude ? { noAptitude: true } : {}),
    ...(def.noGovAttr ? { noGovAttr: true } : {}),
    ...(def.suggestedSpecifics ? { suggestedSpecifics: def.suggestedSpecifics } : {}),
    pageRef: pageParts.join(', '),
    ...(def.note ? { note: def.note } : {}),
  };
}

export const ST_NATIVE_LANGUAGES: { name: string; diff: number; note: string }[] = [
  { name: 'Anglic [ANGL] (INT)(+0)', diff: 0, note: 'Standard SpaceTime tongue (+0, ST p. 37)' },
  { name: 'English [ENGL] (INT)(+0)', diff: 0, note: 'Standard TimeLords tongue (+0, TL p. 25)' },
  { name: 'Uman [UMAN] (INT)(+0)', diff: 0, note: 'Uman native language (+0, ST p. 37)' },
  { name: 'Mandarin (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
  { name: 'Spanish (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
  { name: 'Japanese (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
  { name: 'Korean (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
  { name: 'Russian (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
  { name: 'French (INT)(+0)', diff: 0, note: 'Standard language (+0, ST p. 37 / TL p. 25)' },
];

export const ST_SKILL_CATALOG: STSkillCatalogEntry[] = [
  // ── A. COMBAT SKILLS — MODERN PROJECTILE WEAPONS (ST p. 33, TL p. 18) ───────
  mkSkill({ id: 'sk_awpl', name: 'Archaic Weapon Loading', abbr: 'AWPL', category: 'Combat: Modern Projectile', closeGroup: 'firearms', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_autw', name: 'Automatic Weapon', abbr: 'AUTW', category: 'Combat: Modern Projectile', closeGroup: 'firearms', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], -1, 'TL p. 18'], note: 'Averaged(d) with non-auto weapon skill' }),
  mkSkill({ id: 'sk_pist', name: 'Pistol', abbr: 'PIST', category: 'Combat: Modern Projectile', closeGroup: 'firearms', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_rifl', name: 'Rifle', abbr: 'RIFL', category: 'Combat: Modern Projectile', closeGroup: 'firearms', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18', undefined, 'In TL, covers shotguns too'], note: 'In TimeLords 2e, covers shotguns too' }),
  mkSkill({ id: 'sk_shot', name: 'Shotgun', abbr: 'SHOT', category: 'Combat: Modern Projectile', closeGroup: 'firearms', st: [['DEX'], 0, 'ST p. 33'], note: 'SpaceTime only (use RIFL in TimeLords 2e)' }),
  mkSkill({ id: 'sk_hmg', name: 'Heavy Machine Gun', abbr: 'HMG', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_lrkt', name: 'Light Rocket', abbr: 'LRKT', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_glch', name: 'Grenade Launcher', abbr: 'GLCH', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_fthr', name: 'Flamethrower', abbr: 'FTHR', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['DEX'], -4, 'ST p. 33'], tl: [['DEX'], -2, 'TL p. 18'] }),
  mkSkill({ id: 'sk_hrkt', name: 'Heavy Rocket', abbr: 'HRKT', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['INT'], 4, 'ST p. 33'], tl: [['INT'], 2, 'TL p. 18'] }),
  mkSkill({ id: 'sk_aart', name: 'Archaic Artillery', abbr: 'AART', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', tl: [['INT'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_mart', name: 'Modern Artillery', abbr: 'MART', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['INT'], 6, 'ST p. 33'], tl: [['INT'], 2, 'TL p. 18'], requiresReading: true }),
  mkSkill({ id: 'sk_lmrt', name: 'Light Mortar', abbr: 'LMRT', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['INT'], 0, 'ST p. 33'], tl: [['INT'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_hmrt', name: 'Heavy Mortar', abbr: 'HMRT', category: 'Combat: Modern Projectile', closeGroup: 'heavy_weapons', st: [['INT'], 2, 'ST p. 33'], tl: [['INT'], 1, 'TL p. 18'] }),

  // ── B. COMBAT SKILLS — ARCHAIC PROJECTILE WEAPONS (ST p. 33, TL pp. 18–19) ──
  mkSkill({ id: 'sk_bow', name: 'Bow', abbr: 'BOW', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', st: [['DEX'], 4, 'ST p. 33'], tl: [['DEX'], 1, 'TL p. 18'] }),
  mkSkill({ id: 'sk_cbow', name: 'Crossbow', abbr: 'CBOW', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_slng', name: 'Sling', abbr: 'SLNG', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 2, 'TL p. 18'] }),
  mkSkill({ id: 'sk_slst', name: 'Slingshot', abbr: 'SLST', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_shrk', name: 'Shuriken', abbr: 'SHRK', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_thkn', name: 'Throwing Knife', abbr: 'THKN', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', st: [['DEX'], 6, 'ST p. 33'], tl: [['DEX'], 2, 'TL p. 18'] }),
  mkSkill({ id: 'sk_thax', name: 'Throwing Axe', abbr: 'THAX', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 1, 'TL p. 18'] }),
  mkSkill({ id: 'sk_dart', name: 'Dart', abbr: 'DART', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_bola', name: 'Bola', abbr: 'BOLA', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 1, 'TL p. 18'] }),
  mkSkill({ id: 'sk_tspr', name: 'Thrown Spear', abbr: 'TSPR', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 18'] }),
  mkSkill({ id: 'sk_bmrg', name: 'Boomerang', abbr: 'BMRG', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 2, 'TL p. 19'] }),
  mkSkill({ id: 'sk_blgn', name: 'Blowgun', abbr: 'BLGN', category: 'Combat: Archaic Projectile', closeGroup: 'archery_thrown', tl: [['DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_ssgw', name: 'Small Siege Weapon', abbr: 'SSGW', category: 'Combat: Archaic Projectile', closeGroup: 'heavy_weapons', tl: [['INT'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_msgw', name: 'Medium Siege Weapon', abbr: 'MSGW', category: 'Combat: Archaic Projectile', closeGroup: 'heavy_weapons', tl: [['INT'], 1, 'TL p. 19'] }),
  mkSkill({ id: 'sk_lsgw', name: 'Large Siege Weapon', abbr: 'LSGW', category: 'Combat: Archaic Projectile', closeGroup: 'heavy_weapons', tl: [['INT'], 2, 'TL p. 19'] }),

  // ── C. COMBAT SKILLS — HAND-TO-HAND WEAPONS & UNARMED (ST p. 33, TL p. 19) ───
  mkSkill({ id: 'sk_ax', name: 'Axe', abbr: 'AX', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_plrm', name: 'Polearm', abbr: 'PLRM', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_knfe', name: 'Knife', abbr: 'KNFE', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blades', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_swrd', name: 'Sword', abbr: 'SWRD', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blades', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'], note: '+0 in both SpaceTime and TimeLords 2e' }),
  mkSkill({ id: 'sk_shld', name: 'Shield', abbr: 'SHLD', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_rapr', name: 'Rapier', abbr: 'RAPR', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blades', st: [['DEX'], 0, 'ST p. 33'], tl: [['DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_club', name: 'Club', abbr: 'CLUB', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_whmr', name: 'War Hammer', abbr: 'WHMR', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_staf', name: 'Staff', abbr: 'STAF', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_whip', name: 'Whip', abbr: 'WHIP', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', st: [['DEX'], 2, 'ST p. 33'], tl: [['DEX'], 1, 'TL p. 19'] }),
  mkSkill({ id: 'sk_flal', name: 'Flail', abbr: 'FLAL', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', tl: [['STR', 'DEX'], 1, 'TL p. 19'] }),
  mkSkill({ id: 'sk_imhw', name: 'Improvised Hand Weapons', abbr: 'IMHW', category: 'Combat: Hand-to-Hand', closeGroup: 'melee_blunt', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),
  mkSkill({ id: 'sk_brwl', name: 'Brawling', abbr: 'BRWL', category: 'Combat: Hand-to-Hand', closeGroup: 'unarmed', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'], note: 'Cannot block/parry' }),
  mkSkill({ id: 'sk_boxg', name: 'Boxing', abbr: 'BOXG', category: 'Combat: Hand-to-Hand', closeGroup: 'unarmed', st: [['DEX'], 2, 'ST p. 33'], tl: [['STR', 'DEX'], 1, 'TL p. 19'], note: 'Can block' }),
  mkSkill({ id: 'sk_mrts', name: 'Martial Arts', abbr: 'MRTS', category: 'Combat: Hand-to-Hand', closeGroup: 'unarmed', st: [['DEX'], 6, 'ST p. 33'], tl: [['STR', 'DEX'], 2, 'TL p. 19'], note: '+2 STR/lvl unarmed damage; can block/parry' }),
  mkSkill({ id: 'sk_wrts', name: 'Wrestling', abbr: 'WRTS', category: 'Combat: Hand-to-Hand', closeGroup: 'unarmed', st: [['DEX'], 0, 'ST p. 33'], tl: [['STR', 'DEX'], 0, 'TL p. 19'] }),

  // ── D. COMBAT RELATED & VEHICLE OPERATION (ST pp. 33–34, TL pp. 20–21) ──────
  mkSkill({ id: 'sk_demo', name: 'Demolitions', abbr: 'DEMO', category: 'Combat Related & Vehicle', closeGroup: 'stealth_criminal', st: [['INT'], 0, 'ST p. 33'], tl: [['INT'], 0, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_arcy', name: 'Anarchy', abbr: 'ARCY', category: 'Combat Related & Vehicle', closeGroup: 'stealth_criminal', st: [['INT'], 10, 'ST p. 34'], tl: [['INT'], 3, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_powa', name: 'Power Armor', abbr: 'POWA', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], note: 'No DEX skill > 2× POWA' }),
  mkSkill({ id: 'sk_auto', name: 'Auto Driving', abbr: 'AUTO', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_cycl', name: 'Motorcycle Driving', abbr: 'CYCL', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 2, 'ST p. 34'], tl: [['DEX'], 1, 'TL p. 20'] }),
  mkSkill({ id: 'sk_lgtr', name: 'Large Truck', abbr: 'LGTR', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_trtr', name: 'Tractor-Trailer', abbr: 'TRTR', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', tl: [['DEX'], 1, 'TL p. 20'] }),
  mkSkill({ id: 'sk_atv', name: 'All Terrain Vehicle', abbr: 'ATV', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_trkv', name: 'Tracked Vehicle', abbr: 'TRKV', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_rail', name: 'Rail Vehicle', abbr: 'RAIL', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', tl: [['INT'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_hvcr', name: 'Hovercraft', abbr: 'HVCR', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_snmb', name: 'Snowmobile', abbr: 'SNMB', category: 'Combat Related & Vehicle', closeGroup: 'ground_vehicles', tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_dgsd', name: 'Dog Sled', abbr: 'DGSD', category: 'Combat Related & Vehicle', closeGroup: 'outdoors_survival', tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_bsrd', name: 'Beast Riding', abbr: 'BSRD', category: 'Combat Related & Vehicle', closeGroup: 'outdoors_survival', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_tmhd', name: 'Team Handling', abbr: 'TMHD', category: 'Combat Related & Vehicle', closeGroup: 'outdoors_survival', tl: [['DEX'], 1, 'TL p. 20'] }),
  mkSkill({ id: 'sk_ulta', name: 'Ultralight', abbr: 'ULTA', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'] }),
  mkSkill({ id: 'sk_lgta', name: 'Light Aircraft', abbr: 'LGTA', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 2, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_meda', name: 'Medium Aircraft', abbr: 'MEDA', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 4, 'ST p. 34'], tl: [['DEX'], 2, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_lara', name: 'Large Aircraft', abbr: 'LARA', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 6, 'ST p. 34'], tl: [['DEX'], 2, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_shtl', name: 'Shuttle', abbr: 'SHTL', category: 'Combat Related & Vehicle', closeGroup: 'space_vehicles', st: [['DEX'], 6, 'ST p. 34'], requiresReading: true }),
  mkSkill({ id: 'sk_glid', name: 'Glider', abbr: 'GLID', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 2, 'ST p. 34'], tl: [['DEX'], 1, 'TL p. 20'] }),
  mkSkill({ id: 'sk_jump', name: 'Jump Pack', abbr: 'JUMP', category: 'Combat Related & Vehicle', closeGroup: 'space_vehicles', st: [['DEX'], 2, 'ST p. 34'] }),
  mkSkill({ id: 'sk_lhel', name: 'Light Helicopter', abbr: 'LHEL', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 4, 'ST p. 34'], tl: [['DEX'], 2, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_hhel', name: 'Heavy Helicopter', abbr: 'HHEL', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['DEX'], 8, 'ST p. 34'], tl: [['DEX'], 3, 'TL p. 20'], requiresReading: true }),
  mkSkill({ id: 'sk_ball', name: 'Balloon', abbr: 'BALL', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['INT'], 0, 'ST p. 34'], tl: [['INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_blmp', name: 'Dirigible/Blimp', abbr: 'BLMP', category: 'Combat Related & Vehicle', closeGroup: 'air_vehicles', st: [['INT'], 4, 'ST p. 34'], tl: [['INT'], 2, 'TL p. 21'] }),
  mkSkill({ id: 'sk_smsb', name: 'Small Sailboat', abbr: 'SMSB', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', tl: [['DEX'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_mdsb', name: 'Medium Sailboat', abbr: 'MDSB', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', tl: [['DEX', 'INT'], 1, 'TL p. 21'] }),
  mkSkill({ id: 'sk_slsp', name: 'Sail Ship', abbr: 'SLSP', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', st: [['DEX', 'INT'], 8, 'ST p. 34'], tl: [['DEX', 'INT'], 2, 'TL p. 21'] }),
  mkSkill({ id: 'sk_pwbt', name: 'Powerboat', abbr: 'PWBT', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_mtyt', name: 'Motor Yacht', abbr: 'MTYT', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', st: [['DEX', 'INT'], 2, 'ST p. 34'], tl: [['DEX', 'INT'], 1, 'TL p. 21'] }),
  mkSkill({ id: 'sk_ship', name: 'Ship', abbr: 'SHIP', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', tl: [['INT'], 2, 'TL p. 21'], requiresReading: true }),
  mkSkill({ id: 'sk_mnsb', name: 'Mini Sub', abbr: 'MNSB', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_subm', name: 'Submarine', abbr: 'SUBM', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', tl: [['INT'], 2, 'TL p. 21'], requiresReading: true }),
  mkSkill({ id: 'sk_smpb', name: 'Small Man Powered Boat', abbr: 'SMPB', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', st: [['DEX'], 0, 'ST p. 34'], tl: [['STR', 'DEX'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_lmpb', name: 'Large Man Powered Boat', abbr: 'LMPB', category: 'Combat Related & Vehicle', closeGroup: 'water_vehicles', tl: [['INT'], 1, 'TL p. 21'] }),

  // ── E. TRADES & REPAIR (ST pp. 34, 36; TL pp. 21–22, 24) ────────────────────
  mkSkill({ id: 'sk_elec_trade', name: 'Electrician', abbr: 'ELEC', category: 'Trades & Repair', st: [['DEX', 'INT'], 0, 'ST p. 34'], tl: [['DEX', 'INT'], 0, 'TL p. 21'], requiresReading: true }),
  mkSkill({ id: 'sk_mchs', name: 'Machinist', abbr: 'MCHS', category: 'Trades & Repair', closeGroup: 'mechanics_repair', st: [['DEX', 'INT'], 0, 'ST p. 34'], tl: [['DEX', 'INT'], 0, 'TL p. 22'], requiresReading: true }),
  mkSkill({ id: 'sk_drft', name: 'Drafting', abbr: 'DRFT', category: 'Trades & Repair', closeGroup: 'engineering', st: [['DEX'], 0, 'ST p. 34'], tl: [['DEX'], 0, 'TL p. 21'], requiresReading: true }),
  mkSkill({ id: 'sk_blsm', name: 'Blacksmithing', abbr: 'BLSM', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['STR', 'INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_btch', name: 'Butchering', abbr: 'BTCH', category: 'Trades & Repair', closeGroup: 'outdoors_survival', tl: [['INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_carp', name: 'Carpentry', abbr: 'CARP', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['DEX', 'INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_cart', name: 'Cartographer', abbr: 'CART', category: 'Trades & Repair', closeGroup: 'outdoors_survival', tl: [['DEX', 'INT'], 0, 'TL p. 21'], requiresReading: true }),
  mkSkill({ id: 'sk_cook', name: 'Cooking', abbr: 'COOK', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_farm', name: 'Farmer', abbr: 'FARM', category: 'Trades & Repair', closeGroup: 'outdoors_survival', tl: [['INT'], 0, 'TL p. 21'] }),
  mkSkill({ id: 'sk_glbw', name: 'Glassblower', abbr: 'GLBW', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX', 'INT'], 2, 'TL p. 21'] }),
  mkSkill({ id: 'sk_jewl', name: 'Jeweler', abbr: 'JEWL', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX', 'INT'], 2, 'TL p. 21'] }),
  mkSkill({ id: 'sk_masn', name: 'Mason', abbr: 'MASN', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['STR', 'INT'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_plum', name: 'Plumber', abbr: 'PLUM', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['DEX', 'INT'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_potr', name: 'Potter', abbr: 'POTR', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX'], -1, 'TL p. 22'] }),
  mkSkill({ id: 'sk_smsr', name: 'Seamster', abbr: 'SMSR', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX', 'INT'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_secr', name: 'Secretarial', abbr: 'SECR', category: 'Trades & Repair', closeGroup: 'social_persuasion', tl: [['DEX', 'INT'], -1, 'TL p. 22'], requiresReading: true }),
  mkSkill({ id: 'sk_tnnr', name: 'Tanner', abbr: 'TNNR', category: 'Trades & Repair', closeGroup: 'outdoors_survival', tl: [['INT'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_wver', name: 'Weaver', abbr: 'WVER', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_weld', name: 'Welding', abbr: 'WELD', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['DEX', 'INT'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_wrcv', name: 'Woodcarver', abbr: 'WRCV', category: 'Trades & Repair', closeGroup: 'arts_performance', tl: [['DEX'], 0, 'TL p. 22'] }),
  mkSkill({ id: 'sk_relc', name: 'Electrical Repair', abbr: 'RELC', category: 'Trades & Repair', closeGroup: 'mechanics_repair', st: [['INT'], 4, 'ST p. 36'], tl: [['INT'], 1, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_rmch', name: 'Mechanical Repair', abbr: 'RMCH', category: 'Trades & Repair', closeGroup: 'mechanics_repair', st: [['INT'], 4, 'ST p. 36'], tl: [['INT'], 1, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_relt', name: 'Electronic Repair', abbr: 'RELT', category: 'Trades & Repair', closeGroup: 'mechanics_repair', st: [['INT'], 4, 'ST p. 36'], tl: [['INT'], 2, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_ratm', name: 'Atomic Repair', abbr: 'RATM', category: 'Trades & Repair', closeGroup: 'mechanics_repair', st: [['INT'], 4, 'ST p. 36'], requiresReading: true }),
  mkSkill({ id: 'sk_rhyd', name: 'Hydraulic Repair', abbr: 'RHYD', category: 'Trades & Repair', closeGroup: 'mechanics_repair', tl: [['INT'], 1, 'TL p. 24'], requiresReading: true }),

  // ── E2. OUTDOORS, SURVIVAL & SOCIAL (ST pp. 35–36, TL pp. 22–24) ────────────
  mkSkill({ id: 'sk_arkn', name: 'Area Knowledge', abbr: 'ARKN', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', st: [['INT'], 0, 'ST p. 35', undefined, 'Cost multiplier 0.1–2.5 by area/population (ST p. 35)'], tl: [['INT'], 0, 'TL p. 22', undefined, 'Difficulty -6 to +4 by area/population (TL p. 22)'], note: 'ST: multiplier 0.1–2.5 · TL: diff -6 to +4' }),
  mkSkill({ id: 'sk_gamb', name: 'Gambling', abbr: 'GAMB', category: 'Outdoors & Social', closeGroup: 'social_persuasion', st: [['INT', 'PER'], 0, 'ST p. 35'], tl: [['INT', 'PER'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_drkn', name: 'Drinking', abbr: 'DRKN', category: 'Outdoors & Social', closeGroup: 'social_persuasion', st: [['CON'], 0, 'ST p. 35'], tl: [['CON'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_runn', name: 'Running', abbr: 'RUNN', category: 'Outdoors & Social', closeGroup: 'athletics', st: [['STA'], 0, 'ST p. 35'], tl: [['STR', 'STA'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_swim', name: 'Swimming', abbr: 'SWIM', category: 'Outdoors & Social', closeGroup: 'athletics', st: [['STA'], 0, 'ST p. 35'], tl: [['STR', 'STA'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_fish', name: 'Fishing', abbr: 'FISH', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT', 'PER'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_hunt', name: 'Hunting', abbr: 'HUNT', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT', 'PER'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_nvgr', name: 'Navigation', abbr: 'NVGR', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT'], 0, 'TL p. 23'], requiresReading: true }),
  mkSkill({ id: 'sk_trak', name: 'Tracking', abbr: 'TRAK', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT', 'PER'], 2, 'TL p. 23'] }),
  mkSkill({ id: 'sk_trap', name: 'Trapping', abbr: 'TRAP', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT', 'PER'], 0, 'TL p. 23'] }),
  mkSkill({ id: 'sk_zero', name: 'Zero-G', abbr: 'ZERO', category: 'Outdoors & Social', closeGroup: 'space_vehicles', st: [['DEX'], 0, 'ST p. 36'] }),
  mkSkill({ id: 'sk_hgee', name: 'High-G', abbr: 'HGEE', category: 'Outdoors & Social', closeGroup: 'space_vehicles', st: [['DEX'], 0, 'ST p. 36'] }),
  mkSkill({ id: 'sk_vacc', name: 'Vacc Suit', abbr: 'VACC', category: 'Outdoors & Social', closeGroup: 'space_vehicles', st: [['INT', 'DEX'], 0, 'ST p. 36'] }),
  mkSkill({ id: 'sk_sura', name: 'Survival — Arctic/Cold', abbr: 'SURA', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', st: [['INT', 'PER'], 0, 'ST p. 36', 'SURA'], tl: [['INT', 'PER'], 0, 'TL p. 24', 'SURC'] }),
  mkSkill({ id: 'sk_surt', name: 'Survival — Temperate/Warm', abbr: 'SURT', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', st: [['INT', 'PER'], 0, 'ST p. 36', 'SURT'], tl: [['INT', 'PER'], 0, 'TL p. 24', 'SURW'] }),
  mkSkill({ id: 'sk_sure', name: 'Survival — Equatorial/Desert', abbr: 'SURE', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', st: [['INT', 'PER'], 0, 'ST p. 36', 'SURE'], tl: [['INT', 'PER'], 0, 'TL p. 24', 'SURD'] }),
  mkSkill({ id: 'sk_suru', name: 'Survival — Urban', abbr: 'SURU', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', st: [['INT', 'PER'], 0, 'ST p. 36'], tl: [['INT', 'PER'], 0, 'TL p. 24'] }),
  mkSkill({ id: 'sk_camp', name: 'Camping', abbr: 'CAMP', category: 'Outdoors & Social', closeGroup: 'outdoors_survival', tl: [['INT'], 0, 'TL p. 24'] }),

  // ── F1. ENGINEERING (ST p. 36, TL pp. 24–25) ────────────────────────────────
  mkSkill({ id: 'sk_aero', name: 'Aerospace Engineering', abbr: 'AERO', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_agri', name: 'Agriculture Engineering', abbr: 'AGRI', category: 'Engineering', closeGroup: 'engineering', tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_chem', name: 'Chemical Engineering', abbr: 'CHEM', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_civl', name: 'Civil Engineering', abbr: 'CIVL', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_comp', name: 'Computer Engineering', abbr: 'COMP', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_elec_eng', name: 'Electrical Engineering', abbr: 'ELEC', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_mats', name: 'Material Science', abbr: 'MATS', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_mech', name: 'Mechanical Engineering', abbr: 'MECH', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 24'], requiresReading: true }),
  mkSkill({ id: 'sk_mine', name: 'Mining Engineering', abbr: 'MINE', category: 'Engineering', closeGroup: 'engineering', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_nuke', name: 'Nuclear Engineering', abbr: 'NUKE', category: 'Engineering', closeGroup: 'engineering', st: [['INT'], 0, 'ST p. 36'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_ocen', name: 'Oceanics Engineering', abbr: 'OCEN', category: 'Engineering', closeGroup: 'engineering', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),

  // ── F2. ARTS, SCIENCES & LAW (ST p. 37, TL p. 25) ───────────────────────────
  mkSkill({ id: 'sk_art', name: 'Art', abbr: 'ART', category: 'Arts, Sciences & Law', closeGroup: 'arts_performance', tl: [['PER'], 0, 'TL p. 25'] }),
  mkSkill({ id: 'sk_biol', name: 'Biology', abbr: 'BIOL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_econ', name: 'Economics', abbr: 'ECON', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_cosc', name: 'Computer Science', abbr: 'COSC', category: 'Arts, Sciences & Law', closeGroup: 'electronics_comp', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true, suggestedSpecifics: ['Misdirection', 'Attack', 'Defense', 'Movement'], note: 'Renegade Dreams Cyberspace Specific Skills: Misdirection, Attack, Defense, Movement' }),
  mkSkill({ id: 'sk_geol', name: 'Geology', abbr: 'GEOL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_hist', name: 'History', abbr: 'HIST', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_msic', name: 'Music', abbr: 'MSIC', category: 'Arts, Sciences & Law', closeGroup: 'arts_performance', st: [['INT'], 0, 'ST p. 37'], tl: [['INT', 'PER', 'DEX'], 0, 'TL p. 25'] }),
  mkSkill({ id: 'sk_phil', name: 'Philosophy', abbr: 'PHIL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_phys', name: 'Physics', abbr: 'PHYS', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_psyc', name: 'Psychology', abbr: 'PSYC', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_relg', name: 'Religion', abbr: 'RELG', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_socl', name: 'Sociology', abbr: 'SOCL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_writ', name: 'Writing', abbr: 'WRIT', category: 'Arts, Sciences & Law', closeGroup: 'arts_performance', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_mlsc', name: 'Military Science', abbr: 'MLSC', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 4, 'ST p. 37'], tl: [['INT'], 2, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_ling', name: 'Linguistics', abbr: 'LING', category: 'Arts, Sciences & Law', closeGroup: 'languages', st: [['INT'], 4, 'ST p. 37'], tl: [['INT'], 4, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_busl', name: 'Business Law', abbr: 'BUSL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_cril', name: 'Criminal Law', abbr: 'CRIL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),
  mkSkill({ id: 'sk_intl', name: 'International Law', abbr: 'INTL', category: 'Arts, Sciences & Law', closeGroup: 'sciences', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], requiresReading: true }),

  // ── F3. LANGUAGES (ST p. 37, TL p. 25) ──────────────────────────────────────
  mkSkill({ id: 'sk_angl', name: 'Anglic / English', abbr: 'ANGL', category: 'Languages', closeGroup: 'languages', st: [['INT'], 0, 'ST p. 37', 'ANGL'], tl: [['INT'], 0, 'TL p. 25', 'ENGL'], note: 'Normal languages are +0' }),
  mkSkill({ id: 'sk_uman', name: 'Uman', abbr: 'UMAN', category: 'Languages', closeGroup: 'languages', st: [['INT'], 0, 'ST p. 37'] }),
  mkSkill({ id: 'sk_spac', name: 'Space', abbr: 'SPAC', category: 'Languages', closeGroup: 'languages', st: [['INT'], -5, 'ST p. 37'] }),
  mkSkill({ id: 'sk_strt', name: 'Street', abbr: 'STRT', category: 'Languages', closeGroup: 'languages', st: [['INT'], -5, 'ST p. 37'] }),
  mkSkill({ id: 'sk_other_lang', name: 'Other Languages', abbr: '?', category: 'Languages', closeGroup: 'languages', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 25'], note: 'Trade -5, Jargon -10, Sign +0, Lip Reading +10; half cost if spoken-only / unwritten' }),

  // ── F4. MEDICAL (ST p. 37, TL p. 26) ────────────────────────────────────────
  mkSkill({ id: 'sk_mdic', name: 'Medicine', abbr: 'MDIC', category: 'Medical', closeGroup: 'medical', st: [['INT'], 10, 'ST p. 37'], tl: [['INT'], 2, 'TL p. 26'], requiresReading: true }),
  mkSkill({ id: 'sk_fsad', name: 'First Aid', abbr: 'FSAD', category: 'Medical', closeGroup: 'medical', st: [['INT'], 0, 'ST p. 37'], tl: [['INT'], 0, 'TL p. 26'] }),
  mkSkill({ id: 'sk_vetr', name: 'Veterinary Medicine', abbr: 'VETR', category: 'Medical', closeGroup: 'medical', tl: [['INT'], 2, 'TL p. 26'], requiresReading: true }),

  // ── G. "CRIMINAL" & SPECIAL SKILLS (ST pp. 38–40, TL pp. 11, 26–28, 99) ─────
  mkSkill({ id: 'sk_woun', name: 'Wounding', abbr: 'WOUN', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT'], 10, 'ST p. 38'], tl: [['INT'], 4, 'TL p. 28'], noAptitude: true, note: 'NO Aptitude; bought from 0 and tied to a specific weapon skill' }),
  mkSkill({ id: 'sk_actg', name: 'Acting', abbr: 'ACTG', category: 'Criminal & Special', closeGroup: 'arts_performance', st: [['INT', 'PER', 'APP'], 0, 'ST p. 38'], tl: [['INT', 'PER', 'APP'], 0, 'TL p. 26'] }),
  mkSkill({ id: 'sk_dsgs', name: 'Disguise', abbr: 'DSGS', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT'], 0, 'ST p. 38'], tl: [['INT'], 0, 'TL p. 27'] }),
  mkSkill({ id: 'sk_cman', name: 'Con Man', abbr: 'CMAN', category: 'Criminal & Special', closeGroup: 'social_persuasion', st: [['INT', 'BRV', 'APP'], 0, 'ST p. 38'], tl: [['INT', 'BRV', 'APP'], 0, 'TL pp. 26–27'] }),
  mkSkill({ id: 'sk_brib', name: 'Bribery', abbr: 'BRIB', category: 'Criminal & Special', closeGroup: 'social_persuasion', st: [['INT', 'BRV'], 0, 'ST p. 38'], tl: [['INT', 'BRV'], 0, 'TL p. 26'] }),
  mkSkill({ id: 'sk_tort', name: 'Torture', abbr: 'TORT', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT', 'PER'], 0, 'ST p. 39'], tl: [['INT', 'PER'], 0, 'TL p. 28'] }),
  mkSkill({ id: 'sk_pryg', name: 'Prying', abbr: 'PRYG', category: 'Criminal & Special', closeGroup: 'social_persuasion', st: [['INT', 'PER', 'APP'], 0, 'ST p. 39'], tl: [['INT', 'PER', 'APP'], 0, 'TL p. 27'] }),
  mkSkill({ id: 'sk_decp', name: 'Deception', abbr: 'DECP', category: 'Criminal & Special', closeGroup: 'social_persuasion', st: [['INT', 'PER'], 0, 'ST p. 39'] }),
  mkSkill({ id: 'sk_clmb', name: 'Climbing', abbr: 'CLMB', category: 'Criminal & Special', closeGroup: 'athletics', st: [['DEX', 'STR'], 0, 'ST p. 39'], tl: [['DEX', 'STR'], 0, 'TL p. 26'] }),
  mkSkill({ id: 'sk_ctfl', name: 'Catfall', abbr: 'CTFL', category: 'Criminal & Special', closeGroup: 'athletics', st: [['STR', 'DEX'], 0, 'ST p. 39'], tl: [['STR', 'DEX'], 0, 'TL p. 26'] }),
  mkSkill({ id: 'sk_forg', name: 'Forgery', abbr: 'FORG', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['DEX', 'INT'], 0, 'ST p. 39'], tl: [['DEX', 'INT'], 0, 'TL p. 27'], requiresReading: true }),
  mkSkill({ id: 'sk_sear', name: 'Searching', abbr: 'SEAR', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT', 'PER'], 0, 'ST pp. 39–40'], tl: [['INT', 'PER'], 0, 'TL p. 28'] }),
  mkSkill({ id: 'sk_detc', name: 'Detective Work', abbr: 'DETC', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT'], 0, 'ST p. 40'], tl: [['INT'], 0, 'TL p. 27', undefined, 'NPC "guesswork" in TL'], note: 'NPC "guesswork" in TimeLords 2e' }),
  mkSkill({ id: 'sk_frsc', name: 'Forensics', abbr: 'FRSC', category: 'Criminal & Special', closeGroup: 'medical', tl: [['INT', 'PER'], 0, 'TL p. 27'], requiresReading: true }),
  mkSkill({ id: 'sk_lksm', name: 'Locksmithing', abbr: 'LKSM', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['DEX', 'INT'], 0, 'ST p. 40'], tl: [['DEX', 'INT'], 0, 'TL p. 27'] }),
  mkSkill({ id: 'sk_hidg', name: 'Hiding', abbr: 'HIDG', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT', 'PER'], 0, 'ST p. 40'] }),
  mkSkill({ id: 'sk_scsm', name: 'Security Systems', abbr: 'SCSM', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT', 'PER', 'DEX'], 4, 'ST p. 40'], tl: [['INT', 'PER', 'DEX'], 2, 'TL p. 28'], requiresReading: true, suggestedSpecifics: ['Infiltration', 'Neutralization', 'Confiscation'], note: 'Renegade Dreams Cyberspace Specific Skills: Infiltration, Neutralization, Confiscation' }),
  mkSkill({ id: 'sk_pcpk', name: 'Pickpocketing', abbr: 'PCPK', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['DEX'], 4, 'ST p. 40'], tl: [['DEX'], 2, 'TL p. 27'] }),
  mkSkill({ id: 'sk_stlh', name: 'Stealth', abbr: 'STLH', category: 'Criminal & Special', closeGroup: 'stealth_criminal', st: [['INT', 'DEX'], 0, 'ST p. 40'], tl: [['INT', 'DEX'], 0, 'TL p. 28'] }),
  mkSkill({ id: 'sk_matrix_op', name: 'Matrix Operation', abbr: '', category: 'Criminal & Special', closeGroup: 'electronics_comp', tl: [[], 0, 'TL p. 11'], noAptitude: true, noGovAttr: true, note: 'No Governing Attribute, no Difficulty, and no Aptitude; applies to a single Matrix' }),
  mkSkill({ id: 'sk_concentration', name: 'Concentration', abbr: '', category: 'Criminal & Special', closeGroup: 'sciences', tl: [['INT'], 0, 'TL p. 99'], note: 'Adds to WIL for psionics/magic' }),
];

/** Match any skill name (with or without "[ABBR] (DEX)(+0)" suffixes) to its catalog entry */
export function findSkillCatalogEntry(
  skillName: string,
  abbr?: string,
  attrs?: STAttrKey[]
): STSkillCatalogEntry | undefined {
  const clean = (skillName || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toLowerCase();
  const ab = (abbr || /\[([^\]]+)\]/.exec(skillName || '')?.[1] || '').trim().toUpperCase();

  // 1. Disambiguate Electrician [ELEC] (DEX/INT Trade) vs Electrical Engineering [ELEC] (INT)
  if (isElectricianTradeSkill(skillName, ab || undefined, attrs)) {
    return ST_SKILL_CATALOG.find((e) => e.id === 'sk_elec_trade');
  }

  // 2. Exact cleaned name match FIRST (prevents duplicate abbr collisions like ELEC)
  if (clean) {
    const exact = ST_SKILL_CATALOG.find((e) => e.name.toLowerCase() === clean);
    if (exact) return exact;
    if (clean === 'english' || clean === 'anglic') {
      return ST_SKILL_CATALOG.find((e) => e.id === 'sk_angl');
    }
    if (clean === 'electrical' && (!attrs || !attrs.includes('DEX'))) {
      return ST_SKILL_CATALOG.find((e) => e.id === 'sk_elec_eng');
    }
  }

  // 3. Abbreviation match (disambiguating ELEC by attrs)
  if (ab) {
    if (ab === 'ELEC') {
      return ST_SKILL_CATALOG.find((e) =>
        attrs && attrs.includes('DEX') ? e.id === 'sk_elec_trade' : e.id === 'sk_elec_eng'
      );
    }
    const byAbbr = ST_SKILL_CATALOG.find(
      (e) =>
        e.abbr.toUpperCase() === ab ||
        e.spacetime?.abbr?.toUpperCase() === ab ||
        e.timelords?.abbr?.toUpperCase() === ab
    );
    if (byAbbr) return byAbbr;
  }

  if (!clean) return undefined;
  return ST_SKILL_CATALOG.find(
    (e) =>
      clean === e.name.toLowerCase().replace(/-/g, ' ') ||
      clean.includes(e.name.toLowerCase()) ||
      e.name.toLowerCase().includes(clean)
  );
}

/** Match any skill name (with or without "[ABBR] (DEX)(+0)" suffixes) to its SpaceTime p. 32 Closely Related Box */
export function lookupCatalogCloseGroup(
  skillName: string,
  abbr?: string,
  attrs?: STAttrKey[]
): STCloseGroup | undefined {
  const clean = (skillName || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .trim()
    .toLowerCase();
  if (!clean && !abbr) return undefined;
  if (isElectricianTradeSkill(skillName, abbr, attrs)) return undefined;
  const matched = findSkillCatalogEntry(skillName, abbr, attrs);
  if (matched) return matched.closeGroup;
  if (/pistol|rifle|smg|shotgun|gun|firearm|laser|auto/.test(clean)) return 'firearms';
  if (/knife|sword|blade|dagger|katana|rapier|fenc/.test(clean)) return 'melee_blades';
  if (/martial|brawl|hth|box|wrestl|unarm/.test(clean)) return 'unarmed';
  if (/cyber|infiltrat|neutraliz|confiscat|misdirect/.test(clean)) return 'cyberspace';
  if (/english|korean|japanese|russian|french|spanish|mandarin|anglic|uman|lang/.test(clean)) return 'languages';
  if (/driv|car|auto|truck|moto|tractor|atv|track|rail|hover|snow/.test(clean)) return 'ground_vehicles';
  if (/pilot|air|heli|jet|glid|balloon|blimp|dirig|ultra/.test(clean)) return 'air_vehicles';
  if (/space|zero-g|high-g|vacc|shuttle|jump pack/.test(clean)) return 'space_vehicles';
  if (/boat|ship|yacht|sub|sail/.test(clean)) return 'water_vehicles';
  if (/repair|machin|weld|plum|carp|blacksmith|mason/.test(clean)) return 'mechanics_repair';
  if (/comp|electr|hack|prog|matrix/.test(clean) && !/electrician/.test(clean)) return 'electronics_comp';
  if (/med|first aid|vet|forensic/.test(clean)) return 'medical';
  if (/stealth|lock|secur|search|pick|forg|disguis|hid|woun|demo|anarch/.test(clean)) return 'stealth_criminal';
  return undefined;
}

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
  { name: 'Concealable Kevlar Vest (TL10)', locations: 'Torso', avTotal: 10, avBlunt: 3, bpPerLoc: 14, massKg: 2.0, tl: 10, costCr: 450, isBallisticCloth: true, notes: 'Ballistic Cloth (1/4(u) AV vs sharp thrust/puncture)' },
  { name: 'Ballistic Cloth Trenchcoat (TL11)', locations: 'Torso, Arms, Legs', avTotal: 8, avBlunt: 2, bpPerLoc: 12, massKg: 3.1, tl: 11, costCr: 750, isBallisticCloth: true, notes: 'Ballistic Cloth (1/4(u) AV vs sharp thrust/puncture)' },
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
        sex: 'unspecified',
        origin: 'earth',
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
          { id: makeStId('tr'), name: '18 max on STR', value: -4, pool: 'A', category: 'attr_max' },
          { id: makeStId('tr'), name: 'Impulsive-2', value: -2, pool: 'A', category: 'psych' },
          { id: makeStId('tr'), name: 'Overconfident-4', value: -4, pool: 'A', category: 'psych' },
          { id: makeStId('tr'), name: 'Stubborn-3', value: -3, pool: 'A', category: 'psych' },
        ],
        skills: [
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 14, skillDiff: 0, bank: 0, isCatalog: true },
          { id: maId, name: 'Martial Arts (DEX)(+6)', attr: 'DEX', attrs: ['DEX'], level: 22, skillDiff: 6, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Auto-Driving (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 12, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Knife (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 13, skillDiff: 0, bank: 3, isCatalog: true },
          { id: makeStId('sk'), name: 'Korean (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 14, skillDiff: 0, bank: 0, isFreeNative: true, isCatalog: true },
          { id: makeStId('sk'), name: 'English (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 12, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Climbing (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 15, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Catfall (STR/DEX)(+0)', attr: 'STR', attrs: ['STR', 'DEX'], level: 14, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Searching (INT/PER)(+0)', attr: 'INT', attrs: ['INT', 'PER'], level: 10, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Stealth (INT/DEX)(+0)', attr: 'INT', attrs: ['INT', 'DEX'], level: 18, skillDiff: 0, bank: 0, isCatalog: true },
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
        sex: 'male',
        origin: 'earth',
        heightRoll: 5,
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
          { id: pistolId, name: 'Pistol (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 13, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Rifle (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 11, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Brawling / HTH (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 11, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Zero-G Maneuver (DEX)(+2)', attr: 'DEX', attrs: ['DEX'], level: 10, skillDiff: 2, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Vacc Suit (INT/DEX)(+0)', attr: 'INT', attrs: ['INT', 'DEX'], level: 10, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Streetwise (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 10, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Anglic (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 14, skillDiff: 0, bank: 0, isFreeNative: true, isCatalog: true },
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
        sex: 'male',
        origin: 'mars',
        heightRoll: 5,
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
          { id: rifleId, name: 'Rifle (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 14, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 12, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Knife (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 11, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Tactics (INT)(+4)', attr: 'INT', attrs: ['INT'], level: 10, skillDiff: 4, bank: 0, isCatalog: true, requiresReading: true },
          { id: makeStId('sk'), name: 'First Aid (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 10, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Anglic (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 14, skillDiff: 0, bank: 0, isFreeNative: true, isCatalog: true },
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
        sex: 'female',
        origin: 'earth',
        heightRoll: 5,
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
          { id: makeStId('sk'), name: 'Computers (INT)(+4)', attr: 'INT', attrs: ['INT'], level: 15, skillDiff: 4, bank: 0, isCatalog: true, requiresReading: true },
          { id: makeStId('sk'), name: 'Electronics (INT)(+4)', attr: 'INT', attrs: ['INT'], level: 14, skillDiff: 4, bank: 0, isCatalog: true, requiresReading: true },
          { id: makeStId('sk'), name: 'Security Systems (INT)(+4)', attr: 'INT', attrs: ['INT'], level: 12, skillDiff: 4, bank: 0, isCatalog: true, requiresReading: true },
          { id: makeStId('sk'), name: 'Mechanics (INT)(+2)', attr: 'INT', attrs: ['INT'], level: 11, skillDiff: 2, bank: 0, isCatalog: true, requiresReading: true },
          { id: makeStId('sk'), name: 'Pistol (DEX)(+0)', attr: 'DEX', attrs: ['DEX'], level: 10, skillDiff: 0, bank: 0, isCatalog: true },
          { id: makeStId('sk'), name: 'Anglic (INT)(+0)', attr: 'INT', attrs: ['INT'], level: 14, skillDiff: 0, bank: 0, isFreeNative: true, isCatalog: true },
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

// ── SPACETIME (1988) pp. 22–23, 37, 134 & TIMELORDS 2E pp. 38–40, 134 TRAITS CATALOG ──

export interface STTraitCatalogModifierPreset {
  target: string;
  delta: number;
  customLabel?: string;
}

export interface STTraitCatalogEntry {
  id: string;
  name: string;
  kind: 'advantage' | 'disadvantage';
  category: STDisadCategory;
  source: 'spacetime' | 'timelords' | 'both';
  /** Exact rulebook page citation (e.g. 'ST p. 22', 'TL p. 38', 'ST p. 22, TL p. 39') */
  pageRef: string;
  /** Positive = AP/SP cost (Advantage); Negative = AP/SP bonus granted (Disadvantage) */
  defaultValue: number;
  defaultPool: STPoolType;
  /** TimeLords 2e Advantages (TL p. 38) MUST be bought with AP ONLY */
  apOnly?: boolean;
  /** Optional paired SP delta added alongside the AP entry (used for TimeLords 2e Age, TL p. 39) */
  pairedSpValue?: number;
  summary: string;
  modifiers?: STTraitCatalogModifierPreset[];
  highlightColor?: string;
  /** Directly updates character.weightMod (-2..+2 STR cols) instead of adding a duplicate trait row */
  weightShiftCols?: -2 | -1 | 1 | 2;
  /** Directly toggles character.illiterate (ST p. 37) instead of adding a duplicate trait row */
  togglesIlliterate?: boolean;
}

export const ST_TRAITS_CATALOG: STTraitCatalogEntry[] = [
  // ── B. TIMELORDS 2E ADVANTAGES (TL pp. 38, 134 — BOUGHT WITH AP ONLY) ───────
  {
    id: 'tl_adv_imm_common',
    name: 'Immunity (Common Disease)',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 5,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−5 AP, AP ONLY): Immune to Polio/Tetanus/Diphtheria/Smallpox OR Influenza/colds.',
    modifiers: [{ target: 'CON_disease', delta: 5, customLabel: 'Common Disease Immunity' }],
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_imm_uncommon',
    name: 'Immunity (Uncommon Disease)',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 10,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−10 AP, AP ONLY): Immune to Rabies or similarly rare nasty disease.',
    modifiers: [{ target: 'CON_disease', delta: 8, customLabel: 'Uncommon Disease Immunity' }],
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_imm_toxin',
    name: 'Immunity (Toxin / Venom, Optional)',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 5,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−5 AP, AP ONLY): Immune to a specific chemical or venom (requires background).',
    modifiers: [{ target: 'CON_disease', delta: 5, customLabel: 'Toxin/Venom Immunity' }],
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_dir_sense',
    name: 'Direction Sense',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 10,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−10 AP, AP ONLY): Magnetic north within 1 compass point (blocked by large metal masses).',
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_time_sense',
    name: 'Time Sense',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 10,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−10 AP, AP ONLY): Mental clock — hours to sunrise/sunset & accurate short durations.',
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_magical_apt',
    name: 'Magical Aptitude',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 50,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−50 AP, AP ONLY): Project raw Power / use magical devices.',
    highlightColor: '#0284c7',
  },
  {
    id: 'tl_adv_dist_sense',
    name: 'Distance Sense',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 5,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−5 AP, AP ONLY): Know distance walked within 5%; eyeball distances (5% off per failed PER, max 25%).',
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_weather_sense',
    name: 'Weather Sense',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 10,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−10 AP, AP ONLY): Predict weather fronts up to 2 days out after 1 day acclimating.',
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_night_vision',
    name: 'Acute Night Vision',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 5,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−5 AP, AP ONLY): Up to +5 PER at night; equal penalty in daytime unless wearing sunglasses.',
    modifiers: [{ target: 'PER_sight', delta: 5, customLabel: 'Night Vision (−5 Day w/o Shades)' }],
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_ambidextrous_full',
    name: 'Ambidextrous (Full)',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 10,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−1 to −10 AP, AP ONLY; −10 for full): Reduces −10 off-hand penalty by 1 per AP spent.',
    modifiers: [{ target: 'DEX_offhand', delta: 10, customLabel: 'Off-Hand Penalty Eliminated' }],
    highlightColor: '#16a34a',
  },
  {
    id: 'tl_adv_ambidextrous_partial',
    name: 'Ambidextrous (Partial — Edit 1–9 AP)',
    kind: 'advantage',
    category: 'advantage',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: 5,
    defaultPool: 'A',
    apOnly: true,
    summary: 'TL p. 38 (−1 to −10 AP, AP ONLY): Reduces −10 off-hand penalty by 1 per AP spent (edit value 1–9).',
    modifiers: [{ target: 'DEX_offhand', delta: 5, customLabel: 'Off-Hand (+1 per AP)' }],
    highlightColor: '#16a34a',
  },

  // ── A1 & C3. WEIGHT DISADVANTAGE (ST p. 22 / TL p. 39 — SYNCED WITH WEIGHT BOX) ──
  {
    id: 'st_wt_very_light',
    name: 'Weight: Very Light (−2 STR cols)',
    kind: 'disadvantage',
    category: 'weight',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    weightShiftCols: -2,
    summary: 'ST p. 22 / TL p. 39 (+10 AP/SP, max 10): Shifts Weight −2 STR cols (reduces kg & BP/BR; synced with Weight box).',
  },
  {
    id: 'st_wt_underweight',
    name: 'Weight: Underweight (−1 STR col)',
    kind: 'disadvantage',
    category: 'weight',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -5,
    defaultPool: 'A',
    weightShiftCols: -1,
    summary: 'ST p. 22 / TL p. 39 (+5 AP/SP): Shifts Weight −1 STR col (reduces kg & BP/BR; synced with Weight box).',
  },
  {
    id: 'st_wt_heavy',
    name: 'Weight: Heavy (+1 STR col)',
    kind: 'disadvantage',
    category: 'weight',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -5,
    defaultPool: 'A',
    weightShiftCols: 1,
    summary: 'ST p. 22 / TL p. 39 (+5 AP/SP): Shifts Weight +1 STR col (adds BP/BR + permanent encumbrance; synced with Weight box).',
  },
  {
    id: 'st_wt_very_heavy',
    name: 'Weight: Very Heavy (+2 STR cols)',
    kind: 'disadvantage',
    category: 'weight',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    weightShiftCols: 2,
    summary: 'ST p. 22 / TL p. 39 (+10 AP/SP, max 10): Shifts Weight +2 STR cols (adds BP/BR + permanent encumbrance; synced with Weight box).',
  },

  // ── A2 & C4. ATTRIBUTE MAXIMUMS (ST p. 22 / TL p. 39: +2 AP/SP per pt below 20) ──
  {
    id: 'st_amax_str_18',
    name: 'STR Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_str_15',
    name: 'STR Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_str_10',
    name: 'STR Maximum 10',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -20,
    defaultPool: 'A',
    summary: 'ST p. 22 (+2 AP/SP per pt below 20 → +20 AP/SP, hits ST 20 cap): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_dex_18',
    name: 'DEX Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_dex_15',
    name: 'DEX Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_con_18',
    name: 'CON Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_con_15',
    name: 'CON Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_int_18',
    name: 'INT Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_int_15',
    name: 'INT Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_wil_18',
    name: 'WIL Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_wil_15',
    name: 'WIL Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_brv_18',
    name: 'BRV Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_brv_15',
    name: 'BRV Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_per_18',
    name: 'PER Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_per_15',
    name: 'PER Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_app_18',
    name: 'APP Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_app_15',
    name: 'APP Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_app_10',
    name: 'APP Maximum 10',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -20,
    defaultPool: 'A',
    summary: 'ST p. 22 (+2 AP/SP per pt below 20 → +20 AP/SP, hits ST 20 cap): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_sta_18',
    name: 'STA Maximum 18',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +4 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },
  {
    id: 'st_amax_sta_15',
    name: 'STA Maximum 15',
    kind: 'disadvantage',
    category: 'attr_max',
    source: 'both',
    pageRef: 'ST p. 22, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 / TL p. 39 (+2 AP/SP per pt below 20 → +10 AP/SP; max 20 ST / 10 TL): Permanent cap, also caps augmented max.',
  },

  // ── A3. HANDICAP (ST p. 22: +10 AP/SP permanent physical impairment) ────────
  {
    id: 'st_hand_general',
    name: 'Handicap (Permanent Physical Impairment)',
    kind: 'disadvantage',
    category: 'handicap',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 (+10 AP/SP): Permanent physical impairment (missing eye, limp, partial deafness, etc.).',
    highlightColor: '#dc2626',
  },
  {
    id: 'st_hand_missing_eye',
    name: 'Handicap — Missing Eye',
    kind: 'disadvantage',
    category: 'handicap',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 (+10 AP/SP): Permanent loss of one eye; impaired depth perception & field of view.',
    modifiers: [{ target: 'PER_sight', delta: -3, customLabel: 'Missing Eye' }],
    highlightColor: '#dc2626',
  },
  {
    id: 'st_hand_limp',
    name: 'Handicap — Limp / Lame',
    kind: 'disadvantage',
    category: 'handicap',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 (+10 AP/SP): Permanent leg impairment / pronounced limp.',
    modifiers: [{ target: 'STR_legs', delta: -3, customLabel: 'Limp / Lame' }],
    highlightColor: '#dc2626',
  },
  {
    id: 'st_hand_partial_deaf',
    name: 'Handicap — Partial Deafness',
    kind: 'disadvantage',
    category: 'handicap',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 (+10 AP/SP): Permanent hearing impairment.',
    modifiers: [{ target: 'PER_hearing', delta: -4, customLabel: 'Partial Deafness' }],
    highlightColor: '#dc2626',
  },
  {
    id: 'st_hand_missing_hand',
    name: 'Handicap — Missing Hand / Limb Impairment',
    kind: 'disadvantage',
    category: 'handicap',
    source: 'spacetime',
    pageRef: 'ST p. 22',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST p. 22 (+10 AP/SP): Permanent loss/impairment of hand or arm.',
    highlightColor: '#dc2626',
  },

  // ── A4 & C5. PHOBIAS / PSYCHOLOGICAL TRAITS (ST pp. 22–23 / TL p. 39) ───────
  {
    id: 'st_psych_mild',
    name: 'Phobia / Psych Trait — Mild (−2)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -2,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39 (+1 to +20 AP/SP): −2 UMC modifier (−10%) to Willpower rolls in trigger situation (20 always fails). May be bought off like a skill.',
  },
  {
    id: 'st_psych_moderate',
    name: 'Phobia / Psych Trait — Moderate (−4)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39 (+1 to +20 AP/SP): −4 UMC modifier (−20%) to Willpower rolls in trigger situation (20 always fails). May be bought off like a skill.',
  },
  {
    id: 'st_psych_tp_max',
    name: 'Phobia / Psych Trait — Time Patrol Max (−5)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -5,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −5 UMC modifier (−25%) to Willpower rolls (20 always fails; TimeLords Time Patrol max −5 and max 2 traits).',
  },
  {
    id: 'st_psych_severe',
    name: 'Phobia / Psych Trait — Severe (−10)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -10,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −10 UMC modifier (−50%) to Willpower rolls (20 always fails; GM multiplier for common/uncommon triggers).',
  },
  {
    id: 'st_psych_debilitating',
    name: 'Phobia / Psych Trait — Debilitating (−20)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'spacetime',
    pageRef: 'ST pp. 22–23',
    defaultValue: -20,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 (+20 AP/SP max): −20 UMC modifier to Willpower rolls in trigger situation (20 always fails). May be bought off like a skill.',
  },
  {
    id: 'st_psych_claustro',
    name: 'Claustrophobia (Enclosed Spaces)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −4 UMC modifier to WIL rolls in tight spaces, airlocks, or vacc suits (20 always fails).',
  },
  {
    id: 'st_psych_acro',
    name: 'Acrophobia (Heights)',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −4 UMC modifier to WIL rolls at heights or ledges (20 always fails).',
  },
  {
    id: 'st_psych_impulsive',
    name: 'Impulsive',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -2,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −2 UMC modifier to WIL rolls to wait patiently or plan before acting (20 always fails).',
  },
  {
    id: 'st_psych_stubborn',
    name: 'Stubborn',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -3,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −3 UMC modifier to WIL rolls to yield or change plans once committed (20 always fails).',
  },
  {
    id: 'st_psych_overconf',
    name: 'Overconfident',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -4,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −4 UMC modifier to WIL rolls to back down or admit outmatched (20 always fails).',
  },
  {
    id: 'st_psych_code',
    name: 'Code of Honor',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -4,
    defaultPool: 'S',
    summary: 'ST pp. 22–23 / TL p. 39: −4 to WIL rolls to violate personal code (20 always fails).',
  },
  {
    id: 'st_psych_paranoid',
    name: 'Paranoid',
    kind: 'disadvantage',
    category: 'psych',
    source: 'both',
    pageRef: 'ST pp. 22–23, TL p. 39',
    defaultValue: -5,
    defaultPool: 'A',
    summary: 'ST pp. 22–23 / TL p. 39: −5 to WIL rolls when asked to trust strangers or allies (20 always fails).',
  },

  // ── A5 & C6. ENEMIES (ST p. 23 / TL pp. 39–40) ──────────────────────────────
  {
    id: 'st_enemy_single',
    name: 'Enemies — Single Individual',
    kind: 'disadvantage',
    category: 'enemy',
    source: 'both',
    pageRef: 'ST p. 23, TL pp. 39–40',
    defaultValue: -5,
    defaultPool: 'S',
    summary: 'ST p. 23 / TL pp. 39–40 (+5 AP/SP): Single personal enemy; permanent unless resolved in play.',
  },
  {
    id: 'st_enemy_small',
    name: 'Enemies — Small Group',
    kind: 'disadvantage',
    category: 'enemy',
    source: 'both',
    pageRef: 'ST p. 23, TL pp. 39–40',
    defaultValue: -10,
    defaultPool: 'S',
    summary: 'ST p. 23 / TL pp. 39–40 (+10 AP/SP): Small hostile group; permanent unless resolved in play.',
  },
  {
    id: 'st_enemy_large',
    name: 'Enemies — Large Group / Corp / Police',
    kind: 'disadvantage',
    category: 'enemy',
    source: 'both',
    pageRef: 'ST p. 23, TL pp. 39–40',
    defaultValue: -20,
    defaultPool: 'S',
    summary: 'ST p. 23 / TL pp. 39–40 (+20 AP/SP): Large group, corporation, or police (TL: Time Patrol org enemies = 0 pts).',
  },

  // ── A6. ILLITERATE (ST p. 37 — SYNCED WITH ILLITERATE TOGGLE) ───────────────
  {
    id: 'st_disad_illiterate',
    name: 'Illiterate',
    kind: 'disadvantage',
    category: 'other',
    source: 'spacetime',
    pageRef: 'ST p. 37',
    defaultValue: 0,
    defaultPool: 'S',
    togglesIlliterate: true,
    summary: 'ST p. 37: Refunds 50% of cost of level-14 base language in AP or SP; cannot buy skills that require reading (synced with Illiterate checkbox).',
  },

  // ── C1 & C2. TIMELORDS 2E VULNERABILITY & AGE (TL pp. 38–39) ────────────────
  {
    id: 'tl_disad_vulnerability',
    name: 'Vulnerability (Optional)',
    kind: 'disadvantage',
    category: 'other',
    source: 'timelords',
    pageRef: 'TL p. 38',
    defaultValue: -5,
    defaultPool: 'A',
    summary: 'TL p. 38 (+5 AP/SP): −10 to CON rolls vs. specific disease, alcohol, chemical, or diet.',
    modifiers: [{ target: 'CON_disease', delta: -10, customLabel: 'Vulnerability' }],
    highlightColor: '#dc2626',
  },

  // ── C7. TIMELORDS 2E FRIENDS / OBLIGATIONS (TL p. 40) ───────────────────────
  {
    id: 'tl_friends_minor',
    name: 'Friends / Obligations — Minor / Local',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -5,
    defaultPool: 'S',
    summary: 'TL p. 40 (+5 AP/SP): Owe favors/loyalty to a minor or local benefactor.',
  },
  {
    id: 'tl_friends_large',
    name: 'Friends / Obligations — Large / Regional',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -10,
    defaultPool: 'S',
    summary: 'TL p. 40 (+10 AP/SP): Owe favors/loyalty to a large or regional benefactor.',
  },
  {
    id: 'tl_friends_life',
    name: 'Friends / Obligations — Owe Life / Widespread',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -20,
    defaultPool: 'S',
    summary: 'TL p. 40 (+20 AP/SP): Owe life or widespread favors/loyalty to a highly placed benefactor.',
  },
  {
    id: 'tl_friends_minor_perm',
    name: 'Friends / Obligations — Minor / Local (Permanent, 2×)',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -10,
    defaultPool: 'S',
    summary: 'TL p. 40 (+10 AP/SP, Permanent = 2×): Permanent obligation to a minor or local benefactor.',
  },
  {
    id: 'tl_friends_large_perm',
    name: 'Friends / Obligations — Large / Regional (Permanent, 2×)',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -20,
    defaultPool: 'S',
    summary: 'TL p. 40 (+20 AP/SP, Permanent = 2×): Permanent obligation to a large or regional benefactor.',
  },
  {
    id: 'tl_friends_life_perm',
    name: 'Friends / Obligations — Owe Life / Widespread (Permanent, 2×)',
    kind: 'disadvantage',
    category: 'friends',
    source: 'timelords',
    pageRef: 'TL p. 40',
    defaultValue: -40,
    defaultPool: 'S',
    summary: 'TL p. 40 (+40 AP/SP, Permanent = 2×): Permanent life/widespread obligation to a highly placed benefactor.',
  },
];


