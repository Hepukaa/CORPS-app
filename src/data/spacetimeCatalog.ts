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
import type { STCloseGroup } from '../engine/spacetimeRulesEngine';

// ── SPACETIME (1988) / TIMELORDS + RENEGADE DREAMS SKILL CATALOG (pp. 29–40) ──

export type STSkillCategory =
  | 'Combat'
  | 'Vehicle'
  | 'Outdoors & Social'
  | 'Trades & Repair'
  | 'Engineering'
  | 'Arts & Sciences'
  | 'Languages'
  | 'Medical'
  | 'Criminal & Covert'
  | 'Cyberspace';

export interface STSkillCatalogEntry {
  name: string;
  attr: STAttrKey;
  /** Governing attributes (for multi-attribute skills, SpaceTime pp. 21, 30) */
  attrs?: STAttrKey[];
  diff: number;
  category: STSkillCategory;
  /** SpaceTime p. 32 Skill Relations Closely Related Box */
  closeGroup: STCloseGroup;
  requiresReading?: boolean;
  note?: string;
}

export const ST_NATIVE_LANGUAGES: { name: string; diff: number; note: string }[] = [
  { name: 'Anglic (INT)(+0)', diff: 0, note: 'Standard Earth/Solar trade tongue (+0, p. 37)' },
  { name: 'English (INT)(+0)', diff: 0, note: 'Standard Terran language (+0, p. 37)' },
  { name: 'Uman (INT)(+0)', diff: 0, note: 'Uman native language (+0, p. 37)' },
  { name: 'Mandarin (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
  { name: 'Spanish (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
  { name: 'Japanese (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
  { name: 'Korean (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
  { name: 'Russian (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
  { name: 'French (INT)(+0)', diff: 0, note: 'Terran native language (+0)' },
];

export const ST_SKILL_CATALOG: STSkillCatalogEntry[] = [
  // ── COMBAT (pp. 33-34) ──
  { name: 'Pistol', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'firearms', note: 'Handguns & revolvers' },
  { name: 'Rifle', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'firearms', note: 'Rifles, carbines, sporting guns' },
  { name: 'Shotgun', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'firearms', note: 'Pump, semi-auto & combat shotguns' },
  { name: 'Submachinegun', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'firearms', note: 'Automatic & burst small arms' },
  { name: 'Energy Weapons', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'firearms', note: 'Lasers, masers, plasma pistols/rifles' },
  { name: 'Heavy Weapons', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'heavy_weapons', note: 'LMGs, autocannons, missile launchers' },
  { name: 'Artillery / Gunnery', attr: 'INT', attrs: ['INT', 'DEX'], diff: 4, category: 'Combat', closeGroup: 'heavy_weapons', requiresReading: true, note: 'Indirect fire, vehicle/ship turrets' },
  { name: 'Bow', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'archery_thrown', note: 'Longbow, recurve, compound' },
  { name: 'Crossbow', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'archery_thrown', note: 'Mechanical & repeating crossbows' },
  { name: 'Throwing', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'archery_thrown', note: 'Grenades, knives, spears, shuriken' },
  { name: 'Martial Arts', attr: 'DEX', attrs: ['DEX'], diff: 6, category: 'Combat', closeGroup: 'unarmed', note: 'SpaceTime p. 33 (DEX)(+6): +2 effective STR/level for unarmed Punch/Kick' },
  { name: 'Martial Arts (TimeLords)', attr: 'STR', attrs: ['STR', 'DEX'], diff: 2, category: 'Combat', closeGroup: 'unarmed', note: 'TimeLords 2E (STR/DEX)(+2): +2 effective STR/level for unarmed Punch/Kick' },
  { name: 'Brawling / HTH', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'unarmed', note: 'Unarmed punching, kicking, dirty fighting' },
  { name: 'Boxing', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'unarmed', note: 'Focused strikes & footwork' },
  { name: 'Wrestling / Grappling', attr: 'DEX', attrs: ['DEX', 'STR'], diff: 2, category: 'Combat', closeGroup: 'unarmed', note: 'Holds, pins, throws, takedowns' },
  { name: 'Knife', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'melee_blades', note: 'Daggers & combat blades' },
  { name: 'Sword', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'melee_blades', note: 'Blades, sabers, katanas, broadswords' },
  { name: 'Fencing', attr: 'DEX', attrs: ['DEX'], diff: 4, category: 'Combat', closeGroup: 'melee_blades', note: 'Rapiers, foils, thrusting duels' },
  { name: 'Melee Weapon', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'melee_blunt', note: 'Clubs, batons, axes, hammers' },
  { name: 'Polearm / Staff', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'melee_blunt', note: 'Spears, quarterstaves, halberds' },
  { name: 'Shield', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'melee_blunt', note: 'Active blocking & shield bash' },
  { name: 'Dodge', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Combat', closeGroup: 'athletics', note: 'Evading ranged & melee attacks' },
  { name: 'Quick-Draw', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Combat', closeGroup: 'firearms', note: 'Fast draw & initiative edge' },
  { name: 'Tactics', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Combat', closeGroup: 'social_persuasion', requiresReading: true, note: 'Small-unit & battlefield command' },

  // ── VEHICLE (p. 38) ──
  { name: 'Auto-Driving', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Vehicle', closeGroup: 'ground_vehicles', note: 'Cars, vans, light wheeled vehicles' },
  { name: 'Motorcycle', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Vehicle', closeGroup: 'ground_vehicles', note: 'Two- & three-wheel cycles' },
  { name: 'Heavy Truck / Wheeled', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Vehicle', closeGroup: 'ground_vehicles', note: 'Rigs, APCs, multi-axle haulers' },
  { name: 'Tracked Vehicles', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Vehicle', closeGroup: 'ground_vehicles', note: 'Tanks, armored crawlers, tractors' },
  { name: 'Hovercraft / Grav', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Vehicle', closeGroup: 'ground_vehicles', note: 'Air-cushion & low-alt grav skimmers' },
  { name: 'Powerboat', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Vehicle', closeGroup: 'water_vehicles', note: 'Motorboats, hydrofoils, patrol craft' },
  { name: 'Motor Yacht', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 2, category: 'Vehicle', closeGroup: 'water_vehicles', note: 'SpaceTime p. 38 (DEX/INT)' },
  { name: 'Sail Ship', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 8, category: 'Vehicle', closeGroup: 'water_vehicles', note: 'SpaceTime p. 38 (DEX/INT)' },
  { name: 'Submarine / Submersible', attr: 'INT', attrs: ['INT', 'DEX'], diff: 4, category: 'Vehicle', closeGroup: 'water_vehicles', requiresReading: true, note: 'Deep-sea & military subs' },
  { name: 'Aircraft Pilot', attr: 'DEX', attrs: ['DEX'], diff: 4, category: 'Vehicle', closeGroup: 'air_vehicles', requiresReading: true, note: 'Prop & civilian fixed-wing aircraft' },
  { name: 'Jet / Supersonic Pilot', attr: 'DEX', attrs: ['DEX'], diff: 6, category: 'Vehicle', closeGroup: 'air_vehicles', requiresReading: true, note: 'High-performance military jets' },
  { name: 'Helicopter / VTOL', attr: 'DEX', attrs: ['DEX'], diff: 6, category: 'Vehicle', closeGroup: 'air_vehicles', requiresReading: true, note: 'Rotorcraft & vectored-thrust craft' },
  { name: 'Spacecraft Pilot', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 6, category: 'Vehicle', closeGroup: 'space_vehicles', requiresReading: true, note: 'Orbital shuttles & interplanetary ships' },
  { name: 'Zero-G Maneuver', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Vehicle', closeGroup: 'space_vehicles', note: 'Microgravity movement, thrusters & combat' },
  { name: 'Vacc Suit', attr: 'INT', attrs: ['INT', 'DEX'], diff: 0, category: 'Vehicle', closeGroup: 'space_vehicles', note: 'SpaceTime p. 39 (INT/DEX)' },
  { name: 'Riding', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Vehicle', closeGroup: 'outdoors_survival', note: 'Horses & riding beasts' },

  // ── OUTDOORS & SOCIAL (pp. 33–39) ──
  { name: 'Area Knowledge', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'SpaceTime p. 35 — adjust diff by Area/Population table (-4 to +8)' },
  { name: 'Survival', attr: 'INT', attrs: ['INT', 'PER'], diff: 0, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'SpaceTime p. 39 (INT/PER)' },
  { name: 'Tracking', attr: 'PER', attrs: ['PER'], diff: 2, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'Following trails & spoor' },
  { name: 'Navigation', attr: 'INT', attrs: ['INT'], diff: 2, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', requiresReading: true, note: 'Maps, compass, GPS & land/sea reckoning' },
  { name: 'Camouflage', attr: 'INT', attrs: ['INT', 'PER'], diff: 0, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'Concealing gear, camps & snipers' },
  { name: 'Animal Handling', attr: 'INT', attrs: ['INT', 'WIL'], diff: 2, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'Training & calming beasts' },
  { name: 'Scrounging', attr: 'PER', attrs: ['PER'], diff: 0, category: 'Outdoors & Social', closeGroup: 'outdoors_survival', note: 'Locating scarce supplies & parts' },
  { name: 'Climbing', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Outdoors & Social', closeGroup: 'athletics', note: 'Rock, urban & rope ascent' },
  { name: 'Catfall', attr: 'STR', attrs: ['STR', 'DEX'], diff: 0, category: 'Outdoors & Social', closeGroup: 'athletics', note: 'SpaceTime p. 34 (STR/DEX)(+0): Reduces falling damage' },
  { name: 'Acrobatics', attr: 'DEX', attrs: ['DEX'], diff: 4, category: 'Outdoors & Social', closeGroup: 'athletics', note: 'Tumbling, vaults, balance' },
  { name: 'Swimming', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Outdoors & Social', closeGroup: 'athletics', note: 'Surface & underwater swimming' },
  { name: 'Running', attr: 'STA', attrs: ['STA'], diff: 0, category: 'Outdoors & Social', closeGroup: 'athletics', note: 'Sprint & distance endurance' },
  { name: 'Persuasion', attr: 'APP', attrs: ['APP'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Diplomacy, negotiation & charm' },
  { name: 'Streetwise', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Underworld contacts & black markets' },
  { name: 'Bribery', attr: 'INT', attrs: ['INT', 'BRV'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'SpaceTime p. 34 (INT/BRV)' },
  { name: 'Con Man / Fast Talk', attr: 'INT', attrs: ['INT', 'BRV', 'APP'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'SpaceTime p. 34 (INT/BRV/APP)' },
  { name: 'Interrogation', attr: 'WIL', attrs: ['WIL'], diff: 2, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Questioning & extracting truth' },
  { name: 'Intimidation', attr: 'BRV', attrs: ['BRV'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Coercion & threat display' },
  { name: 'Leadership', attr: 'BRV', attrs: ['BRV'], diff: 2, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Command, morale & squad rally' },
  { name: 'Etiquette / Protocol', attr: 'INT', attrs: ['INT', 'APP'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Corporate, diplomatic & high-society manners' },
  { name: 'Trading / Haggling', attr: 'INT', attrs: ['INT', 'APP'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Appraisal & deal-making' },
  { name: 'Seduction', attr: 'APP', attrs: ['APP'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'Romantic manipulation' },
  { name: 'Gambling', attr: 'INT', attrs: ['INT', 'PER'], diff: 0, category: 'Outdoors & Social', closeGroup: 'social_persuasion', note: 'SpaceTime p. 36 (INT/PER)' },

  // ── TRADES & REPAIR (pp. 35, 38) ──
  { name: 'Mechanics / Mech Repair', attr: 'INT', attrs: ['INT'], diff: 2, category: 'Trades & Repair', closeGroup: 'mechanics_repair', requiresReading: true, note: 'General machinery & engine repair' },
  { name: 'Automotive Repair', attr: 'INT', attrs: ['INT', 'DEX'], diff: 2, category: 'Trades & Repair', closeGroup: 'mechanics_repair', requiresReading: true, note: 'Ground vehicle maintenance' },
  { name: 'Aircraft / Spacecraft Repair', attr: 'INT', attrs: ['INT', 'DEX'], diff: 4, category: 'Trades & Repair', closeGroup: 'mechanics_repair', requiresReading: true, note: 'Airframe, thruster & hull repair' },
  { name: 'Gunsmithing / Armorer', attr: 'INT', attrs: ['INT', 'DEX'], diff: 4, category: 'Trades & Repair', closeGroup: 'mechanics_repair', requiresReading: true, note: 'Firearms & armor fabrication/repair' },
  { name: 'Electronics Repair', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Trades & Repair', closeGroup: 'electronics_comp', requiresReading: true, note: 'Circuitry, comms & hardware servicing' },
  { name: 'Computer Repair', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Trades & Repair', closeGroup: 'electronics_comp', requiresReading: true, note: 'Cyberdecks, mainframes & peripherals' },
  { name: 'Electrician', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 0, category: 'Trades & Repair', closeGroup: 'electronics_comp', requiresReading: true, note: 'SpaceTime p. 35 (DEX/INT)' },
  { name: 'Machinist', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 0, category: 'Trades & Repair', closeGroup: 'mechanics_repair', requiresReading: true, note: 'SpaceTime p. 35 (DEX/INT)' },
  { name: 'Welding / Metalwork', attr: 'DEX', attrs: ['DEX'], diff: 0, category: 'Trades & Repair', closeGroup: 'mechanics_repair', note: 'Fabrication, cutting torches & hull patching' },
  { name: 'Carpentry / Masonry', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 0, category: 'Trades & Repair', closeGroup: 'mechanics_repair', note: 'Construction & woodworking' },
  { name: 'Locksmithing', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 2, category: 'Trades & Repair', closeGroup: 'mechanics_repair', note: 'Keying & servicing mechanical locks' },
  { name: 'Cooking / Culinary', attr: 'INT', attrs: ['INT', 'PER'], diff: 0, category: 'Trades & Repair', closeGroup: 'arts_performance', note: 'Food preparation & field rations' },
  { name: 'Farming / Hydroponics', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Trades & Repair', closeGroup: 'outdoors_survival', note: 'Agriculture & orbital life-support crops' },

  // ── ENGINEERING (p. 36) ──
  { name: 'Mechanical Engineering', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Design of engines, vehicles & structures' },
  { name: 'Electrical Engineering', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Power grids, microelectronics & sensors' },
  { name: 'Computer Engineering', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Deck architecture, AI & neural interfaces' },
  { name: 'Aerospace Engineering', attr: 'INT', attrs: ['INT'], diff: 8, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Spacecraft, orbital habitats & drives' },
  { name: 'Chemical Engineering', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Fuels, explosives, polymers & synths' },
  { name: 'Civil / Structural Eng.', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Domes, bridges, fortifications' },
  { name: 'Robotics / Cybernetics', attr: 'INT', attrs: ['INT'], diff: 8, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Drones, cyberlimbs & neural implants' },
  { name: 'Nuclear / Fusion Eng.', attr: 'INT', attrs: ['INT'], diff: 8, category: 'Engineering', closeGroup: 'engineering', requiresReading: true, note: 'Reactors, radiation shielding' },
  { name: 'Sensors / Comms', attr: 'INT', attrs: ['INT'], diff: 2, category: 'Engineering', closeGroup: 'electronics_comp', requiresReading: true, note: 'Radar, lidar, EW & tightbeam comms' },

  // ── ARTS & SCIENCES (pp. 33–39) ──
  { name: 'Mathematics', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Physics', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Chemistry', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Biology', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Astronomy / Astrogation', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true, note: 'Orbital plotting & deep-space jumps' },
  { name: 'Geology / Planetology', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'History', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Economics / Finance', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true, note: 'Markets, laundering & corporate audits' },
  { name: 'Law / Bureaucracy', attr: 'INT', attrs: ['INT'], diff: 2, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Psychology', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Arts & Sciences', closeGroup: 'sciences', requiresReading: true },
  { name: 'Cryptography', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Arts & Sciences', closeGroup: 'electronics_comp', requiresReading: true },
  { name: 'Acting / Disguise', attr: 'INT', attrs: ['INT', 'PER', 'APP'], diff: 0, category: 'Arts & Sciences', closeGroup: 'arts_performance', note: 'SpaceTime p. 33 (INT/PER/APP)' },
  { name: 'Music', attr: 'INT', attrs: ['INT', 'PER', 'DEX'], diff: 0, category: 'Arts & Sciences', closeGroup: 'arts_performance', note: 'SpaceTime p. 37 (INT/PER/DEX)' },
  { name: 'Fine Arts / Photography', attr: 'INT', attrs: ['INT', 'DEX'], diff: 0, category: 'Arts & Sciences', closeGroup: 'arts_performance', note: 'Drawing, holo-capture, sculpting' },
  { name: 'Writing / Journalism', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Arts & Sciences', closeGroup: 'arts_performance', requiresReading: true },

  // ── LANGUAGES (p. 37: Standard languages are +0; Space/Street/Trade are -5; Jargon is -10) ──
  { name: 'Anglic', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Standard trade language (+0, p. 37)' },
  { name: 'English', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Standard spoken/written language (+0, p. 37)' },
  { name: 'Uman', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Uman language (+0, p. 37)' },
  { name: 'Mandarin', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Japanese', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Korean', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Russian', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Spanish', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'French', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'German', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Arabic', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Languages', closeGroup: 'languages', note: 'Terran language (+0)' },
  { name: 'Space (Cant)', attr: 'INT', attrs: ['INT'], diff: -5, category: 'Languages', closeGroup: 'languages', note: 'Spacer cant (-5, p. 37)' },
  { name: 'Street (Slang)', attr: 'INT', attrs: ['INT'], diff: -5, category: 'Languages', closeGroup: 'languages', note: 'Street slang (-5, p. 37)' },
  { name: 'Trade (Cant)', attr: 'INT', attrs: ['INT'], diff: -5, category: 'Languages', closeGroup: 'languages', note: 'Trade cant (-5, p. 37)' },
  { name: 'Jargon (Specialist)', attr: 'INT', attrs: ['INT'], diff: -10, category: 'Languages', closeGroup: 'languages', note: 'Technical/professional jargon (-10, p. 37)' },
  { name: 'Sign Language', attr: 'DEX', attrs: ['DEX', 'INT'], diff: -2, category: 'Languages', closeGroup: 'languages', note: 'Silent hand signals' },

  // ── MEDICAL (p. 37) ──
  { name: 'First Aid', attr: 'INT', attrs: ['INT'], diff: 0, category: 'Medical', closeGroup: 'medical', note: 'Field stabilization (+2 cols/pt on unshaded EF cells, p. 66)' },
  { name: 'Medicine', attr: 'INT', attrs: ['INT'], diff: 8, category: 'Medical', closeGroup: 'medical', requiresReading: true, note: 'Surgery & trauma (+4 cols/pt on ANY EF cell, 1/10 min, p. 66)' },
  { name: 'Pharmacology / Toxicology', attr: 'INT', attrs: ['INT'], diff: 6, category: 'Medical', closeGroup: 'medical', requiresReading: true, note: 'Drugs, antidotes & combat stims' },
  { name: 'Cyber-Surgery', attr: 'INT', attrs: ['INT', 'DEX'], diff: 8, category: 'Medical', closeGroup: 'medical', requiresReading: true, note: 'Implanting & repairing cyberware' },
  { name: 'Forensics', attr: 'INT', attrs: ['INT', 'PER'], diff: 4, category: 'Medical', closeGroup: 'medical', requiresReading: true, note: 'Autopsy & crime-scene analysis' },

  // ── CRIMINAL & COVERT (pp. 34–39) ──
  { name: 'Stealth', attr: 'INT', attrs: ['INT', 'DEX'], diff: 0, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'SpaceTime p. 39 (INT/DEX)(+0): Silent movement & concealment' },
  { name: 'Searching', attr: 'INT', attrs: ['INT', 'PER'], diff: 0, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'SpaceTime p. 38 (INT/PER)(+0): Finding hidden items, traps, clues' },
  { name: 'Observation', attr: 'PER', attrs: ['PER'], diff: 0, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'Spotting ambushes & subtle details' },
  { name: 'Shadowing / Surveillance', attr: 'PER', attrs: ['PER', 'INT'], diff: 0, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'Tailing targets undetected' },
  { name: 'Lockpicking', attr: 'DEX', attrs: ['DEX'], diff: 4, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'Mechanical locks & safes' },
  { name: 'Security Systems', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', requiresReading: true, note: 'Alarms, cameras, keypads & motion sensors' },
  { name: 'Sleight of Hand / Pickpocket', attr: 'DEX', attrs: ['DEX'], diff: 2, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'Palming & lifting small objects' },
  { name: 'Forgery', attr: 'DEX', attrs: ['DEX', 'INT'], diff: 4, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', requiresReading: true, note: 'Fake IDs, credentials & credit chips' },
  { name: 'Demolitions', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', requiresReading: true, note: 'Placing & defusing explosives' },
  { name: 'Smuggling', attr: 'INT', attrs: ['INT', 'PER'], diff: 2, category: 'Criminal & Covert', closeGroup: 'stealth_criminal', note: 'Concealing contraband & dodging customs' },
  { name: 'Computers', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Criminal & Covert', closeGroup: 'electronics_comp', requiresReading: true, note: 'Operating, programming & slicing systems' },
  { name: 'Electronics', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Criminal & Covert', closeGroup: 'electronics_comp', requiresReading: true, note: 'Bugs, taps, jammers & hardware hacks' },

  // ── CYBERSPACE — RENEGADE DREAMS (pp. 33–36) ──
  { name: 'Cyberspace: Infiltration', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 33: Penetrate nodes, bypass access ICE' },
  { name: 'Cyberspace: Neutralization', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 34: Disable alarms, traps & active ICE' },
  { name: 'Cyberspace: Confiscation', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 34: Locate, decrypt & extract protected files' },
  { name: 'Cyberspace: Misdirection', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 35: Mask icon, spoof traces & lay false trails' },
  { name: 'Cyberspace: Attack', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 35: Cyber-combat strikes vs deckers & ICE' },
  { name: 'Cyberspace: Defense', attr: 'INT', attrs: ['INT'], diff: 4, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 36: Shields, biofeedback damping & evasion' },
  { name: 'Cyberspace: Movement', attr: 'INT', attrs: ['INT'], diff: 2, category: 'Cyberspace', closeGroup: 'cyberspace', requiresReading: true, note: 'Renegade Dreams p. 36: High-speed net navigation & jack-out' },
];

/** Match any skill name (with or without "(DEX)(+0)" suffixes) to its SpaceTime p. 32 Closely Related Box */
export function lookupCatalogCloseGroup(skillName: string): STCloseGroup | undefined {
  const clean = (skillName || '').replace(/\([^)]*\)/g, '').trim().toLowerCase();
  if (!clean) return undefined;
  const exact = ST_SKILL_CATALOG.find((e) => e.name.toLowerCase() === clean);
  if (exact) return exact.closeGroup;
  const partial = ST_SKILL_CATALOG.find(
    (e) => clean.includes(e.name.toLowerCase()) || e.name.toLowerCase().includes(clean)
  );
  if (partial) return partial.closeGroup;
  if (/pistol|rifle|smg|shotgun|gun|firearm|laser/.test(clean)) return 'firearms';
  if (/knife|sword|blade|dagger|katana|fenc/.test(clean)) return 'melee_blades';
  if (/martial|brawl|hth|box|wrestl|unarm/.test(clean)) return 'unarmed';
  if (/cyber|infiltrat|neutraliz|confiscat|misdirect/.test(clean)) return 'cyberspace';
  if (/english|korean|japanese|russian|french|spanish|mandarin|anglic|uman|lang/.test(clean)) return 'languages';
  if (/driv|car|auto|truck|moto/.test(clean)) return 'ground_vehicles';
  if (/pilot|air|heli|jet/.test(clean)) return 'air_vehicles';
  if (/space|zero-g|vacc/.test(clean)) return 'space_vehicles';
  if (/comp|electr|hack|prog/.test(clean)) return 'electronics_comp';
  if (/med|first aid|surg|pharm/.test(clean)) return 'medical';
  if (/stealth|lock|secur|search|observ|pick/.test(clean)) return 'stealth_criminal';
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
