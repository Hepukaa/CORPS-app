export interface FieldTip {
  rule?: string;
  summary: string;
  formula?: string;
  effect: string;
}

/**
 * Comprehensive 1-second hover tooltip dictionary covering every parameter
 * across 3G3 v1.1, More Guns!, CORPS v1.0, and CORPS VDS 1.0.
 * Keys are matched by exact label or normalized substring fallback.
 */
export const FIELD_TOOLTIPS: Record<string, FieldTip> = {
  // ===== SHARED / CORE =====
  'Tech Level': {
    rule: 'Tech Level sets the baseline physics and manufacturing era of the civilization (3G3 p. 4; CORPS VDS p. 4). Higher TL allows denser armor, stronger structural frames, smaller reactors, and advanced computers/electronics.',
    summary: 'Civilization tech era (TL5 ≈ 1400, TL9 ≈ WWII, TL10 ≈ Cold War, TL11 ≈ Modern, TL12 ≈ Near Future, TL13–15+ ≈ Sci-Fi).',
    formula: 'Propellant = 135×TL J/g (3G3 p.7); Plant = mult×TL² W/kg (VDS p.13); Armor AV/10mm ≈ 0.25×TL²+1',
    effect: 'Governs propellant energy, metallurgy, armor density, engine power-to-weight, computer ratings, and tech unlocks.',
  },
  'Tech Level (1–19)': {
    rule: 'VDS 1.0 officially spans TL1 through TL15 (VDS pp. 4, 149) and scales smoothly up to TL19 for far-future designs. Armor per 10mm, engine output per kg, and drivetrain efficiency all step up at every Tech Level.',
    summary: 'Vehicle Tech Level. VDS officially covers TL1–15 and equations extrapolate cleanly through TL19.',
    formula: 'Plant W/kg = mult×TL²; PT kg/kW = base/TL; Radiators = 10×kW/TL³ (VDS pp. 13, 23, 29)',
    effect: 'Higher TL dramatically shrinks engine, power train, armor thickness, radiators, and electronics mass.',
  },
  'User STR': {
    rule: 'In CORPS combat (More Guns! p. 97), firing heavy weapons imposes a Difficulty penalty equal to weapon DV divided by effective STR × mount multiplier.',
    summary: 'Operator Strength score used to compute recoil penalty per shot.',
    formula: 'CORPS Recoil = floor(CORPS DV / (STR × mountMult)) (More Guns! p. 97)',
    effect: 'Higher STR reduces per-shot recoil difficulty penalty; does not change weapon hardware stats.',
  },

  // ===== CONVENTIONAL FIREARMS (3G3 & MORE GUNS!) =====
  'Bore diameter (mm)': {
    summary: 'Internal diameter of the barrel and projectile caliber in millimeters.',
    formula: 'DV = √(E × 0.735 / bore_cm) [capped at 10 cm for >100mm]; Base Barrel = (400/TL)×√(pm/2)/bore_cm (3G3 pp. 8–12)',
    effect: 'Larger bore increases projectile mass & propellant capacity, shortens required barrel length, and widens wound channel (lower DV per Joule).',
  },
  'Projectile L:W ratio': {
    summary: 'Length-to-width shape of the bullet (1:1 sphere, 2:1 pistol, 3:1 rifle, 10:1 long-rod penetrator).',
    formula: 'Volume = π·r²·(L−d) + (4/3)π·r³ (3G3 p. 6)',
    effect: 'Higher L:W increases bullet mass, sectional density (Damage RC), and velocity-table aerodynamics, while slightly lengthening the receiver.',
  },
  'Projectile density (sg)': {
    summary: 'Specific gravity (g/cc) of the projectile core (Lead ≈ 11, Steel ≈ 7, Tungsten ≈ 19, DU ≈ 19, Rubber ≈ 1–2).',
    formula: 'Projectile Mass (g) = Volume (cc) × sg (3G3 p. 6)',
    effect: 'Heavier projectiles lower muzzle velocity for the same energy, improving Damage Range Class (momentum retention) and sectional density.',
  },
  'Propellant / casing': {
    summary: 'Cartridge casing and propellant architecture (Loose, Cased, Disposable case, Caseless TL10+, Binary liquid TL11+, Air).',
    formula: 'Max Propellant = ProjVol × maxRatio; Casing mass = pm × TL_factor (3G3 pp. 7–11)',
    effect: 'Sets maximum safe propellant charge, round mass, ammo cost multiplier, and minimum reliable bore.',
  },
  'Action type': {
    summary: 'Firing mechanism (Single Shot, Bolt, Lever, Revolver, Semi-Auto, Full-Auto, Autoburst).',
    formula: 'Receiver Mass = PropE^0.63 × (20−TL) × ActionMult; Efficiency varies by action & TL (3G3 pp. 8, 11)',
    effect: 'Determines propellant efficiency, receiver weight, theoretical & capped ROF, and base weapon cost multiplier.',
  },
  'Propellant mass (g)': {
    summary: 'Weight of powder/propellant burned per shot in grams. Overridden if Target 3G3 DV > 0.',
    formula: 'PropE = pm × 135 × TL (J); Muzzle E = PropE × eff × (1 + barrelMod) (3G3 pp. 7–8)',
    effect: 'Primary driver of muzzle energy, DV, velocity, barrel length, receiver/barrel mass, and malfunction pressure row (% of max charge).',
  },
  'Target 3G3 DV (0 = use powder)': {
    summary: 'Optional reverse-solver: enter a desired 3G3 DV to automatically compute the required propellant mass.',
    formula: 'pm = (DV² × bore_cm / 0.735) / (135×TL × eff) (3G3 p. 8)',
    effect: 'Bypasses manual powder entry and sizes the propellant charge directly to hit your target Damage Value.',
  },
  'Barrel length mod (%)': {
    summary: 'Percentage adjustment to the standard base barrel length (−90% to +300%).',
    formula: 'Energy Mod = clamp((L/Lb − 1)/2, −50%, +21%); Barrel Mass ∝ L (3G3 p. 12)',
    effect: 'Longer barrels boost muzzle energy (up to +21%) and Aiming Range Class at the cost of weight, length, and Initiative.',
  },
  'Custom barrel cm (0 = auto)': {
    summary: 'Direct override of barrel length in centimeters (minimum 5× bore).',
    formula: 'L_min = 5 × bore_cm; Energy Mod = (L/Lb − 1)/2 (3G3 p. 12)',
    effect: 'Locks barrel length to a real-world measurement, automatically updating muzzle energy, Aiming RC, and overall length.',
  },
  'Magazine type': {
    summary: 'Ammunition feed system: Integral (I), Detachable Clip (C), Revolver cylinder (R), External belt/drum (E), or None.',
    formula: 'Int: +0.1×ammo; Clip: +0.2×ammo; Belt/Ext: +0.3×ammo; Rev: +0.166×rec×rds (3G3 p. 12)',
    effect: 'Changes loaded/unloaded mass, clip weight, hardware cost, CORPS Size modifier, and clip notation.',
  },
  'Rounds in mag': {
    summary: 'Number of cartridges held in the magazine, cylinder, or belt.',
    formula: 'Loaded Mass = Unloaded + rounds × roundMass + clipHardware (3G3 p. 12)',
    effect: 'Increases loaded weight (and Initiative penalty), clip cost, and caps single-turn ROF.',
  },
  'Size / configuration': {
    summary: 'Ergonomic class: Longarm (shoulder stock), Pistol (one-handed), or Vehicle/Crew mount.',
    formula: 'Pistol: Cost ×2, Aim RC cap 3; Longarm: +30 cm stock, Aim RC cap 4 (3G3 pp. 13–16)',
    effect: 'Controls stock length, Aiming RC ceiling, CORPS recoil multiplier (1H vs 2H), and weapon cost.',
  },
  'Mount': {
    summary: 'How the weapon is supported: Hand-held (×1.2 mass), Fixed (×1.1), or Semi-fixed/Tripod (×1.3).',
    formula: 'CORPS RM mult: Fixed ×2.4, Semi-fixed ×1.2; Recoil ÷3 on Tripod (More Guns! p. 97)',
    effect: 'Trades extra mount hardware mass for major CORPS Range Modifier bonuses and recoil reduction.',
  },
  'Special ammo': {
    summary: 'Terminal ballistics type: Ball, Hollow Point, AP (Steel/Tungsten/DU), or Exploding.',
    formula: 'HP: ×0.7 vs AV, ×1.8 flesh; AP: ×1.5 vs AV (halves CORPS AV), ×0.5 flesh (3G3 p. 18)',
    effect: 'Alters armor penetration, flesh damage multiplier, CORPS impairment/fatal modifiers, and ammo cost.',
  },
  'Mass tuning': {
    summary: 'Engineering trade-off between weapon weight and manufacturing cost.',
    formula: 'Each ×2 cost cuts mass by −25% (to ×0.5); each ×0.5 cost adds +50% mass (3G3 p. 13)',
    effect: 'Lightens or bulks up the weapon frame, also shifting effective material TL for Armor Value & Body Points.',
  },
  'IA tuning': {
    summary: 'Precision machining grade adjusting Inherent Accuracy (IA) vs cost.',
    formula: 'Base IA = ceil(AimRC / 2); ±50%/±100% IA shifts cost ×2/×4 or ×0.5/×0.25 (3G3 p. 13)',
    effect: 'Modifies CORPS Range Mod (up to ±2) and 3G3 Inherent Accuracy; negative IA worsens reliability.',
  },
  'Barrels': {
    summary: 'Number of barrels sharing the action (double-barrel, volley, or rotary Gatling).',
    formula: 'Receiver × (2 − 2^(1−nb)); Barrel Mass × nb; IA −1 if nb > 1 (3G3 p. 17, More Guns! p. 2)',
    effect: 'Multiplies ROF and barrel mass while adding diminishing receiver weight and −1 Inherent Accuracy.',
  },
  'Feed paths': {
    summary: 'Number of independent ammunition feed mechanisms (e.g., dual-feed autocannon).',
    formula: 'Receiver Mass × (1 + 0.25 × (feeds − 1)) (3G3 p. 17)',
    effect: 'Allows switching ammo types on the fly at the cost of +25% receiver mass per extra feed.',
  },
  'Disposable level': {
    summary: 'Single-use or limited-life lightweight construction (3G3 p. 29).',
    formula: 'Mass ×(1 − 0.25×Lv), Cost ×2^Lv, Reliability +Lv rows (~50 / 12 / 3 safe shots)',
    effect: 'Drastically cuts mass for expendable launchers/tubes at higher cost and short service life.',
  },
  'Ignition system': {
    summary: 'Historical or futuristic primer ignition (Matchlock, Flintlock, Percussion, Electric TL11+).',
    formula: 'Matchlock: +1 rel row; Electric: +100 Cr (3G3 p. 4)',
    effect: 'Adds period malfunction quirks or zero-lock-time electric priming.',
  },
  'Overpressure load': {
    summary: 'Hot-loaded +P or +P+ cartridges (More Guns! pp. 5, 99).',
    formula: '+P: +5% DV/vel, +1 rel, ×1.25 ammo Cr; +P+: +10% DV/vel, +2 rel, ×1.5 ammo Cr',
    effect: 'Squeezes extra velocity and DV from standard chambers at the cost of faster wear and malfunction risk.',
  },
  'Energy-enhanced (J)': {
    summary: 'Electrothermal-chemical (ETC) electrical boost added to projectile energy (max +50% of muzzle E).',
    formula: 'E_eff = E + min(boost, 0.5×E); Base Gun Cost ×2 (3G3 p. 22)',
    effect: 'Increases DV and muzzle velocity up to 50% energy gain at double weapon cost.',
  },
  'Bullpup': {
    summary: 'Action and magazine positioned behind the trigger grip.',
    formula: 'Removes +30 cm standard rifle stock length (3G3 p. 15)',
    effect: 'Shortens overall length by 30 cm, improving Bulk/Size and Initiative without losing barrel length.',
  },
  'Recoilless': {
    summary: 'Vents 75% of propellant gases out the rear to cancel recoil (bazooka / recoilless rifle).',
    formula: 'Muzzle E ×0.25, Receiver E ×0.25, Barrel ×0.05; Backblast DV = (0.75×E)^0.25 (3G3 p. 26)',
    effect: 'Eliminates recoil and slashes weapon weight, creating a lethal 30° rear backblast cone.',
  },
  'Smoothbore': {
    summary: 'Unrifled barrel (shotguns, muskets, fin-stabilized tank cannons).',
    formula: 'Aiming RC TL cap drops from ceil(TL/2) to floor(TL/2) (3G3 p. 14)',
    effect: 'Lowers maximum unguided Aiming RC at odd Tech Levels; ideal for shot or fin-stabilized sabots.',
  },

  // ===== ENERGY WEAPONS (3G3 pp. 30–36) =====
  'Energy type': {
    summary: 'Beam or electromagnetic architecture: Laser, Particle Beam, Maser, Plasma, or Railgun.',
    formula: 'Laser/Rail eff = (TL−7)×5%; PB/Maser/Plasma eff = (TL−10)×5% (3G3 pp. 30–36)',
    effect: 'Sets minimum TL, energy efficiency, tube mass, armor interactions, and recoil behavior.',
  },
  'Beam / projectile energy (J)': {
    summary: 'Delivered energy per pulse/shot in Joules.',
    formula: 'DV = √(E × 0.735 / bore_cm); Storage/shot = E / efficiency (3G3 p. 30)',
    effect: 'Directly determines DV, minimum aperture diameter, tube mass, length, and power cell weight.',
  },
  'Aperture / bore mm (0 = min)': {
    summary: 'Focusing lens, emitter, or rail bore diameter in mm (0 uses TL minimum safe aperture).',
    formula: 'DV ∝ 1/√(d); Length ∝ 1/√(d) (3G3 p. 31)',
    effect: 'Wider aperture shortens the emitter tube but lowers DV concentration per Joule.',
  },
  'Shots per mag': {
    summary: 'Number of full-power shots stored in the power pack / capacitor magazine.',
    formula: 'Power Mass = (E / eff / storDens) × shots × magMult (3G3 p. 32)',
    effect: 'Scales power-pack mass (and railgun projectile mass) and limits single-turn ROF.',
  },
  'Beam folds / takedown': {
    summary: 'Optical beam-path folds (mirrors) or railgun takedown segments (0–3).',
    formula: 'Length ÷ (1 + folds); Tube Mass & Cost × (1 + 0.1 × folds) (3G3 p. 31)',
    effect: 'Compacts long emitters into shorter weapons for +10% tube mass and cost per fold.',
  },

  // ===== MELEE WEAPONS (3G3 pp. 38–40) =====
  'Length (cm)': {
    summary: 'Total melee weapon length in centimeters.',
    formula: 'Locations = max(0.5, L/15); MX = mass × Loc; DV = round(MX^0.25 × K) (3G3 p. 38)',
    effect: 'Increases reach class, leverage (DV), and two-handed threshold while slowing Initiative.',
  },
  'Mass (kg)': {
    summary: 'Total weapon weight in kilograms.',
    formula: 'DV = round((mass × L/15)^0.25 × K); BP = mass × 5 (3G3 p. 38)',
    effect: 'Increases striking DV, Armor Value, Body Points, and two-handed requirement while lowering Initiative.',
  },
  'Primary strike type': {
    summary: 'Weapon head geometry: Lash (K3), Improvised (K5), Thrust (K7), Balanced Cut (K8), Unbalanced Cut (K9).',
    formula: 'DV = round((mass × L/15)^0.25 × K) (3G3 p. 38)',
    effect: 'Sets damage multiplier K, 1H/2H leverage limit, CORPS damage type (blunt/cut/puncture), and head/haft AV split.',
  },

  // ===== VEHICLE VDS 1.0 =====
  'VDS Hull Shape (13 std)': {
    rule: 'In VDS (pp. 36, 138–148), every vehicle begins as one of 13 geometric solids. The shape locks in how Length scales Width, Height, external skin area (for armor), and internal volume (for rooms, cargo, and engines).',
    summary: 'One of 13 standard VDS geometric hull solids defining width/height ratios, surface area, internal volume, and facing fractions. Use Slab for low-slung sports cars/tanks and Box I for sedans/vans; Wedge is a narrow triangular delta-dart (volK 0.03).',
    formula: 'Area = L² × areaK; Volume = L³ × volK (VDS pp. 36, 138–148)',
    effect: 'Determines available internal volume, armor surface area per facing, and base Turn Mode ratios.',
  },
  'Base hull length (m)': {
    rule: 'Length sets vehicle scale (VDS pp. 36, 51). Because surface area grows as Length² and interior space grows as Length³, small increases in length add massive interior room volume—and angled frontal armor extends overall length slightly beyond the base hull.',
    summary: 'Primary longitudinal hull length in meters before any front-armor slope overhang.',
    formula: 'W = L×wFrac, D = L×dFrac; Overall L = Base L + D×slopeExtra; Vol ∝ L³ (VDS pp. 36, 51)',
    effect: 'Cubically scales internal volume and quadratically scales surface area; front slope adds extra external length.',
  },
  'Width adjustment (%)': {
    rule: 'VDS allows stretching or narrowing the stock template width (−65% to +200%, VDS p. 36), proportionally updating internal volume, hull surface area, and cornering Turn Mode.',
    summary: 'Percentage stretch or narrow of the hull width relative to the base shape ratio.',
    formula: 'W_eff = L × wFrac × (1 + wPct/100); Vol × wScale (VDS p. 36)',
    effect: 'Adjusts footprint, volume, side/top/bottom armor area, and L:W Turn Mode ratio.',
  },
  'Height adjustment (%)': {
    rule: 'VDS allows raising or lowering the hull height/depth (−65% to +200%, VDS p. 36). Flattening reduces front/side target area and overhang, while raising height adds multi-deck interior room space.',
    summary: 'Percentage stretch or flatten of the hull depth/height relative to the base shape ratio.',
    formula: 'D_eff = L × dFrac × (1 + dPct/100); Vol × dScale (VDS p. 36)',
    effect: 'Adjusts volume, side/front/rear armor area, and H:W stability Turn Mode penalty.',
  },
  'Streamlining': {
    rule: 'VDS p. 53–54 divides raw top speed by the drag divisor for the chosen streamlining grade (and applies a drag subtraction per m/s² for rockets). Breaking Mach 1 in air requires Optimal streamlining with at least 5:1 length-to-beam fineness.',
    summary: 'Aerodynamic / hydrodynamic shaping grade (None through Optimal).',
    formula: 'Drag Loss = floor(rawTop / dragDiv); Armor Cost ×(1.0 / 1.0 / 1.2 / 1.5 / 2.0) (VDS p. 54)',
    effect: 'Reduces drag speed loss; Optimal (≥5:1 L:minDim) is mandatory for supersonic speeds (≥300 m/s).',
  },
  'Operating Medium': {
    rule: 'Vehicle top speed, drag losses, wing lift, and waste-heat radiator sizing all depend on what medium the craft moves through (VDS pp. 7, 23, 53). Vacuum removes all drag but requires sealed hulls and 5× radiator area.',
    summary: 'Environment the vehicle operates in (Normal Air, Thin Air, Water Surface, Submerged, Vacuum).',
    formula: 'Sets drag divisor, radiator cooling mult (×0.2 water / ×0.5 air / ×5 space), and vacuum checks (VDS pp. 7, 23)',
    effect: 'Governs drag, wing lift efficiency, radiator area, and vacuum sealing/life-support requirements.',
  },
  'Turret / Superstructure': {
    rule: 'A turret or upper bridge adds a separately rotatable upper module sized as a percentage of the hull surface area and volume (VDS p. 52), giving its own Turret AV and traverse rotation time.',
    summary: 'Adds a rotating turret or bridge superstructure as a percentage of hull area and volume.',
    formula: 'Traverse = cbrt(turretMassKg) sec; Machinery = 1,000 Cr/m³ (VDS p. 52)',
    effect: 'Adds armored turret volume and separate Turret AV at extra armor mass and machinery cost.',
  },
  'Power plant count': {
    rule: 'Split total desired kW across 2 or more identical plants (VDS pp. 17, 125) for twin-engine redundancy and faster cold starts. If one engine is knocked out, surviving plants still move the vehicle.',
    summary: 'Number of identical primary power plants sharing total kW output (e.g., twin-engine fighter, 4× starship reactors).',
    formula: 'Single Plant kW = Total kW ÷ Count; Per-Plant AV, Crew & Startup use single-plant size (VDS pp. 17, 125–126)',
    effect: 'Provides propulsion redundancy and lowers cold-start time; slightly lowers per-plant AV and scales engine crew.',
  },
  'Power plant tier': {
    rule: 'Per VDS pp. 13–18, any non-biologic tier (Durable through Suicidal) may power mechanical, turbine, fission, fusion, or antimatter systems. Higher tiers pack far more kilowatts per kilogram at much steeper cost and fuel burn.',
    summary: 'Engine stress/technology tier from Biologic & Durable up to Ext. Dangerous and Suicidal (VDS pp. 13–18).',
    formula: 'Output = mult × TL² W/kg; Fuel = mass × tierFuel × fuelMult (VDS pp. 13, 130)',
    effect: 'Trades compactness and power-to-weight against cost, fuel burn, and maintenance interval—any non-biologic tier works for chemical, fission, fusion, or antimatter plants.',
  },
  'Special plant / energy': {
    rule: 'Nuclear reactors (Fission TL9+, Fusion TL12+, Antimatter TL14+), batteries, wind sails, and solar panels modify fuel burn rate and cost without locking you out of standard plant tiers (VDS pp. 15–22).',
    summary: 'Nuclear/renewable/storage plant modifier (Standard, Fission, Fusion, Antimatter, Battery, Sails, Solar).',
    formula: 'Fission ×0.005 fuel; Fusion ×0.002; Antimatter ×0.0005; Battery 0.004×TL⁴ Wh/kg; Solar 2×TL² W/m² (VDS pp. 15–22)',
    effect: 'Drastically cuts fuel burn (or eliminates fuel for solar/sails) and pairs the standard fuel grade while preserving your chosen power plant tier.',
  },
  'Fuel grade': {
    rule: 'VDS pp. 19–22 pairs fuel safety grades from wood/coal/gasoline up to cryogenic LOX/LH2 and trapped antimatter. Higher grades dramatically slash fuel mass per hour and increase rocket Specific Impulse (Isp), but cost more and demand frequent maintenance.',
    summary: 'Energy density and hazard class of the fuel (Very Crude wood through Suicidal antimatter).',
    formula: 'Burn = base × fuelConsMult; Maint = base × fuelMaintMult (VDS pp. 14, 130)',
    effect: 'Higher-grade fuels cut fuel weight/volume and raise rocket Isp, at higher cost/ton and shorter maintenance intervals.',
  },
  'Engine output kW (0 = auto)': {
    rule: 'Mechanical/thermal kilowatts generated by the primary power plant(s). Aux systems (life support, sensors, guns, hover cushion) draw electrical power first; whatever kW remains drives speed and acceleration (VDS pp. 6, 13).',
    summary: 'Total mechanical/thermal output of the primary power plant(s) in kilowatts (0 auto-sizes for drive type).',
    formula: 'Plant Mass = (kW × 1000) / (mult × TL²); Speed ∝ (W × M)^0.61 / M (VDS pp. 6, 13)',
    effect: 'Drives top speed, acceleration, power train mass, fuel consumption, radiators, and auxiliary power headroom.',
  },
  'Fuel endurance (hours)': {
    rule: 'Total continuous hours of propellant carried onboard measured at your chosen Throttle Profile (VDS p. 14). For space Reaction/Antigrav ships, longer endurance directly increases total Delta-V (Δv).',
    summary: 'Hours of operation carried in fuel tanks at the selected Throttle Profile.',
    formula: 'Fuel Mass = fuelKgPerHr(throttle) × hours; Fuel Vol = FuelMass / density (VDS p. 14)',
    effect: 'Sets fuel tank weight, internal volume consumed, travel range, and rocket mass ratio / Δv.',
  },
  'Throttle profile': {
    rule: 'Cruise (80% power) only burns 70% full-throttle fuel, while Trolling (40% power) burns 30% fuel (VDS pp. 14, 25). Endurance tanks are sized for your selected throttle regime.',
    summary: 'Operating power setting used to size fuel tanks for your Endurance hours (Full 100%, Cruise 80%/×0.7 fuel, Trolling 40%/×0.3, Maint 10%/×0.05).',
    formula: 'Cruise Speed = Top × powerFrac^0.61; Fuel/hr = FullBurn × throttleFuelMult (VDS p. 14)',
    effect: 'Changes hourly fuel burn and therefore total fuel tank mass and internal volume needed for a given endurance.',
  },
  'Rocket fuel mult % (0.01–100)': {
    rule: 'Per VDS pp. 19–20, rockets burn massive propellant multiples to trade fuel endurance for high G-force thrust. Low multiples (≤×60) model high-efficiency Ion drives; 100% represents maximum chemical/nuclear booster burn at your TL.',
    summary: 'Percentage of your TL maximum reaction-engine fuel throughput multiple (VDS p. 20: ×60 at TL1 to ×1,000,000 at TL15).',
    formula: 'Thrust = Isp × (baseFuel/3600 × usedMult); Accel = (Thrust/Mass)×10 (VDS pp. 19–20)',
    effect: 'Directly dials rocket thrust/G-force, burn rate, fuel fraction, and reaction reliability tier.',
  },
  'Reaction mass dilution % H₂ (VDS p. 20)': {
    rule: 'High-energy nuclear/antimatter thrusters can inject cheap liquid hydrogen into the exhaust plume (VDS p. 20). This slashes propellant cost dramatically and boosts thrust, at lower exhaust velocity (Isp).',
    summary: 'Percentage of cheap liquid hydrogen (20 Cr/ton, Isp ≈ 208 s) injected into a nuclear/fusion/antimatter exhaust stream.',
    formula: 'Isp_eff = (1 − d)×Isp_hot + d×208; Fuel Cr/kg = (1 − d)×Cr_hot + d×0.02 (VDS p. 20)',
    effect: 'Slashes exotic fuel cost by up to 99% and boosts mass-flow thrust at the cost of lower specific impulse (Isp) and Δv.',
  },
  'Durability steps (−3 to +3)': {
    rule: 'Over-engineering or cutting corners on engine tolerances doubles or halves both purchase cost and hours between required service overhauls per step (VDS p. 14).',
    summary: 'Over-engineering or cost-cutting steps applied to engine maintenance interval.',
    formula: 'Maint Interval × 2^steps; Plant Cost × 2^steps (VDS p. 14)',
    effect: 'Each +1 step doubles engine cost and doubles hours between maintenance checks.',
  },
  'Auxiliary Power Plant': {
    summary: 'Adds a second independent power plant (e.g. diesel/fusion ship generator) per VDS pp. 18, 125.',
    formula: 'Electrical Gen: ×0.8 output, 25/TL kg/kW, 5 Cr/kg; offsets auxKw & Jump Drive power',
    effect: 'Powers sensors, life support, force fields, and Jump Drive independently of the main propulsion engine.',
  },
  'Primary drivetrain / power train': {
    summary: 'Main VDS drivetrain / power train transferring power into motion: Direct (Wheels, Tracks, Legs), Indirect to Dense (Marine Screw), or Indirect to Thin (Hover, Wingless Air-Prop/Fan/Jet, Winged Aircraft, Heli, Rocket, Antigrav).',
    formula: 'PT Mass = (kW × driveKgPerKw) / TL; Top Speed mult & Accel transfer vary by drivetrain (VDS pp. 6–12, 29–35, 128)',
    effect: 'Sets drivetrain mass/volume, top speed & acceleration multipliers, Turn Mode method, and wing/hover rules.',
  },
  'Secondary / backup drivetrain': {
    summary: 'Adds a second independent drivetrain (Indirect to Dense water-jet, Direct wheels, or Indirect to Thin hover, wingless fan/jet, antigrav, aircraft prop/jet, or rocket booster).',
    formula: 'Adds dedicated PT mass (secKw × kgPerKw / TL) & secondary speed/accel or additive booster thrust (VDS pp. 31, 126–127)',
    effect: 'Gives dual-mode mobility (e.g., walking + flying, jet + rocket boost, land + swim).',
  },
  'Secondary drive kW (0 = main)': {
    summary: 'Power rating (kW) fed to the secondary power train or rocket booster (0 uses full primary plant kW).',
    formula: 'Sec PT Mass = (secKw × rate) / TL (VDS pp. 126–127)',
    effect: 'Lets you size a lightweight secondary drive (like a 100 kg rocket booster tap or small amphibious screw).',
  },
  'Booster fuel (kg)': {
    summary: 'Dedicated reaction mass carried specifically for the Secondary Reaction Booster (VDS p. 126).',
    formula: 'Burn Time = boosterFuel / kgPerSec; Booster Δv = Isp × 9.81 × ln(M / (M − boosterFuel))',
    effect: 'Sets booster burn duration and sprint Δv while adding fuel mass and volume.',
  },
  'Suspension rating shift': {
    summary: 'Upgrades or downgrades off-road suspension rating for land vehicles (−2 to +3).',
    formula: 'PT Mass × (0.25 / 0.5 / 1.0 / 1.5 / 2.0 / 2.5); Turn Mod = 1 − SuspRating (VDS pp. 10, 29)',
    effect: 'Higher suspension improves rough-terrain handling and raises min Structure AV, while adding PT weight and lowering road Turn Mode.',
  },
  'Controls quality': {
    summary: 'Responsiveness of steering/flight controls (None/Rail through Best/Fly-By-Wire).',
    formula: 'Turn Mode × (ctrlMult + tlAdj); Entire Power Train Cost × (0.5 / 0.7 / 1 / 2 / 5) (VDS pp. 11, 129)',
    effect: 'Scales Turn Mode up or down and multiplies total power train cost; helicopters require Advanced+.',
  },
  'Ground contact mod (−3 to +3)': {
    summary: 'Tire/track grip level from None/Hover (−3) and Trains (−2) to Wide Tracks (+3).',
    formula: 'Land Top Speed − gContact; Land Decel + gContact; Turn Mode + gContact (VDS pp. 10, 129)',
    effect: 'Trades a few m/s of top speed for stronger braking and tighter cornering.',
  },
  'Structure material': {
    summary: 'Material class for the load-bearing internal frame (Organic, Light, Composite, Heavy, Ext. Heavy, Transparent).',
    formula: '10mm Composite = 50 kg/m², 500 Cr/m²; Material scales thickness, mass & cost (VDS pp. 48–50)',
    effect: 'Light materials save frame weight at 2× cost; Heavy materials shrink volume at higher mass.',
  },
  'Armor material': {
    summary: 'Material class used for exterior armor plating on all facings.',
    formula: 'Units_10mm = AV / avPer10mm(TL); Mass = Units × 50 × matMass × Area (VDS pp. 48–50, 149)',
    effect: 'Controls armor thickness (volume), weight, and base cost across all six facings and turret.',
  },
  'Armor slope angle': {
    summary: 'Angling of frontal (and turret/high-slope side) armor to increase effective line-of-sight thickness.',
    formula: 'Eff AV = baseAV / cos(angle); Overhang Length += Height × slopeExtra (VDS p. 51)',
    effect: 'Multiplies effective AV (up to ×5.76 at 80°) without adding mass, at the cost of extra overall length.',
  },
  'Stealth shaping / RAM': {
    summary: 'Radar-absorbent materials and facet shaping (Levels 0–4).',
    formula: 'Armor Cost × 2^Level; Sensor detection Size Mod −Level (VDS p. 53)',
    effect: 'Makes the vehicle harder to detect on sensors while doubling armor cost per level.',
  },
  'Hull sealing': {
    summary: 'Environmental hull sealing: Unsealed, Watertight, Pressurized/Vacuum, or Submersible Pressure Hull.',
    formula: 'WT: +5% struct mass; Pressurized: +10% mass, ×2 cost; Sub: +0.10×2^dSteps mass (VDS pp. 60–62 + Errata)',
    effect: 'Required for boats, spacecraft (vacuum), NBC protection, and deep-diving submarines (crush depth = 10×2^n m).',
  },
  'Force Field AV (TL13+ T-babble)': {
    summary: 'Energy shield screen projecting AV across the entire hull surface (max 5×TL²).',
    formula: 'Per m² @ AV=TL²: 100 kg, 0.1 m³, 10k Cr, TL³/10 kW (VDS pp. 67, 88 Q1)',
    effect: 'Adds regenerating omni-directional AV and space debris protection at massive power draw.',
  },
  'Seating grade': {
    summary: 'Quality and hardware weight of seats or saddles per person (None 0 kg, Substandard/Saddle 10 kg, Basic 20 kg, Luxury/Armored 40 kg).',
    formula: 'Seat Mass = people × gradeKg · Seat Cost = people × gradeCost (VDS pp. 68, 152)',
    effect: 'Sets seat/saddle hardware mass and cost; pair Substandard/Basic with External layout for motorcycles and ATVs.',
  },
  'Seating density': {
    summary: 'Internal cabin volume per person — or External / Saddle (0 m³) for motorcycles, bicycles, ATVs, and jet skis (VDS pp. 42, 68).',
    formula: 'External 0 m³ (exposed) · Cocoon 0.5 m³ · Bench 0.75 m³ · Standard 1.0 m³ · Spacious 1.5 m³',
    effect: 'External / Saddle consumes 0 m³ internal hull space (riders sit outside the hull), prevents internal cabin climate/pressurization, and caps aero streamlining at Basic.',
  },
  'Tow hitch / coupling': {
    summary: 'Installs external towing hardware (Standard Hitch/Pintle, Heavy Rigid Fifth-Wheel/Space Docking, Powered Winch, or Trailer Tongue) per VDS p. 66.',
    formula: 'Base Mass = √(ratedKg × 0.05 × maxAccel); Standard ×1 (10 Cr/kg), Rigid ×1.5 (15 Cr/kg, −1 Turn pen), Winch ×2 (20 Cr/kg, 2000 kg/m³), Tongue ×0.5',
    effect: 'Adds hitch mass, cost, and AV to the vehicle so it can safely tow trailers, artillery, barges, or spacecraft.',
  },
  'Hitch rated capacity kg (0 = auto)': {
    summary: 'Maximum towed mass (kg) the hitch or coupling is engineered to handle (0 auto-rates for max of 1× vehicle mass or towed load).',
    formula: 'Hitch Mass ∝ √(Rated Mass); exceeding rating triggers coupling shear warning (VDS p. 66)',
    effect: 'Higher capacity strengthens the hitch (and raises hitch mass/AV) for heavy tugs, tractors, and recovery vehicles.',
  },
  'Towed trailer / craft mass kg (0 = solo)': {
    summary: 'Simulates hooking up a trailer, artillery piece, barge, or towed spacecraft of this loaded mass.',
    formula: 'Combined Mass = Vehicle + Towed Load; recalculates Top Speed, Accel, Decel, Turn Mode, Range / Δv',
    effect: 'Displays live Towing Performance without changing your base vehicle dry/loaded build stats.',
  },
  'Towed load length m (0 = auto)': {
    summary: 'Overall length (m) of the attached trailer or towed craft (0 estimates length automatically from mass).',
    formula: 'Combined Length = Vehicle Length + Towed Length → increases Turn Mode length penalty (VDS pp. 10, 66)',
    effect: 'Longer trailers and towed trains reduce cornering Turn Mode.',
  },
  'Towed load streamlining': {
    summary: 'Aerodynamic or hydrodynamic streamlining of the towed trailer or pod (None to Optimal).',
    formula: 'Combined Drag uses min(vehicle streamlining, towed streamlining) in air/water',
    effect: 'Dragging an unstreamlined box trailer caps high-speed efficiency in atmosphere or water.',
  },
  'Towed load has own brakes (uncheck = dead tow)': {
    summary: 'Whether the trailer or towed craft has synchronized braking (e.g. air brakes) vs. unbraked dead weight.',
    formula: 'Braked: normal VDS decel on combined mass; Unbraked: Vehicle Decel × (Vehicle Mass / Combined Mass)',
    effect: 'Unchecking models towing a disabled vehicle or unbraked trailer, lengthening stopping distance.',
  },

  // ===== NEW SYSTEMS CALCULATORS =====
  'Explosive compound': {
    summary: 'Base explosive type per CORPS v1.0 p. 70 (Black Powder DV2, TNT DV5, Pulverite DV7 per 0.25kg) or 3G3 TL explosive.',
    formula: 'CORPS Contact DV = baseDV × √(massKg / 0.25); 3G3 DV = √(Energy_J / 40)',
    effect: 'Determines contact blast DV, blast radius, and chemical energy for shaped charges & fragmentation.',
  },
  'Explosive mass (kg)': {
    summary: 'Weight of the explosive filler in kilograms (sg ≈ 1.0 → 1 kg = 1,000 cc).',
    formula: 'Quadrupling mass doubles blast DV (√ scaling, CORPS p. 70)',
    effect: 'Scales blast DV, lethal radius, fragment energy, and smoke cloud diameter.',
  },
  'Tamped charge': {
    summary: 'Backing the charge with heavy sandbags, clay, or dirt to channel blast energy into the target.',
    formula: '×2 DV into target surface, ×0.5 DV in all other directions (CORPS p. 70)',
    effect: 'Essential for breaching walls, bunkers, and controlled demolition.',
  },
  'Enclosing walls (0–4)': {
    summary: 'Number of rigid walls reflecting the blast wave in a room or corridor.',
    formula: 'If ≥2 enclosing walls: +1 DV per range step bounce (CORPS p. 70)',
    effect: 'Confined blasts keep lethal overpressure much further inside buildings or tunnels.',
  },
  'Shaped charge (HEAT)': {
    summary: 'Hollow-cone liner focusing explosive energy into a hypersonic armor-piercing jet.',
    formula: 'CORPS: ×100 contact DV (AP); 3G3: √(5×E×0.735), capped at TL×dia_mm×max(1, TL−7)',
    effect: 'Converts area blast into extreme single-point AP penetration against tanks and bunkers.',
  },
  'Vehicle Weapon Type': {
    summary: 'VDS pp. 89–90 weapon class controlling volume multipliers, ammo scaling, and energy draw.',
    formula: 'Mass = (9/TL)⁴×DV^1.8×(RM+1)^0.9×RoF^0.4×(1/Rel)^0.1 / (TL^0.4×100) + DV/TL',
    effect: 'Sets weapon/ammo volume ratio (1× to 8×), energy power per shot (DV²×10 W), and rocket RM scaling.',
  },
  'Component mass (kg)': {
    summary: 'Total mass of the item, weapon, subsystem, or vehicle being designed/manufactured.',
    formula: 'VDS Size = massKg / 10 (1,000 kg = 1 m³ = Size 100, VDS p. 107)',
    effect: 'Drives base engineering Difficulty, construction Days, and max effective specialist team size.',
  },
  'Engineering team size': {
    summary: 'Number of qualified specialists working concurrently on design or construction.',
    formula: 'Max Effective Team = ceil(√(Size / 10)); Speed mult from ×1.0 (1) down to ×0.02 (1001+) (VDS p. 108)',
    effect: 'Cuts project calendar days without reducing Difficulty; workers above the max effective cap add no speed.',
  },
  'Distribution / sales steps': {
    summary: 'Number of middlemen / wholesale / retail steps between factory and buyer (VDS p. 112).',
    formula: 'Retail Price = ProductionCost × (1 + 0.3 × steps)',
    effect: 'Adds +30% markup per sales step on top of base manufacturing cost.',
  },
  'Exported off-site power': {
    summary: 'For stationary power stations transmitting electricity elsewhere (e.g. power grid).',
    formula: 'Only ×0.20 of transmitted power remains on-site as waste heat (VDS p. 23)',
    effect: 'Reduces required cooling tower / radiator surface area by 80% compared to self-contained vehicles.',
  },
  'Locomotive power (kW)': {
    summary: 'Tractive power plant output of the lead locomotive(s) in kilowatts.',
    formula: 'Rail Top Speed = Base × 0.8 (wheels) × 2.0 (rail) × tlMult − drag (VDS p. 34)',
    effect: 'Determines train top speed, acceleration, and locomotive power train mass (50/TL kg/kW).',
  },
  'Max track design speed (m/s, 0=top)': {
    summary: 'Maximum safe speed the railroad track or monorail beam is engineered to support.',
    formula: 'Rail Mass/m = ((maxCarMass / carLen) × maxSpeed) / (40 × TL); Cost = 0.5 Cr/kg (×5 elec) (VDS p. 34)',
    effect: 'Heavier axle loads and higher speeds linearly increase required steel rail weight and cost per kilometer.',
  },
  'Base computer rating': {
    summary: 'Single-unit computer Rating (0 up to TL − 8).',
    formula: 'Mass = 1,000 × 8^R / 10^(TL−9) kg; Cost = 100 Cr/kg; Power = 10 W/kg (VDS p. 74)',
    effect: 'Each +1 Rating multiplies single-computer mass and cost by ×8; higher TL divides mass by ×10 per TL.',
  },
  'Linked cluster': {
    summary: 'Linking multiple identical computers to boost effective processing Rating.',
    formula: '10 linked = +1 Rating; 100 linked = +2 Rating (VDS p. 74)',
    effect: 'Allows exceeding the single-unit TL − 8 Rating cap (e.g., building AWR 6+ AIs at TL15).',
  },
  'Artificial Intelligence (AI)': {
    summary: 'Runs sentient/adaptive AI software instead of standard dedicated software.',
    formula: 'AI AWR = EffRating − 2; Active Skill Pool = AWR³ SP; Core Software = 10×(R+1)²×10k Cr (VDS p. 74)',
    effect: 'Creates a self-learning AI (×100 human training rate); humanoid AWR 3+ requires Eff. Rating 5+.',
  },
  'Wall material / construction': {
    summary: 'Official CORPS v1.0 p. 47 building wall AV ratings or custom VDS fortified armor plating.',
    formula: 'Drywall 2 · Plaster 3 · Wood 4 · Brick 8 · Stone 12 · Concrete 16 · Custom VDS Armor',
    effect: 'Sets exterior cover AV, shell mass, construction cost, and explosive charge needed to breach.',
  },
  'Building dimensions': {
    summary: 'Exterior length, width, and height of the structure in meters.',
    formula: 'Collapse Threshold = Volume ÷ 250; Deliberate Demolition = (L×W) ÷ 250; Guaranteed = 6× (VDS p. 101)',
    effect: 'Determines enclosed volume, CORPS Size Mod & Toughness, collapse resistance, and demolition charge count.',
  },
  // ===== PERSONAL ARMOR & ARMOR PLATES =====
  'Armor mode': {
    summary: 'Choose between a 6-zone wearable personal armor suit (CORPS pp. 64–66) or a single armor plate / handheld shield (VDS pp. 48–54).',
    formula: 'Human body area = 1.80 m² × (height / 1.75)² split across Head 8%, Torso 36%, Arms 18%, Hands 5%, Legs 27%, Feet 6%',
    effect: 'Switches between worn hit-location coverage, encumbrance & exoskeleton rules vs standalone plate/shield slope math.',
  },
  'Armor construction': {
    summary: 'Physical construction determining how the armor resists blunt, cutting, piercing, and firearm attacks (CORPS p. 65).',
    formula: 'Soft weave: ×1.5 Cr, ½ AV vs blunt/stab · Rigid: full AV · Chain: ×0.8 Cr, ½ vs blunt/guns · Leather: ×0.7 mass, ½ vs pierce/guns',
    effect: 'Controls combat damage-type vulnerabilities, concealability under clothes, and garment cost.',
  },
  'Wearer height (m)': {
    summary: 'Height of the wearer in meters (1.75 m = standard 1.80 m² adult human surface area).',
    formula: 'Surface Area = 1.80 × (height / 1.75)² m²',
    effect: 'Scales total armor surface area, worn weight, and material cost proportionally for smaller or larger species.',
  },
  'Wearer STR (encumbrance)': {
    summary: 'Wearer CORPS Strength attribute used to evaluate unpowered armor weight and agility penalties.',
    formula: 'Free carry ≈ STR × 3 kg; heavy warning above STR × 12 kg (bypassed if Powered)',
    effect: 'Determines Agility / Movement encumbrance penalty when wearing unpowered armor.',
  },
  'Energy-hardened armor': {
    summary: 'Reflective or ablative anti-energy treatments that boost protection against lasers, plasma, and heat (VDS p. 52).',
    formula: 'Level 1: ×1.5 AV vs energy (×2 Cr) · Level 2: ×2.0 AV vs energy (×4 Cr)',
    effect: 'Multiplies effective AV against directed energy weapons without adding armor mass.',
  },
  'Powered servo-assisted exoskeleton': {
    summary: 'Motorized servo frame that carries the armor weight itself and amplifies wearer physical Strength (TL11+, VDS p. 128).',
    formula: 'Actuator Power = max(0.4, STR_bonus×0.4 + load×0.015) kW; Frame = (kW×55)/TL + STR_bonus×1.2 kg',
    effect: 'Eliminates armor encumbrance penalties and grants +1 to +8 CORPS STR while requiring battery or micro-fusion power.',
  },
  'O₂ / Life support supply (hours)': {
    summary: 'Self-contained breathing oxygen and CO₂ scrubber capacity carried by a sealed vacc-suit or NBC armor.',
    formula: 'Pack Mass = hours × 0.15 × (10 / TL) kg; Cost = 50 Cr/hr',
    effect: 'Sets how long the wearer can operate in vacuum, toxic atmospheres, or underwater.',
  },
  // ===== NEW TIME, TOOLS, ENVIRONMENT, AI & SYSTEMS MODIFIERS =====
  'Time modifier': {
    summary: 'Official CORPS p. 25 / VDS p. 108 schedule modifier trading calendar time for check Difficulty.',
    formula: '¼× (+2 Diff) · ½× (+1 Diff) · 1× (0) · 2× (−1) · 4× (−2) · 10× (−3)',
    effect: 'Rushing increases Difficulty and bug risk; taking extra careful time lowers Difficulty.',
  },
  'Tools & workshop quality': {
    summary: 'Quality of tools, test benches, compilers, or shop facilities used for the job (CORPS p. 25 · VDS p. 108).',
    formula: 'Improvised (+3, ×2) · Minimal (+2, ×1.25) · Substandard (+1, ×1.1) · Good (−1, ×0.9) · Superior (−2, ×0.8)',
    effect: 'Adjusts engineering, AI programming, construction, bug-fixing, and field repair Difficulty and time.',
  },
  'Working environment': {
    summary: 'Environmental stress on technicians or engineers (CORPS p. 25).',
    formula: 'Ideal (−1, ×0.9) · Normal (0, ×1.0) · Adverse (+1, ×1.25) · Hazardous (+2, ×1.6)',
    effect: 'Adverse or hazardous sites increase both Difficulty and required calendar hours/days.',
  },
  'Blueprint / schematic status': {
    summary: 'Whether verified engineering drawings exist or you are reverse-engineering / designing from scratch (VDS pp. 107–109).',
    formula: 'Verified (0) · Reverse-Engineer (+1/+1, ×1.5/×1.25) · No Blueprints (+2 Des/+3 Bld, ×2.0/×1.75)',
    effect: 'Building without schematics dramatically raises Difficulty, design/build time, and bug-fix rework.',
  },
  'Parts & materials sourcing': {
    summary: 'Whether assembling pre-made kits, off-the-shelf subassemblies, or fabricating every component from scratch/ore.',
    formula: 'Kit (−1, ×0.3 size, ×0.75) · COTS (0) · Machined (+1, ×1.5) · From Scratch (+2, ×2.5) · Raw Ore/Scrap (+3, ×4.0)',
    effect: 'Fabricating components from scratch or raw ore multiplies build and bug-fix times and raises Difficulty.',
  },
  'Craftsmanship / tolerance': {
    summary: 'Manufacturing tolerance and fit grade affecting build time, defect risk, and service intervals.',
    formula: 'Rough (−1, ×0.65, +2 bugs) · Standard (0) · Precision (+1, ×1.5, −1 bug) · Masterwork (+2, ×2.5, −2 bugs)',
    effect: 'Trades build time and Difficulty against reliability, bug rate, and maintenance lifespan.',
  },
  'Testing & QA rigor': {
    summary: 'Post-build bench testing, burn-in, and destructive shakedown to catch bugs before field use.',
    formula: 'None (0% caught) · Basic (+15% time, 50% caught) · Full QA (+35% time, +25% Cr, 90% caught)',
    effect: 'Catches Margin-of-Failure bugs in the shop before deployment.',
  },
  'Technician / engineer skill': {
    summary: 'Lead engineer or craftsman CORPS skill used to project expected Margin-of-Failure bugs (VDS p. 109).',
    formula: 'Expected Bugs ≈ max(0, DesignDiff − Skill) + max(0, BuildDiff − Skill) + tolerance/proto bias',
    effect: 'Every point Difficulty exceeds skill generates 1 bug requiring debugging time and rework.',
  },
  'Primary bug severity': {
    summary: 'Severity tier governing debug check Difficulty, diagnosis/fix duration, and rework cost (VDS pp. 109–113).',
    formula: 'Minor (−3 Diff, 8%) · Moderate (−2, 16%) · Major (−1, 35%) · Catastrophic (+0 Diff, 70% × Scratch)',
    effect: 'Higher-severity bugs take longer to isolate, repair, and re-test—especially when parts must be made from scratch.',
  },
  'Behavioral / ethics locks': {
    summary: 'Hardcoded safety overrides, obedience constraints, or Asimov-style behavioral locks (VDS pp. 74–76).',
    formula: 'Unrestricted (0) · Standard (+15% SW Cr) · Strict (+30% Cr) · Military Hardcoded (+50% Cr, +1 coding Diff)',
    effect: 'Sets ethical guardrails, anti-rebellion resistance, and software cost/complexity.',
  },
  'EMP & Radiation Hardened': {
    summary: 'Faraday shielding and radiation-tolerant solid-state electronics for combat or space environments (VDS p. 75).',
    formula: '+20% hardware mass · ×2 hardware cost · resists EMP/radiation glitches',
    effect: 'Protects computer cores and AI nodes from electromagnetic pulses, solar flares, and nuclear blast EMI.',
  },
  'Detonation medium': {
    summary: 'Physical medium surrounding the blast (Air, Underwater, or Vacuum) (CORPS p. 70).',
    formula: 'Air (normal) · Underwater (×2 overpressure shock, fragments halted) · Vacuum (no air shockwave; contact + full-range fragments)',
    effect: 'Changes blast propagation and fragmentation lethality across air, underwater, and space environments.',
  },
  'Route hill climb grade (%)': {
    summary: 'Steepest railway incline grade along the route in percent (rise per 100 m run).',
    formula: 'Grade Resistance ≈ totalMass × g × (grade% / 100)',
    effect: 'Checks whether locomotive tractive power can pull the consist up the hill and estimates climb speed.',
  },
  'Throttle operating regime': {
    summary: 'Power plant operating throttle setting (VDS p. 25).',
    formula: 'Full (100% kW / 100% fuel) · Cruise (50% kW / 40% fuel / ×2 maint) · Trolling (10% / 10% / ×4 maint) · Maintenance (0%)',
    effect: 'Trades output power for dramatically better fuel economy, lower IR signature, and longer maintenance intervals.',
  },
  // ===== NEW 3G3 & VDS 1.0 ADDITIONS =====
  'Folding / collapsible stock': {
    summary: 'Hinged or telescoping rifle stock that folds 25 cm for storage or vehicle carry (More Guns! p. 6).',
    formula: '+100 Cr · Folded length −25 cm · −1 Aiming RC when fired folded',
    effect: 'Improves stowability and concealment without permanently losing shoulder-stock stability.',
  },
  'Heavy / quick-change barrel': {
    summary: 'Thick-walled or rapid-swap barrel built for sustained automatic fire (More Guns! p. 7).',
    formula: 'Barrel Mass ×1.3 · Cost ×1.15 · −1 sustained-fire malfunction row',
    effect: 'Prevents overheating on machine guns and SAW builds at the cost of extra barrel weight.',
  },
  'Smartgun / HUD link (TL11+)': {
    summary: 'Electronic weapon-to-visor targeting link projecting aim point and ammo count (More Guns! / Sci-Fi).',
    formula: '+250 g · +1,500 Cr · +1 CORPS RM · −1 Recoil penalty',
    effect: 'Improves ranged accuracy and recoil control at TL11+.',
  },
  'Underbarrel attachment': {
    summary: 'Mounts a bayonet, 40mm grenade launcher, or 12-gauge masterkey shotgun under the barrel (More Guns!).',
    formula: 'Bayonet +350 g / +50 Cr · 40mm GL +1,500 g / +600 Cr · 12ga SG +1,800 g / +500 Cr',
    effect: 'Adds secondary melee or ballistic capability directly to the rifle weight and cost.',
  },
  'Balanced for throwing': {
    summary: 'Aerodynamically weighted melee weapon designed to be thrown (3G3 p. 39 / CORPS p. 54).',
    formula: 'Throw RM scales with weight & balance · Max range ≈ STR × balance factor',
    effect: 'Computes throwing CORPS Range Modifier and maximum throw distance.',
  },
  'Defensive parry guard (+1)': {
    summary: 'Extended basket hilt, crossguard, or parrying bar protecting the wielder hand (3G3 p. 39).',
    formula: 'Cost ×1.25 · +1 defensive parry bonus',
    effect: 'Improves melee defense at a 25% weapon cost premium.',
  },
  'Shotgun choke': {
    summary: 'Muzzle constriction tightening the buckshot pattern spread at range (More Guns! p. 4).',
    formula: 'Cylinder ×1.0 · Improved ×1.25 · Modified ×1.5 · Full ×2.0 pattern distance',
    effect: 'Extends effective tight-pattern range for shotgun pellets.',
  },
  'Arrowhead / point type': {
    summary: 'Tip geometry for bows and crossbows (Field, Bodkin AP, Broadhead, Blunt) (More Guns! p. 9).',
    formula: 'Bodkin: ×1.5 vs AV, ×0.75 flesh · Broadhead: ×0.75 vs AV, ×1.5 flesh · Blunt: blunt trauma',
    effect: 'Tailors archaic arrows/bolts for armor piercing or unarmored hunting.',
  },
  'IR exhaust baffles (VDS p. 24)': {
    summary: 'Cooled louvers and mixing ducts masking hot engine exhaust plumes.',
    formula: 'Plant Mass ×1.1 · Plant Cost ×1.5 · +2 IR detection difficulty',
    effect: 'Reduces thermal signature against infrared sensors by 2 steps.',
  },
  'External radiator panels m² (VDS p. 24)': {
    summary: 'Deployable thermal radiator wings/fins supplementing hull surface area in vacuum.',
    formula: '5 kg/m² · 50 Cr/m² · Adds m² directly to available vacuum cooling surface',
    effect: 'Resolves space radiator overflow on high-output spacecraft reactors.',
  },
  'Thermal heat sink kg (VDS p. 24)': {
    summary: 'Internal phase-change thermal reservoir storing waste heat for silent stealth running.',
    formula: 'Capacity = kg × TL × 10 kWs · 0.0005 m³/kg · 10 Cr/kg',
    effect: 'Lets stealth ships/subs close radiators temporarily without overheating.',
  },
  'Fuel tank armor (VDS p. 69)': {
    summary: 'Self-sealing elastomer liners or armored baffles protecting internal fuel tanks.',
    formula: 'Self-sealing: +10% fuel mass, +50 Cr/m³ · Armored: +25% fuel mass, +500 Cr/m³',
    effect: 'Reduces fire/explosion risk from penetrating hits on fuel tanks.',
  },
  'Jump Drive shares main plant (VDS p. 35)': {
    summary: 'Standard VDS p. 35 wiring where the Jump Drive uses the main reactor while propulsion is offline.',
    formula: 'Checked: 0 continuous motive kW drain (still verifies total plant ≥ Aux + Jump); Unchecked: continuous drain',
    effect: 'Prevents Jump Drive power requirements from crippling atmospheric or sublight thrust.',
  },
  'Marine hull form (VDS p. 60)': {
    summary: 'Surface hull hydrodynamics for boats and ships (Displacement, Planing, or Hydrofoil).',
    formula: 'Planing: ×1.25 speed, ×1.05 PT · Hydrofoil: ×1.50 speed, ×1.10 PT mass/Cr, +1 Turn Mode',
    effect: 'Dramatically boosts surface water speed for speedboats, patrol craft, and hydrofoils.',
  },
  'Landing gear / floats (VDS p. 57)': {
    summary: 'Aircraft undercarriage configuration (None/Skids, Fixed wheels, Retractable wheels, or Seaplane floats).',
    formula: 'Fixed: 1% mass, −1 streamlining · Retractable: 2% mass, +5k Cr · Floats: 3% mass, −1 streamlining, water ops',
    effect: 'Adds realistic landing gear weight, drag penalties, or amphibious water-landing capability.',
  },
  'LTA lifting gas (VDS p. 59)': {
    summary: 'Lighter-than-air buoyant gas envelope for blimps, zeppelins, and hybrid airships.',
    formula: 'Hot Air 0.25 kg/m³ · Helium 1.0 kg/m³ · Hydrogen 1.1 kg/m³ (flammable)',
    effect: 'Generates passive static lift in atmosphere; compares total lift against loaded vehicle weight.',
  },
  'LTA gas volume m³ (0 = free hull)': {
    summary: 'Volume of lifting gas in cubic meters (0 automatically fills remaining free hull volume).',
    formula: 'Lift = Volume × GasLift × AtmoDensity (1.0 air / 0.5 thin)',
    effect: 'Supports both rigid zeppelins (internal hull gas) and gondola blimps (external envelope).',
  },
  'Wing / VTOL configuration (VDS pp. 55–57)': {
    summary: 'Specialized wing mechanics: Fixed, Folding (carrier storage), Swing-Wing, or VTOL vectored thrust.',
    formula: 'Folding: +10% wing · Swing: +20% wing, ½ stall & runway · VTOL: +25% PT mass/Cr, 0 m runway',
    effect: 'Enables carrier stowage, short-field swing wings, or vertical takeoff and landing.',
  },
  'Super-plastic armor (anti-spall, ×3 Cr)': {
    summary: 'Layered ductile anti-spall armor backing preventing interior armor spalling (VDS p. 52).',
    formula: 'Armor Cost ×3 · Eliminates spall damage from non-penetrating hits',
    effect: 'Protects crew and interior equipment from shockwave spalling.',
  },
  'Gravity compensators (G, TL13+)': {
    summary: 'T-babble inertial dampers cancelling high-G acceleration and maneuver stress on crew (VDS p. 126).',
    formula: 'Per G per 10 m³ inhabited vol: 50 kg, 50,000 Cr, 5 kW',
    effect: 'Subtracts compensated Gs from crew G-load limits on high-accel spacecraft and interceptors.',
  },
  'Crew / drone control mode (VDS p. 74)': {
    summary: 'Selects Crewed cockpit, Remote-Controlled Drone (requires Comms R1+), or AI Autonomous (requires Computer R1+).',
    formula: 'Remote: 10 kg / 2,000 Cr / 0.2 kW · AI Autonomous: 15 kg / 5,000 Cr / 0.5 kW',
    effect: 'Enables 0-crew unmanned drones, missiles, and autonomous warbots.',
  },
  'External cargo racks kg (VDS p. 68)': {
    rule: 'Pylons, roof racks, and external cargo containers hold goods outside the pressure hull (VDS p. 68), using 0 internal volume at the cost of exposed cargo and a 1-grade aerodynamic streamlining penalty.',
    summary: 'Payload carried on external pylons, roof racks, or hull hardpoints.',
    formula: '0 internal volume · Adds to loaded mass · Drops effective streamlining by 1 step when >0',
    effect: 'Carries oversized cargo or external pods without consuming internal hull space.',
  },
  // ===== WINDOWS, CUSTOM ROOMS, LOADED SPACE & VISUALIZER =====
  'Window / viewport area (m²)': {
    rule: 'In CORPS VDS (pp. 48–50), windows and canopy glass replace part of the hull armor skin with Transparent Armor. The cutout subtracts displaced hull armor mass/cost from the selected facing(s) and replaces it with transparent armor.',
    summary: 'Total glazed area (m²) of windshields, armored viewports, observation domes, or fighter canopies.',
    formula: 'Displaced opaque armor area is replaced by Transparent class (×3 thickness, ×1.4 mass, ×4 Cr vs Composite)',
    effect: 'Adds Crew visibility while creating a dedicated Window AV zone; exceeding Window AV risks hitting through weak glass.',
  },
  'Window AV (transparent armor)': {
    rule: 'Per VDS pp. 48–50, Transparent Armor provides the chosen AV using ×3 thickness, ×1.4 mass, and ×4 cost compared to standard Composite plating.',
    summary: 'CORPS Armor Value protecting the windows, windshields, or canopy.',
    formula: 'WinThick = (Window AV / av10mm) × 30 mm · Mass = (Window AV / av10mm) × 50 × 1.4 × Area kg',
    effect: 'Protects crew from small-arms fire or micrometeoroids through viewports at steep cost/thickness vs opaque armor.',
  },
  'Window placement zone': {
    rule: 'Designates which hull facing(s) sacrifice opaque armor to mount transparent windows/canopy glass (Front, Canopy/Top+Front, Sides, or All-Round Observation).',
    summary: 'Facing distribution where transparent viewport armor replaces hull skin.',
    formula: 'Front (F cutout) · Canopy (60% F + 40% T) · Sides (F + S) · All-Round (F/S/R/T split)',
    effect: 'Updates opaque armor deduction per facing and shows exact viewport placement on the 2.5D & 3-View schematics.',
  },
  'Engine mount position (visual)': {
    rule: 'Controls how propulsion thrusters, vents, nacelles, and drive plumes are placed around the hull in the 2.5D Isometric and 3-View schematics.',
    summary: 'Visual mounting location for engines/nozzles (Rear, Front, Bottom/VTOL, Dorsal/Top, or Wing Nacelles).',
    formula: 'Pure layout placement indicator — does not alter propulsion kW or thrust mass',
    effect: 'Lets players preview tractor/pusher aircraft, belly VTOL thrusters, wing pods, or rear starship engines.',
  },
  'Loaded space / mission bay (m³)': {
    rule: 'Reserves a flexible interior volume compartment (separate from fixed quarters or raw cargo) for mission modules, deployable vehicles, spare ordnance, or arbitrary "Loaded Space" equipment.',
    summary: 'Internal volume (m³) dedicated to configurable Loaded Space / Mission Bay capacity.',
    formula: 'Occupies loadedSpaceM3 inside total hull volume and renders as its own compartment in Interior Layout',
    effect: 'Tracks how much internal space remains reserved and warns if Loaded Space pushes hull volume over 100%.',
  },
  'Loaded space payload (kg)': {
    rule: 'Actual equipment/cargo weight loaded inside the designated Loaded Space bay. Adds directly to Loaded (Wet) Mass, lowering acceleration and top speed while leaving hull size unchanged.',
    summary: 'Loaded mass (kg) currently stowed inside the Loaded Space compartment.',
    formula: 'Total Loaded Mass += loadedSpaceKg; Empty Mass excludes mission payload if 0',
    effect: 'Lets GMs and players swap mission loads on the fly without touching empty ship structural specs.',
  },
};

