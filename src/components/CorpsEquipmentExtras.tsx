import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  Bookmark,
  Car,
  Check,
  Fuel,
  PackageOpen,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  CharDerived,
  CharLinkedVehicle,
  CorpsCharacter,
  CorpsLoadoutPreset,
  VEHICLE_HIT_LOC_META,
  calcItemTotalMassKg,
  resolveItemReadiness,
} from '../engine/characterMath';
import { SavedBuild, makeSafeId } from '../lib/storage';
import { MultiPoolFundingBar } from './MultiPoolFundingBar';

interface CorpsEquipmentExtrasProps {
  character: CorpsCharacter;
  derived: CharDerived;
  allBuilds: SavedBuild[];
  isLocked: boolean;
  onUpdateCharacter: (updater: (prev: CorpsCharacter) => CorpsCharacter) => void;
  onNotify: (msg: string) => void;
}

export const CorpsEquipmentExtras: React.FC<CorpsEquipmentExtrasProps> = ({
  character,
  derived,
  allBuilds,
  isLocked,
  onUpdateCharacter,
  onNotify,
}) => {
  const [presetName, setPresetName] = useState('');
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [vehName, setVehName] = useState('');
  const [vehKind, setVehKind] = useState<CharLinkedVehicle['kind']>('vehicle');
  const [vehSpeed, setVehSpeed] = useState('25 m/s (90 kph)');
  const [vehCargoMax, setVehCargoMax] = useState(250);
  const [vehFuelMax, setVehFuelMax] = useState(60);
  const [vehArmor, setVehArmor] = useState('Sk 8 / BT 4');
  const [vehPassengers, setVehPassengers] = useState('Driver + 3');
  const [vehWeapons, setVehWeapons] = useState('');
  const [vehCostCr, setVehCostCr] = useState(0);
  const [selectedVdsId, setSelectedVdsId] = useState('');

  const presets = character.loadoutPresets || [];
  const vehicles = character.linkedVehicles || [];
  const vdsBuilds = useMemo(
    () => allBuilds.filter((b) => b.category === 'vehicle'),
    [allBuilds]
  );

  const droppedCount = useMemo(
    () => character.equipment.filter((it) => it.dropped).length,
    [character.equipment]
  );

  const packCount = useMemo(
    () =>
      character.equipment.filter(
        (it) =>
          !it.dropped &&
          !it.stowedInVehicleId &&
          (it.isContainer || it.readiness === 'stowed')
      ).length,
    [character.equipment]
  );

  const vehicleCargoMap = useMemo(() => {
    const map: Record<string, { massKg: number; count: number }> = {};
    for (const v of vehicles) map[v.id] = { massKg: 0, count: 0 };
    for (const it of character.equipment) {
      if (it.stowedInVehicleId && map[it.stowedInVehicleId]) {
        map[it.stowedInVehicleId].massKg += calcItemTotalMassKg(it);
        map[it.stowedInVehicleId].count += 1;
      }
    }
    return map;
  }, [vehicles, character.equipment]);

  const handleSavePreset = () => {
    if (isLocked) return;
    const clean = presetName.trim() || `Loadout ${presets.length + 1}`;
    const items: CorpsLoadoutPreset['items'] = {};
    for (const it of character.equipment) {
      items[it.id] = {
        readiness: resolveItemReadiness(it),
        dropped: Boolean(it.dropped),
        stowedInVehicleId: it.stowedInVehicleId ?? null,
      };
    }
    const nextPreset: CorpsLoadoutPreset = {
      id: makeSafeId('loadout'),
      name: clean,
      items,
    };
    onUpdateCharacter((prev) => ({
      ...prev,
      loadoutPresets: [
        nextPreset,
        ...(prev.loadoutPresets || []).filter((p) => p.name.toLowerCase() !== clean.toLowerCase()),
      ],
    }));
    setPresetName('');
    onNotify(`Saved gear loadout preset "${clean}".`);
  };

  const handleApplyPreset = (preset: CorpsLoadoutPreset) => {
    if (isLocked) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.map((it) => {
        const st = preset.items[it.id];
        if (!st) return it;
        return {
          ...it,
          readiness: st.readiness,
          equipped: st.readiness !== 'stowed',
          dropped: Boolean(st.dropped),
          stowedInVehicleId: st.stowedInVehicleId ?? null,
        };
      }),
    }));
    onNotify(`Applied gear loadout "${preset.name}".`);
  };

  const handleDeletePreset = (id: string) => {
    if (isLocked) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      loadoutPresets: (prev.loadoutPresets || []).filter((p) => p.id !== id),
    }));
  };

  const handleDropPacksToggle = () => {
    if (isLocked) return;
    if (droppedCount > 0 && packCount === 0) {
      onUpdateCharacter((prev) => ({
        ...prev,
        equipment: prev.equipment.map((it) => (it.dropped ? { ...it, dropped: false } : it)),
      }));
      onNotify('Picked up all dropped gear.');
    } else {
      onUpdateCharacter((prev) => ({
        ...prev,
        equipment: prev.equipment.map((it) => {
          if (it.stowedInVehicleId) return it;
          if (it.isContainer || resolveItemReadiness(it) === 'stowed') {
            return { ...it, dropped: true };
          }
          return it;
        }),
      }));
      onNotify('Dropped packs & stowed gear — encumbrance recalculated!');
    }
  };

  const handlePickUpAll = () => {
    if (isLocked) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.map((it) => (it.dropped ? { ...it, dropped: false } : it)),
    }));
    onNotify('Picked up all dropped items.');
  };

  const handleAddVehicle = () => {
    if (isLocked) return;
    const clean =
      vehName.trim() ||
      (vehKind === 'mount'
        ? 'Riding Mount'
        : vehKind === 'drone'
          ? 'Recon Drone'
          : 'Field Vehicle');
    const nextVeh: CharLinkedVehicle = {
      id: makeSafeId('veh'),
      name: clean,
      kind: vehKind,
      speedSummary: vehSpeed.trim() || '20 m/s',
      armorSummary: vehArmor.trim() || 'Sk 0 / BT 0',
      cargoCapacityKg: Math.max(0, vehCargoMax),
      fuelCurrent: Math.max(0, vehFuelMax),
      fuelMax: Math.max(0, vehFuelMax),
      fuelUnit: vehKind === 'mount' ? 'rations' : vehKind === 'drone' ? 'hrs' : 'L',
      passengers: vehPassengers.trim(),
      mountedWeapons: vehWeapons.trim(),
      costCr: Math.max(0, Math.round(vehCostCr || 0)),
      chargeTo: vehCostCr > 0 ? 'bank' : 'free',
      notes: '',
      componentDamage: {
        body: 0,
        controls: 0,
        engine: 0,
        window: 0,
        fuel: 0,
        cargo: 0,
        accessory: 0,
      },
    };
    onUpdateCharacter((prev) => ({
      ...prev,
      linkedVehicles: [nextVeh, ...(prev.linkedVehicles || [])],
    }));
    setVehName('');
    setVehWeapons('');
    setVehCostCr(0);
    setShowAddVehicle(false);
    onNotify(`Added ${vehKind} "${clean}" to Equipment & Cargo.`);
  };

  const handleImportVdsBuild = () => {
    if (isLocked || !selectedVdsId) return;
    const build = vdsBuilds.find((b) => b.id === selectedVdsId);
    if (!build) return;
    const payload = build.payload || {};
    const speedMs =
      build.summary?.speedMs && build.summary.speedMs > 0
        ? build.summary.speedMs
        : Math.max(1, Math.round((Number(payload.topSpeedKph ?? payload.maxSpeedKph ?? 100) || 100) / 3.6));
    const topSpeedKph = Math.round(speedMs * 3.6);
    const cargoKg = Number(payload.cargoKg ?? payload.payloadKg ?? 300) || 300;
    const fuelL = Number(payload.fuelL ?? payload.fuelCapacity ?? 60) || 60;
    const armorSummary = build.summary?.primaryStat
      ? build.summary.primaryStat
      : `VDS TL ${build.tl} Hull`;
    const vdsCost = Math.max(
      0,
      Math.round(
        Number(
          build.summary?.costCr ??
            payload.costCr ??
            payload.totalCostCr ??
            payload.priceCr ??
            0
        ) || 0
      )
    );
    const nextVeh: CharLinkedVehicle = {
      id: makeSafeId('veh'),
      name: build.name,
      kind: 'vehicle',
      sourceBuildId: build.id,
      tl: build.tl,
      costCr: vdsCost,
      chargeTo: 'free',
      speedSummary: `${speedMs} m/s (${topSpeedKph} kph)`,
      armorSummary,
      cargoCapacityKg: cargoKg,
      fuelCurrent: fuelL,
      fuelMax: fuelL,
      fuelUnit: 'L',
      passengers: String(payload.crewSummary ?? 'Crew'),
      mountedWeapons: build.summary?.secondaryStat || '',
      notes: `Linked from VDS build "${build.name}"`,
      componentDamage: {
        body: 0,
        controls: 0,
        engine: 0,
        window: 0,
        fuel: 0,
        cargo: 0,
        accessory: 0,
      },
    };
    onUpdateCharacter((prev) => ({
      ...prev,
      linkedVehicles: [nextVeh, ...(prev.linkedVehicles || [])],
    }));
    setSelectedVdsId('');
    onNotify(`Linked VDS vehicle "${build.name}".`);
  };

  const patchVehicle = (vehId: string, fn: (v: CharLinkedVehicle) => CharLinkedVehicle) => {
    if (isLocked) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      linkedVehicles: (prev.linkedVehicles || []).map((v) => (v.id === vehId ? fn(v) : v)),
    }));
  };

  const removeVehicle = (vehId: string) => {
    if (isLocked) return;
    onUpdateCharacter((prev) => ({
      ...prev,
      linkedVehicles: (prev.linkedVehicles || []).filter((v) => v.id !== vehId),
      equipment: prev.equipment.map((it) =>
        it.stowedInVehicleId === vehId ? { ...it, stowedInVehicleId: null } : it
      ),
    }));
    onNotify('Removed vehicle and returned any stowed cargo to personal inventory.');
  };

  return (
    <div className="space-y-3">
      {/* Armor Layering Penalty Warning Banner (CORPS pp. 50 / 77) */}
      {derived.armorLayerWarnings && derived.armorLayerWarnings.length > 0 && (
        <div className="border border-amber-500/60 bg-amber-500/10 p-2.5 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Armor Layering Detected (CORPS pp. 50 / 77)</span>
          </div>
          <p className="text-[11px] text-[var(--ink-muted)]">
            Multiple armor pieces overlap the same hit location. Stacked armor layers can incur agility/movement penalties at GM discretion and ablate outer layers first.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {derived.armorLayerWarnings.map((w, idx) => (
              <span
                key={`${idx}_${w}`}
                className="px-2 py-0.5 border border-amber-500/40 bg-[var(--bg-surface)] text-[10px] font-mono-num"
              >
                {w}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Loadout Presets & 1-Click Drop Pack Bar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h3 className="font-bold uppercase tracking-wider text-[var(--ink-main)]">
                Loadout Presets &amp; Combat Pack Drop
              </h3>
              <p className="text-[10px] text-[var(--ink-muted)]">
                Carried: <strong className="font-mono-num text-[var(--ink-main)]">{derived.carriedMassKg.toFixed(1)} kg</strong>
                {derived.droppedMassKg > 0 && (
                  <> · Dropped: <strong className="font-mono-num text-amber-600 dark:text-amber-400">{derived.droppedMassKg.toFixed(1)} kg</strong></>
                )}
                {derived.vehicleStowedMassKg > 0 && (
                  <> · In Vehicles: <strong className="font-mono-num text-sky-600 dark:text-sky-400">{derived.vehicleStowedMassKg.toFixed(1)} kg</strong></>
                )}
                {' '}· Encumbrance Penalty: <strong className="font-mono-num text-[var(--ink-main)]">{derived.encumbrancePenalty}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isLocked || (packCount === 0 && droppedCount === 0)}
              onClick={handleDropPacksToggle}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
              title="Instantly drop all backpacks & stowed gear on the ground to shed encumbrance in combat"
            >
              <Backpack className="w-3.5 h-3.5" />
              <span>{packCount > 0 ? `Drop Packs (${packCount})` : 'Pick Up Packs'}</span>
            </button>
            {droppedCount > 0 && (
              <button
                type="button"
                disabled={isLocked}
                onClick={handlePickUpAll}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
              >
                <PackageOpen className="w-3.5 h-3.5" />
                <span>Pick Up All ({droppedCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Save / Apply Presets */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-line)]">
          <input
            type="text"
            disabled={isLocked}
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Full Combat, Street Clothes, Recon)..."
            className="flex-1 min-w-[180px] px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)]"
          />
          <button
            type="button"
            disabled={isLocked}
            onClick={handleSavePreset}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Save Current Loadout</span>
          </button>
        </div>

        {presets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center border border-[var(--border-line)] bg-[var(--bg-well)]"
              >
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleApplyPreset(p)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-40"
                  title="Apply this loadout preset"
                >
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>{p.name}</span>
                </button>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(p.id)}
                    className="px-1.5 py-1 text-[var(--ink-muted)] hover:text-[var(--danger)] border-l border-[var(--border-line)] cursor-pointer"
                    title="Delete preset"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Vehicles, Mounts & Drones Storage & Component Damage Panel (CORPS pp. 71-73) */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-[var(--accent)]" />
            <div>
              <h3 className="font-bold uppercase tracking-wider text-[var(--ink-main)]">
                Vehicles, Mounts &amp; Drones ({vehicles.length})
              </h3>
              <p className="text-[10px] text-[var(--ink-muted)]">
                Link saved VDS builds or add custom vehicles/mounts/drones. Stow equipment inside them (via the Location selector on items below) to remove cargo from personal encumbrance, and track Fuel &amp; CORPS pp. 71–73 component damage.
              </p>
            </div>
          </div>

          {!isLocked && (
            <div className="flex flex-wrap items-center gap-1.5">
              {vdsBuilds.length > 0 && (
                <>
                  <select
                    value={selectedVdsId}
                    onChange={(e) => setSelectedVdsId(e.target.value)}
                    className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] max-w-[180px]"
                  >
                    <option value="">Link saved VDS build...</option>
                    {vdsBuilds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedVdsId}
                    onClick={handleImportVdsBuild}
                    className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent)]/60 bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)]/20 disabled:opacity-40 cursor-pointer"
                  >
                    Link VDS
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowAddVehicle((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Vehicle / Mount</span>
              </button>
            </div>
          )}
        </div>

        {showAddVehicle && !isLocked && (
          <div className="border border-[var(--border-strong)] bg-[var(--bg-well)] p-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={vehName}
              onChange={(e) => setVehName(e.target.value)}
              placeholder="Name (e.g. Armored Van, Warhorse, Recon Drone)"
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            />
            <select
              value={vehKind}
              onChange={(e) => setVehKind(e.target.value as CharLinkedVehicle['kind'])}
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            >
              <option value="vehicle">Vehicle</option>
              <option value="mount">Mount / Beast</option>
              <option value="drone">Drone / Robot</option>
            </select>
            <input
              type="text"
              value={vehArmor}
              onChange={(e) => setVehArmor(e.target.value)}
              placeholder="Armor (e.g. Sk 8 / BT 4)"
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            />
            <input
              type="text"
              value={vehSpeed}
              onChange={(e) => setVehSpeed(e.target.value)}
              placeholder="Speed (e.g. 25 m/s / 90 kph)"
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            />
            <label className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[var(--ink-muted)] shrink-0">Cargo (kg)</span>
              <input
                type="number"
                min={0}
                value={vehCargoMax}
                onChange={(e) => setVehCargoMax(parseInt(e.target.value, 10) || 0)}
                className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-xs"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[var(--ink-muted)] shrink-0">Fuel Max</span>
              <input
                type="number"
                min={0}
                value={vehFuelMax}
                onChange={(e) => setVehFuelMax(parseInt(e.target.value, 10) || 0)}
                className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-xs"
              />
            </label>
            <input
              type="text"
              value={vehPassengers}
              onChange={(e) => setVehPassengers(e.target.value)}
              placeholder="Crew / Passengers"
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            />
            <input
              type="text"
              value={vehWeapons}
              onChange={(e) => setVehWeapons(e.target.value)}
              placeholder="Mounted Weapons (optional)"
              className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs"
            />
            <label className="flex items-center gap-1.5 text-[11px]">
              <span className="text-[var(--ink-muted)] shrink-0">Cost (Cr)</span>
              <input
                type="number"
                min={0}
                value={vehCostCr}
                onChange={(e) => setVehCostCr(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-xs"
              />
            </label>
            <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddVehicle(false)}
                className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddVehicle}
                className="px-3 py-1 bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-xs cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        )}

        {vehicles.length > 0 && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            {vehicles.map((veh) => {
              const cargo = vehicleCargoMap[veh.id] || { massKg: 0, count: 0 };
              const cargoOver = veh.cargoCapacityKg > 0 && cargo.massKg > veh.cargoCapacityKg;
              const totalDmg = VEHICLE_HIT_LOC_META.reduce(
                (acc, meta) => acc + (veh.componentDamage?.[meta.key] || 0),
                0
              );
              return (
                <div
                  key={veh.id}
                  className="border border-[var(--border-strong)] bg-[var(--bg-well)] p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-[var(--ink-main)]">{veh.name}</span>
                        <span className="px-1.5 py-0.5 text-[10px] uppercase font-bold border border-[var(--border-line)] bg-[var(--bg-surface)]">
                          {veh.kind}
                        </span>
                        {veh.sourceBuildId && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40">
                            VDS Linked
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)] font-mono-num mt-0.5">
                        {veh.speedSummary || 'Speed —'} · {veh.armorSummary || 'AV —'}
                        {veh.passengers ? ` · ${veh.passengers}` : ''}
                      </div>
                      {veh.mountedWeapons && (
                        <div className="text-[10px] text-[var(--ink-main)] mt-0.5">
                          Mounts: {veh.mountedWeapons}
                        </div>
                      )}
                    </div>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => removeVehicle(veh.id)}
                        className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                        title="Remove vehicle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Purchase Funding (Goods / Bank / Loan Multi-Pool Split) & Monthly Upkeep */}
                  <MultiPoolFundingBar
                    asset={veh}
                    locked={isLocked}
                    derived={derived}
                    onUpdate={(patch) => patchVehicle(veh.id, (v) => ({ ...v, ...patch }))}
                  />

                  {/* Fuel & Cargo Row */}
                  <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-num">
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1 text-[var(--ink-muted)]">
                        <Fuel className="w-3 h-3 text-amber-500" />
                        Fuel: <strong className="text-[var(--ink-main)]">{veh.fuelCurrent}/{veh.fuelMax}{veh.fuelUnit}</strong>
                      </span>
                      {!isLocked && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              patchVehicle(veh.id, (v) => ({
                                ...v,
                                fuelCurrent: Math.max(0, v.fuelCurrent - 1),
                              }))
                            }
                            className="px-1.5 py-0.5 border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchVehicle(veh.id, (v) => ({
                                ...v,
                                fuelCurrent: Math.min(v.fuelMax, v.fuelCurrent + 1),
                              }))
                            }
                            className="px-1.5 py-0.5 border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer"
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              patchVehicle(veh.id, (v) => ({ ...v, fuelCurrent: v.fuelMax }))
                            }
                            className="px-1 py-0.5 border border-[var(--border-line)] hover:bg-[var(--bg-hover)] cursor-pointer text-[9px]"
                            title="Refuel to max"
                          >
                            Max
                          </button>
                        </div>
                      )}
                    </div>
                    <div
                      className={`border p-1.5 flex items-center justify-between ${
                        cargoOver
                          ? 'border-red-500/60 bg-red-500/10 text-red-700 dark:text-red-300'
                          : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                      }`}
                    >
                      <span>
                        Cargo ({cargo.count}): <strong>{cargo.massKg.toFixed(1)}</strong> / {veh.cargoCapacityKg} kg
                      </span>
                      {cargoOver && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    </div>
                  </div>

                  {/* CORPS pp. 71-73 Component Damage Grid */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                        <Wrench className="w-3 h-3" />
                        Component Damage (CORPS pp. 71–73)
                      </span>
                      {totalDmg > 0 && !isLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            patchVehicle(veh.id, (v) => ({
                              ...v,
                              componentDamage: {
                                body: 0,
                                controls: 0,
                                engine: 0,
                                window: 0,
                                fuel: 0,
                                cargo: 0,
                                accessory: 0,
                              },
                            }))
                          }
                          className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          Repair All
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[10px] font-mono-num">
                      {VEHICLE_HIT_LOC_META.map((meta) => {
                        const dmg = veh.componentDamage?.[meta.key] || 0;
                        return (
                          <div
                            key={meta.key}
                            title={`Hit Roll ${meta.roll}: ${meta.note}`}
                            className={`flex items-center justify-between px-1.5 py-1 border ${
                              dmg > 0
                                ? 'border-red-500/50 bg-red-500/10 text-red-700 dark:text-red-300'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                            }`}
                          >
                            <span className="truncate">{meta.label}</span>
                            <div className="flex items-center gap-1 shrink-0">
                              {!isLocked && dmg > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchVehicle(veh.id, (v) => ({
                                      ...v,
                                      componentDamage: {
                                        ...v.componentDamage,
                                        [meta.key]: Math.max(0, (v.componentDamage?.[meta.key] || 0) - 1),
                                      },
                                    }))
                                  }
                                  className="px-1 border border-current cursor-pointer"
                                >
                                  -
                                </button>
                              )}
                              <span className="font-bold min-w-[14px] text-center">{dmg}</span>
                              {!isLocked && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchVehicle(veh.id, (v) => ({
                                      ...v,
                                      componentDamage: {
                                        ...v.componentDamage,
                                        [meta.key]: (v.componentDamage?.[meta.key] || 0) + 1,
                                      },
                                    }))
                                  }
                                  className="px-1 border border-current cursor-pointer"
                                >
                                  +
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
