import React from 'react';
import {
  ARMOR_LIMB_META,
  ARMOR_MATERIALS,
  ArmorConstruction,
  ArmorInput,
  ArmorLimbKey,
  ArmorMaterialKey,
  BUG_SEV_OPTS,
  BUILDING_WALLS,
  BugSeverityKey,
  BuildingInput,
  BuildingWallKey,
  ComputerAiInput,
  CraftPrecisionKey,
  CraftingInput,
  ExplosionInput,
  HOLE_FLOW_RATES,
  HoleSizeKey,
  PRECISION_OPTS,
  PowerPlantInput,
  QA_OPTS,
  SHIELD_TYPES,
  SOURCING_OPTS,
  ShieldTypeKey,
  SourcingModeKey,
  SystemSubTab,
  TIME_MOD_OPTS,
  TOOLS_QUALITY_OPTS,
  TestingRigorKey,
  TimeModKey,
  ToolsQualityKey,
  TrainInput,
  VehFacingKey,
  VehMediumKey,
  VehicleCombatInput,
  VehicleWeaponInput,
  WORK_ENV_OPTS,
  WorkEnvKey,
  isArmorLimbEnabled,
  resolveArmorMaterialDef,
} from '../engine/systemsMath';
import {
  FUEL_TYPES,
  FuelTypeKey,
  MATERIAL_CLASSES,
  MaterialClassKey,
  PLANT_TIERS,
  PlantTierKey,
  SPECIAL_PLANT_OPTS,
  SLOPE_OPTS,
  STREAMLINE_OPTS,
  SpecialPlantKey,
} from '../engine/vehicleMath';
import { CheckField, CollapsibleGroup, GroupHeader, MiniNumField, NumField, SelField } from './FormFields';

export const SYSTEM_SUB_TABS: { key: SystemSubTab; label: string }[] = [
  { key: 'armor', label: 'Armor & Personal' },
  { key: 'explosion', label: 'Explosions' },
  { key: 'veh_weapon', label: 'Veh. Weapons' },
  { key: 'veh_combat', label: 'Veh. Combat' },
  { key: 'crafting', label: 'Crafting & Bugs' },
  { key: 'power_plant', label: 'Power Plant' },
  { key: 'train', label: 'Trains & Rail' },
  { key: 'ai_comp', label: 'AI & Computers' },
  { key: 'building', label: 'Buildings AV' },
];

export const ExplosionForm: React.FC<{
  v: ExplosionInput;
  setV: React.Dispatch<React.SetStateAction<ExplosionInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof ExplosionInput>(k: K, val: ExplosionInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Explosive Charge & Warhead (CORPS p. 70 · 3G3 p. 24)" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <SelField
        label="Explosive compound"
        value={v.explosiveType}
        options={[
          ['black_powder', 'Black Powder (2 DV / 0.25kg)'],
          ['tnt', 'TNT / High Explosive (5 DV / 0.25kg, TL9+)'],
          ['pulverite', 'Pulverite (7 DV / 0.25kg, TL13+)'],
          ['custom_3g3', 'Custom TL Chemical (TL×135 J/g)'],
        ]}
        onChange={(x) => upd('explosiveType', x as ExplosionInput['explosiveType'])}
      />
      <NumField label="Explosive filler mass (kg)" value={v.massKg} onChange={(x) => upd('massKg', x)} step={0.05} min={0.001} />
      <NumField label="Warhead diameter (mm)" value={v.warheadDiaMm} onChange={(x) => upd('warheadDiaMm', x)} step={5} min={0} />
      <SelField
        label="Detonation medium"
        value={v.environment || 'air'}
        options={[
          ['air', 'Atmospheric Air (standard blast)'],
          ['underwater', 'Underwater / Liquid (×2 blast reach)'],
          ['vacuum', 'Vacuum / Space (contact blast only, dragless frags)'],
        ]}
        onChange={(x) => upd('environment', x as ExplosionInput['environment'])}
      />
      <SelField
        label="Fuse / trigger type"
        value={v.fuseType || 'timed'}
        options={[
          ['impact', 'Impact / Contact Fuse'],
          ['timed', 'Timed / Mechanical Delay Fuse'],
          ['proximity', 'Proximity / Radar / Pressure Fuse (TL10+)'],
          ['remote', 'Remote / Radio / Wire Detonator (TL9+)'],
        ]}
        onChange={(x) => upd('fuseType', x as ExplosionInput['fuseType'])}
      />
      <CheckField label="Smoke / chemical gas cloud mode" checked={v.smokeGasMode} onChange={(x) => upd('smokeGasMode', x)} />

      {!v.smokeGasMode && (
        <>
          <GroupHeader title="Blast Geometry & Reflection" />
          <CheckField label="Tamped / directional (×2 target, ×0.5 else)" checked={v.tamped} onChange={(x) => upd('tamped', x)} />
          <SelField
            label="Enclosing walls (blast reflection)"
            value={v.enclosedWalls}
            options={[
              [0, '0 — Open air'],
              [1, '1 — Single wall / ground'],
              [2, '2+ — Enclosed room / trench (+1 DV/step)'],
            ]}
            onChange={(x) => upd('enclosedWalls', +x)}
          />
          <SelField
            label="Target body armor coverage"
            value={v.targetArmor}
            options={[
              ['none', 'Unarmored (full blast DV)'],
              ['torso', 'Torso armor only (×0.25 AV vs blast)'],
              ['full', 'Full-body armor (×0.50 AV vs blast)'],
            ]}
            onChange={(x) => upd('targetArmor', x as ExplosionInput['targetArmor'])}
          />

          <GroupHeader title="Specialized Warheads (3G3 pp. 24–25)" />
          <CheckField label="Shaped charge / HEAT jet" checked={v.shapedCharge} onChange={(x) => upd('shapedCharge', x)} />
          <CheckField label="Self-forging warhead / EFP (TL11+)" checked={v.selfForging} onChange={(x) => upd('selfForging', x)} />
          <CheckField label="Fragmentation casing" checked={v.fragEnabled} onChange={(x) => upd('fragEnabled', x)} />
          {v.fragEnabled && (
            <SelField
              label="Fragment size (mm)"
              value={v.fragSizeMm}
              options={[
                [2, '2 mm (2,500 base frags — high density)'],
                [4, '4 mm (700 base frags — std grenade)'],
                [6, '6 mm (300 base frags — heavy frag)'],
                [8, '8 mm (150 base frags — mortar / shell)'],
                [10, '10 mm (100 base frags — heavy shell)'],
              ]}
              onChange={(x) => upd('fragSizeMm', +x as ExplosionInput['fragSizeMm'])}
            />
          )}
        </>
      )}
    </div>
  );
};

