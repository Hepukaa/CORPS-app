import React, { useRef, useState } from 'react';
import { WeaponHudData } from '../engine/weaponMath';

interface WeaponVisualProps {
  hud: WeaponHudData;
}

const REL_LABELS = ['I', 'II', 'III', 'IV', 'V', 'VI'];

export const WeaponVisual: React.FC<WeaponVisualProps> = ({ hud }) => {
  const vis = hud.visual;
  const [isoView, setIsoView] = useState<boolean>(false);
  const [yawDeg, setYawDeg] = useState<number>(28);
  const [pitchDeg, setPitchDeg] = useState<number>(16);
  const dragRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const corpsIni = hud.ini.includes('/') ? hud.ini.split('/').pop()!.trim() : hud.ini;
  const corpsSz = hud.sz.includes('CORPS')
    ? hud.sz.slice(hud.sz.indexOf('CORPS')).trim()
    : hud.sz;

  return (
    <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-3 mb-4">
      {/* Primary 4-column CORPS HUD */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">CORPS Damage</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {hud.dvc}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            CORPS DV
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">
            {vis?.kind === 'melee' ? 'CORPS Reach & Grip' : 'CORPS Range Mod'}
          </div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {vis?.kind === 'melee' ? hud.rc : hud.rm}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            {vis?.kind === 'melee'
              ? hud.rm
              : hud.effRangeM
                ? `Eff. ${hud.effRangeM} m`
                : 'CORPS Range'}
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">Mass / CORPS Size</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {hud.mass}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            {corpsSz}
          </div>
        </div>

        <div className="min-w-0 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-2">
          <div className="text-[11px] text-[var(--ink-muted)] truncate">ROF / CORPS Init / Cost</div>
          <div className="text-base sm:text-lg font-bold font-mono-num leading-tight text-[var(--ink-main)] break-words">
            {hud.rof}
          </div>
          <div className="text-xs font-semibold font-mono-num text-[var(--accent)] break-words">
            Init {corpsIni} · {hud.cost}
          </div>
        </div>
      </div>

      {/* Technical Schematic (Side Profile & 360° Click-Drag 2.5D Iso) */}
      {vis && (
        <div className="mt-2.5 border border-[var(--border-line)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] text-[var(--ink-muted)]">
              Weapon Schematic
              {isoView && (
                <span className="ml-2 font-mono-num text-[10px]">
                  (Drag to orbit 360° · {yawDeg}° / {pitchDeg}°)
                </span>
              )}
            </span>
            <div className="flex items-stretch border border-[var(--border-line)]">
              <button
                type="button"
                onClick={() => setIsoView(false)}
                className={`px-2 py-0.5 text-[10.5px] border-r border-[var(--border-line)] cursor-pointer ${
                  !isoView
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                Side Profile
              </button>
              <button
                type="button"
                onClick={() => setIsoView(true)}
                className={`px-2 py-0.5 text-[10.5px] cursor-pointer ${
                  isoView
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                2.5D Iso (360°)
              </button>
            </div>
          </div>

          <div
            onPointerDown={(e) => {
              if (!isoView) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = { x: e.clientX, y: e.clientY, yaw: yawDeg, pitch: pitchDeg };
            }}
            onPointerMove={(e) => {
              if (!isoView || !dragRef.current) return;
              const dx = e.clientX - dragRef.current.x;
              const dy = e.clientY - dragRef.current.y;
              setYawDeg(Math.round(((dragRef.current.yaw + dx * 0.85) % 360 + 360) % 360));
              setPitchDeg(Math.max(-55, Math.min(60, Math.round(dragRef.current.pitch + dy * 0.55))));
            }}
            onPointerUp={(e) => {
              if (dragRef.current) {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                dragRef.current = null;
              }
            }}
            className={isoView ? 'touch-none cursor-grab active:cursor-grabbing select-none' : ''}
          >
            {vis.kind === 'melee' ? (
              <MeleeSchematic
                lengthCm={vis.meleeLengthCm || 90}
                type={vis.meleeType ?? 3}
                balance={vis.meleeBalance ?? 1}
                iso={isoView}
                yawDeg={yawDeg}
                pitchDeg={pitchDeg}
              />
            ) : (
              <FirearmSchematic
                barrelCm={vis.barrelCm}
                receiverCm={vis.receiverCm}
                stockCm={vis.stockCm}
                magType={vis.magType}
                hasScope={vis.hasScope}
                hasLaser={vis.hasLaser}
                hasSuppressor={vis.hasSuppressor}
                hasMuzzleBrake={vis.hasMuzzleBrake}
                hasBipod={vis.hasBipod}
                bullpup={vis.bullpup}
                recoilless={vis.recoilless}
                energyKind={vis.energyKind}
                folds={vis.folds}
                iso={isoView}
                yawDeg={yawDeg}
                pitchDeg={pitchDeg}
              />
            )}
          </div>
        </div>
      )}

      {/* Reliability 6-Step Strip */}
      {hud.relRow !== undefined && (
        <div className="mt-2 flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="sm:w-20 shrink-0 text-[var(--ink-muted)]">Reliability</span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 flex-1 min-w-0 w-full sm:w-auto font-mono-num">
            {REL_LABELS.map((lbl, idx) => {
              const active = idx === hud.relRow;
              const highRisk = idx >= 4;
              return (
                <div
                  key={lbl}
                  className={`text-center py-0.5 text-[11px] border ${
                    active
                      ? highRisk
                        ? 'bg-[var(--danger)] text-white border-[var(--danger)] font-bold'
                        : 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] border-[var(--border-line)]'
                  }`}
                >
                  {lbl}
                </div>
              );
            })}
          </div>
          <span className="text-[11px] font-mono-num text-[var(--ink-muted)] shrink-0">
            Class {REL_LABELS[hud.relRow]}
          </span>
        </div>
      )}
    </div>
  );
};

interface Pt3 {
  x: number;
  y: number;
  z: number;
}

function projectWeaponPt(p: Pt3, yawDeg: number, pitchDeg: number, cx = 160, cy = 40): [number, number] {
  const yr = (yawDeg * Math.PI) / 180;
  const pr = (pitchDeg * Math.PI) / 180;
  const x1 = p.x * Math.cos(yr) - p.z * Math.sin(yr);
  const z1 = p.x * Math.sin(yr) + p.z * Math.cos(yr);
  const y2 = p.y * Math.cos(pr) - z1 * Math.sin(pr);
  return [cx + x1, cy - y2];
}

function isoPrismFaces(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  yawDeg: number,
  pitchDeg: number,
  stroke = 'currentColor',
  fill = 'currentColor',
  baseOpacity = 0.22
): React.ReactNode {
  const yr = (yawDeg * Math.PI) / 180;
  const pr = (pitchDeg * Math.PI) / 180;
  const prj = (x: number, y: number, z: number): [number, number] => projectWeaponPt({ x, y, z }, yawDeg, pitchDeg);
  const depthZ = (x: number, y: number, z: number) => {
    const zRot = x * Math.sin(yr) + z * Math.cos(yr);
    return y * Math.sin(pr) + zRot * Math.cos(pr);
  };

  const corners = {
    LTF: [x1, y1, z1],
    LTR: [x0, y1, z1],
    LBF: [x1, y0, z1],
    LBR: [x0, y0, z1],
    RTF: [x1, y1, z0],
    RTR: [x0, y1, z0],
    RBF: [x1, y0, z0],
    RBR: [x0, y0, z0],
  };

  const quads: { pts: number[][]; op: number }[] = [
    { pts: [corners.LTF, corners.LTR, corners.RTR, corners.RTF], op: baseOpacity * 0.7 },
    { pts: [corners.LBF, corners.RBF, corners.RBR, corners.LBR], op: baseOpacity * 1.1 },
    { pts: [corners.LTF, corners.LBF, corners.LBR, corners.LTR], op: baseOpacity },
    { pts: [corners.RTF, corners.RTR, corners.RBR, corners.RBF], op: baseOpacity * 0.85 },
    { pts: [corners.LTF, corners.RTF, corners.RBF, corners.LBF], op: baseOpacity * 1.2 },
    { pts: [corners.LTR, corners.LBR, corners.RBR, corners.RTR], op: baseOpacity * 1.2 },
  ];

  const sorted = quads
    .map((q) => {
      const avg = q.pts.reduce((a, c) => [a[0] + c[0] / 4, a[1] + c[1] / 4, a[2] + c[2] / 4], [0, 0, 0]);
      return { ...q, d: depthZ(avg[0], avg[1], avg[2]) };
    })
    .sort((a, b) => a.d - b.d);

  return (
    <g>
      {sorted.map((q, idx) => (
        <polygon
          key={idx}
          points={q.pts.map(([x, y, z]) => prj(x, y, z).map((n) => n.toFixed(1)).join(',')).join(' ')}
          fill={fill}
          fillOpacity={q.op}
          stroke={stroke}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}

const FirearmSchematic: React.FC<{
  barrelCm: number;
  receiverCm: number;
  stockCm: number;
  magType?: string;
  hasScope?: boolean;
  hasLaser?: boolean;
  hasSuppressor?: boolean;
  hasMuzzleBrake?: boolean;
  hasBipod?: boolean;
  bullpup?: boolean;
  recoilless?: boolean;
  energyKind?: 'laser' | 'pb' | 'maser' | 'plasma' | 'rail';
  folds?: number;
  iso?: boolean;
  yawDeg: number;
  pitchDeg: number;
}> = ({
  barrelCm,
  receiverCm,
  stockCm,
  magType,
  hasScope,
  hasLaser,
  hasSuppressor,
  hasMuzzleBrake,
  hasBipod,
  bullpup,
  recoilless,
  energyKind,
  folds,
  iso,
  yawDeg,
  pitchDeg,
}) => {
  const total = Math.max(10, barrelCm + receiverCm + stockCm);
  // Scale overall drawn length smoothly with real weapon length (pistols compact, rifles full-width)
  const drawW = Math.max(116, Math.min(256, 86 + total * 1.42));
  const x0 = -drawW / 2;

  // Keep authentic component ratios without artificially starving the receiver or stretching short barrels
  const rawBar = Math.max(4, barrelCm);
  const rawRec = Math.max(6, receiverCm);
  const rawStk = stockCm > 0 ? Math.max(6, stockCm) : 0;
  const rawSum = rawBar + rawRec + rawStk;

  let bw = (rawBar / rawSum) * drawW;
  let rw = (rawRec / rawSum) * drawW;
  let sw = (rawStk / rawSum) * drawW;

  // Enforce readable minimum pixel widths while preserving relative proportions
  const minRec = Math.min(drawW * 0.34, 28);
  const minBar = Math.min(drawW * 0.25, 16);
  const minStk = rawStk > 0 ? Math.min(drawW * 0.24, 18) : 0;
  bw = Math.max(minBar, bw);
  rw = Math.max(minRec, rw);
  sw = rawStk > 0 ? Math.max(minStk, sw) : 0;
  const normScale = drawW / (bw + rw + sw);
  bw *= normScale;
  rw *= normScale;
  sw *= normScale;

  // Realistic forend/handguard sleeve covers the rear portion of longer rifle/SMG barrels
  const hasForend = !energyKind && rawStk > 0 && bw > rw * 0.6;
  const forendW = hasForend ? Math.min(bw * 0.42, rw * 0.72) : 0;

  const stockX = x0;
  const recX = stockX + sw;
  const barX = recX + rw;
  const gripX = bullpup ? recX + rw * 0.65 : recX + rw * 0.2;
  const magX = bullpup ? recX + rw * 0.22 : recX + rw * 0.62;

  // Flat 2D offsets (centered horizontally so shorter guns look compact rather than stretched)
  const flatStockX = Math.max(18, (320 - drawW) / 2);
  const flatRecX = flatStockX + sw;
  const flatBarX = flatRecX + rw;
  const flatGripX = bullpup ? flatRecX + rw * 0.65 : flatRecX + rw * 0.2;
  const flatMagX = bullpup ? flatRecX + rw * 0.22 : flatRecX + rw * 0.62;

  const prj = (x: number, y: number, z: number) => projectWeaponPt({ x, y, z }, yawDeg, pitchDeg);

  const energyLabel =
    energyKind === 'laser'
      ? 'Laser'
      : energyKind === 'pb'
        ? 'Particle Beam'
        : energyKind === 'maser'
          ? 'Maser'
          : energyKind === 'plasma'
            ? 'Plasma'
            : energyKind === 'rail'
              ? 'Railgun'
              : '';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[var(--ink-muted)] mb-1">
        <span>
          {iso ? '360° 2.5D Isometric' : 'Side Profile'}
          {energyLabel ? ` · ${energyLabel}` : ''}
          {bullpup ? ' · Bullpup' : ''}
          {recoilless ? ' · Recoilless Venturi' : ''}
          {hasSuppressor ? ' · Suppressed' : ''}
          {hasMuzzleBrake ? ' · Muzzle Brake' : ''}
          {hasBipod ? ' · Bipod' : ''}
        </span>
        <span className="font-mono-num text-[var(--ink-main)] shrink-0">
          {Math.round(total)} cm total ({Math.round(barrelCm)} cm barrel)
        </span>
      </div>

      {iso ? (
        <svg viewBox="0 0 320 82" className="w-full h-24 text-[var(--ink-main)]">
          <line x1="12" y1="68" x2="308" y2="68" stroke="currentColor" strokeOpacity="0.18" strokeWidth="0.75" />
          {sw > 0 && isoPrismFaces(stockX, recX, -6, 6, -4, 4, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.16)}
          {isoPrismFaces(recX, barX, -7, 8, -5, 5, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.24)}
          {forendW > 4 &&
            isoPrismFaces(barX, barX + forendW, -4, 6, -4, 4, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.18)}
          {isoPrismFaces(
            barX + (forendW > 4 ? forendW * 0.85 : 0),
            barX + (hasSuppressor ? Math.max(10, bw * 0.72) : hasMuzzleBrake ? Math.max(10, bw - 8) : bw),
            energyKind === 'rail' ? -4 : -2,
            energyKind === 'rail' ? 5 : 4,
            -2.6,
            2.6,
            yawDeg,
            pitchDeg,
            'currentColor',
            'currentColor',
            energyKind ? 0.18 : 0.42
          )}
          {hasSuppressor &&
            isoPrismFaces(
              barX + Math.max(10, bw * 0.72),
              barX + bw,
              -5,
              5,
              -4,
              4,
              yawDeg,
              pitchDeg,
              'var(--accent)',
              'var(--accent)',
              0.25
            )}
          {hasMuzzleBrake && !hasSuppressor &&
            isoPrismFaces(
              barX + Math.max(10, bw - 8),
              barX + bw,
              -4,
              4,
              -4,
              4,
              yawDeg,
              pitchDeg,
              'var(--accent)',
              'var(--accent)',
              0.2
            )}
          {isoPrismFaces(gripX - 4, gripX + 4, -20, -7, -3, 3, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.2)}
          {magType === 'C' &&
            isoPrismFaces(magX - 4, magX + 5, -21, -7, -3, 3, yawDeg, pitchDeg, 'var(--accent)', 'var(--accent)', 0.25)}
          {hasScope &&
            isoPrismFaces(recX + rw * 0.15, recX + rw * 0.8, 10, 16, -3, 3, yawDeg, pitchDeg, 'var(--accent)', 'var(--accent)', 0.22)}
          {hasBipod && (() => {
            const pTop = prj(barX + bw * 0.55, -2, 0);
            const pL = prj(barX + bw * 0.65, -22, 10);
            const pR = prj(barX + bw * 0.65, -22, -10);
            return (
              <g stroke="var(--accent)" strokeWidth="1.2">
                <line x1={pTop[0]} y1={pTop[1]} x2={pL[0]} y2={pL[1]} />
                <line x1={pTop[0]} y1={pTop[1]} x2={pR[0]} y2={pR[1]} />
              </g>
            );
          })()}
          {hasLaser && (() => {
            const p0 = prj(barX + bw, 0, 0);
            const p1 = prj(barX + bw + 45, 0, 0);
            return <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} stroke="var(--accent)" strokeDasharray="3 2" strokeWidth="1.1" />;
          })()}
        </svg>
      ) : (
        <svg viewBox="0 0 320 64" className="w-full h-16 text-[var(--ink-main)]">
          <line x1="12" y1="54" x2="308" y2="54" stroke="currentColor" strokeOpacity="0.18" strokeWidth="0.75" />

          {sw > 0 && (
            <polygon
              points={`${flatStockX},24 ${flatRecX},22 ${flatRecX},33 ${flatStockX},40`}
              fill="currentColor"
              fillOpacity="0.12"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          )}

          {recoilless && (
            <polygon
              points={`${flatRecX - 14},17 ${flatRecX},22 ${flatRecX},32 ${flatRecX - 14},37`}
              fill="none"
              stroke="currentColor"
              strokeDasharray="2 1.5"
              strokeWidth="1.1"
            />
          )}

          <rect
            x={flatRecX}
            y="20"
            width={rw}
            height="15"
            fill="currentColor"
            fillOpacity="0.22"
            stroke="currentColor"
            strokeWidth="1.25"
          />

          {forendW > 4 && (
            <rect
              x={flatBarX}
              y="22"
              width={forendW}
              height="10.5"
              fill="currentColor"
              fillOpacity="0.15"
              stroke="currentColor"
              strokeWidth="1.05"
            />
          )}

          <rect
            x={flatBarX + (forendW > 4 ? forendW : 0)}
            y={energyKind === 'rail' ? '21' : '23.5'}
            width={Math.max(
              6,
              (hasSuppressor ? Math.max(10, bw * 0.72) : hasMuzzleBrake ? Math.max(10, bw - 8) : bw) -
                (forendW > 4 ? forendW : 0)
            )}
            height={energyKind === 'rail' ? '10' : '5.5'}
            fill="currentColor"
            fillOpacity={energyKind ? '0.14' : '0.78'}
            stroke="currentColor"
            strokeWidth="1.1"
          />

          {hasSuppressor && (
            <rect
              x={flatBarX + Math.max(10, bw * 0.72)}
              y="21"
              width={Math.max(10, bw * 0.28)}
              height="10"
              fill="currentColor"
              fillOpacity="0.28"
              stroke="var(--accent)"
              strokeWidth="1.2"
            />
          )}

          {hasMuzzleBrake && !hasSuppressor && (
            <rect
              x={flatBarX + Math.max(10, bw - 8)}
              y="22"
              width="8"
              height="8"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.2"
            />
          )}

          {hasBipod && (
            <g stroke="var(--accent)" strokeWidth="1.2">
              <line x1={flatBarX + bw * 0.55} y1="29" x2={flatBarX + bw * 0.55 + 8} y2="53" />
              <line x1={flatBarX + bw * 0.55} y1="29" x2={flatBarX + bw * 0.55 - 4} y2="53" strokeOpacity="0.55" />
            </g>
          )}

          {energyKind && folds && folds > 0
            ? Array.from({ length: Math.min(4, folds) }).map((_, i) => (
                <line
                  key={i}
                  x1={flatBarX + ((i + 1) / (folds + 1)) * bw}
                  y1="20"
                  x2={flatBarX + ((i + 1) / (folds + 1)) * bw}
                  y2="32"
                  stroke="var(--accent)"
                  strokeWidth="1.2"
                />
              ))
            : null}

          <polygon
            points={`${flatGripX},35 ${flatGripX + 9},35 ${flatGripX + 5},50 ${flatGripX - 3},50`}
            fill="currentColor"
            fillOpacity="0.15"
            stroke="currentColor"
            strokeWidth="1.1"
          />

          {magType === 'C' && (
            <polygon
              points={`${flatMagX},35 ${flatMagX + 9},35 ${flatMagX + 12},49 ${flatMagX + 3},49`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.3"
            />
          )}
          {magType === 'R' && (
            <circle cx={flatRecX + rw * 0.55} cy="27.5" r="5.5" fill="none" stroke="var(--accent)" strokeWidth="1.3" />
          )}
          {magType === 'I' && (
            <rect
              x={flatRecX + rw * 0.25}
              y="28"
              width={rw * 0.5}
              height="5"
              fill="none"
              stroke="var(--accent)"
              strokeDasharray="2 1"
              strokeWidth="1.1"
            />
          )}
          {magType === 'E' && (
            <path
              d={`M ${flatMagX + 4} 35 Q ${flatMagX + 4} 48 ${flatMagX - 10} 51`}
              fill="none"
              stroke="var(--accent)"
              strokeDasharray="2.5 1.5"
              strokeWidth="1.3"
            />
          )}

          {hasScope && (
            <g>
              <rect x={flatRecX + rw * 0.15} y="10" width={Math.max(24, rw * 0.7)} height="6" fill="none" stroke="var(--accent)" strokeWidth="1.2" />
              <line x1={flatRecX + rw * 0.3} y1="16" x2={flatRecX + rw * 0.3} y2="20" stroke="var(--accent)" strokeWidth="1.2" />
              <line x1={flatRecX + rw * 0.65} y1="16" x2={flatRecX + rw * 0.65} y2="20" stroke="var(--accent)" strokeWidth="1.2" />
            </g>
          )}

          {hasLaser && (
            <line x1={flatBarX + bw} y1="30" x2="314" y2="30" stroke="var(--accent)" strokeDasharray="3 2" strokeWidth="1" />
          )}

          <text x={flatStockX + sw / 2} y="61" textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.55">
            {sw > 0 ? 'Stock' : ''}
          </text>
          <text x={flatRecX + rw / 2} y="61" textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.65">
            Rec.
          </text>
          <text x={flatBarX + bw / 2} y="61" textAnchor="middle" fontSize="7.5" fill="currentColor" opacity="0.65">
            {energyKind ? 'Tube' : 'Barrel'}
          </text>
        </svg>
      )}
    </div>
  );
};

const MeleeSchematic: React.FC<{
  lengthCm: number;
  type: number;
  balance: number;
  iso?: boolean;
  yawDeg: number;
  pitchDeg: number;
}> = ({ lengthCm, type, balance, iso, yawDeg, pitchDeg }) => {
  const bpFrac = [0.22, 0.48, 0.7, 0.84][balance] ?? 0.48;
  const bpX = 25 + bpFrac * 270;
  const bpIso = projectWeaponPt({ x: -130 + bpFrac * 260, y: 0, z: 0 }, yawDeg, pitchDeg, 160, 32);

  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] mb-1">
        <span>{iso ? '360° 2.5D Melee Perspective & Center of Mass' : 'Melee Profile & Center of Mass'}</span>
        <span className="font-mono-num text-[var(--ink-main)]">{lengthCm} cm overall</span>
      </div>
      <svg viewBox="0 0 320 64" className="w-full h-16 text-[var(--ink-main)]">
        {iso ? (
          <g>
            {isoPrismFaces(-130, type === 4 ? 50 : -65, -3, 3, -3, 3, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.25)}
            {isoPrismFaces(type === 4 ? 50 : -65, 130, -5, 5, -2, 2, yawDeg, pitchDeg, 'currentColor', 'currentColor', 0.2)}
            <circle cx={bpIso[0]} cy={bpIso[1]} r="3.5" fill="var(--accent)" />
          </g>
        ) : (
          <>
            <rect x="25" y="24" width={type === 4 ? '185' : '65'} height="6" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.2" />
            {type === 0 && (
              <path d="M 90 27 Q 150 12 200 28 T 295 24" fill="none" stroke="currentColor" strokeWidth="1.6" />
            )}
            {type === 1 && (
              <rect x="90" y="21" width="195" height="12" rx="3" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
            )}
            {type === 2 && (
              <>
                <line x1="90" y1="15" x2="90" y2="39" stroke="currentColor" strokeWidth="1.8" />
                <polygon points="90,23 295,27 90,31" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.2" />
              </>
            )}
            {type === 3 && (
              <>
                <line x1="90" y1="13" x2="90" y2="41" stroke="currentColor" strokeWidth="2" />
                <polygon points="90,21 268,21 295,27 268,33 90,33" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.2" />
              </>
            )}
            {type === 4 && (
              <path d="M 210 24 L 245 10 Q 275 18 272 42 L 210 30 Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.3" />
            )}
            <line x1={bpX} y1="8" x2={bpX} y2="46" stroke="var(--accent)" strokeDasharray="2 1.5" strokeWidth="1.1" />
            <circle cx={bpX} cy="28" r="3" fill="var(--accent)" />
            <text x={bpX} y="56" textAnchor="middle" fontSize="8" fill="var(--accent)" fontWeight="600">
              CoM
            </text>
          </>
        )}
      </svg>
    </div>
  );
};
