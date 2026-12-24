import React, { useMemo, useRef, useState } from 'react';
import { r, signed } from '../engine/weaponMath';
import {
  RoomLayoutEntry,
  VDS_SHAPES,
  VehicleRoomVisualBlock,
  VehicleVisualConfig,
  VehicleVisualData,
  VdsShapeKey,
} from '../engine/vehicleMath';
import { CompactNumInput } from './FormFields';

interface VehicleVisualProps {
  vis: VehicleVisualData;
  onChangeVisualCfg?: (patch: Partial<VehicleVisualConfig>) => void;
}

type VisMode = 'iso' | 'blueprint' | 'interior';
type DeckKey = 'upper' | 'main' | 'lower';

function fmtDurationSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0s';
  if (sec < 120) return `${r(sec, 0)} s`;
  const mins = sec / 60;
  if (mins < 90) return `${r(mins, 1)} min`;
  const hrs = sec / 3600;
  if (hrs < 48) return `${r(hrs, 1)} hr`;
  const days = hrs / 24;
  return `${r(days, 1)} days`;
}

export const VehicleVisual: React.FC<VehicleVisualProps> = ({ vis, onChangeVisualCfg }) => {
  const [viewMode, setViewMode] = useState<VisMode>('iso');
  const [yawDeg, setYawDeg] = useState<number>(35);
  const [pitchDeg, setPitchDeg] = useState<number>(22);
  const [tripKm, setTripKm] = useState<number>(384400);
  const [draggingOrb, setDraggingOrb] = useState<boolean>(false);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const sh = VDS_SHAPES[vis.shape];
  const vTot = Math.max(0.01, vis.volTotal);
  const volPct = Math.min(130, (vis.volUsed / vTot) * 100);
  const segStruct = Math.min(100, (vis.volBreakdown.armorStruct / vTot) * 100);
  const segEng = Math.min(100 - segStruct, (vis.volBreakdown.engineFuel / vTot) * 100);
  const segCrew = Math.min(100 - segStruct - segEng, (vis.volBreakdown.crew / vTot) * 100);
  const segLoaded = Math.min(
    100 - segStruct - segEng - segCrew,
    ((vis.volBreakdown.loadedSpace || 0) / vTot) * 100
  );
  const segCargo = Math.min(
    100 - segStruct - segEng - segCrew - segLoaded,
    (vis.volBreakdown.cargoWeap / vTot) * 100
  );

  const isSpaceFlight =
    vis.driveId === 'reaction' || (vis.driveId === 'antigrav' && vis.mediumId === 'vacuum');

  const tripCalc = useMemo(() => {
    const a = Math.max(0.001, vis.accelMs2);
    const distM = Math.max(1000, tripKm * 1000);
    const idealPeakV = Math.sqrt(a * distM);
    const maxHalfDv = vis.halfFuelTransitMs > 0 ? vis.halfFuelTransitMs : vis.deltaVMs / 2;
    const coastLimited = maxHalfDv > 0 && idealPeakV > maxHalfDv;
    let totalTimeSec = 2 * Math.sqrt(distM / a);
    let peakVMs = idealPeakV;
    let dvNeededMs = 2 * idealPeakV;
    if (coastLimited) {
      peakVMs = maxHalfDv;
      dvNeededMs = 2 * maxHalfDv;
      const burnDistEach = (maxHalfDv * maxHalfDv) / (2 * a);
      const coastDist = Math.max(0, distM - 2 * burnDistEach);
      totalTimeSec = (2 * maxHalfDv) / a + coastDist / Math.max(1, maxHalfDv);
    }
    const maxBudgetRatio = vis.deltaVMs > 0 ? Math.min(999, (dvNeededMs / vis.deltaVMs) * 100) : 0;
    return {
      peakVMs,
      totalTimeSec,
      dvNeededMs,
      coastLimited,
      maxBudgetRatio,
    };
  }, [vis.accelMs2, vis.halfFuelTransitMs, vis.deltaVMs, tripKm]);

  const onOrbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingOrb(true);
    dragRef.current = { x: e.clientX, y: e.clientY, yaw: yawDeg, pitch: pitchDeg };
  };

  const onOrbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    const nextYaw = ((dragRef.current.yaw - dx * 0.75) % 360 + 360) % 360;
    const nextPitch = Math.max(-65, Math.min(75, dragRef.current.pitch + dy * 0.5));
    setYawDeg(Math.round(nextYaw));
    setPitchDeg(Math.round(nextPitch));
  };

  const onOrbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
      dragRef.current = null;
    }
    setDraggingOrb(false);
  };

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 mb-4">
      {/* Top 4 Official CORPS VDS KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">Size Mod / Toughness</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {signed(vis.corpsSizeMod)} · ×{vis.toughnessMult}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            Struct AV {vis.structAv} · {r(vis.totalMassKg / 1000, 2)} t
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">
            {isSpaceFlight ? 'Fuel Velocity Budget (Δv)' : 'Top Speed'}
          </div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {isSpaceFlight
              ? `${r((vis.deltaVMs || vis.topMs) / 1000, 1)} km/s`
              : `${r(vis.topKph, 0)} km/h`}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            {isSpaceFlight
              ? `Flip-stop max ${r((vis.halfFuelTransitMs || vis.topMs / 2) / 1000, 1)} km/s`
              : `${r(vis.topMs, 1)} m/s${vis.rangeKm > 0 ? ` · ${r(vis.rangeKm, 0)} km` : ''}`}
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">Turn Mode / Accel</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            Turn {vis.turnMode}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            +{r(vis.accelMs2, 1)} / −{r(vis.decelMs2, 1)} m/s²
            {vis.driveId === 'antigrav' && vis.mediumId === 'vacuum' && (
              <span className={vis.agOneGNetMs2 >= 0 ? ' text-[var(--ok)]' : ' text-[var(--warn)]'}>
                {' '}· {vis.agOneGNetMs2 >= 0 ? '1G OK' : 'No 1G'}
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">Armor (F/S/R)</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {vis.effAv.F}/{vis.effAv.S}/{vis.effAv.R}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            T:{vis.effAv.T} B:{vis.effAv.B}
            {vis.turret > 0 ? ` · Tur:${vis.effAv.turret}` : ''}
            {vis.windowAreaM2 > 0 ? ` · Win:${vis.windowAv}` : ''}
          </div>
        </div>
      </div>

      {/* Interactive Visualizer Card */}
      <div className="mt-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 min-w-0 max-w-full overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border-line)]">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
            <span>
              VDS Visualizer · <strong className="text-[var(--ink-main)]">{sh.name}</strong>
            </span>
            <span className="font-mono-num text-[var(--ink-main)]">
              ({r(vis.lengthM, 1)}m L × {r(vis.widthM, 1)}m W × {r(vis.depthM, 1)}m H)
            </span>
          </div>

          <div className="flex items-stretch border border-[var(--border-line)]">
            {(
              [
                ['iso', '2.5D Iso (360°)'],
                ['blueprint', '3-View'],
                ['interior', 'Interior Decks'],
              ] as [VisMode, string][]
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setViewMode(k)}
                className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer border-r last:border-r-0 border-[var(--border-line)] transition-colors ${
                  viewMode === k
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Mode 1: Interactive 360° Click-Drag 2.5D Isometric View */}
        {viewMode === 'iso' && (
          <div>
            <div
              onPointerDown={onOrbPointerDown}
              onPointerMove={onOrbPointerMove}
              onPointerUp={onOrbPointerUp}
              onPointerCancel={onOrbPointerUp}
              className={`relative border border-[var(--border-line)] bg-[var(--bg-canvas)] touch-none select-none ${
                draggingOrb ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              title="Click and drag anywhere to orbit 360°"
            >
              <IsoHullViewSvg vis={vis} yawDeg={yawDeg} pitchDeg={pitchDeg} />
              <div className="absolute bottom-1.5 right-2 text-[10px] font-mono-num text-[var(--ink-muted)] pointer-events-none">
                Drag to orbit 360° · Yaw {yawDeg}° · Pitch {pitchDeg}°
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['Bow 3/4', 35, 22],
                    ['Stern 3/4', 215, 22],
                    ['Side', 0, 8],
                    ['Top', 0, 72],
                    ['Bow', 90, 14],
                  ] as [string, number, number][]
                ).map(([lbl, yv, pv]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      setYawDeg(yv);
                      setPitchDeg(pv);
                    }}
                    className={`px-2 py-0.5 border text-[11px] cursor-pointer transition-colors ${
                      Math.abs(yawDeg - yv) <= 5 && Math.abs(pitchDeg - pv) <= 5
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <span className="text-[var(--ink-muted)] font-mono-num">
                Eng: <strong className="text-[var(--ink-main)]">{vis.enginePos}</strong>
                {vis.windowAreaM2 > 0 && (
                  <>
                    {' '}· Win: <strong className="text-[var(--accent-sec)]">{vis.windowZone} (AV {vis.windowAv})</strong>
                  </>
                )}
              </span>
            </div>
          </div>
        )}

        {/* Mode 2: 3-View Orthographic Blueprint */}
        {viewMode === 'blueprint' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
              <div className="text-[10px] text-[var(--ink-muted)] flex justify-between">
                <span>Side Elevation</span>
                <span className="font-mono-num">L × H</span>
              </div>
              <SideViewSvg vis={vis} />
            </div>

            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
              <div className="text-[10px] text-[var(--ink-muted)] flex justify-between">
                <span>Top Plan + AV</span>
                <span className="font-mono-num">L × W</span>
              </div>
              <TopViewSvg vis={vis} />
            </div>

            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
              <div className="text-[10px] text-[var(--ink-muted)] flex justify-between">
                <span>Front Profile</span>
                <span className="font-mono-num">W × H</span>
              </div>
              <FrontViewSvg vis={vis} />
            </div>
          </div>
        )}

        {/* Mode 3: Interactive Drag-and-Drop Multi-Deck Interior Cutaway */}
        {viewMode === 'interior' && (
          <InteriorRoomsDiagram vis={vis} onChangeVisualCfg={onChangeVisualCfg} />
        )}
      </div>

      {/* Internal Volume Allocation Bar */}
      <div className="mt-2.5 text-xs">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[var(--ink-muted)]">
            Internal Volume Usage{' '}
            {vis.overVolume && (
              <span className="font-semibold text-[var(--danger)]">· Over capacity</span>
            )}
          </span>
          <span className="font-mono-num text-[var(--ink-main)]">
            {r(vis.volUsed, 2)} / {r(vis.volTotal, 2)} m³ ({r(volPct, 0)}% · {r(Math.max(0, vis.volTotal - vis.volUsed), 2)} m³ free)
          </span>
        </div>
        <div className="h-3 w-full border border-[var(--border-line)] bg-[var(--bg-surface)] flex overflow-hidden">
          <div style={{ width: `${segStruct}%` }} className="bg-[var(--ink-main)]" title="Structure & Armor" />
          <div style={{ width: `${segEng}%` }} className="bg-[var(--ink-muted)]" title="Power Plant, Fuel & Drive" />
          <div style={{ width: `${segCrew}%` }} className="bg-[var(--accent)]" title="Crew, Rooms & Life Support" />
          {segLoaded > 0 && (
            <div style={{ width: `${segLoaded}%` }} className="bg-[var(--warn)]" title="Loaded Space / Mission Bay" />
          )}
          <div style={{ width: `${segCargo}%` }} className="bg-[var(--accent-sec)]" title="Cargo, Weapons & Sensors" />
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-[var(--ink-muted)]">
          <span>Hull/Armor {r(vis.volBreakdown.armorStruct, 2)} m³ ({r((vis.volBreakdown.armorStruct / vTot) * 100, 0)}%)</span>
          <span>·</span>
          <span>Power/Fuel {r(vis.volBreakdown.engineFuel, 2)} m³ ({r((vis.volBreakdown.engineFuel / vTot) * 100, 0)}%)</span>
          <span>·</span>
          <span className="text-[var(--accent)] font-medium">Rooms/Crew {r(vis.volBreakdown.crew, 2)} m³ ({r((vis.volBreakdown.crew / vTot) * 100, 0)}%)</span>
          {(vis.volBreakdown.loadedSpace || 0) > 0 && (
            <>
              <span>·</span>
              <span className="text-[var(--warn)] font-medium">Loaded {r(vis.volBreakdown.loadedSpace, 2)} m³ ({r((vis.volBreakdown.loadedSpace / vTot) * 100, 0)}%)</span>
            </>
          )}
          <span>·</span>
          <span className="text-[var(--accent-sec)]">Cargo/Sys {r(vis.volBreakdown.cargoWeap, 2)} m³ ({r((vis.volBreakdown.cargoWeap / vTot) * 100, 0)}%)</span>
        </div>
      </div>

      {/* Interactive Delta-V & Flight Burn Translator */}
      {(isSpaceFlight || vis.deltaVMs > 0) && (
        <div className="mt-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)] p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 mb-2 border-b border-[var(--border-line)]">
            <span className="font-semibold text-[var(--ink-main)]">
              Space Flight &amp; Delta-v Translator
            </span>
            <span className="font-mono-num text-[11px] text-[var(--accent)]">
              Budget: {r(vis.deltaVMs / 1000, 1)} km/s · Max Flip-Stop Speed: {r(vis.halfFuelTransitMs / 1000, 1)} km/s
            </span>
          </div>

          <p className="text-[11px] text-[var(--ink-muted)] leading-snug mb-2">
            <strong className="text-[var(--ink-main)]">What Delta-v (Δv) means:</strong> In vacuum there is no friction, so you don&apos;t have a fixed &ldquo;speed limit.&rdquo; Your <strong>{r(vis.deltaVMs / 1000, 1)} km/s</strong> budget is your total speed-change fuel tank. To travel somewhere and stop cleanly, you accelerate for the <em>first half</em> (up to <strong>{r(vis.halfFuelTransitMs / 1000, 1)} km/s</strong>), flip around, and brake with the second half.
            {vis.driveId === 'antigrav' && vis.mediumId === 'vacuum' && (
              <>
                {' '}
                <strong className={vis.agOneGNetMs2 >= 0 ? 'text-[var(--ok)]' : 'text-[var(--warn)]'}>
                  Earth 1G Takeoff:
                </strong>{' '}
                {vis.agOneGNetMs2 >= 0
                  ? `Yes — Contra-Grav gets ×4 lift near gravity wells (${r(vis.accelMs2 * 4, 1)} m/s² total lift vs 10 m/s² gravity = +${r(vis.agOneGNetMs2, 1)} m/s² climb).`
                  : `No — even with ×4 gravity lift (${r(vis.accelMs2 * 4, 1)} m/s²), it falls ${r(Math.abs(vis.agOneGNetMs2), 1)} m/s² short of Earth's 10 m/s² pull.`}
              </>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="text-[11px] text-[var(--ink-muted)]">Simulate Trip:</span>
            {[
              { label: 'Orbit Transfer (400 km)', km: 400 },
              { label: 'Moon (384,400 km)', km: 384400 },
              { label: 'Mars Closest (78M km)', km: 78000000 },
              { label: '1 AU / Sun (150M km)', km: 149600000 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setTripKm(p.km)}
                className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                  tripKm === p.km
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {p.label}
              </button>
            ))}
            <label className="flex items-center gap-1 ml-auto text-[11px] text-[var(--ink-muted)]">
              <span>Dist (km):</span>
              <CompactNumInput
                ariaLabel="Trip distance in kilometers"
                min={1}
                step={1000}
                value={tripKm}
                onChange={(n) => setTripKm(Math.max(1, n))}
                className="w-28 px-1.5 py-0.5 font-mono-num text-[11px] bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-line)] pt-2 font-mono-num text-[11px]">
            <div>
              <div className="text-[10px] text-[var(--ink-muted)]">Flight Time</div>
              <div className="font-semibold text-[var(--ink-main)]">
                {fmtDurationSec(tripCalc.totalTimeSec)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--ink-muted)]">Peak Midpoint Speed</div>
              <div className="font-semibold text-[var(--accent)]">
                {r(tripCalc.peakVMs / 1000, 1)} km/s{tripCalc.coastLimited ? ' (coasting)' : ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[var(--ink-muted)]">Δv Used vs Budget</div>
              <div className="font-semibold text-[var(--ink-main)]">
                {r(tripCalc.dvNeededMs / 1000, 1)} km/s ({r(tripCalc.maxBudgetRatio, 0)}%)
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── FULL 360° 2.5D ISOMETRIC PROJECTION WITH BACK-FACE CULLING ───────────────

interface Pt3 {
  x: number; // +X = Forward (Bow)
  y: number; // +Y = Up
  z: number; // +Z = Starboard
}

function rotatePt3(p: Pt3, yawRad: number, pitchRad: number): Pt3 {
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  // Yaw so yaw=0 shows Starboard broadside, yaw=+35° shows Bow-Starboard 3/4, yaw=+90° faces Bow
  const x1 = p.x * cosY - p.z * sinY;
  const z1 = p.x * sinY + p.z * cosY;
  const y1 = p.y;
  // Pitch around X: positive pitch looks down on top deck
  const y2 = y1 * cosP - z1 * sinP;
  const z2 = y1 * sinP + z1 * cosP;
  return { x: x1, y: y2, z: z2 };
}

function projectIso(p: Pt3, yawRad: number, pitchRad: number, scale: number, cx: number, cy: number): [number, number] {
  const rp = rotatePt3(p, yawRad, pitchRad);
  return [cx + rp.x * scale, cy - rp.y * scale];
}

function ptsToPoly(pts: [number, number][]): string {
  return pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ');
}

const IsoHullViewSvg: React.FC<{ vis: VehicleVisualData; yawDeg: number; pitchDeg: number }> = ({
  vis,
  yawDeg,
  pitchDeg,
}) => {
  const W_SVG = 380;
  const H_SVG = 195;
  const yawRad = (yawDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;

  const rawMax = Math.max(0.5, vis.lengthM, vis.widthM, vis.depthM);
  const hx = Math.max(0.28, (vis.lengthM / rawMax) * 1.12);
  const hz = Math.max(0.14, (vis.widthM / rawMax) * 1.12);
  const hy = Math.max(0.12, (vis.depthM / rawMax) * 1.12);
  const scale = 92;
  const cx = W_SVG / 2;
  const cy = H_SVG / 2 + 2;

  const pr = (x: number, y: number, z: number) => projectIso({ x, y, z }, yawRad, pitchRad, scale, cx, cy);
  const bowRight = Math.cos(yawRad) >= 0;

  const slopeFrac = vis.slope > 0 ? Math.min(0.45, (vis.slope / 80) * 0.45) : 0;
  const topFwdX = hx * (1 - slopeFrac);

  const sh = vis.shape;
  const isWedge = sh === 'wedge' || sh === 'prism1' || sh === 'prism2';
  const isRound = sh === 'cyl1' || sh === 'cyl2' || sh === 'hcyl1' || sh === 'hcyl2' || sh === 'disk' || sh === 'sphere';

  const rotVecZ = (n: Pt3) => rotatePt3(n, yawRad, pitchRad).z;

  type IsoFace = {
    pts: Pt3[];
    normal?: Pt3;
    fill: string;
    opacity?: number;
    kind?: 'hull' | 'window';
  };
  const faces: IsoFace[] = [];

  if (sh === 'sphere') {
    const rSph = Math.min(hx, hy, hz) * 0.85;
    const [scx, scy] = pr(0, 0, 0);
    const [fx, fy] = pr(rSph * 1.12, 0, 0);
    const [rx, ry] = pr(-rSph * 1.12, 0, 0);
    const bowVisible = rotVecZ({ x: 1, y: 0, z: 0 }) > -0.25;
    return (
      <svg viewBox={`0 0 ${W_SVG} ${H_SVG}`} className="w-full h-44 sm:h-48 text-[var(--ink-main)]">
        <defs>
          <radialGradient id="sphGrad" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.06" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.28" />
          </radialGradient>
        </defs>
        <circle cx={scx} cy={scy} r={rSph * scale} fill="url(#sphGrad)" stroke="currentColor" strokeWidth="1.4" />
        <ellipse
          cx={scx}
          cy={scy}
          rx={rSph * scale}
          ry={Math.max(4, Math.abs(rSph * scale * Math.sin(pitchRad)))}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeDasharray="3 2"
        />
        {vis.windowAreaM2 > 0 && bowVisible && (
          <ellipse
            cx={fx * 0.45 + scx * 0.55}
            cy={fy * 0.45 + scy * 0.55 - 4}
            rx={rSph * scale * 0.34}
            ry={rSph * scale * 0.18}
            fill="var(--accent-sec)"
            fillOpacity="0.45"
            stroke="var(--accent-sec)"
            strokeWidth="1.2"
          />
        )}
        <RenderIsoAttachments vis={vis} pr={pr} hx={rSph} hy={rSph} hz={rSph} />
        <text x={fx} y={fy} fontSize="9" fontWeight="700" fill="var(--accent)">
          F:{vis.effAv.F}
        </text>
        <text x={rx} y={ry} fontSize="8.5" fill="currentColor" opacity="0.65">
          R:{vis.effAv.R}
        </text>
      </svg>
    );
  }

  const fTopW = isWedge ? hz * 0.14 : sh === 'disk' ? hz * 0.55 : hz;
  const fBotW = isWedge ? hz * 0.22 : sh === 'disk' ? hz * 0.55 : hz;
  const topY = isWedge ? hy * 0.55 : hy;
  const btmY = -hy;

  const FTR: Pt3 = { x: topFwdX, y: topY, z: fTopW };
  const FTL: Pt3 = { x: topFwdX, y: topY, z: -fTopW };
  const FBR: Pt3 = { x: hx, y: btmY, z: fBotW };
  const FBL: Pt3 = { x: hx, y: btmY, z: -fBotW };
  const RTR: Pt3 = { x: -hx, y: hy, z: hz };
  const RTL: Pt3 = { x: -hx, y: hy, z: -hz };
  const RBR: Pt3 = { x: -hx, y: btmY, z: hz };
  const RBL: Pt3 = { x: -hx, y: btmY, z: -hz };

  faces.push({ pts: [FTR, FTL, RTL, RTR], normal: { x: 0, y: 1, z: 0 }, fill: '0.10' });
  faces.push({ pts: [FBL, FBR, RBR, RBL], normal: { x: 0, y: -1, z: 0 }, fill: '0.26' });
  faces.push({ pts: [FTR, FBR, FBL, FTL], normal: { x: 0.9, y: 0.35, z: 0 }, fill: '0.16' });
  faces.push({ pts: [RTL, RBL, RBR, RTR], normal: { x: -1, y: 0, z: 0 }, fill: '0.24' });
  faces.push({ pts: [FTR, RTR, RBR, FBR], normal: { x: 0, y: 0, z: 1 }, fill: '0.20' });
  faces.push({ pts: [FTL, FBL, RBL, RTL], normal: { x: 0, y: 0, z: -1 }, fill: '0.14' });

  // Window glazing quads with outward normals so only camera-facing windows draw
  if (vis.windowAreaM2 > 0) {
    const wz = vis.windowZone;
    if (wz === 'front' || wz === 'canopy' || wz === 'sides' || wz === 'all') {
      const y1 = hy * 0.08;
      const y2 = hy * 0.72;
      const wfX1 = topFwdX + (hx - topFwdX) * (1 - 0.72);
      const wfX2 = topFwdX + (hx - topFwdX) * (1 - 0.08);
      faces.push({
        pts: [
          { x: wfX1 + 0.004, y: y2, z: fTopW * 0.68 },
          { x: wfX1 + 0.004, y: y2, z: -fTopW * 0.68 },
          { x: wfX2 + 0.004, y: y1, z: -fBotW * 0.68 },
          { x: wfX2 + 0.004, y: y1, z: fBotW * 0.68 },
        ],
        normal: { x: 0.9, y: 0.35, z: 0 },
        fill: 'var(--accent-sec)',
        opacity: 0.55,
        kind: 'window',
      });
    }
    if (wz === 'canopy' || wz === 'all') {
      faces.push({
        pts: [
          { x: topFwdX * 0.85, y: topY + 0.005, z: fTopW * 0.55 },
          { x: topFwdX * 0.85, y: topY + 0.005, z: -fTopW * 0.55 },
          { x: topFwdX * 0.1, y: hy + 0.005, z: -hz * 0.55 },
          { x: topFwdX * 0.1, y: hy + 0.005, z: hz * 0.55 },
        ],
        normal: { x: 0, y: 1, z: 0 },
        fill: 'var(--accent-sec)',
        opacity: 0.45,
        kind: 'window',
      });
    }
    if (wz === 'sides' || wz === 'all') {
      faces.push({
        pts: [
          { x: topFwdX * 0.65, y: hy * 0.55, z: hz + 0.005 },
          { x: -hx * 0.45, y: hy * 0.55, z: hz + 0.005 },
          { x: -hx * 0.45, y: hy * 0.05, z: hz + 0.005 },
          { x: topFwdX * 0.65, y: hy * 0.05, z: hz + 0.005 },
        ],
        normal: { x: 0, y: 0, z: 1 },
        fill: 'var(--accent-sec)',
        opacity: 0.5,
        kind: 'window',
      });
      faces.push({
        pts: [
          { x: topFwdX * 0.65, y: hy * 0.55, z: -hz - 0.005 },
          { x: topFwdX * 0.65, y: hy * 0.05, z: -hz - 0.005 },
          { x: -hx * 0.45, y: hy * 0.05, z: -hz - 0.005 },
          { x: -hx * 0.45, y: hy * 0.55, z: -hz - 0.005 },
        ],
        normal: { x: 0, y: 0, z: -1 },
        fill: 'var(--accent-sec)',
        opacity: 0.5,
        kind: 'window',
      });
    }
    if (wz === 'all') {
      faces.push({
        pts: [
          { x: -hx - 0.005, y: hy * 0.6, z: -hz * 0.55 },
          { x: -hx - 0.005, y: hy * 0.6, z: hz * 0.55 },
          { x: -hx - 0.005, y: hy * 0.1, z: hz * 0.55 },
          { x: -hx - 0.005, y: hy * 0.1, z: -hz * 0.55 },
        ],
        normal: { x: -1, y: 0, z: 0 },
        fill: 'var(--accent-sec)',
        opacity: 0.5,
        kind: 'window',
      });
    }
  }

  const visibleFaces = faces
    .filter((f) => {
      if (f.kind === 'window' && f.normal) {
        return rotVecZ(f.normal) > 0.05;
      }
      return true;
    })
    .map((f) => {
      const avg = f.pts.reduce(
        (acc, p) => ({ x: acc.x + p.x / f.pts.length, y: acc.y + p.y / f.pts.length, z: acc.z + p.z / f.pts.length }),
        { x: 0, y: 0, z: 0 }
      );
      const depth = rotatePt3(avg, yawRad, pitchRad).z + (f.kind === 'window' ? 0.025 : 0);
      return { f, depth };
    })
    .sort((a, b) => a.depth - b.depth);

  const [fwdAnchorX, fwdAnchorY] = pr(hx * 1.16, 0, 0);
  const [aftAnchorX, aftAnchorY] = pr(-hx * 1.16, 0, 0);
  const [topAnchorX, topAnchorY] = pr(0, hy * 1.24, 0);
  const [sideAnchorX, sideAnchorY] = pr(0, -hy * 0.15, hz * 1.25);

  const floorPts = [
    pr(hx * 1.05, -hy - 0.06, hz * 1.05),
    pr(hx * 1.05, -hy - 0.06, -hz * 1.05),
    pr(-hx * 1.05, -hy - 0.06, -hz * 1.05),
    pr(-hx * 1.05, -hy - 0.06, hz * 1.05),
  ];

  const spineA = pr(-hx, 0, 0);
  const spineB = pr(hx, 0, 0);

  return (
    <svg viewBox={`0 0 ${W_SVG} ${H_SVG}`} className="w-full h-44 sm:h-48 text-[var(--ink-main)] select-none">
      {/* Ground footprint shadow */}
      <polygon
        points={ptsToPoly(floorPts)}
        fill="currentColor"
        fillOpacity="0.05"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeDasharray="3 2"
        strokeWidth="0.8"
      />

      {/* Wings */}
      {vis.hasWings && (
        <g>
          <polygon
            points={ptsToPoly([
              pr(hx * 0.2, 0, hz),
              pr(-hx * 0.35, 0, hz),
              pr(-hx * 0.5, 0, hz + hx * 1.1),
              pr(-hx * 0.1, 0, hz + hx * 1.1),
            ])}
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.15"
          />
          <polygon
            points={ptsToPoly([
              pr(hx * 0.2, 0, -hz),
              pr(-hx * 0.35, 0, -hz),
              pr(-hx * 0.5, 0, -(hz + hx * 1.1)),
              pr(-hx * 0.1, 0, -(hz + hx * 1.1)),
            ])}
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="1.15"
          />
        </g>
      )}

      {/* Main 2.5D Hull Polygons */}
      {visibleFaces.map(({ f }, idx) => (
        <polygon
          key={idx}
          points={ptsToPoly(f.pts.map((p) => pr(p.x, p.y, p.z)))}
          fill={f.kind === 'window' ? f.fill : 'currentColor'}
          fillOpacity={f.kind === 'window' ? f.opacity : Number(f.fill)}
          stroke={f.kind === 'window' ? 'var(--accent-sec)' : 'currentColor'}
          strokeWidth={f.kind === 'window' ? 1.1 : 1.25}
          strokeLinejoin="round"
        />
      ))}

      {isRound && (
        <>
          <line x1={spineA[0]} y1={spineA[1]} x2={spineB[0]} y2={spineB[1]} stroke="currentColor" strokeOpacity="0.22" strokeDasharray="3 2" strokeWidth="0.9" />
          <line x1={pr(0, hy, -hz)[0]} y1={pr(0, hy, -hz)[1]} x2={pr(0, hy, hz)[0]} y2={pr(0, hy, hz)[1]} stroke="currentColor" strokeOpacity="0.28" strokeWidth="0.9" />
        </>
      )}

      {/* Turret + Gun Barrel */}
      {vis.turret > 0 && (() => {
        const th = hy * (0.35 + vis.turret * 0.12);
        const tw = Math.min(hx, hz) * (0.38 + vis.turret * 0.08);
        const tBase = hy;
        const bEnd = pr(tw * 2.2, tBase + th * 0.55, 0);
        const bStart = pr(tw * 0.6, tBase + th * 0.55, 0);
        const tTop = [
          pr(tw, tBase + th, tw),
          pr(tw, tBase + th, -tw),
          pr(-tw, tBase + th, -tw),
          pr(-tw, tBase + th, tw),
        ];
        return (
          <g>
            <polygon points={ptsToPoly(tTop)} fill="var(--accent)" fillOpacity="0.26" stroke="var(--accent)" strokeWidth="1.2" />
            <line x1={bStart[0]} y1={bStart[1]} x2={bEnd[0]} y2={bEnd[1]} stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="square" />
          </g>
        );
      })()}

      {/* Dynamic Engine Mounts, Rotors & Undercarriage */}
      <RenderIsoAttachments vis={vis} pr={pr} hx={hx} hy={hy} hz={hz} />

      {/* Crisp Blueprint AV Callouts */}
      <g fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">
        <text x={fwdAnchorX} y={fwdAnchorY} textAnchor={bowRight ? 'start' : 'end'} fill="var(--accent)">
          F:{vis.effAv.F}
        </text>
        <text x={aftAnchorX} y={aftAnchorY} textAnchor={bowRight ? 'end' : 'start'} fill="currentColor" opacity="0.72">
          R:{vis.effAv.R}
        </text>
        <text x={topAnchorX} y={Math.max(12, topAnchorY - 4)} textAnchor="middle" fill="currentColor" opacity="0.75">
          T:{vis.effAv.T}{vis.slope > 0 ? ` (${vis.slope}°)` : ''}
        </text>
        <text x={sideAnchorX} y={Math.min(H_SVG - 14, sideAnchorY + 8)} textAnchor="middle" fill="currentColor" opacity="0.72">
          S:{vis.effAv.S} · B:{vis.effAv.B}
        </text>
        {vis.windowAreaM2 > 0 && (
          <g>
            <rect x="6" y="6" width="84" height="16" fill="var(--accent-sec-soft)" stroke="var(--accent-sec)" strokeWidth="0.9" />
            <text x="11" y="17" fontSize="8.5" fill="var(--accent-sec)">
              Win AV {vis.windowAv}
            </text>
          </g>
        )}
      </g>
    </svg>
  );
};

const RenderIsoAttachments: React.FC<{
  vis: VehicleVisualData;
  pr: (x: number, y: number, z: number) => [number, number];
  hx: number;
  hy: number;
  hz: number;
}> = ({ vis, pr, hx, hy, hz }) => {
  const wheels = vis.driveId === 'wheels';
  const tracks = vis.driveId === 'tracks';
  const legs = vis.driveId.startsWith('legs_');
  const heli = vis.driveId === 'heli';

  const nozzles: [number, number, number][] = [];
  if (vis.enginePos === 'rear') {
    nozzles.push([-hx, 0, -hz * 0.4], [-hx, 0, hz * 0.4]);
  } else if (vis.enginePos === 'front') {
    nozzles.push([hx, 0, -hz * 0.35], [hx, 0, hz * 0.35]);
  } else if (vis.enginePos === 'bottom') {
    nozzles.push([hx * 0.4, -hy, 0], [-hx * 0.4, -hy, 0]);
  } else if (vis.enginePos === 'top') {
    nozzles.push([-hx * 0.45, hy + 0.08, -hz * 0.35], [-hx * 0.45, hy + 0.08, hz * 0.35]);
  } else if (vis.enginePos === 'wings') {
    const wz = hz + (vis.hasWings ? hx * 0.45 : 0.14);
    nozzles.push([-hx * 0.25, -0.02, wz], [-hx * 0.25, -0.02, -wz]);
  }

  return (
    <g>
      {wheels &&
        [
          [hx * 0.58, -hy - 0.05, hz],
          [-hx * 0.58, -hy - 0.05, hz],
          [hx * 0.58, -hy - 0.05, -hz],
          [-hx * 0.58, -hy - 0.05, -hz],
        ].map(([wx, wy, wz], i) => {
          const [px, py] = pr(wx, wy, wz);
          return <circle key={i} cx={px} cy={py} r="6" fill="none" stroke="currentColor" strokeWidth="1.4" />;
        })}

      {tracks &&
        [hz, -hz].map((tz, i) => (
          <polygon
            key={i}
            points={ptsToPoly([
              pr(hx * 0.85, -hy + 0.03, tz),
              pr(-hx * 0.85, -hy + 0.03, tz),
              pr(-hx * 0.8, -hy - 0.08, tz),
              pr(hx * 0.8, -hy - 0.08, tz),
            ])}
            fill="currentColor"
            fillOpacity="0.25"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        ))}

      {legs &&
        [
          [hx * 0.3, hz * 0.8],
          [-hx * 0.3, hz * 0.8],
          [hx * 0.3, -hz * 0.8],
          [-hx * 0.3, -hz * 0.8],
        ].map(([lx, lz], i) => {
          const [p1x, p1y] = pr(lx, -hy, lz);
          const [p2x, p2y] = pr(lx - 0.06, -hy - 0.16, lz * 1.15);
          const [p3x, p3y] = pr(lx + 0.04, -hy - 0.3, lz * 1.1);
          return (
            <polyline
              key={i}
              points={`${p1x},${p1y} ${p2x},${p2y} ${p3x},${p3y}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          );
        })}

      {heli && (() => {
        const [m0x, m0y] = pr(0, hy, 0);
        const [m1x, m1y] = pr(0, hy + 0.18, 0);
        const [b1x, b1y] = pr(hx * 0.9, hy + 0.18, 0);
        const [b2x, b2y] = pr(-hx * 0.9, hy + 0.18, 0);
        const [b3x, b3y] = pr(0, hy + 0.18, hx * 0.9);
        const [b4x, b4y] = pr(0, hy + 0.18, -hx * 0.9);
        return (
          <g stroke="var(--accent)" strokeWidth="1.3">
            <line x1={m0x} y1={m0y} x2={m1x} y2={m1y} stroke="currentColor" />
            <line x1={b1x} y1={b1y} x2={b2x} y2={b2y} />
            <line x1={b3x} y1={b3y} x2={b4x} y2={b4y} />
          </g>
        );
      })()}

      {nozzles.map(([nx, ny, nz], i) => {
        const [sx, sy] = pr(nx, ny, nz);
        const dx = vis.enginePos === 'front' ? 0.2 : vis.enginePos === 'bottom' || vis.enginePos === 'top' ? 0 : -0.22;
        const dy = vis.enginePos === 'bottom' ? -0.18 : 0;
        const [ex, ey] = pr(nx + dx, ny + dy, nz);
        return (
          <g key={i}>
            <circle cx={sx} cy={sy} r="4" fill="var(--accent)" fillOpacity="0.35" stroke="var(--accent)" strokeWidth="1.2" />
            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="var(--accent)" strokeDasharray="3 1.5" strokeWidth="1.4" />
          </g>
        );
      })}
    </g>
  );
};

// ── DRAG-AND-DROP STACKABLE INTERIOR DECK PLANNER ─────────────────────────────

interface DeckCompartment {
  id: string;
  label: string;
  vol: number;
  cat: 'eng' | 'seats' | 'quarters' | 'custom' | 'loaded' | 'cargo' | 'free';
  defaultDeck: DeckKey;
  defaultOrder: number;
}

const DECK_LIST: { key: DeckKey; label: string }[] = [
  { key: 'upper', label: 'Upper Deck / Top' },
  { key: 'main', label: 'Main Deck' },
  { key: 'lower', label: 'Lower Hold / Keel' },
];

const InteriorRoomsDiagram: React.FC<{
  vis: VehicleVisualData;
  onChangeVisualCfg?: (patch: Partial<VehicleVisualConfig>) => void;
}> = ({ vis, onChangeVisualCfg }) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [localLayout, setLocalLayout] = useState<Record<string, RoomLayoutEntry>>({});
  const layoutMap = onChangeVisualCfg ? (vis.roomLayout || {}) : localLayout;

  const totalVol = Math.max(0.01, vis.volTotal);
  const netDeckVol = Math.max(0.01, totalVol - vis.volBreakdown.armorStruct);
  const freeVol = Math.max(0, totalVol - vis.volUsed);

  const rawCompartments: DeckCompartment[] = [];
  if (vis.volBreakdown.engineFuel > 0) {
    rawCompartments.push({
      id: 'sys_engine',
      label: `Power / Fuel (${vis.enginePos})`,
      vol: vis.volBreakdown.engineFuel,
      cat: 'eng',
      defaultDeck: vis.enginePos === 'top' ? 'upper' : vis.enginePos === 'bottom' ? 'lower' : 'main',
      defaultOrder: vis.enginePos === 'front' ? 99 : 0,
    });
  }

  (vis.roomsList || ([] as VehicleRoomVisualBlock[])).forEach((rm, idx) => {
    rawCompartments.push({
      id: rm.id || `rm_${idx}`,
      label: rm.name,
      vol: rm.volM3,
      cat: rm.kind === 'seats' ? 'seats' : rm.kind === 'quarters' ? 'quarters' : rm.kind === 'loaded' ? 'loaded' : 'custom',
      defaultDeck: rm.zone === 'top' ? 'upper' : rm.kind === 'loaded' ? 'lower' : 'main',
      defaultOrder: rm.zone === 'fwd' ? 80 - idx : rm.zone === 'aft' ? 10 + idx : 45 + idx,
    });
  });

  if (vis.volBreakdown.cargoWeap > 0) {
    rawCompartments.push({
      id: 'sys_cargo',
      label: 'Cargo / Weapons / Sys',
      vol: vis.volBreakdown.cargoWeap,
      cat: 'cargo',
      defaultDeck: 'lower',
      defaultOrder: 20,
    });
  }

  if (freeVol > 0.05) {
    rawCompartments.push({
      id: 'sys_free',
      label: 'Free Volume / Corridors',
      vol: freeVol,
      cat: 'free',
      defaultDeck: 'main',
      defaultOrder: 50,
    });
  }

  const updateLayout = (next: Record<string, RoomLayoutEntry>) => {
    if (onChangeVisualCfg) {
      onChangeVisualCfg({ roomLayout: next });
    } else {
      setLocalLayout(next);
    }
  };

  const getEntry = (c: DeckCompartment): RoomLayoutEntry => {
    const cur = layoutMap[c.id];
    if (cur) return cur;
    return { deck: c.defaultDeck, order: c.defaultOrder, split: false };
  };

  const moveItemTo = (itemId: string, targetDeck: DeckKey, targetOrder?: number) => {
    const item = rawCompartments.find((c) => c.id === itemId);
    if (!item) return;
    const prev = getEntry(item);
    const siblings = rawCompartments
      .filter((c) => c.id !== itemId && getEntry(c).deck === targetDeck)
      .sort((a, b) => getEntry(a).order - getEntry(b).order);

    const nextOrder =
      targetOrder !== undefined
        ? targetOrder
        : siblings.length > 0
          ? getEntry(siblings[siblings.length - 1]).order + 10
          : 10;

    updateLayout({
      ...layoutMap,
      [itemId]: { ...prev, deck: targetDeck, order: nextOrder },
    });
  };

  const shiftOrder = (itemId: string, dir: -1 | 1) => {
    const item = rawCompartments.find((c) => c.id === itemId);
    if (!item) return;
    const e = getEntry(item);
    const deckItems = rawCompartments
      .filter((c) => getEntry(c).deck === e.deck)
      .sort((a, b) => getEntry(a).order - getEntry(b).order);
    const idx = deckItems.findIndex((c) => c.id === itemId);
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= deckItems.length) return;
    const next = { ...layoutMap };
    deckItems.forEach((c, i) => {
      next[c.id] = { ...getEntry(c), order: i * 10 };
    });
    const aOrder = next[deckItems[idx].id].order;
    const bOrder = next[deckItems[swapIdx].id].order;
    next[deckItems[idx].id] = { ...next[deckItems[idx].id], order: bOrder };
    next[deckItems[swapIdx].id] = { ...next[deckItems[swapIdx].id], order: aOrder };
    updateLayout(next);
  };

  const toggleSplit = (itemId: string) => {
    const item = rawCompartments.find((c) => c.id === itemId);
    if (!item) return;
    const e = getEntry(item);
    updateLayout({
      ...layoutMap,
      [itemId]: { ...e, split: !e.split },
    });
  };

  const badgeStyle = (cat: string) => {
    if (cat === 'custom' || cat === 'quarters' || cat === 'seats') {
      return 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]';
    }
    if (cat === 'loaded') {
      return 'border-[var(--warn)] bg-[rgba(180,83,9,0.12)] text-[var(--ink-main)]';
    }
    if (cat === 'eng') {
      return 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-main)]';
    }
    if (cat === 'cargo') {
      return 'border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--ink-main)]';
    }
    return 'border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]';
  };

  const totalAssignedVol = rawCompartments
    .filter((c) => c.cat !== 'free')
    .reduce((s, c) => s + c.vol, 0);
  const hullOverByM3 = Math.max(0, totalAssignedVol - netDeckVol);

  return (
    <div className="space-y-2 min-w-0 max-w-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <span>← Stern (Aft)</span>
        <span className="font-mono-num">
          Drag rooms between decks · Net Deck: {r(netDeckVol, 1)} m³
          {hullOverByM3 > 0.05 && (
            <span className="ml-1.5 font-semibold text-[var(--danger)]">
              (Over by +{r(hullOverByM3, 1)} m³)
            </span>
          )}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-[var(--accent)] font-semibold">Bow (Fwd) →</span>
          {Object.keys(layoutMap).length > 0 && (
            <button
              type="button"
              onClick={() => updateLayout({})}
              className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[10px] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
            >
              Reset Layout
            </button>
          )}
        </div>
      </div>

      {/* 3 Stacked Decks (Upper / Main / Lower) — strictly isolated & non-overlapping */}
      <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1.5 space-y-2 overflow-hidden">
        {DECK_LIST.map((deckDef) => {
          const deckItems = rawCompartments
            .filter((c) => getEntry(c).deck === deckDef.key)
            .sort((a, b) => getEntry(a).order - getEntry(b).order);

          const deckVol = deckItems.reduce((s, c) => s + c.vol, 0);
          const deckPctOfNet = (deckVol / netDeckVol) * 100;
          const deckOverCap = deckVol > netDeckVol + 0.05;

          // Group consecutive split items into vertical paired bays within the deck
          type SlotColumn = { items: { comp: DeckCompartment; entry: RoomLayoutEntry }[]; totalVol: number };
          const columns: SlotColumn[] = [];
          for (const comp of deckItems) {
            const entry = getEntry(comp);
            const last = columns[columns.length - 1];
            if (entry.split && last && last.items.length === 1 && last.items[0].entry.split) {
              last.items.push({ comp, entry });
              last.totalVol += comp.vol;
            } else {
              columns.push({ items: [{ comp, entry }], totalVol: comp.vol });
            }
          }

          return (
            <div
              key={deckDef.key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragId) {
                  moveItemTo(dragId, deckDef.key);
                  setDragId(null);
                }
              }}
              className={`border p-2 overflow-hidden min-w-0 max-w-full ${
                deckOverCap
                  ? 'border-[var(--danger)] bg-[var(--bg-surface)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-[var(--ink-muted)] mb-1">
                <span className="font-semibold uppercase tracking-wide text-[var(--ink-main)]">
                  {deckDef.label}
                </span>
                <span className={`font-mono-num ${deckOverCap ? 'text-[var(--danger)] font-semibold' : ''}`}>
                  {r(deckVol, 1)} m³ ({r(deckPctOfNet, 0)}% net)
                  {deckOverCap && ` · Over +${r(deckVol - netDeckVol, 1)} m³`}
                </span>
              </div>

              {/* Clamped Deck Capacity Strip */}
              <div className="h-1.5 w-full bg-[var(--bg-well)] border border-[var(--border-line)] mb-1.5 overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.max(0, deckPctOfNet))}%` }}
                  className={`h-full transition-all ${deckOverCap ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]'}`}
                />
              </div>

              {columns.length === 0 ? (
                <div className="h-10 border border-dashed border-[var(--border-line)] flex items-center justify-center text-[10.5px] text-[var(--ink-muted)] px-2 text-center">
                  Drop room here to stack on {deckDef.label}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 items-stretch min-w-0 max-w-full overflow-hidden">
                  {columns.map((col, colIdx) => {
                    const sharePct = Math.min(100, Math.max(12, (col.totalVol / Math.max(0.1, deckVol)) * 100));
                    // Proportional basis that wraps cleanly when crowded or oversized, never overflowing the deck
                    const basisPx = Math.min(340, Math.max(132, Math.round(sharePct * 3.1)));
                    const growWeight = Math.max(1, Math.min(6, Math.round(sharePct / 16)));
                    return (
                      <div
                        key={`col-${colIdx}`}
                        style={{
                          flexGrow: growWeight,
                          flexShrink: 1,
                          flexBasis: `${basisPx}px`,
                        }}
                        className={`flex gap-1.5 min-w-0 max-w-full overflow-hidden ${
                          col.items.length > 1 ? 'flex-col' : 'flex-row'
                        }`}
                      >
                        {col.items.map(({ comp, entry }) => {
                          const deckIdx = DECK_LIST.findIndex((d) => d.key === deckDef.key);
                          const exceedsHull = comp.cat !== 'free' && comp.vol > netDeckVol + 0.05;
                          return (
                            <div
                              key={comp.id}
                              draggable
                              onDragStart={() => setDragId(comp.id)}
                              onDragEnd={() => setDragId(null)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                if (dragId && dragId !== comp.id) {
                                  moveItemTo(dragId, deckDef.key, entry.order - 1);
                                  setDragId(null);
                                }
                              }}
                              title={`${comp.label}: ${r(comp.vol, 2)} m³ (${r((comp.vol / totalVol) * 100, 1)}% hull). Drag to reorder or stack decks.`}
                              className={`border px-2 py-1.5 flex-1 min-w-0 max-w-full overflow-hidden flex flex-col justify-between gap-1 cursor-grab active:cursor-grabbing ${badgeStyle(comp.cat)} ${
                                exceedsHull ? 'ring-1 ring-inset ring-[var(--danger)]' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1.5 min-w-0">
                                <span className="text-[10.5px] font-semibold leading-tight truncate min-w-0">
                                  {comp.label}
                                </span>
                                <span
                                  className={`text-[9.5px] font-mono-num shrink-0 whitespace-nowrap ${
                                    exceedsHull ? 'text-[var(--danger)] font-bold' : 'opacity-80'
                                  }`}
                                >
                                  {r(comp.vol, 1)}m³
                                  {exceedsHull ? ' (!)' : ''}
                                </span>
                              </div>

                              {exceedsHull && (
                                <div className="text-[9px] font-semibold text-[var(--danger)] leading-tight truncate">
                                  Exceeds net hull ({r(netDeckVol, 1)} m³)
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] min-w-0">
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={deckIdx <= 0}
                                    onClick={() => moveItemTo(comp.id, DECK_LIST[deckIdx - 1].key)}
                                    title="Move up one deck"
                                    className="px-1 py-0.5 leading-none border border-[var(--border-line)] bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                                  >
                                    ↑
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deckIdx >= DECK_LIST.length - 1}
                                    onClick={() => moveItemTo(comp.id, DECK_LIST[deckIdx + 1].key)}
                                    title="Move down one deck"
                                    className="px-1 py-0.5 leading-none border border-[var(--border-line)] bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                                  >
                                    ↓
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => shiftOrder(comp.id, -1)}
                                    title="Move toward Stern"
                                    className="px-1 py-0.5 leading-none border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                                  >
                                    ←
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => shiftOrder(comp.id, 1)}
                                    title="Move toward Bow"
                                    className="px-1 py-0.5 leading-none border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                                  >
                                    →
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => toggleSplit(comp.id)}
                                  title="Pair side-by-side / half-height in deck bay"
                                  className={`px-1 py-0.5 leading-none border cursor-pointer shrink-0 ${
                                    entry.split
                                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  ½
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Room Manifest Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 text-[11px] min-w-0">
        {rawCompartments.map((c) => {
          const exceedsHull = c.cat !== 'free' && c.vol > netDeckVol + 0.05;
          return (
            <div
              key={`man_${c.id}`}
              className={`px-2 py-1 border flex items-center justify-between gap-2 min-w-0 overflow-hidden ${badgeStyle(c.cat)} ${
                exceedsHull ? 'border-[var(--danger)]' : ''
              }`}
            >
              <span className="truncate min-w-0">{c.label}</span>
              <span className={`font-mono-num shrink-0 ${exceedsHull ? 'text-[var(--danger)] font-bold' : ''}`}>
                {r(c.vol, 1)} m³
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ── 3-VIEW ORTHOGRAPHIC BLUEPRINTS ────────────────────────────────────────────

function sidePolygon(shape: VdsShapeKey, x: number, y: number, w: number, h: number, slope: number): React.ReactNode {
  const sl = slope > 0 ? Math.min(w * 0.24, (slope / 60) * h * 0.7) : 0;
  if (shape === 'sphere') {
    const r0 = Math.min(w, h) / 2;
    return <circle cx={x + w / 2} cy={y + h / 2} r={r0} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />;
  }
  if (shape === 'disk') {
    return (
      <ellipse
        cx={x + w / 2}
        cy={y + h / 2}
        rx={w / 2}
        ry={Math.max(6, h * 0.42)}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    );
  }
  if (shape === 'cyl1' || shape === 'cyl2') {
    return (
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={Math.min(h / 2, w * 0.14)}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    );
  }
  if (shape === 'hcyl1' || shape === 'hcyl2') {
    return (
      <path
        d={`M ${x} ${y + h} L ${x} ${y + h * 0.35} Q ${x + w * 0.15} ${y} ${x + w * 0.5} ${y} L ${x + w * 0.85} ${y} Q ${x + w} ${y + h * 0.1} ${x + w} ${y + h} Z`}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    );
  }
  if (shape === 'wedge') {
    return (
      <polygon
        points={`${x},${y + h} ${x + w * 0.15},${y} ${x + w},${y + h * 0.65} ${x + w},${y + h}`}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    );
  }
  if (shape === 'prism1' || shape === 'prism2') {
    return (
      <polygon
        points={`${x},${y + h} ${x + w * 0.08},${y} ${x + w * 0.82},${y} ${x + w},${y + h}`}
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    );
  }
  return (
    <polygon
      points={`${x},${y + h} ${x},${y} ${x + w - sl},${y} ${x + w},${y + h * 0.45} ${x + w},${y + h}`}
      fill="currentColor"
      fillOpacity="0.14"
      stroke="currentColor"
      strokeWidth="1.25"
    />
  );
}

const SideViewSvg: React.FC<{ vis: VehicleVisualData }> = ({ vis }) => {
  const sh = VDS_SHAPES[vis.shape];
  const maxW = 122;
  const maxH = 44;
  const actualDRatio = vis.depthM / Math.max(0.1, vis.lengthM);
  const ratio = Math.max(0.12, Math.min(1.2, actualDRatio));
  const w = sh.key === 'sphere' || sh.key === 'cube' ? 44 : maxW;
  const h = Math.max(10, Math.min(maxH, w * ratio * 1.15));
  const x = (160 - w) / 2;
  const isWalker = vis.driveId.startsWith('legs_');
  const y = 56 - h - (isWalker ? 14 : vis.driveCat === 'land' ? 8 : 10);

  return (
    <svg viewBox="0 0 160 72" className="w-full h-20 text-[var(--ink-main)]">
      <line
        x1="8"
        y1="57"
        x2="152"
        y2="57"
        stroke="currentColor"
        strokeOpacity={vis.driveCat === 'marine' ? '0.45' : '0.2'}
        strokeDasharray={vis.driveCat === 'marine' ? '4 2' : undefined}
        strokeWidth="0.9"
      />

      {sidePolygon(vis.shape, x, y, w, h, vis.slope)}

      {vis.windowAreaM2 > 0 && (
        <rect
          x={vis.windowZone === 'front' ? x + w * 0.8 : x + w * 0.45}
          y={y + h * 0.12}
          width={vis.windowZone === 'all' ? w * 0.48 : vis.windowZone === 'canopy' ? w * 0.35 : w * 0.16}
          height={Math.max(3, h * 0.34)}
          fill="var(--accent-sec)"
          fillOpacity="0.48"
          stroke="var(--accent-sec)"
          strokeWidth="0.8"
        />
      )}

      {vis.turret > 0 && (
        <g>
          <rect
            x={x + w * 0.34}
            y={y - (vis.turret * 3 + 4)}
            width={w * (0.16 + vis.turret * 0.05)}
            height={vis.turret * 3 + 4}
            fill="currentColor"
            fillOpacity="0.22"
            stroke="var(--accent)"
            strokeWidth="1.15"
          />
          <line
            x1={x + w * (0.5 + vis.turret * 0.05)}
            y1={y - (vis.turret * 1.5 + 2)}
            x2={x + w * (0.78 + vis.turret * 0.08)}
            y2={y - (vis.turret * 1.5 + 2)}
            stroke="var(--accent)"
            strokeWidth="1.4"
          />
        </g>
      )}

      {vis.driveId === 'wheels' && (
        <g>
          <circle cx={x + w * 0.22} cy={y + h + 3} r="5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx={x + w * 0.78} cy={y + h + 3} r="5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </g>
      )}
      {vis.driveId === 'tracks' && (
        <rect x={x + 4} y={y + h - 1} width={w - 8} height="8" rx="4" fill="none" stroke="currentColor" strokeWidth="1.3" />
      )}
      {vis.driveId === 'hover' && (
        <rect x={x + 2} y={y + h} width={w - 4} height="6" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeDasharray="2 1" strokeWidth="1" />
      )}
      {isWalker && (
        <g stroke="currentColor" strokeWidth="1.5" fill="none">
          <polyline points={`${x + w * 0.35},${y + h} ${x + w * 0.26},${y + h + 8} ${x + w * 0.34},${y + h + 15}`} />
          <polyline points={`${x + w * 0.65},${y + h} ${x + w * 0.58},${y + h + 8} ${x + w * 0.68},${y + h + 15}`} />
        </g>
      )}
      {vis.driveId === 'heli' && (
        <g stroke="currentColor" strokeWidth="1.2">
          <line x1={x + w * 0.48} y1={y} x2={x + w * 0.48} y2={y - 8} />
          <line x1={x + w * 0.08} y1={y - 8} x2={x + w * 0.88} y2={y - 8} stroke="var(--accent)" strokeWidth="1.5" />
          <circle cx={x + 3} cy={y + h * 0.4} r="4" fill="none" />
        </g>
      )}

      {vis.enginePos === 'rear' && (
        <line x1={x - 10} y1={y + h / 2} x2={x - 1} y2={y + h / 2} stroke="var(--accent)" strokeDasharray="3 1.5" strokeWidth="1.5" />
      )}
      {vis.enginePos === 'front' && (
        <line x1={x + w + 1} y1={y + h / 2} x2={x + w + 9} y2={y + h / 2} stroke="var(--accent)" strokeDasharray="3 1.5" strokeWidth="1.5" />
      )}
      {vis.enginePos === 'bottom' && (
        <>
          <line x1={x + w * 0.28} y1={y + h} x2={x + w * 0.28} y2={y + h + 8} stroke="var(--accent)" strokeDasharray="2 1" strokeWidth="1.4" />
          <line x1={x + w * 0.72} y1={y + h} x2={x + w * 0.72} y2={y + h + 8} stroke="var(--accent)" strokeDasharray="2 1" strokeWidth="1.4" />
        </>
      )}
      {vis.enginePos === 'top' && (
        <rect x={x + w * 0.22} y={y - 5} width={w * 0.22} height={4} fill="var(--accent)" fillOpacity="0.4" stroke="var(--accent)" strokeWidth="1" />
      )}

      <text x={x + w + 5} y={y + h / 2 + 2} fontSize="7.5" fill="var(--accent)" fontWeight="600">
        F
      </text>
      <text x={x - 15} y={y + h / 2 + 2.5} fontSize="7.5" fill="currentColor" opacity="0.55">
        R
      </text>
      <text x="80" y="68" textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.65">
        T:{vis.effAv.T} · B:{vis.effAv.B}{vis.windowAreaM2 > 0 ? ` · Win:${vis.windowAv}` : ''}
      </text>
    </svg>
  );
};

const TopViewSvg: React.FC<{ vis: VehicleVisualData }> = ({ vis }) => {
  const sh = VDS_SHAPES[vis.shape];
  const actualWRatio = vis.widthM / Math.max(0.1, vis.lengthM);
  const w = sh.key === 'sphere' || sh.key === 'cube' || sh.key === 'disk' ? 42 : 104;
  const h = Math.max(10, Math.min(46, w * actualWRatio));
  const x = (160 - w) / 2;
  const y = (72 - h) / 2;

  return (
    <svg viewBox="0 0 160 72" className="w-full h-20 text-[var(--ink-main)]">
      {vis.hasWings && (
        <>
          <polygon
            points={`${x + w * 0.35},${y} ${x + w * 0.62},${y} ${x + w * 0.5},${y - 16} ${x + w * 0.38},${y - 16}`}
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="1"
          />
          <polygon
            points={`${x + w * 0.35},${y + h} ${x + w * 0.62},${y + h} ${x + w * 0.5},${y + h + 16} ${x + w * 0.38},${y + h + 16}`}
            fill="currentColor"
            fillOpacity="0.1"
            stroke="currentColor"
            strokeWidth="1"
          />
        </>
      )}

      {sh.key === 'sphere' || sh.key === 'disk' ? (
        <circle cx={80} cy={36} r={w / 2} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />
      ) : sh.key === 'wedge' || sh.key === 'prism1' || sh.key === 'prism2' ? (
        <polygon
          points={`${x},${y} ${x + w},${y + h / 2} ${x},${y + h}`}
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      ) : (
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={sh.key.startsWith('cyl') || sh.key.startsWith('hcyl') ? Math.min(h / 2, 12) : 2}
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      )}

      {vis.enginePos === 'wings' && (
        <>
          <rect x={x + w * 0.36} y={Math.max(4, y - 10)} width={14} height={4} fill="var(--accent)" fillOpacity="0.4" stroke="var(--accent)" strokeWidth="0.9" />
          <rect x={x + w * 0.36} y={Math.min(64, y + h + 6)} width={14} height={4} fill="var(--accent)" fillOpacity="0.4" stroke="var(--accent)" strokeWidth="0.9" />
        </>
      )}

      {vis.turret > 0 && (
        <circle cx={x + w * 0.46} cy={36} r={4 + vis.turret * 2.2} fill="none" stroke="var(--accent)" strokeWidth="1.2" />
      )}

      <text x={x + w + 5} y={38.5} fontSize="8" fill="var(--accent)" fontWeight="700">
        F:{vis.effAv.F}
      </text>
      <text x={x - 4} y={38.5} textAnchor="end" fontSize="7.5" fill="currentColor" opacity="0.65">
        R:{vis.effAv.R}
      </text>
      <text x={80} y={Math.max(9, y - 3)} textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.7">
        S:{vis.effAv.S}
      </text>
      <text x={80} y={Math.min(69, y + h + 9)} textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.7">
        S:{vis.effAv.S}
      </text>
    </svg>
  );
};

const FrontViewSvg: React.FC<{ vis: VehicleVisualData }> = ({ vis }) => {
  const sh = VDS_SHAPES[vis.shape];
  const actualWRatio = vis.widthM / Math.max(0.1, vis.lengthM);
  const actualDRatio = vis.depthM / Math.max(0.1, vis.lengthM);
  const scale = 46 / Math.max(0.1, actualWRatio, actualDRatio);
  const w = Math.max(14, actualWRatio * scale);
  const h = Math.max(10, actualDRatio * scale);
  const x = (160 - w) / 2;
  const y = (64 - h) / 2;

  return (
    <svg viewBox="0 0 160 72" className="w-full h-20 text-[var(--ink-main)]">
      <line x1="22" y1="62" x2="138" y2="62" stroke="currentColor" strokeOpacity="0.2" strokeWidth="0.8" />
      {sh.key === 'sphere' || sh.key === 'cyl1' || sh.key === 'cyl2' ? (
        <circle cx={80} cy={y + h / 2} r={Math.min(w, h) / 2} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />
      ) : sh.key === 'hcyl1' || sh.key === 'hcyl2' ? (
        <path
          d={`M ${x} ${y + h} A ${w / 2} ${h} 0 0 1 ${x + w} ${y + h} Z`}
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      ) : sh.key === 'prism1' || sh.key === 'prism2' ? (
        <polygon
          points={`${x},${y + h} ${80},${y} ${x + w},${y + h}`}
          fill="currentColor"
          fillOpacity="0.14"
          stroke="currentColor"
          strokeWidth="1.25"
        />
      ) : sh.key === 'disk' ? (
        <ellipse cx={80} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />
      ) : (
        <rect x={x} y={y} width={w} height={h} fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />
      )}

      {vis.windowAreaM2 > 0 && (
        <rect
          x={80 - w * 0.34}
          y={y + h * 0.16}
          width={w * 0.68}
          height={Math.max(3, h * 0.32)}
          fill="var(--accent-sec)"
          fillOpacity="0.48"
          stroke="var(--accent-sec)"
          strokeWidth="0.8"
        />
      )}

      {vis.turret > 0 && (
        <rect x={80 - w * 0.25} y={y - 7} width={w * 0.5} height={7} fill="none" stroke="var(--accent)" strokeWidth="1.15" />
      )}

      <text x="80" y="69" textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.65">
        {r(vis.widthM, 1)}m × {r(vis.depthM, 1)}m{vis.windowAreaM2 > 0 ? ` · Win AV ${vis.windowAv}` : ''}
      </text>
    </svg>
  );
};
