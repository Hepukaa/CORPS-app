import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Clock,
  Crosshair,
  Gauge,
  Shield,
  Users,
  Wrench,
} from 'lucide-react';
import { CalcResult, OutputRow, r, signed } from '../engine/weaponMath';
import { VehicleInput, VehicleResult } from '../engine/vehicleMath';

export interface BasicInfoPanelProps {
  tab: string;
  rows: OutputRow[];
  vehicleResult: VehicleResult | null;
  weaponResult: CalcResult | null;
  title: string;
  onSwitchToDetailed: () => void;
}

const findRow = (rows: OutputRow[], ...prefixes: string[]): string | null => {
  for (const row of rows) {
    if (row.type === 'data') {
      const low = row.label.toLowerCase();
      if (prefixes.some((p) => low.includes(p.toLowerCase()))) {
        return row.value;
      }
    }
  }
  return null;
};

const CardHeader: React.FC<{ icon: React.ReactNode; title: string; subtitle?: string }> = ({
  icon,
  title,
  subtitle,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)]">
    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-main)]">
      <span className="text-[var(--accent)]">{icon}</span>
      <span>{title}</span>
    </div>
    {subtitle && (
      <span className="text-[11px] text-[var(--ink-muted)]">{subtitle}</span>
    )}
  </div>
);

const MetricBox: React.FC<{
  label: string;
  value: string;
  explain?: string;
  accent?: boolean;
  warn?: boolean;
}> = ({ label, value, explain, accent, warn }) => (
  <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 min-w-0">
    <div className="text-[11px] text-[var(--ink-muted)]">{label}</div>
    <div
      className={`text-sm font-semibold font-mono-num mt-0.5 break-words ${
        warn
          ? 'text-[var(--warn)]'
          : accent
            ? 'text-[var(--accent)]'
            : 'text-[var(--ink-main)]'
      }`}
    >
      {value}
    </div>
    {explain && (
      <div className="text-[11px] text-[var(--ink-muted)] mt-1 leading-snug">
        {explain}
      </div>
    )}
  </div>
);