export const VehicleWeaponForm: React.FC<{
  v: VehicleWeaponInput;
  setV: React.Dispatch<React.SetStateAction<VehicleWeaponInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof VehicleWeaponInput>(k: K, val: VehicleWeaponInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const isEnergy = v.kind === 'laser' || v.kind === 'railgun' || v.kind === 'pb';
  const isRocket = v.kind === 'rocket' || v.kind === 'rocket_salvo';

  return (
    <div>
      <GroupHeader title="VDS Vehicle Weapon Core (VDS pp. 89–90)" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <SelField
        label="Weapon type"
        value={v.kind}
        options={[
          ['conv', 'Conventional Direct-Fire (×1 vol)'],
          ['siege', 'Siege / Artillery / Mortar (×2 vol)'],
          ['laser', 'Laser Cannon (×2 vol, DV²×10 W)'],
          ['railgun', 'Railgun / Coilgun (×1 vol, DV²×10 W)'],
          ['pb', 'Particle Beam (×2 vol, TL12+)'],
          ['rocket', 'Single Rocket / Missile (×4 vol)'],
          ['rocket_salvo', 'Rocket Salvo Rack / Pod (×8 vol)'],
        ]}
        onChange={(x) => upd('kind', x as VehicleWeaponInput['kind'])}
      />
      <NumField label="CORPS Damage Value (DV)" value={v.dv} onChange={(x) => upd('dv', x)} min={1} />
      <NumField label="CORPS Range Mod (RM)" value={v.rm} onChange={(x) => upd('rm', x)} min={0} />
      <NumField label="Rate of Fire (shots/sec)" value={v.rof} onChange={(x) => upd('rof', x)} step={0.2} min={0.05} />
      <NumField label="Reload time (turns)" value={v.reloadTurns} onChange={(x) => upd('reloadTurns', x)} step={0.5} min={0.1} />

      <GroupHeader title="Mount, Fire-Control & Ammunition" />
      <SelField
        label="Weapon mount type"
        value={v.mountType || (v.hardpoint ? 'hardpoint' : 'fixed')}
        options={[
          ['fixed', 'Fixed / Hull Mount (0% extra mass)'],
          ['pintle', 'Pintle / Flexible Swivel (+10% mass, 180° arc)'],
          ['turret', 'Powered 360° Turret (+25% mass, ×1.5 Cr)'],
          ['hardpoint', 'External Hardpoint / Pylon (+14% mass, 0 int vol)'],
        ]}
        onChange={(x) => {
          const mt = x as VehicleWeaponInput['mountType'];
          setV((prev) => ({ ...prev, mountType: mt, hardpoint: mt === 'hardpoint' }));
        }}
      />
      <NumField label="Mount count (linked barrels)" value={v.count} onChange={(x) => upd('count', x)} min={1} />
      <NumField
        label={isEnergy && v.kind !== 'railgun' ? 'Stored pulse shots (per gun)' : 'Ammo / rockets (per gun)'}
        value={v.ammoShots}
        onChange={(x) => upd('ammoShots', x)}
        step={10}
        min={0}
      />
      {(v.mountType === 'turret') && (
        <NumField
          label="Turret traverse speed doublings (0–4, VDS p. 52)"
          value={v.turretSpeedDoublings || 0}
          onChange={(x) => upd('turretSpeedDoublings', Math.max(0, Math.min(4, Math.round(x))))}
          min={0}
          max={4}
        />
      )}
      <CheckField label="Gyro-stabilized mount (+15% mass, fires on the move)" checked={Boolean(v.stabilized)} onChange={(x) => upd('stabilized', x)} />
      {!isEnergy && (
        <CheckField label="Autoloader / mechanical feed (+20% mass, ½ reload)" checked={Boolean(v.autoloader)} onChange={(x) => upd('autoloader', x)} />
      )}
      {isRocket && (
        <CheckField label="Guided / seeker missile (×3 ammo Cr, +25% RM)" checked={Boolean(v.guidedMissile)} onChange={(x) => upd('guidedMissile', x)} />
      )}
      <CheckField label="Indirect fire / artillery dispersion table (VDS p. 93)" checked={Boolean(v.indirectFire)} onChange={(x) => upd('indirectFire', x)} />
      {isEnergy && (
        <CheckField
          label="High-density storage bank (TL13+)"
          checked={v.highDensityBank}
          onChange={(x) => upd('highDensityBank', x)}
        />
      )}
    </div>
  );
};

export const CraftingForm: React.FC<{
  v: CraftingInput;
  setV: React.Dispatch<React.SetStateAction<CraftingInput>>;
  attachedBugCount?: number;
}> = ({ v, setV, attachedBugCount = 0 }) => {
  const upd = <K extends keyof CraftingInput>(k: K, val: CraftingInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const activeSource: SourcingModeKey = v.sourcingMode || (v.partiallyPrepared ? 'kit' : 'cots');

  return (
    <div>
      <GroupHeader title="Item & Engineering Scope (VDS pp. 107–108)" />
      <NumField label="Item Tech Level (1–19)" value={v.itemTl} onChange={(x) => upd('itemTl', x)} min={1} max={19} />
      <NumField label="Workshop / Tech TL (1–19)" value={v.techTl} onChange={(x) => upd('techTl', x)} min={1} max={19} />
      <NumField label="Item / Component mass (kg)" value={v.massKg} onChange={(x) => upd('massKg', x)} step={10} min={0.1} />
      <SelField
        label="Project phase"
        value={v.phase}
        options={[
          ['both', 'Design + Construction (full program)'],
          ['blueprint', 'Blueprint / Engineering Design only'],
          ['build', 'Construction / Fabrication only'],
          ['repair', 'Field / Workshop Repair & Debug'],
        ]}
        onChange={(x) => upd('phase', x as CraftingInput['phase'])}
      />
      <SelField
        label="Mechanical complexity"
        value={v.complexity}
        options={[
          ['non_mech', 'Non-mechanical / Static (×0.5 Size)'],
          ['normal', 'Normal mechanical / weapon (×1.0 Size)'],
          ['complex', 'Complex / multi-system (×2.0 Size)'],
        ]}
        onChange={(x) => upd('complexity', x as CraftingInput['complexity'])}
      />
      <CheckField label="Cutting-edge / frontier tech (×2 Size)" checked={v.cuttingEdge} onChange={(x) => upd('cuttingEdge', x)} />

      <GroupHeader title="Parts Sourcing, From-Scratch & Quality (VDS pp. 107–109)" />
      <SelField
        label="Parts & materials sourcing"
        value={activeSource}
        options={SOURCING_OPTS.map((s) => [s.id, s.label])}
        onChange={(x) => {
          const mode = x as SourcingModeKey;
          setV((prev) => ({
            ...prev,
            sourcingMode: mode,
            partiallyPrepared: mode === 'kit',
          }));
        }}
      />
      <SelField
        label="Blueprint / schematic status"
        value={v.blueprintStatus || 'verified'}
        options={[
          ['verified', 'Verified Blueprints (+0 Diff, ×1.0 time)'],
          ['copy_existing', 'Reverse-Engineering Sample (+1 Diff, ×1.5 des / ×1.25 bld)'],
          ['none', 'No Blueprints / Invent from Scratch (+2 Des / +3 Bld, ×2.0/×1.75 time)'],
        ]}
        onChange={(x) => upd('blueprintStatus', x as CraftingInput['blueprintStatus'])}
      />
      <SelField
        label="Craftsmanship / tolerance"
        value={v.craftPrecision || 'standard'}
        options={PRECISION_OPTS.map((p) => [p.id, p.label])}
        onChange={(x) => upd('craftPrecision', x as CraftPrecisionKey)}
      />
      <SelField
        label="Testing & QA rigor"
        value={v.testingRigor || 'basic'}
        options={QA_OPTS.map((q) => [q.id, q.label])}
        onChange={(x) => upd('testingRigor', x as TestingRigorKey)}
      />

      <GroupHeader title="Time, Tools, Environment & Crew (CORPS p. 25)" />
      <SelField
        label="Time modifier (rush vs careful)"
        value={v.timeMod || 'normal'}
        options={TIME_MOD_OPTS.map((t) => [t.id, t.label])}
        onChange={(x) => upd('timeMod', x as TimeModKey)}
      />
      <SelField
        label="Tools & workshop quality"
        value={v.toolsQuality || 'standard'}
        options={TOOLS_QUALITY_OPTS.map((t) => [t.id, t.label])}
        onChange={(x) => upd('toolsQuality', x as ToolsQualityKey)}
      />
      <SelField
        label="Working environment"
        value={v.workEnv || 'normal'}
        options={WORK_ENV_OPTS.map((e) => [e.id, e.label])}
        onChange={(x) => upd('workEnv', x as WorkEnvKey)}
      />
      <NumField label="Team size (specialists)" value={v.teamSize} onChange={(x) => upd('teamSize', x)} min={1} />
      <SelField
        label="Staff quality"
        value={v.staffQuality}
        options={[
          ['high', 'High quality (−1 Diff, ×0.85 time)'],
          ['avg', 'Average (+0 Diff, ×1.0 time)'],
          ['marginal', 'Marginal (+1 Diff, ×1.35 time)'],
          ['incompetent', 'Incompetent (+2 Diff, ×2.0 time)'],
        ]}
        onChange={(x) => upd('staffQuality', x as CraftingInput['staffQuality'])}
      />
      <SelField
        label="Program budget"
        value={v.budgetLevel}
        options={[
          ['quarter', '1/4 Budget (+2 Diff, ×1.5 time)'],
          ['half', '1/2 Budget (+1 Diff, ×1.2 time)'],
          ['normal', 'Normal (+0 Diff)'],
          ['2x4x', '2×–4× Budget (−1 Diff)'],
          ['5x9x', '5×–9× Budget (−2 Diff)'],
        ]}
        onChange={(x) => upd('budgetLevel', x as CraftingInput['budgetLevel'])}
      />
      <CheckField label="Complementary skills (−1 Diff)" checked={v.complementarySkills} onChange={(x) => upd('complementarySkills', x)} />

      <GroupHeader title="Bug Prediction & Debugging (VDS pp. 109–113)" />
      <NumField label="Technician / engineer skill" value={v.techSkill ?? 6} onChange={(x) => upd('techSkill', x)} min={1} />
      <NumField
        label={attachedBugCount > 0 ? `Manual bug count (using ${attachedBugCount} attached)` : 'Bugs to debug (0–50)'}
        value={v.bugCount ?? 1}
        onChange={(x) => upd('bugCount', x)}
        min={0}
        max={50}
      />
      <SelField
        label="Primary bug severity"
        value={v.bugSeverity || 'moderate'}
        options={BUG_SEV_OPTS.map((s) => [s.id, s.label])}
        onChange={(x) => upd('bugSeverity', x as BugSeverityKey)}
      />

      <CollapsibleGroup title="Production Batch, Markup, Warranties & Retrofit (pp. 112–113)" defaultOpen={false}>
        <NumField label="Base component cost (Cr)" value={v.baseCostCr} onChange={(x) => upd('baseCostCr', x)} step={500} min={0} />
        <NumField label="Production batch size (units)" value={v.batchSize || 1} onChange={(x) => upd('batchSize', x)} min={1} />
        <CheckField label="One-off prototype (×100 cost)" checked={v.prototype} onChange={(x) => upd('prototype', x)} />
        <CheckField label="Modular construction (×1.5 Cr, ½ debug/repair time)" checked={v.modular} onChange={(x) => upd('modular', x)} />
        <NumField label="Sales distribution steps (+30% ea)" value={v.salesSteps} onChange={(x) => upd('salesSteps', x)} min={0} max={10} />
        <NumField label="Maintenance cost (Cr/interval)" value={v.maintCostCr} onChange={(x) => upd('maintCostCr', x)} step={50} min={0} />
        <NumField label="Base maint interval (hours)" value={v.maintIntervalHr} onChange={(x) => upd('maintIntervalHr', x)} step={25} min={1} />
        <NumField label="Warranty length (maint intervals)" value={v.warrantyIntervals} onChange={(x) => upd('warrantyIntervals', x)} step={0.5} min={0.5} />
        <NumField label="Retrofit power doublings (0–5)" value={v.retrofitPowerDoublings} onChange={(x) => upd('retrofitPowerDoublings', x)} min={0} max={5} />
      </CollapsibleGroup>
    </div>
  );
};

export const PowerPlantForm: React.FC<{
  v: PowerPlantInput;
  setV: React.Dispatch<React.SetStateAction<PowerPlantInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof PowerPlantInput>(k: K, val: PowerPlantInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Standalone Power Plant Core (VDS pp. 13–25)" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <SelField
        label="Power plant tier"
        value={v.plantTier}
        options={PLANT_TIERS.map((p) => [p.id, p.label])}
        onChange={(x) => upd('plantTier', x as PlantTierKey)}
      />
      <SelField
        label="Special plant / energy"
        value={v.specialPlant}
        options={SPECIAL_PLANT_OPTS.map((s) => [s.id, s.label])}
        onChange={(x) => {
          const sp = x as SpecialPlantKey;
          setV((prev) => ({
            ...prev,
            specialPlant: sp,
            plantTier:
              (sp === 'fission' || sp === 'fusion' || sp === 'antimatter') && prev.plantTier === 'biologic'
                ? 'normal'
                : prev.plantTier,
            fuelType:
              sp === 'fission'
                ? 'ext_dangerous'
                : sp === 'fusion'
                  ? 'exotic'
                  : sp === 'antimatter'
                    ? 'suicidal'
                    : prev.fuelType,
            radShielded: sp === 'fission' || sp === 'fusion' || sp === 'antimatter' ? true : prev.radShielded,
          }));
        }}
      />
      <SelField
        label="Fuel grade"
        value={v.fuelType}
        options={FUEL_TYPES.map((f) => [f.id, f.label])}
        onChange={(x) => upd('fuelType', x as FuelTypeKey)}
      />
      <NumField label="Output power per unit (kW)" value={v.outputKw} onChange={(x) => upd('outputKw', x)} step={50} min={0.1} />
      <NumField label="Parallel / redundant units (1–12)" value={v.plantCount || 1} onChange={(x) => upd('plantCount', x)} min={1} max={12} />
      <SelField
        label="Throttle operating regime (VDS p. 14)"
        value={v.throttle || 'full'}
        options={[
          ['full', 'Full Power (100% kW / 100% fuel)'],
          ['cruise', 'Cruise (80% kW / 70% fuel / ×2 maint)'],
          ['trolling', 'Trolling (40% kW / 30% fuel / ×4 maint)'],
          ['maint', 'Maintenance / Idle (10% kW / 5% fuel)'],
        ]}
        onChange={(x) => upd('throttle', x as PowerPlantInput['throttle'])}
      />
      {v.specialPlant === 'magic' && (
        <NumField label="Magic core POW (output = POW² kW, VDS p. 22)" value={v.magicPow ?? 10} onChange={(x) => upd('magicPow', x)} min={1} max={100} />
      )}
      <NumField label="Fuel endurance (hours)" value={v.enduranceH} onChange={(x) => upd('enduranceH', x)} step={1} min={0} />
      <NumField label="Durability steps (−3 to +3)" value={v.durabilityShift} onChange={(x) => upd('durabilityShift', x)} min={-3} max={3} />
      <CheckField label="Boost (+1 tier output, ×1.5 Cr)" checked={v.boost} onChange={(x) => upd('boost', x)} />
      <CheckField label="Tweak (+1 TL output, ×1.5 Cr)" checked={v.tweak} onChange={(x) => upd('tweak', x)} />
      <CheckField label="Cramped plant (2000 kg/m³)" checked={v.cramped} onChange={(x) => upd('cramped', x)} />
      <CheckField label="Stored Oxygen / LOX (×2 fuel mass for space/sub, p. 15)" checked={Boolean(v.storedOxygen)} onChange={(x) => upd('storedOxygen', x)} />
      <CheckField label="Multi-fuel burn (25% lower grade / 75% selected, p. 15)" checked={Boolean(v.multiFuel)} onChange={(x) => upd('multiFuel', x)} />
      <CheckField label="Radiation / biological shielding (+20% mass, +25% Cr)" checked={Boolean(v.radShielded)} onChange={(x) => upd('radShielded', x)} />

      <GroupHeader title="Generator, Cooling & Energy Storage (pp. 16, 23–28)" />
      <CheckField label="Add electrical generator (25/TL kg/kW, ×0.8)" checked={v.addGenerator} onChange={(x) => upd('addGenerator', x)} />
      <CheckField label="Exported grid power (×0.2 local waste heat)" checked={v.exportedPower} onChange={(x) => upd('exportedPower', x)} />
      <SelField
        label="Cooling environment"
        value={v.coolingEnv}
        options={[
          ['air', 'Atmospheric Air (convection)'],
          ['water', 'Water / Liquid Cooling'],
          ['vacuum', 'Vacuum / Space (radiator panels)'],
        ]}
        onChange={(x) => upd('coolingEnv', x as PowerPlantInput['coolingEnv'])}
      />
      {v.coolingEnv !== 'vacuum' && (
        <SelField
          label="Airflow / coolant velocity"
          value={v.coolingVel}
          options={[
            ['stationary', 'Stationary / Static'],
            ['low', 'Low speed'],
            ['med', 'Medium speed'],
            ['high', 'High speed'],
          ]}
          onChange={(x) => upd('coolingVel', x as PowerPlantInput['coolingVel'])}
        />
      )}
      <NumField label="Thermal heat sink mass (kg)" value={v.heatSinkKg} onChange={(x) => upd('heatSinkKg', x)} step={50} min={0} />
      <CheckField label="Ejected-mass / open-cycle cooling" checked={v.ejectedMassCool} onChange={(x) => upd('ejectedMassCool', x)} />
      <NumField label="Fast-discharge pulse bank (kJ)" value={v.storagePulseKj} onChange={(x) => upd('storagePulseKj', x)} step={100} min={0} />
      {v.storagePulseKj > 0 && (
        <CheckField label="High-density storage bank (TL13+)" checked={v.highDensityBank} onChange={(x) => upd('highDensityBank', x)} />
      )}
    </div>
  );
};

export const TrainForm: React.FC<{
  v: TrainInput;
  setV: React.Dispatch<React.SetStateAction<TrainInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof TrainInput>(k: K, val: TrainInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Locomotive & Consist (VDS p. 34)" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <NumField label="Locomotive power (kW)" value={v.locoPowerKw} onChange={(x) => upd('locoPowerKw', x)} step={100} min={10} />
      <NumField label="Locomotive mass (metric tons)" value={v.locoMassTons} onChange={(x) => upd('locoMassTons', x)} step={5} min={1} />
      <NumField label="Locomotive length (m)" value={v.locoLengthM} onChange={(x) => upd('locoLengthM', x)} step={1} min={2} />
      <NumField label="Towed railcar count" value={v.carCount} onChange={(x) => upd('carCount', x)} min={0} />
      {v.carCount > 0 && (
        <>
          <NumField label="Each railcar mass (tons)" value={v.carMassTons} onChange={(x) => upd('carMassTons', x)} step={5} min={1} />
          <NumField label="Each railcar length (m)" value={v.carLengthM} onChange={(x) => upd('carLengthM', x)} step={1} min={2} />
          <CheckField label="Towed cars have rated rail PT / bogies" checked={v.towedCarsHavePt} onChange={(x) => upd('towedCarsHavePt', x)} />
        </>
      )}
      <SelField
        label="Streamlining"
        value={v.streamline}
        options={STREAMLINE_OPTS.map((s) => [s.id, s.label])}
        onChange={(x) => upd('streamline', +x)}
      />
      <NumField label="Route hill climb grade (%)" value={v.gradePct || 0} onChange={(x) => upd('gradePct', x)} step={0.5} min={0} max={12} />
      <CheckField label="Electromagnetic / regenerative track brakes (+1.5 m/s²)" checked={Boolean(v.magBrakes)} onChange={(x) => upd('magBrakes', x)} />

      <GroupHeader title="Track / Rail Engineering (VDS p. 34)" />
      <NumField label="Track design speed m/s (0 = top)" value={v.maxDesignSpeedMs} onChange={(x) => upd('maxDesignSpeedMs', x)} step={2} min={0} />
      <NumField label="Total route distance (km)" value={v.routeKm} onChange={(x) => upd('routeKm', x)} step={10} min={0.1} />
      <SelField
        label="Route terrain civil engineering"
        value={v.terrainClass || 'flat'}
        options={[
          ['flat', 'Flat / Plains (×1.0 track cost)'],
          ['hills', 'Rolling Hills / Bridges (×1.5 track cost)'],
          ['mountain', 'Mountain Passes / Viaducts (×3.0 track cost)'],
          ['tunnel', 'Bored Tunnel / Underground (×6.0 track cost)'],
        ]}
        onChange={(x) => upd('terrainClass', x as TrainInput['terrainClass'])}
      />
      <CheckField label="Electrified third-rail / catenary (×5 Cr)" checked={v.electrifiedRail} onChange={(x) => upd('electrifiedRail', x)} />
      <CheckField label="Monorail guideway beam (×1.5 Cr)" checked={v.monorail} onChange={(x) => upd('monorail', x)} />
    </div>
  );
};

export const ComputerAiForm: React.FC<{
  v: ComputerAiInput;
  setV: React.Dispatch<React.SetStateAction<ComputerAiInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof ComputerAiInput>(k: K, val: ComputerAiInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Computer & AI Hardware Core (VDS pp. 74–76)" />
      <NumField label="Tech Level (9–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <NumField label="Base Computer Rating (0–11)" value={v.baseRating} onChange={(x) => upd('baseRating', x)} min={0} max={11} />
      <SelField
        label="Linked cluster size"
        value={v.linkedCluster}
        options={[
          [1, '1× Single Computer (+0 Rating)'],
          [10, '10× Linked Cluster (+1 Rating)'],
          [100, '100× Linked Mainframe (+2 Rating)'],
        ]}
        onChange={(x) => upd('linkedCluster', +x as 1 | 10 | 100)}
      />
      <CheckField label="Specialized architecture (+1 Eff. Rating)" checked={v.specialized} onChange={(x) => upd('specialized', x)} />
      <CheckField label="Portable / miniaturized (×0.5 mass, ×4 Cr)" checked={v.portable} onChange={(x) => upd('portable', x)} />
      <CheckField label="Artificial Intelligence (AWR = R−2, SP = AWR³)" checked={v.isAi} onChange={(x) => {
        setV((prev) => ({
          ...prev,
          isAi: x,
          softwareMode: x ? (prev.softwareMode === 'emulated' ? 'emulated' : 'ai_core') : 'utility',
        }));
      }} />

      <GroupHeader title="Software Architecture, Skills & Safeguards" />
      <SelField
        label="Software / mind class"
        value={v.softwareMode || (v.isAi ? 'ai_core' : 'utility')}
        options={
          v.isAi
            ? [
                ['ai_core', 'Sentient AI Core (×10 base software Cr)'],
                ['emulated', 'Uploaded / Emulated Mind (TL15+, ×25 Cr)'],
              ]
            : [
                ['utility', 'Standard Utility / OS Software (×1 Cr)'],
                ['expert', 'Dedicated Expert System / Tactical Suite (×3 Cr)'],
              ]
        }
        onChange={(x) => upd('softwareMode', x as ComputerAiInput['softwareMode'])}
      />
      <NumField label="Offline skill library (stored SP)" value={v.storedSkillSp ?? 0} onChange={(x) => upd('storedSkillSp', x)} step={25} min={0} />
      {v.isAi && (
        <SelField
          label="Behavioral / ethics locks"
          value={v.ethicsLocks || 'ethical_locks'}
          options={[
            ['unrestricted', 'Unrestricted (Full autonomy, ×1.0 Cr)'],
            ['ethical_locks', 'Ethical / Asimov Safeguards (×1.2 Cr)'],
            ['hardwired_obedient', 'Hardwired Obedience Firmware (×1.5 Cr)'],
          ]}
          onChange={(x) => upd('ethicsLocks', x as ComputerAiInput['ethicsLocks'])}
        />
      )}

      <CollapsibleGroup title="Hardening, Redundancy, Cooling, UPS & Robotics" defaultOpen={false}>
        <SelField
          label="Redundant fail-safe cores"
          value={v.redundantCores || 1}
          options={[
            [1, 'Simplex (1× core)'],
            [2, 'Dual Hot-Standby (2× cores, +1 Cyber Diff)'],
            [3, 'Triple Voting Fault-Tolerant (3× cores, +2 Cyber Diff)'],
          ]}
          onChange={(x) => upd('redundantCores', +x as 1 | 2 | 3)}
        />
        <CheckField label="EMP & Radiation Hardened (+20% mass, ×2 HW Cr, +2 Cyber Diff)" checked={Boolean(v.radHardened)} onChange={(x) => upd('radHardened', x)} />
        <SelField
          label="Cooling environment"
          value={v.coolingEnv || 'air'}
          options={[
            ['air', 'Atmospheric Air Cooling'],
            ['water', 'Liquid / Cryo Loop Cooling'],
            ['vacuum', 'Space / Vacuum Radiators'],
          ]}
          onChange={(x) => upd('coolingEnv', x as ComputerAiInput['coolingEnv'])}
        />
        <NumField label="UPS battery backup (hours)" value={v.upsBackupHr ?? 0} onChange={(x) => upd('upsBackupHr', x)} step={1} min={0} />
        <NumField label="Manipulator arms mass (kg)" value={v.manipulatorKg} onChange={(x) => upd('manipulatorKg', x)} step={5} min={0} />
      </CollapsibleGroup>

      <CollapsibleGroup title="Software / AI Dev Schedule & Time/Tools Modifiers (VDS pp. 74, 107–111)" defaultOpen={true}>
        <SelField
          label="Time modifier (rush vs careful)"
          value={v.timeMod || 'normal'}
          options={TIME_MOD_OPTS.map((t) => [t.id, t.label])}
          onChange={(x) => upd('timeMod', x as TimeModKey)}
        />
        <SelField
          label="Dev tools / compiler / neural rigs"
          value={v.toolsQuality || 'standard'}
          options={TOOLS_QUALITY_OPTS.map((t) => [t.id, t.label])}
          onChange={(x) => upd('toolsQuality', x as ToolsQualityKey)}
        />
        <SelField
          label="Development environment"
          value={v.workEnv || 'normal'}
          options={WORK_ENV_OPTS.map((e) => [e.id, e.label])}
          onChange={(x) => upd('workEnv', x as WorkEnvKey)}
        />
        <NumField label="Engineering / coding team size" value={v.devTeamSize || 1} onChange={(x) => upd('devTeamSize', x)} min={1} />
        <SelField
          label="Programmer / AI researcher quality"
          value={v.staffQuality || 'avg'}
          options={[
            ['high', 'High quality (−1 Diff)'],
            ['avg', 'Average (+0 Diff)'],
            ['marginal', 'Marginal (+1 Diff)'],
            ['incompetent', 'Incompetent (+2 Diff)'],
          ]}
          onChange={(x) => upd('staffQuality', x as ComputerAiInput['staffQuality'])}
        />
        <SelField
          label="Software R&D budget"
          value={v.budgetLevel || 'normal'}
          options={[
            ['quarter', '1/4 Budget (+2 Diff)'],
            ['half', '1/2 Budget (+1 Diff)'],
            ['normal', 'Normal (+0 Diff)'],
            ['2x4x', '2×–4× Budget (−1 Diff)'],
            ['5x9x', '5×–9× Budget (−2 Diff)'],
          ]}
          onChange={(x) => upd('budgetLevel', x as ComputerAiInput['budgetLevel'])}
        />
        <CheckField label="Complementary skills (CS + Neural/Domain)" checked={v.complementarySkills !== false} onChange={(x) => upd('complementarySkills', x)} />
      </CollapsibleGroup>
    </div>
  );
};

export const BuildingForm: React.FC<{
  v: BuildingInput;
  setV: React.Dispatch<React.SetStateAction<BuildingInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof BuildingInput>(k: K, val: BuildingInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Static Building / Fortification (VDS p. 101 · CORPS p. 47)" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <NumField label="Building length (m)" value={v.lengthM} onChange={(x) => upd('lengthM', x)} step={1} min={1} />
      <NumField label="Building width (m)" value={v.widthM} onChange={(x) => upd('widthM', x)} step={1} min={1} />
      <NumField label="Building height (m)" value={v.heightM} onChange={(x) => upd('heightM', x)} step={0.5} min={2} />
      <NumField label="Number of floors / levels" value={v.floors} onChange={(x) => upd('floors', x)} min={1} />

      <GroupHeader title="Walls, Foundation, Doors & Cover AV" />
      <SelField
        label="Wall construction / cover AV"
        value={v.wallType}
        options={BUILDING_WALLS.map((w) => [w.id, w.label])}
        onChange={(x) => upd('wallType', x as BuildingWallKey)}
      />
      {v.wallType === 'vds_armor' && (
        <>
          <NumField label="Custom wall Armor Value (AV)" value={v.customWallAv} onChange={(x) => upd('customWallAv', x)} step={5} min={1} />
          <SelField
            label="Fortified wall material"
            value={v.wallMat}
            options={MATERIAL_CLASSES.map((m) => [m.id, m.label])}
            onChange={(x) => upd('wallMat', x as MaterialClassKey)}
          />
        </>
      )}
      <NumField label="Roof AV (0 = same as wall)" value={v.roofAv} onChange={(x) => upd('roofAv', x)} step={5} min={0} />
      <SelField
        label="Foundation / earthwork"
        value={v.foundation || 'surface'}
        options={[
          ['surface', 'Surface Foundation (+0 AV, ×1.0 Cr)'],
          ['bermed', 'Earth-Bermed (+10 Wall AV, ×1.35 Cr)'],
          ['underground', 'Underground Bunker (+40 Wall/Roof AV, ×2.0 Cr)'],
        ]}
        onChange={(x) => upd('foundation', x as BuildingInput['foundation'])}
      />
      <SelField
        label="Entry doors & shutters"
        value={v.doorType || 'standard'}
        options={[
          ['standard', 'Standard Wood / Glass (AV 3)'],
          ['reinforced', 'Reinforced Security Steel (AV 12+)'],
          ['blast_door', 'Armored Blast Door (Full Wall AV)'],
        ]}
        onChange={(x) => upd('doorType', x as BuildingInput['doorType'])}
      />

      <GroupHeader title="Bunker Sealing, HVAC, Life Support & Backup Power" />
      <CheckField label="Sealed habitat / CBRN bunker" checked={v.sealedHabitat} onChange={(x) => upd('sealedHabitat', x)} />
      <SelField
        label="Facility HVAC / climate control"
        value={v.climateLvl ?? 1}
        options={[
          [0, 'None'],
          [1, 'Standard HVAC (±20°C)'],
          [2, 'Harsh Environment (±40°C)'],
          [3, 'Orbital / Vacuum Thermal (±60°C)'],
        ]}
        onChange={(x) => upd('climateLvl', +x)}
      />
      <NumField label="Life support capacity (people)" value={v.lifeSupportPeople} onChange={(x) => upd('lifeSupportPeople', x)} min={0} />
      <NumField label="Backup power generator (kW)" value={v.backupGenKw} onChange={(x) => upd('backupGenKw', x)} step={10} min={0} />

      <CollapsibleGroup title="Construction Schedule & Time/Tools Modifiers (VDS p. 107)" defaultOpen={false}>
        <NumField label="Construction crew size" value={v.crewSize || 12} onChange={(x) => upd('crewSize', x)} min={1} />
        <SelField
          label="Time modifier (rush vs careful)"
          value={v.timeMod || 'normal'}
          options={TIME_MOD_OPTS.map((t) => [t.id, t.label])}
          onChange={(x) => upd('timeMod', x as TimeModKey)}
        />
        <SelField
          label="Construction equipment / tools"
          value={v.toolsQuality || 'standard'}
          options={TOOLS_QUALITY_OPTS.map((t) => [t.id, t.label])}
          onChange={(x) => upd('toolsQuality', x as ToolsQualityKey)}
        />
      </CollapsibleGroup>
    </div>
  );
};

export const ArmorForm: React.FC<{
  v: ArmorInput;
  setV: React.Dispatch<React.SetStateAction<ArmorInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof ArmorInput>(k: K, val: ArmorInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const setAllLocations = (av: number) =>
    setV((prev) => ({
      ...prev,
      avHead: av,
      avTorso: av,
      avArms: av,
      avHands: av,
      avLegs: av,
      avFeet: av,
    }));

  const isSplit = v.protectionMode === 'split';
  const resolvedMat = resolveArmorMaterialDef(v.material);

  const setAllSplit = (soak: number, bt: number) =>
    setV((prev) => ({
      ...prev,
      soakHead: soak, btHead: bt,
      soakTorso: soak, btTorso: bt,
      soakArms: soak, btArms: bt,
      soakHands: soak, btHands: bt,
      soakLegs: soak, btLegs: bt,
      soakFeet: soak, btFeet: bt,
    }));

  const toggleLimb = (limb: ArmorLimbKey) => {
    setV((prev) => {
      const current = isArmorLimbEnabled(prev, limb);
      return {
        ...prev,
        coveredLimbs: {
          ...(prev.coveredLimbs || {}),
          [limb]: !current,
        },
      };
    });
  };

  const setLimbPreset = (enabledSet: ArmorLimbKey[]) => {
    const next: Partial<Record<ArmorLimbKey, boolean>> = {};
    for (const lm of ARMOR_LIMB_META) {
      next[lm.key] = enabledSet.includes(lm.key);
    }
    upd('coveredLimbs', next);
  };

  return (
    <div>
      <GroupHeader title="Armor, Shield, Clothing & Material (CORPS pp. 64–66, 83)" />
      <SelField
        label="Armor / Shield / Clothing mode"
        value={v.mode}
        options={[
          ['personal', 'Personal Body Armor / Clothing / Suit (Per-Limb)'],
          ['shield', 'Medieval / Modern Shield (+Block/Parry Bonus)'],
          ['panel', 'Standalone Armor Plate / Wall Panel'],
        ]}
        onChange={(x) => {
          const nextMode = x as ArmorInput['mode'];
          if (nextMode === 'shield') {
            const def = SHIELD_TYPES.find((s) => s.id === (v.shieldType || 'heater')) || SHIELD_TYPES[2];
            setV((prev) => ({
              ...prev,
              mode: 'shield',
              shieldType: prev.shieldType || def.id,
              shieldBlockBonus: prev.shieldBlockBonus || def.blockBonus,
              panelAreaM2: prev.panelAreaM2 || def.defaultAreaM2,
              panelAv: prev.panelAv || def.defaultAv,
            }));
          } else {
            upd('mode', nextMode);
          }
        }}
      />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <SelField
        label="Armor / Shield material"
        value={resolvedMat.id}
        options={ARMOR_MATERIALS.map((m) => [m.id, m.label])}
        onChange={(x) => upd('material', x as ArmorMaterialKey)}
      />
      <NumField label="Outdated armor TL offset (−5 to 0)" value={v.tlOffset} onChange={(x) => upd('tlOffset', x)} min={-5} max={0} />
      <SelField
        label="Construction / Apparel type"
        value={v.construction}
        options={[
          ['soft', 'Flexible Ballistic Weave (Kevlar / Aramid, TL9+, ×1.5 Cr)'],
          ['rigid', 'Rigid Plate / Wood / Composite Shell (full AV vs all damage)'],
          ['scale_lamellar', 'Scale / Lamellar / Brigandine (TL3+, ×0.92 mass)'],
          ['chain', 'Chainmail / Linked Metal (TL4+, ½ AV vs blunt/guns)'],
          ['archaic_soft', 'Padded Gambeson / Heavy Leather (×0.7 mass, ½ AV vs pierce/guns)'],
          ['common_clothing', 'Common / Civilian Clothing (light cloth, everyday wear)'],
        ]}
        onChange={(x) => upd('construction', x as ArmorConstruction)}
      />
      <SelField
        label="Protection input mode"
        value={v.protectionMode || 'av'}
        options={[
          ['av', 'Unified AV (Auto-split Soak & Blunt Trauma)'],
          ['split', 'Independent Soak & Blunt Trauma (Soak-only / B.T.-only)'],
        ]}
        onChange={(x) => upd('protectionMode', x as 'av' | 'split')}
      />
      <SelField
        label="Ballistic / firearm rating (CORPS p. 46)"
        value={v.ballisticRating || 'auto'}
        options={[
          ['auto', 'Auto (Organic & TL ≤ 5 halved vs gunfire; modern ballistic full AV)'],
          ['archaic', 'Archaic / Non-Ballistic (½ AV vs firearms · melee/arrow/riot weight)'],
          ['ballistic', 'Full Ballistic / Firearm-Rated (Full AV vs gunfire · heavier plate)'],
        ]}
        onChange={(x) => upd('ballisticRating', x as ArmorInput['ballisticRating'])}
      />
      {v.mode === 'personal' && (
        <>
          <CheckField
            label="Winter / Arctic Insulated Clothing (cold protection scales with TL)"
            checked={Boolean(v.winterClothing)}
            onChange={(x) => upd('winterClothing', x)}
          />
          {(Boolean(v.winterClothing) || v.construction === 'common_clothing') && (
            <NumField
              label="Custom thermal shift °C (0 = auto from TL & limbs)"
              value={v.thermalBonusC || 0}
              onChange={(x) => upd('thermalBonusC', x)}
              min={-30}
              max={60}
            />
          )}
        </>
      )}

      {v.mode === 'personal' ? (
        <>
          <GroupHeader title={isSplit ? 'Wearer & Independent Soak / B.T. Coverage' : 'Wearer & Hit Location Coverage (CORPS pp. 64–65)'} />
          <NumField label="Wearer height (m)" value={v.wearerHeightM} onChange={(x) => upd('wearerHeightM', x)} step={0.05} min={0.05} />
          <NumField label="Wearer STR (encumbrance)" value={v.wearerStr} onChange={(x) => upd('wearerStr', x)} min={1} />

          {/* Granular Individual Limb Coverage Toggles */}
          <div className="mt-1.5 mb-2 p-2 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
              <span className="font-semibold text-[var(--ink-main)]">Covered Limbs (Asymmetric / Exclude Head)</span>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setLimbPreset(ARMOR_LIMB_META.map((l) => l.key))}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setLimbPreset(ARMOR_LIMB_META.map((l) => l.key).filter((k) => k !== 'head'))}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Full − Head
                </button>
                <button
                  type="button"
                  onClick={() => setLimbPreset(['torso', 'abdomen'])}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Torso Only
                </button>
                <button
                  type="button"
                  onClick={() => setLimbPreset(['lArm', 'lHand'])}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                >
                  L. Arm Only
                </button>
                <button
                  type="button"
                  onClick={() => setLimbPreset(['rArm', 'rHand'])}
                  className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                >
                  R. Arm Only
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {ARMOR_LIMB_META.map((lm) => {
                const on = isArmorLimbEnabled(v, lm.key);
                return (
                  <button
                    key={lm.key}
                    type="button"
                    onClick={() => toggleLimb(lm.key)}
                    className={`px-2 py-0.5 text-[10.5px] font-medium border cursor-pointer transition-colors ${
                      on
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] line-through opacity-70'
                    }`}
                  >
                    {lm.short}
                  </button>
                );
              })}
            </div>
          </div>

          {!isSplit ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-1 text-[11px]">
                <span className="text-[var(--ink-muted)]">Quick fill:</span>
                <button
                  type="button"
                  onClick={() => setV((p) => ({ ...p, avHead: 0, avTorso: Math.max(4, p.avTorso || 6), avArms: 0, avHands: 0, avLegs: 0, avFeet: 0 }))}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Vest only
                </button>
                <button
                  type="button"
                  onClick={() => setAllLocations(Math.max(4, v.avTorso || 6))}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Full Suit (= Torso AV)
                </button>
                <button
                  type="button"
                  onClick={() => setAllLocations(0)}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Clear All
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-1.5 py-1.5">
                <MiniNumField label="Head AV (8%)" value={v.avHead} onChange={(x) => upd('avHead', x)} />
                <MiniNumField label="Torso/Abd AV (36%)" value={v.avTorso} onChange={(x) => upd('avTorso', x)} />
                <MiniNumField label="Arms AV (18%)" value={v.avArms} onChange={(x) => upd('avArms', x)} />
                <MiniNumField label="Hands AV (5%)" value={v.avHands} onChange={(x) => upd('avHands', x)} />
                <MiniNumField label="Legs AV (27%)" value={v.avLegs} onChange={(x) => upd('avLegs', x)} />
                <MiniNumField label="Feet AV (6%)" value={v.avFeet} onChange={(x) => upd('avFeet', x)} />
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5 pt-1 pb-1 text-[11px]">
                <span className="text-[var(--ink-muted)]">Quick fill:</span>
                <button
                  type="button"
                  onClick={() => setAllSplit(0, Math.max(2, v.btTorso || 2))}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  B.T. Only (Padding)
                </button>
                <button
                  type="button"
                  onClick={() => setAllSplit(Math.max(4, v.soakTorso || 6), 0)}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Soak Only (Shell)
                </button>
                <button
                  type="button"
                  onClick={() => setAllSplit(0, 0)}
                  className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Clear All
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 py-1.5">
                {(
                  [
                    ['Head (8%)', 'soakHead', 'btHead'],
                    ['Torso / Abd (36%)', 'soakTorso', 'btTorso'],
                    ['Arms (18%)', 'soakArms', 'btArms'],
                    ['Hands (5%)', 'soakHands', 'btHands'],
                    ['Legs (27%)', 'soakLegs', 'btLegs'],
                    ['Feet (6%)', 'soakFeet', 'btFeet'],
                  ] as const
                ).map(([label, sk, bk]) => (
                  <div key={sk} className="border border-[var(--border-line)] bg-[var(--bg-well)] p-1.5">
                    <div className="text-[11px] font-bold text-[var(--ink-main)] mb-1">{label}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <MiniNumField label="Soak" value={Number(v[sk] || 0)} onChange={(x) => upd(sk, x)} />
                      <MiniNumField label="B.T." value={Number(v[bk] || 0)} onChange={(x) => upd(bk, x)} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <GroupHeader title={v.mode === 'shield' ? 'Shield Type, Block/Parry & Dimensions' : 'Armor Plate Dimensions (VDS pp. 48–51)'} />
          {v.mode === 'shield' && (
            <>
              <SelField
                label="Shield pattern"
                value={v.shieldType || 'heater'}
                options={SHIELD_TYPES.map((s) => [s.id, s.label])}
                onChange={(x) => {
                  const st = x as ShieldTypeKey;
                  const def = SHIELD_TYPES.find((s) => s.id === st) || SHIELD_TYPES[2];
                  setV((prev) => ({
                    ...prev,
                    shieldType: st,
                    shieldBlockBonus: def.blockBonus,
                    panelAreaM2: def.defaultAreaM2,
                    panelAv: def.defaultAv,
                    panelSoak: def.defaultAv,
                    panelBt: 0,
                  }));
                }}
              />
              <NumField
                label="Block / Parry Modified Defense bonus (CORPS p. 62: +1/+2/+3)"
                value={v.shieldBlockBonus ?? 2}
                onChange={(x) => upd('shieldBlockBonus', Math.max(1, Math.round(x)))}
                min={1}
              />
              <SelField
                label="Grip & carry straps"
                value={v.shieldStrapMode || 'strapped'}
                options={[
                  ['center_grip', 'Center Boss Grip (fast active parry)'],
                  ['strapped', 'Forearm Straps + Sling (secure)'],
                  ['pavise_prop', 'Pavise Prop Stake + Straps (deployable cover)'],
                ]}
                onChange={(x) => upd('shieldStrapMode', x as ArmorInput['shieldStrapMode'])}
              />
              <CheckField
                label="Reinforced iron/steel boss & rim (+1 AV, +15% mass, +20% Cr)"
                checked={Boolean(v.shieldRimReinforced)}
                onChange={(x) => upd('shieldRimReinforced', x)}
              />
            </>
          )}
          <NumField label={v.mode === 'shield' ? 'Shield face area (m²)' : 'Plate area (m²)'} value={v.panelAreaM2} onChange={(x) => upd('panelAreaM2', x)} step={0.05} min={0.05} />
          {!isSplit ? (
            <NumField label="Base Armor Value (AV)" value={v.panelAv} onChange={(x) => upd('panelAv', x)} min={1} />
          ) : (
            <div className="grid grid-cols-2 gap-2 py-1">
              <MiniNumField label="Soak" value={Number(v.panelSoak || 0)} onChange={(x) => upd('panelSoak', x)} />
              <MiniNumField label="B.T." value={Number(v.panelBt || 0)} onChange={(x) => upd('panelBt', x)} />
            </div>
          )}
          <SelField
            label="Curvature / Slope angle"
            value={v.slopeDeg}
            options={SLOPE_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('slopeDeg', +x)}
          />
        </>
      )}

      <CollapsibleGroup title="Enhancements, Visor, HUD & Environment (VDS pp. 52–72)" defaultOpen={v.mode !== 'shield'}>
        <SelField
          label="Energy-hardened armor"
          value={v.hardened}
          options={[
            [0, 'Standard (×1 vs energy)'],
            [1, 'Hardened ×1 (+50% vs energy, ×2 Cr)'],
            [2, 'Hardened ×2 (×2 vs energy, ×4 Cr)'],
          ]}
          onChange={(x) => upd('hardened', +x)}
        />
        <SelField
          label="Special-purpose / ablative coating (VDS pp. 52–53 & Errata)"
          value={v.specialArmor || 'none'}
          options={[
            ['none', 'None (standard universal)'],
            ['sp', 'Special-Purpose Reusable (×3 AV vs 1 threat, ×3 Cr)'],
            ['ablative', 'Ablative Anti-Laser (×3 AV vs laser/heat, ×1 Cr)'],
          ]}
          onChange={(x) => upd('specialArmor', x as ArmorInput['specialArmor'])}
        />
        <CheckField label="Radiation abatement armor (blocks 2×AV rads/hr, ×2 Cr, p. 51)" checked={Boolean(v.radAbatement)} onChange={(x) => upd('radAbatement', x)} />
        {v.mode === 'personal' && (
          <CheckField label="VDS Articulated Body Armor Standard (2.0 m² articulated zones, p. 50)" checked={Boolean(v.vdsBodyArmorStd)} onChange={(x) => upd('vdsBodyArmorStd', x)} />
        )}
        <CheckField label="Super-plastic / anti-spall layering (×3 Cr)" checked={v.superPlastic} onChange={(x) => upd('superPlastic', x)} />
        <CheckField label={v.mode !== 'personal' ? 'Transparent armored glass / viewport (×2 mass/Cr)' : 'Transparent armored helmet visor (×2 faceplate mass/Cr)'} checked={Boolean(v.transparentVisor)} onChange={(x) => upd('transparentVisor', x)} />
        <SelField
          label="Stealth / thermal camouflage"
          value={v.stealthLevel}
          options={[
            [0, 'None (×1 cost)'],
            [1, 'Level 1 (−1 sensor detect, ×2 Cr)'],
            [2, 'Level 2 (−2 sensor detect, ×4 Cr)'],
            [3, 'Level 3 (−3 sensor detect, ×8 Cr)'],
            [4, 'Level 4 (−4 sensor detect, ×16 Cr)'],
          ]}
          onChange={(x) => upd('stealthLevel', +x)}
        />
        {v.mode === 'personal' && (
          <>
            <CheckField label="Tactical helmet HUD / NVG / encrypted radio" checked={Boolean(v.tacticalHud)} onChange={(x) => upd('tacticalHud', x)} />
            <CheckField label="Sealed / Pressurized NBC / Vacuum suit (+10% mass, ×2 Cr)" checked={v.sealed} onChange={(x) => upd('sealed', x)} />
            <SelField
              label="Suit climate control"
              value={v.climateLvl}
              options={[
                [0, 'None'],
                [1, 'Level 1 (±20°C)'],
                [2, 'Level 2 (±40°C)'],
                [3, 'Level 3 (±60°C orbital / extreme)'],
              ]}
              onChange={(x) => upd('climateLvl', +x)}
            />
            <NumField label="O₂ / Life support supply (hours)" value={v.lifeSupportHr} onChange={(x) => upd('lifeSupportHr', x)} step={2} min={0} max={72} />
          </>
        )}
      </CollapsibleGroup>

      {v.mode === 'personal' && (
        <CollapsibleGroup title="Powered Exoskeleton / Battlesuit (TL11+, VDS p. 128)" defaultOpen={v.powered}>
          <CheckField label="Powered servo-assisted exoskeleton" checked={v.powered} onChange={(x) => upd('powered', x)} />
          {v.powered && (
            <>
              <NumField label="Assisted STR bonus (+1 to +8)" value={v.strBonus} onChange={(x) => upd('strBonus', x)} min={1} max={8} />
              <SelField
                label="Suit power pack"
                value={v.powerSource}
                options={[
                  ['battery', 'High-Density Battery Pack (TL11+)'],
                  ['fusion', 'Micro-Fusion Cell (TL13+)'],
                ]}
                onChange={(x) => upd('powerSource', x as ArmorInput['powerSource'])}
              />
              {v.powerSource === 'battery' && (
                <NumField label="Battery operating endurance (hours)" value={v.powerEnduranceH} onChange={(x) => upd('powerEnduranceH', x)} step={1} min={0.5} />
              )}
            </>
          )}
        </CollapsibleGroup>
      )}
    </div>
  );
};

export const VehicleCombatForm: React.FC<{
  v: VehicleCombatInput;
  setV: React.Dispatch<React.SetStateAction<VehicleCombatInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof VehicleCombatInput>(k: K, val: VehicleCombatInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const sizeOpts: [number, string][] = [
    [-1, 'Size −1 · Motorcycle (×1.00 Toughness)'],
    [-2, 'Size −2 · Automobile (×0.50 Toughness)'],
    [-3, 'Size −3 · Truck / Fighter / Tank (×0.25)'],
    [-4, 'Size −4 · Patrol Boat (×0.13)'],
    [-5, 'Size −5 · Airliner / Frigate (×0.06)'],
    [-6, 'Size −6 · Destroyer (×0.03)'],
    [-7, 'Size −7 · Cruiser (×0.02)'],
    [-8, 'Size −8 · Battleship / Capital (×0.01)'],
  ];

  return (
    <div>
      <GroupHeader title="1. Hit Location & Toughness (VDS pp. 95–96)" />
      <SelField
        label="Vehicle medium"
        value={v.medium}
        options={[
          ['land', 'Land Vehicle'],
          ['water', 'Water Vessel / Sub'],
          ['air', 'Air / Space Vehicle'],
        ]}
        onChange={(x) => upd('medium', x as VehMediumKey)}
      />
      <SelField
        label="Hit facing"
        value={v.facing}
        options={[
          ['front', 'Front'],
          ['rear', 'Rear'],
          ['side', 'Side'],
          ['top', 'Top'],
        ]}
        onChange={(x) => upd('facing', x as VehFacingKey)}
      />
      <div className="grid grid-cols-2 gap-2 py-1">
        <MiniNumField label="Hit Location Roll (1–10)" value={v.hitRoll} onChange={(x) => upd('hitRoll', Math.max(1, Math.min(10, Math.round(x))))} />
        <MiniNumField label="Sub-Location Roll (1–10)" value={v.subRoll} onChange={(x) => upd('subRoll', Math.max(1, Math.min(10, Math.round(x))))} />
      </div>
      <NumField label="Incoming Attack DV" value={v.incomingDv} onChange={(x) => upd('incomingDv', x)} min={0} />
      <SelField label="Target vehicle size & Toughness" value={v.targetSizeMod} options={sizeOpts} onChange={(x) => upd('targetSizeMod', +x)} />
      <div className="grid grid-cols-2 gap-2 py-1">
        <MiniNumField label="Target Armor AV" value={v.targetArmorAv} onChange={(x) => upd('targetArmorAv', x)} />
        <MiniNumField label="Target Struct AV" value={v.targetStructAv} onChange={(x) => upd('targetStructAv', x)} />
      </div>
      <NumField label="Bulkheads (0–10, caps max imp = 10/N)" value={v.bulkheads} onChange={(x) => upd('bulkheads', Math.max(0, Math.min(10, Math.round(x))))} min={0} max={10} />
      <CheckField label="LTA Balloon / Blimp (rolls 2–10 hit gas bag)" checked={v.isLta} onChange={(x) => upd('isLta', x)} />

      <CollapsibleGroup title="2. Hull Breach, Flooding & Decompression (VDS p. 97)" defaultOpen={true}>
        <SelField
          label="Breach hole diameter"
          value={v.holeSize}
          options={Object.entries(HOLE_FLOW_RATES).map(([k, val]) => [k, val.label])}
          onChange={(x) => upd('holeSize', x as HoleSizeKey)}
        />
        <NumField label="Pressure differential (atm; 10m water ≈ 1 atm)" value={v.pressureDiffAtm} onChange={(x) => upd('pressureDiffAtm', x)} step={0.5} min={0.1} />
        <NumField label="Compartment / hull volume (m³)" value={v.hullVolumeM3} onChange={(x) => upd('hullVolumeM3', x)} step={10} min={0.1} />
        <CheckField label="Near waterline hit (×0.1 flooding rate)" checked={v.nearWaterline} onChange={(x) => upd('nearWaterline', x)} />
      </CollapsibleGroup>

      <CollapsibleGroup title="3. Ramming Resolver (VDS p. 99)" defaultOpen={false}>
        <NumField label="Impact / ramming speed (m/s)" value={v.ramSpeedMs} onChange={(x) => upd('ramSpeedMs', x)} step={2} min={0} />
        <SelField label="Ramming vehicle size" value={v.rammerSizeMod} options={sizeOpts} onChange={(x) => upd('rammerSizeMod', +x)} />
        <div className="grid grid-cols-2 gap-2 py-1">
          <MiniNumField label="Rammer Struct AV" value={v.rammerStructAv} onChange={(x) => upd('rammerStructAv', x)} />
          <MiniNumField label="Rammer Front AV" value={v.rammerFrontAv} onChange={(x) => upd('rammerFrontAv', x)} />
        </div>
        <CheckField label="Built-in Ram (uses Front Armor AV vs recoil)" checked={v.hasBuiltInRam} onChange={(x) => upd('hasBuiltInRam', x)} />
      </CollapsibleGroup>

      <CollapsibleGroup title="4. Vehicle Stability & Targeting (VDS pp. 100–101)" defaultOpen={false}>
        <SelField
          label="Terrain / sea / air conditions"
          value={v.terrainDiff}
          options={[
            [0, '+0 Perfect (paved road, still sea, calm air)'],
            [2, '+2 Near-perfect (good road, light sea, avg air)'],
            [4, '+4 Passable (poor road, mod sea, light turb)'],
            [6, '+6 Poor (off-road, storm, mod turbulence)'],
            [8, '+8 Very poor (rough off-road, hurricane)'],
            [10, '+10 Ext. poor (barely passable, severe storm)'],
          ]}
          onChange={(x) => upd('terrainDiff', +x)}
        />
        <SelField label="Firing vehicle size (reduces terrain Diff)" value={v.firerSizeMod} options={sizeOpts} onChange={(x) => upd('firerSizeMod', +x)} />
        {v.medium === 'water' && (
          <NumField label="Water hull Length:Width ratio (adds ½ L:W)" value={v.waterLwRatio} onChange={(x) => upd('waterLwRatio', x)} min={1} max={30} />
        )}
        <NumField label="Engagement range (m)" value={v.rangeM} onChange={(x) => upd('rangeM', x)} step={100} min={1} />
        <NumField label="Weapon CORPS Range Mod (RM)" value={v.weaponRm} onChange={(x) => upd('weaponRm', x)} min={0} />
        <NumField label="Target speed (m/s)" value={v.targetSpeedMs} onChange={(x) => upd('targetSpeedMs', x)} min={0} />
        <NumField label="Starship Accel m/s² (0 = normal; >0 uses Acc/10)" value={v.starshipAccelMs2} onChange={(x) => upd('starshipAccelMs2', x)} min={0} />
        <NumField label="Targeting Sensor Rating (bonus)" value={v.sensorRating} onChange={(x) => upd('sensorRating', x)} min={0} max={10} />
      </CollapsibleGroup>

      <CollapsibleGroup title="5. Space Transit, Costs & Breakdowns (pp. 104–106, 113)" defaultOpen={false}>
        <NumField label="Space distance (km, Moon ≈ 384,400)" value={v.spaceDistKm} onChange={(x) => upd('spaceDistKm', x)} step={10000} min={0} />
        <NumField label="Continuous flip-and-burn Accel (m/s²)" value={v.spaceAccelMs2} onChange={(x) => upd('spaceAccelMs2', x)} step={1} min={0.01} />
        <NumField label="Vehicle purchase cost (Cr)" value={v.vehicleCostCr} onChange={(x) => upd('vehicleCostCr', x)} step={5000} min={0} />
        <NumField label="Vehicle age (years, ×0.8/yr depreciation)" value={v.vehicleAgeYr} onChange={(x) => upd('vehicleAgeYr', x)} min={0} max={50} />
        <NumField label="Breakdown 1d10 roll (1–10)" value={v.breakdownRoll} onChange={(x) => upd('breakdownRoll', Math.max(1, Math.min(10, Math.round(x))))} min={1} max={10} />
        <SelField label="Breakdown Plant Tier" value={v.breakdownPlantTier} options={PLANT_TIERS.map((p) => [p.id, p.label])} onChange={(x) => upd('breakdownPlantTier', x as PlantTierKey)} />
        <SelField label="Breakdown Fuel Grade" value={v.breakdownFuelType} options={FUEL_TYPES.map((f) => [f.id, f.label])} onChange={(x) => upd('breakdownFuelType', x as FuelTypeKey)} />
        <NumField label="Plant output (kW, for 10+ explosion DV)" value={v.breakdownPlantKw} onChange={(x) => upd('breakdownPlantKw', x)} step={50} min={1} />
        <NumField label="Plant TL (safety = −floor(TL/2))" value={v.breakdownTl} onChange={(x) => upd('breakdownTl', x)} min={1} max={19} />
        <CheckField label="Safety containment features (−floor(TL/2) to roll)" checked={v.breakdownSafety} onChange={(x) => upd('breakdownSafety', x)} />
      </CollapsibleGroup>
    </div>
  );
};