/** Resolve tooltip by exact label match, then case-insensitive prefix/keyword fallback */
export function lookupFieldTooltip(label: string, explicitKey?: string): FieldTip | null {
  if (explicitKey && FIELD_TOOLTIPS[explicitKey]) return FIELD_TOOLTIPS[explicitKey];
  if (FIELD_TOOLTIPS[label]) return FIELD_TOOLTIPS[label];
  const low = label.toLowerCase();
  for (const [k, tip] of Object.entries(FIELD_TOOLTIPS)) {
    const kl = k.toLowerCase();
    if (low === kl || low.startsWith(kl) || kl.startsWith(low)) return tip;
  }
  if (low.includes('window') || low.includes('canopy') || low.includes('viewport')) {
    return FIELD_TOOLTIPS['Window / viewport area (m²)'];
  }
  if (low.includes('loaded space') || low.includes('mission bay')) {
    return FIELD_TOOLTIPS['Loaded space / mission bay (m³)'];
  }
  if (low.includes('custom room') || low.includes('stateroom') || low.includes('workshop')) {
    return {
      rule: 'VDS pp. 41–44, 68 allows custom multi-purpose ship rooms, workshops, medical bays, cryo pods, and cargo garages to be totaled directly into internal hull volume, weight, cost, and auxiliary electrical load.',
      summary: 'Custom interior compartment or room module consuming hull volume, mass, credits, and optional power.',
      formula: 'Used Vol += qty × m³; Empty Mass += qty × kg; Cost += qty × Cr; Aux kW += qty × kW',
      effect: 'Lets ships carry full expedition, living, laboratory, or hanger facilities beyond standard seats and bunks.',
    };
  }
  if (low.includes('engine mount')) {
    return FIELD_TOOLTIPS['Engine mount position (visual)'];
  }
  // Useful category fallbacks for any remaining minor fields
  if (low.includes('av')) {
    return {
      rule: 'CORPS Armor Value (AV) subtracts directly from incoming weapon Damage Value (DV) on each hit facing (CORPS p. 47, VDS pp. 48–50).',
      summary: 'CORPS Armor Value protecting this facing or component.',
      formula: 'Units_10mm = AV / avPer10mm(TL); Mass = Units × 50 × matMass × Area (VDS pp. 48–50)',
      effect: 'Subtracts directly from incoming weapon DV; higher AV adds armor mass, thickness, and cost.',
    };
  }
  if (low.includes('tl') || low.includes('tech level')) return FIELD_TOOLTIPS['Tech Level'];
  if (low.includes('cost')) {
    return {
      rule: 'In CORPS/VDS (p. 112), Credits (Cr) track factory construction cost and retail markups across sales channels.',
      summary: 'Cost multiplier or budget parameter in standard CORPS Credits (Cr).',
      effect: 'Adjusts final purchase, manufacturing, or retail price.',
    };
  }
  if (low.includes('sensor') || low.includes('comms') || low.includes('ecm')) {
    return {
      rule: 'VDS pp. 86–87 & 153 rate electronic suites logarithmically: each +1 Rating requires ×16 mass and electrical power.',
      summary: 'Electronic warfare, communications, or detection suite rated per VDS pp. 86–87 & p. 153.',
      formula: 'Each +1 Rating scales mass & power ×16; 60° arc ×2, 360° arc ×4; Passive ×0.1 power / ×2 cost',
      effect: 'Determines detection range, sensor arc coverage, electrical load (kW), mass, and cost.',
    };
  }
  if (low.includes('crew') || low.includes('passenger') || low.includes('bunk') || low.includes('quarter') || low.includes('seat')) {
    return {
      rule: 'Every person aboard adds 80 kg body mass plus seating or berth volume (VDS pp. 42, 68–70). External motorcycle saddles take 0 m³ inside the hull.',
      summary: 'Personnel capacity and crew/passenger habitability spaces (VDS pp. 68–70, 152).',
      formula: '80 kg/person; Cocoon 0.5 m³, Bench 0.75 m³, Standard 1.0 m³, Spacious 1.5 m³',
      effect: 'Adds personnel mass, internal volume, and drives Climate Control & Life Support sizing.',
    };
  }
  if (low.includes('climate') || low.includes('life support') || low.includes('airlock') || low.includes('escape') || low.includes('disaster')) {
    return {
      rule: 'Habitability and survival equipment scales off total inhabited interior volume (seats + quarters + rooms, VDS pp. 71–72) and draws continuous auxiliary kW.',
      summary: 'Habitability, thermal regulation, and crew survival systems (VDS pp. 71–72, 152).',
      formula: 'Climate = InhabVol × (10/TL) × Lvl kg; LS = InhabVol × (20 or 40 / TL) kg; Power = 0.1 kW/kg',
      effect: 'Required for extreme climates, submarines, and vacuum spacecraft; draws auxiliary kW.',
    };
  }
  if (low.includes('wing') || low.includes('rotor')) {
    return {
      rule: 'Fixed wings must meet Minimum Lift Power to stay airborne and dictate Stall Speed and Runway length; helicopter rotors must generate ≥10 m/s² vertical lift to hover (VDS pp. 55–58).',
      summary: 'Aerodynamic lift surface or helicopter rotor configuration (VDS pp. 55–58).',
      formula: 'Min Lift kW = (Mass / WingArea) × atmoMult; Stall = √(√Mass / Area) × 50 m/s',
      effect: 'Controls stall speed, runway length, glide ratio, vertical hover lift, and wing skin mass.',
    };
  }
  if (low.includes('cargo') || low.includes('weapon') || low.includes('ammo') || low.includes('qw')) {
    return {
      rule: 'Internal cargo and onboard weaponry compete for enclosed hull volume and increase wet launch weight; external pylons use 0 internal volume at the cost of −1 streamlining (VDS pp. 68, 89–90).',
      summary: 'Payload mass, internal volume, or vehicle armament allocation (VDS pp. 89–90).',
      effect: 'Adds directly to loaded vehicle mass, internal volume budget, and total cost.',
    };
  }
  return null;
}