export const BasicInfoPanel: React.FC<BasicInfoPanelProps> = ({
  tab,
  rows,
  vehicleResult,
  weaponResult,
  title,
  onSwitchToDetailed,
}) => {
  const errorRows = rows.filter(
    (row): row is Extract<OutputRow, { type: 'error' }> => row.type === 'error'
  );

  // Shared crafting summary rows parsed from rows
  const designRow = findRow(rows, 'blueprint design');
  const stdBuildRow = findRow(rows, 'standard build');
  const scratchRow = findRow(rows, 'from scratch');
  const debugRow = findRow(rows, 'bug-fix time per bug');

  const errorBanner = errorRows.length > 0 && (
    <div className="border border-[var(--danger)] bg-red-500/10 p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--danger)] mb-1">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>Design Warnings ({errorRows.length})</span>
      </div>
      <ul className="space-y-1 text-xs text-[var(--danger)]">
        {errorRows.map((e, i) => (
          <li key={i} className="leading-snug">
            • {e.message}
          </li>
        ))}
      </ul>
    </div>
  );

  const footerSwitch = (
    <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-well)] px-3 py-2 text-xs">
      <span className="text-[var(--ink-muted)]">
        Need exact surface areas, fuel flow rates, armor thickness (mm), or section tables?
      </span>
      <button
        type="button"
        onClick={onSwitchToDetailed}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] border border-[var(--accent)] text-[var(--accent)] font-semibold hover:bg-[var(--accent-soft)] cursor-pointer"
      >
        <span>Switch to Detailed Info</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // ── 1. VEHICLE VDS SUMMARY ─────────────────────────────────────────────────
  if (tab === 'vehicle' && vehicleResult) {
    const vis = vehicleResult.visual;
    const dbg = vehicleResult.debug || {};
    const inp = (dbg.input || {}) as Partial<VehicleInput>;
    const der = (dbg.derived || {}) as Record<string, unknown>;

    const totalCostCr = Number(der.totalCostCr ?? 0);
    const emptyMassKg = Number(der.emptyMassKg ?? 0);
    const ffAv = Number(inp.forceFieldAv ?? 0);
    const isExternal = inp.seatLayout === 'external';
    const isSpaceCapable =
      vis.driveId === 'reaction' || (vis.driveId === 'antigrav' && vis.mediumId === 'vacuum');
    const usedPct = Math.round((vis.volUsed / Math.max(0.01, vis.volTotal)) * 100);
    const freeVol = Math.max(0, vis.volTotal - vis.volUsed);
    const loadedPct = r((vis.volBreakdown.loadedSpace / Math.max(0.01, vis.volTotal)) * 100, 1);

    const cruiseRow = findRow(rows, 'top speed / cruise');
    const maintRow = findRow(rows, 'maintenance, radiators');
    const cargoRow = findRow(rows, 'cargo & mounted weapons');
    const loadedBayName = inp.visualCfg?.loadedLabel || 'Loaded Space / Mission Bay';

    // Determine 1G Earth takeoff verdict
    const oneGVerdict =
      vis.driveId === 'antigrav'
        ? vis.agOneGNetMs2 >= 0
          ? {
              ok: true,
              text: `Yes (+${r(vis.agOneGNetMs2, 1)} m/s² net climb)`,
              explain:
                'Contra-Grav gets ×4 lift near gravity wells, overcoming Earth’s 10 m/s² pull.',
            }
          : {
              ok: false,
              text: `No (${r(vis.agOneGNetMs2, 1)} m/s² short of 1G)`,
              explain:
                'Even with ×4 Contra-Grav lift near Earth, thrust cannot beat 10 m/s² gravity. Needs orbital launch or more kW.',
            }
        : vis.driveId === 'reaction'
          ? vis.accelMs2 >= 9.81
            ? {
                ok: true,
                text: `Yes (${r(vis.accelMs2 / 9.81, 2)} G thrust-to-weight)`,
                explain:
                  'Thrust exceeds Earth gravity (> 9.81 m/s²), so it can launch straight up.',
              }
            : {
                ok: false,
                text: `No (${r(vis.accelMs2 / 9.81, 2)} G thrust-to-weight)`,
                explain:
                  'Thrust is below 1.0 G (9.81 m/s²); it needs orbital assembly, wings, or a booster stage to leave Earth.',
              }
          : null;

    const loadedKmh = vis.topKph;
    const loadedMph = vis.topKph * 0.621371;
    const accelG = vis.accelMs2 / 9.81;

    return (
      <div className="space-y-3">
        {errorBanner}

        {/* Card 1: Size, Armor & Windows */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <CardHeader
            icon={<Shield className="w-3.5 h-3.5" />}
            title="Size, Armor & Windows"
            subtitle="Subtract Armor AV directly from incoming damage"
          />
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <MetricBox
              label="Hull Armor (F / S / R / T / B)"
              value={`${vis.effAv.F} / ${vis.effAv.S} / ${vis.effAv.R} / ${vis.effAv.T} / ${vis.effAv.B}${
                vis.turret > 0 ? ` · Tur ${vis.effAv.turret}` : ''
              }${ffAv > 0 ? ` (+${ffAv} FF)` : ''}`}
              explain="Blocks this much weapon DV on each face before taking structural damage."
              accent
            />
            <MetricBox
              label="Window / Canopy Protection"
              value={
                vis.windowAreaM2 > 0
                  ? `Window AV ${vis.windowAv} (${r(vis.windowThickMm, 1)} mm)`
                  : 'No Windows (Solid Hull)'
              }
              explain={
                vis.windowAreaM2 > 0
                  ? vis.windowAv < vis.effAv.F
                    ? `Covers ${r(vis.windowAreaM2, 2)} m² (${vis.windowZone}). Thinner than front hull AV (${vis.effAv.F}); shots hitting glass face Window AV.`
                    : `Covers ${r(vis.windowAreaM2, 2)} m² (${vis.windowZone}). Matches or beats front hull armor.`
                  : 'Uses sensors/cameras or opaque shutters; full hull AV everywhere.'
              }
              warn={vis.windowAreaM2 > 0 && vis.windowAv < vis.effAv.F}
            />
            <MetricBox
              label="Structure AV & Toughness"
              value={`Struct AV ${vis.structAv} · ×${vis.toughnessMult} Toughness`}
              explain="Structure AV is the internal chassis damage threshold before the frame fails."
            />
            <MetricBox
              label="CORPS Size & Dimensions"
              value={`Size Mod ${signed(vis.corpsSizeMod)} · ${r(vis.lengthM, 1)}×${r(vis.widthM, 1)}×${r(vis.depthM, 1)} m`}
              explain={
                vis.corpsSizeMod < 0
                  ? `Negative Size Mod (${signed(vis.corpsSizeMod)}) makes this large target easier for enemies to hit.`
                  : 'Positive Size Mod makes small vehicles harder to hit.'
              }
            />
            <MetricBox
              label="Loaded / Empty Weight"
              value={`${r(vis.totalMassKg / 1000, 2)} t (${Math.round(vis.totalMassKg).toLocaleString()} kg)`}
              explain={`Empty frame weight: ${r(emptyMassKg / 1000, 2)} tons without fuel, crew, or cargo.`}
            />
          </div>
        </div>

        {/* Card 2: Speed, Gravity & Space Travel */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <CardHeader
            icon={<Gauge className="w-3.5 h-3.5" />}
            title="Speed, Handling & Travel"
            subtitle={
              isSpaceCapable
                ? 'Space Δv & flip-and-burn performance'
                : 'Atmospheric / ground / marine mobility'
            }
          />
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {!(vis.mediumId === 'vacuum' && isSpaceCapable) ? (
              <MetricBox
                label="Atmospheric / Surface Top Speed"
                value={`${r(loadedKmh, 0)} km/h (${r(loadedMph, 0)} mph)`}
                explain={`${r(vis.topMs, 1)} m/s top speed.${cruiseRow && cruiseRow.includes('cruise') ? ' See Detailed Info for cruise/afterburner.' : ''}`}
                accent
              />
            ) : (
              <MetricBox
                label="Vacuum Mode (No Air Friction)"
                value="No fixed speed limit"
                explain="In space there is no air drag—your speed depends on how long you burn your engines (Delta-v)."
                accent
              />
            )}

            <MetricBox
              label="Acceleration & Braking"
              value={`+${r(vis.accelMs2, 1)} m/s² (${r(accelG, 2)} G) / −${r(vis.decelMs2, 1)} m/s²`}
              explain="How fast you gain or shed speed each 1-second CORPS turn."
            />

            <MetricBox
              label="Handling (Turn Mode) & Endurance"
              value={`Turn Mode ${vis.turnMode} · ${r(vis.enduranceH, 1)} hr fuel`}
              explain={
                vis.rangeKm > 0
                  ? `Higher Turn Mode = tighter turns. Estimated travel range: ${Math.round(vis.rangeKm).toLocaleString()} km.`
                  : 'Higher Turn Mode allows sharper turns per second.'
              }
            />

            {isSpaceCapable && (
              <>
                <MetricBox
                  label="Total Delta-v (Fuel Speed Budget)"
                  value={`${r(vis.deltaVMs / 1000, 1)} km/s`}
                  explain="Total speed change you can make on a full tank—like a car’s tank range, measured in velocity."
                  accent
                />
                <MetricBox
                  label="Flip-and-Burn Cruise Speed"
                  value={`${r(vis.halfFuelTransitMs / 1000, 1)} km/s`}
                  explain="Fastest safe trip speed if you accelerate halfway and flip around to brake to a stop at arrival."
                />
                {oneGVerdict && (
                  <MetricBox
                    label="Can It Take Off From Earth (1G)?"
                    value={oneGVerdict.text}
                    explain={oneGVerdict.explain}
                    warn={!oneGVerdict.ok}
                  />
                )}
              </>
            )}
          </div>
        </div>

        {/* Card 3: Interior Rooms, Crew & Loaded Space */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <CardHeader
            icon={<Users className="w-3.5 h-3.5" />}
            title="Interior Rooms, Crew & Loaded Space"
            subtitle={`${r(vis.volUsed, 1)} / ${r(vis.volTotal, 1)} m³ (${usedPct}% used)`}
          />
          <div className="p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <MetricBox
                label="Crew & Passengers"
                value={`${inp.crew ?? 1} crew + ${inp.passengers ?? 0} pax`}
                explain={
                  isExternal
                    ? 'External / Saddle seating (motorcycle style): 0 interior space used, riders exposed outside.'
                    : 'Seated or berthed inside the pressurized/enclosed hull.'
                }
              />
              <MetricBox
                label="Remaining Free Hull Volume"
                value={`${r(freeVol, 2)} m³ free (${Math.max(0, 100 - usedPct)}%)`}
                explain={
                  vis.overVolume
                    ? 'Over-volume! Vehicle components exceed hull capacity—enlarge hull or trim rooms/fuel.'
                    : 'Unallocated internal space you can still fill with rooms, fuel, or Loaded Space.'
                }
                warn={vis.overVolume}
              />
              <MetricBox
                label={loadedBayName}
                value={
                  vis.volBreakdown.loadedSpace > 0 || (inp.loadedSpaceKg || 0) > 0
                    ? `${r(vis.volBreakdown.loadedSpace, 2)} m³ (${loadedPct}%) · ${Math.round(inp.loadedSpaceKg || 0).toLocaleString()} kg`
                    : '0 m³ reserved'
                }
                explain="Modular mission/cargo bay whose mass counts directly against vehicle acceleration."
              />
            </div>

            {vis.roomsList.length > 0 && (
              <div className="border border-[var(--border-line)] p-2 bg-[var(--bg-well)]">
                <div className="text-[11px] font-semibold text-[var(--ink-main)] mb-1.5">
                  Installed Rooms &amp; Compartments ({vis.roomsList.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 text-[11px]">
                  {vis.roomsList.map((rm, idx) => (
                    <div
                      key={`${rm.name}-${idx}`}
                      className="flex items-center justify-between gap-2 px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                    >
                      <span className="truncate text-[var(--ink-main)]">
                        {rm.name}
                      </span>
                      <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                        {r(rm.volM3, 2)} m³
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {cargoRow && (
              <div className="text-xs text-[var(--ink-muted)]">
                <strong className="text-[var(--ink-main)]">Cargo &amp; Weapons:</strong>{' '}
                {cargoRow}
              </div>
            )}
          </div>
        </div>

        {/* Card 4: Price, Maintenance & Build Time */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <CardHeader
            icon={<Wrench className="w-3.5 h-3.5" />}
            title="Price, Service & Build Schedule"
            subtitle="Credits & engineering time to build or debug"
          />
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <MetricBox
              label="Purchase Price (Excl. Fuel)"
              value={`${totalCostCr.toLocaleString()} Cr`}
              explain={
                maintRow
                  ? `Service interval: ${maintRow.split('·')[0].trim()}.`
                  : 'Total hardware purchase cost.'
              }
              accent
            />
            <MetricBox
              label="Design & Construction Time"
              value={stdBuildRow || 'See Detailed Info'}
              explain={
                [
                  designRow ? `Design: ${designRow}` : '',
                  scratchRow ? `From scratch: ${scratchRow}` : '',
                  debugRow ? `Debug: ${debugRow}` : '',
                ]
                  .filter(Boolean)
                  .join(' | ')
              }
            />
          </div>
        </div>

        {footerSwitch}
      </div>
    );
  }

  // ── 2. WEAPON / COMBAT SUMMARY ─────────────────────────────────────────────
  if (weaponResult) {
    const hud = weaponResult.hud;
    const damageRow = findRow(rows, 'corps dv', 'damage value', 'blast dv', 'dv ');
    const rangeRow = findRow(rows, 'range mod', 'eff. range', 'effective range');
    const rofRow = findRow(rows, 'rate of fire', 'rof');
    const massRow = findRow(rows, 'loaded weight', 'weapon mass', 'total mass', 'mass');
    const costRow = findRow(rows, 'total cost', 'unit cost', 'weapon cost', 'price');
    const ammoRow = findRow(rows, 'magazine', 'ammunition', 'capacity', 'shot capacity');

    const corpsIni = hud ? (hud.ini.includes('/') ? hud.ini.split('/').pop()!.trim() : hud.ini) : '';
    const corpsSz = hud
      ? hud.sz.includes('CORPS')
        ? hud.sz.slice(hud.sz.indexOf('CORPS')).trim()
        : hud.sz
      : '';

    return (
      <div className="space-y-3">
        {errorBanner}

        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
          <CardHeader
            icon={<Crosshair className="w-3.5 h-3.5" />}
            title={title || 'Weapon Combat Summary'}
            subtitle="CORPS combat statistics"
          />
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            <MetricBox
              label="CORPS Damage (DV)"
              value={hud ? `CORPS ${hud.dvc} DV` : damageRow || 'See Detailed Info'}
              explain="Subtract target Armor Soak/AV directly from CORPS DV on each hit."
              accent
            />
            <MetricBox
              label="Effective Range & CORPS RM"
              value={
                hud
                  ? `${hud.effRangeM ? `${hud.effRangeM} m eff.` : hud.rc} · ${hud.rm}`
                  : rangeRow || 'See Detailed Info'
              }
              explain="Range Mod (RM) sets difficulty penalties at long range—higher RM shoots farther cleanly."
            />
            <MetricBox
              label="Rate of Fire & CORPS Init"
              value={
                hud
                  ? `ROF ${hud.rof} · Init ${corpsIni}`
                  : rofRow || 'See Detailed Info'
              }
              explain="CORPS Action/Init modifier applies when drawing or reacting in combat."
            />
            <MetricBox
              label="Weight & CORPS Size"
              value={
                hud ? `${hud.mass} · ${corpsSz}` : massRow || 'See Detailed Info'
              }
              explain={ammoRow ? `Ammo / Feed: ${ammoRow}` : 'Includes loaded feed/battery.'}
            />
            <MetricBox
              label="Unit Price"
              value={hud ? hud.cost : costRow || 'See Detailed Info'}
              explain="Base retail price per unit at current TL."
              accent
            />
            <MetricBox
              label="Reliability Class"
              value={
                hud?.relRow !== undefined
                  ? `Reliability Class ${hud.relRow + 1}`
                  : 'Standard TL Reliability'
              }
              explain="Lower Reliability Class withstands harsh field conditions and sustained fire better."
            />
          </div>
        </div>

        {(designRow || stdBuildRow || scratchRow || debugRow) && (
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
            <CardHeader
              icon={<Clock className="w-3.5 h-3.5" />}
              title="Crafting, From-Scratch & Debug Schedule"
              subtitle="VDS pp. 107–113 workshop estimates"
            />
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              {stdBuildRow && (
                <MetricBox
                  label="Standard Build (Verified Blueprints)"
                  value={stdBuildRow}
                  explain={designRow ? `Blueprint design: ${designRow}` : undefined}
                />
              )}
              {(scratchRow || debugRow) && (
                <MetricBox
                  label="From Scratch / Bug Fixes"
                  value={scratchRow || debugRow || ''}
                  explain={scratchRow && debugRow ? `Per-bug repair: ${debugRow}` : undefined}
                />
              )}
            </div>
          </div>
        )}

        {footerSwitch}
      </div>
    );
  }

  // ── 3. SYSTEMS & GENERIC FALLBACK SUMMARY ──────────────────────────────────
  const dataRows = rows.filter(
    (row): row is Extract<OutputRow, { type: 'data' }> => row.type === 'data'
  );
  const highlighted = dataRows.filter((row) => row.accent);
  const picks =
    highlighted.length >= 4
      ? highlighted.slice(0, 8)
      : [...highlighted, ...dataRows.filter((d) => !d.accent)].slice(0, 8);

  return (
    <div className="space-y-3">
      {errorBanner}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
        <CardHeader
          icon={<Box className="w-3.5 h-3.5" />}
          title={title || 'System Summary'}
          subtitle="Key outputs in plain view"
        />
        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {picks.map((item, idx) => (
            <MetricBox
              key={`${item.label}-${idx}`}
              label={item.label}
              value={item.value}
              accent={Boolean(item.accent)}
            />
          ))}
        </div>
      </div>
      {footerSwitch}
    </div>
  );
};
