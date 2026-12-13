import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { HexTerrainCell, HexTileOverlay, HexToken, TerrainType } from '../lib/storage';

interface HexMapIsoCanvasProps {
  gridCols: number;
  gridRows: number;
  hexScaleM: number;
  activeZ: number;
  tokens: HexToken[];
  terrain: HexTerrainCell[];
  tileOverlays: HexTileOverlay[];
  tokenImages: Map<string, string>;
  selectedTokenId: string | null;
  onSelectToken: (id: string | null) => void;
  onClickHex?: (q: number, r: number, z: number) => void;
}

const SQRT3 = Math.sqrt(3);

function isoHexWorldCenter(q: number, r: number, radius: number): { wx: number; wy: number } {
  return {
    wx: radius * SQRT3 * (q + 0.5 * (r & 1)),
    wy: radius * 1.5 * r,
  };
}

function isoTokenGlyph(category: HexToken['category']): React.ReactNode {
  switch (category) {
    case 'conventional':
      return (
        <g stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round" fill="none">
          <line x1={-8} y1={1} x2={8} y2={1} />
          <line x1={-2} y1={1} x2={-4} y2={6} />
          <line x1={2} y1={1} x2={2} y2={5} />
          <line x1={-8} y1={1} x2={-9} y2={4} />
        </g>
      );
    case 'energy':
      return (
        <polygon points="1,-8 -5,1 0,1 -2,8 6,-1 1,-1" fill="#fde047" stroke="#ffffff" strokeWidth={0.9} />
      );
    case 'melee':
      return (
        <g stroke="#ffffff" strokeWidth={1.6} strokeLinecap="round">
          <line x1={-6} y1={6} x2={6} y2={-6} />
          <line x1={-5} y1={1} x2={-1} y2={5} />
        </g>
      );
    case 'vehicle':
      return (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <rect x={-7} y={-4} width={14} height={8} rx={2} />
          <line x1={-3} y1={-4} x2={-3} y2={4} />
          <line x1={4} y1={0} x2={9} y2={0} />
        </g>
      );
    case 'systems':
      return (
        <path d="M0,-7 L6,-4 L5,3 L0,7 L-5,3 L-6,-4 Z" fill="none" stroke="#ffffff" strokeWidth={1.5} />
      );
    case 'special':
      return (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <circle cx={0} cy={1} r={5} />
          <line x1={0} y1={-4} x2={3} y2={-7} />
        </g>
      );
    case 'npc':
      return (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <circle cx={0} cy={-1} r={5} />
          <circle cx={-2} cy={-1} r={0.9} fill="#ffffff" />
          <circle cx={2} cy={-1} r={0.9} fill="#ffffff" />
          <line x1={-2} y1={5} x2={2} y2={5} />
        </g>
      );
    case 'item':
      return (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <rect x={-5} y={-4} width={10} height={9} rx={1} />
          <line x1={-5} y1={-1} x2={5} y2={-1} />
        </g>
      );
    case 'character':
    default:
      return (
        <g fill="#ffffff">
          <circle cx={0} cy={-4} r={3} />
          <path d="M-5,6 C-5,1 5,1 5,6 Z" />
        </g>
      );
  }
}

const TERRAIN_ISO_STYLE: Record<
  TerrainType,
  { top: string; side: string; stroke: string; extrude: number }
> = {
  clear: { top: 'rgba(248, 250, 252, 0.14)', side: '#334155', stroke: 'rgba(148,163,184,0.35)', extrude: 0 },
  floor: { top: '#475569', side: '#1e293b', stroke: '#94a3b8', extrude: 4 },
  light_cover: { top: '#22c55e', side: '#15803d', stroke: '#86efac', extrude: 9 },
  heavy_cover: { top: '#eab308', side: '#a16207', stroke: '#fef08a', extrude: 16 },
  wall: { top: '#64748b', side: '#334155', stroke: '#cbd5e1', extrude: 28 },
  water: { top: '#0ea5e9', side: '#0369a1', stroke: '#7dd3fc', extrude: 2 },
  difficult: { top: '#f97316', side: '#9a3412', stroke: '#fdba74', extrude: 6 },
  smoke: { top: 'rgba(203, 213, 225, 0.72)', side: 'rgba(148, 163, 184, 0.45)', stroke: '#e2e8f0', extrude: 22 },
};

export const HexMapIsoCanvas: React.FC<HexMapIsoCanvasProps> = ({
  gridCols,
  gridRows,
  hexScaleM,
  activeZ,
  tokens,
  terrain,
  tileOverlays,
  tokenImages,
  selectedTokenId,
  onSelectToken,
  onClickHex,
}) => {
  const [yawDeg, setYawDeg] = useState<number>(35);
  const [pitchDeg, setPitchDeg] = useState<number>(48);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showAllLayers, setShowAllLayers] = useState<boolean>(true);

  const dragRef = useRef<{
    mode: 'orbit' | 'pan';
    startX: number;
    startY: number;
    yaw: number;
    pitch: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);

  const hexRadius = 18;
  const worldCenterX = (hexRadius * SQRT3 * (gridCols - 0.5)) / 2;
  const worldCenterY = (hexRadius * 1.5 * (gridRows - 1)) / 2;
  const layerStep = 34;

  const viewW = 920;
  const viewH = 560;

  const yawRad = (yawDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;
  const cosY = Math.cos(yawRad);
  const sinY = Math.sin(yawRad);
  const sinP = Math.sin(pitchRad);
  const cosP = Math.cos(pitchRad);

  const project = (wx: number, wy: number, wz: number) => {
    const dx = wx - worldCenterX;
    const dy = wy - worldCenterY;
    // Rotate around Z axis (yaw), then tilt by pitch
    const rx = dx * cosY - dy * sinY;
    const ry = dx * sinY + dy * cosY;
    const sx = viewW / 2 + pan.x + rx * zoom;
    const sy = viewH / 2 + pan.y + (ry * sinP - wz * cosP) * zoom;
    const depth = ry * cosP + wz * sinP;
    return { sx, sy, depth };
  };

  // All Z layers present (up to activeZ unless showAllLayers includes higher)
  const visibleLayers = useMemo(() => {
    const s = new Set<number>([0, activeZ]);
    for (const c of terrain) s.add(c.z ?? 0);
    for (const t of tokens) s.add(t.z ?? 0);
    for (const o of tileOverlays) s.add(o.z ?? 0);
    const list = Array.from(s).sort((a, b) => a - b);
    return showAllLayers ? list.filter((z) => z <= activeZ) : [activeZ];
  }, [terrain, tokens, tileOverlays, activeZ, showAllLayers]);

  const terrainByLayer = useMemo(() => {
    const m = new Map<string, TerrainType>();
    for (const c of terrain) {
      if (c.type !== 'clear') {
        m.set(`${c.z ?? 0}:${c.q},${c.r}`, c.type);
      }
    }
    return m;
  }, [terrain]);

  // Compute sorted render items per layer so depth sorting is crisp
  const layerRenderData = useMemo(() => {
    return visibleLayers.map((z) => {
      const wz = (z - activeZ) * layerStep;
      const isBelow = z < activeZ;

      const cells: Array<{
        q: number;
        r: number;
        type: TerrainType;
        depth: number;
        topPts: string;
        sidePolys: string[];
      }> = [];

      for (let r = 0; r < gridRows; r++) {
        for (let q = 0; q < gridCols; q++) {
          const type = terrainByLayer.get(`${z}:${q},${r}`) || 'clear';
          // On non-active lower layers, only draw painted cells or lightweight grid
          if (isBelow && type === 'clear' && (q + r) % 2 !== 0) continue;
          const { wx, wy } = isoHexWorldCenter(q, r, hexRadius);
          const style = TERRAIN_ISO_STYLE[type] || TERRAIN_ISO_STYLE.clear;
          const extrude = style.extrude;

          const baseVerts: Array<{ sx: number; sy: number }> = [];
          const topVerts: Array<{ sx: number; sy: number }> = [];
          for (let i = 0; i < 6; i++) {
            const ang = ((60 * i - 30) * Math.PI) / 180;
            const vx = wx + (hexRadius - 0.6) * Math.cos(ang);
            const vy = wy + (hexRadius - 0.6) * Math.sin(ang);
            baseVerts.push(project(vx, vy, wz));
            topVerts.push(project(vx, vy, wz + extrude));
          }

          const centerProj = project(wx, wy, wz + extrude * 0.5);
          const sidePolys: string[] = [];
          if (extrude > 0) {
            for (let i = 0; i < 6; i++) {
              const ni = (i + 1) % 6;
              // Draw front-facing side walls (where edge is lower on screen than center)
              const edgeMidY = (baseVerts[i].sy + baseVerts[ni].sy) * 0.5;
              if (edgeMidY >= centerProj.sy - 2) {
                sidePolys.push(
                  `${topVerts[i].sx.toFixed(1)},${topVerts[i].sy.toFixed(1)} ${topVerts[ni].sx.toFixed(1)},${topVerts[ni].sy.toFixed(1)} ${baseVerts[ni].sx.toFixed(1)},${baseVerts[ni].sy.toFixed(1)} ${baseVerts[i].sx.toFixed(1)},${baseVerts[i].sy.toFixed(1)}`
                );
              }
            }
          }

          cells.push({
            q,
            r,
            type,
            depth: centerProj.depth,
            topPts: topVerts.map((v) => `${v.sx.toFixed(1)},${v.sy.toFixed(1)}`).join(' '),
            sidePolys,
          });
        }
      }
      cells.sort((a, b) => a.depth - b.depth);

      // Overlays on this layer mapped with 2D affine matrix from unit rect (0,0)-(1,1) to projected corners
      const overlays = tileOverlays
        .filter((o) => (o.z ?? 0) === z)
        .map((o) => {
          const tl = isoHexWorldCenter(o.q, o.r, hexRadius);
          const x0 = tl.wx - hexRadius * SQRT3 * 0.5;
          const y0 = tl.wy - hexRadius;
          const wWorld = hexRadius * SQRT3 * (o.spanCols + 0.5);
          const hWorld = hexRadius * (1.5 * o.spanRows + 0.5);

          const p00 = project(x0, y0, wz + 1);
          const p10 = project(x0 + wWorld, y0, wz + 1);
          const p01 = project(x0, y0 + hWorld, wz + 1);

          // SVG matrix(a, b, c, d, e, f) maps (0,0)->(e,f), (100,0)->(e+100a, f+100b), (0,100)->(e+100c, f+100d)
          const a = (p10.sx - p00.sx) / 100;
          const b = (p10.sy - p00.sy) / 100;
          const c = (p01.sx - p00.sx) / 100;
          const d = (p01.sy - p00.sy) / 100;
          const e = p00.sx;
          const f = p00.sy;
          return {
            overlay: o,
            matrix: `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${c.toFixed(4)} ${d.toFixed(4)} ${e.toFixed(2)} ${f.toFixed(2)})`,
          };
        });

      // Billboarded tokens on this layer, depth-sorted back-to-front
      const layerTokens = tokens
        .filter((t) => (t.z ?? 0) === z)
        .map((t) => {
          const { wx, wy } = isoHexWorldCenter(t.q, t.r, hexRadius);
          const cellType = terrainByLayer.get(`${z}:${t.q},${t.r}`) || 'clear';
          const lift = (TERRAIN_ISO_STYLE[cellType]?.extrude || 0) + 1;
          const pos = project(wx, wy, wz + lift);
          return { token: t, sx: pos.sx, sy: pos.sy, depth: pos.depth };
        })
        .sort((a, b) => a.depth - b.depth);

      return { z, isBelow, cells, overlays, layerTokens };
    });
  }, [visibleLayers, gridRows, gridCols, terrainByLayer, tileOverlays, tokens, yawDeg, pitchDeg, zoom, pan, activeZ]);

  return (
    <div className="relative bg-slate-950 select-none overflow-hidden">
      {/* Floating Controls */}
      <div className="absolute top-2 left-2 z-10 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="px-2 py-1 bg-slate-900/90 border border-slate-700 text-slate-200 font-mono">
          2.5D Iso · Drag to Orbit · Shift+Drag Pan · Z{activeZ >= 0 ? `+${activeZ}` : activeZ}
        </span>
        <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-900/90 border border-slate-700 text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={showAllLayers}
            onChange={(e) => setShowAllLayers(e.target.checked)}
            className="accent-cyan-400"
          />
          Stack Lower Z
        </label>
      </div>

      <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
          className="p-1.5 bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
          title="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
          className="p-1.5 bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
          title="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setYawDeg(35);
            setPitchDeg(48);
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="px-2 py-1 text-[11px] bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          title="Reset 2.5D camera"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <svg
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="w-full h-[540px] block cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: e.shiftKey || e.button === 1 || e.button === 2 ? 'pan' : 'orbit',
            startX: e.clientX,
            startY: e.clientY,
            yaw: yawDeg,
            pitch: pitchDeg,
            panX: pan.x,
            panY: pan.y,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d) return;
          const dx = e.clientX - d.startX;
          const dy = e.clientY - d.startY;
          if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true;
          if (d.mode === 'pan') {
            setPan({ x: d.panX + dx, y: d.panY + dy });
          } else {
            // Natural drag direction: dragging right turns scene naturally (never reversed)
            setYawDeg((d.yaw - dx * 0.55 + 360) % 360);
            setPitchDeg(Math.max(18, Math.min(76, d.pitch + dy * 0.35)));
          }
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onWheel={(e) => {
          e.preventDefault();
          setZoom((z) =>
            Math.max(0.4, Math.min(2.4, Number((z + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2))))
          );
        }}
      >
        <defs>
          <radialGradient id="iso-bg-grad" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
          <filter id="iso-lower-blur">
            <feGaussianBlur stdDeviation="1.8" />
          </filter>
        </defs>

        <rect width={viewW} height={viewH} fill="url(#iso-bg-grad)" />

        {layerRenderData.map(({ z, isBelow, cells, overlays, layerTokens }) => (
          <g
            key={`iso-layer-${z}`}
            opacity={isBelow ? 0.55 : 1}
            filter={isBelow ? 'url(#iso-lower-blur)' : undefined}
          >
            {/* Hex Cells & Extruded Prisms */}
            {cells.map((cell) => {
              const st = TERRAIN_ISO_STYLE[cell.type] || TERRAIN_ISO_STYLE.clear;
              return (
                <g
                  key={`c-${z}-${cell.q}-${cell.r}`}
                  onClick={() => {
                    if (!dragRef.current?.moved) onClickHex?.(cell.q, cell.r, z);
                  }}
                >
                  {cell.sidePolys.map((pts, idx) => (
                    <polygon
                      key={idx}
                      points={pts}
                      fill={st.side}
                      stroke={st.stroke}
                      strokeWidth={0.5}
                      strokeOpacity={0.5}
                    />
                  ))}
                  <polygon
                    points={cell.topPts}
                    fill={st.top}
                    stroke={st.stroke}
                    strokeWidth={cell.type === 'clear' ? 0.6 : 0.9}
                  />
                </g>
              );
            })}

            {/* Projected Map Tile Overlays on this Z-plane */}
            {overlays.map(({ overlay, matrix }) => (
              <g key={overlay.id} transform={matrix} opacity={overlay.opacity} className="pointer-events-none">
                <image
                  href={overlay.imageData}
                  x={0}
                  y={0}
                  width={100}
                  height={100}
                  preserveAspectRatio="none"
                />
              </g>
            ))}

            {/* Billboarded 2D Entities (always facing camera upright) */}
            {layerTokens.map(({ token, sx, sy }) => {
              const isSel = token.id === selectedTokenId;
              const imgHref = token.imageData || tokenImages.get(token.buildId);
              const entityW = Math.max(24, Math.min(52, 32 * zoom));
              const entityH = Math.max(28, Math.min(64, 38 * zoom));
              const shortLabel = token.name.length > 14 ? `${token.name.slice(0, 12)}…` : token.name;
              const clipId = `iso-clip-${token.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

              return (
                <g
                  key={token.id}
                  transform={`translate(${sx.toFixed(1)}, ${sy.toFixed(1)})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!dragRef.current?.moved) {
                      onSelectToken(isSel ? null : token.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {/* Ground shadow ellipse */}
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={entityW * 0.44}
                    ry={entityW * 0.22}
                    fill="rgba(0,0,0,0.45)"
                    stroke={isSel ? '#facc15' : token.color}
                    strokeWidth={isSel ? 2 : 1.1}
                  />
                  {/* Upright Billboard Standee Card */}
                  {imgHref ? (
                    <>
                      <defs>
                        <clipPath id={clipId}>
                          <rect
                            x={-entityW / 2}
                            y={-entityH - 2}
                            width={entityW}
                            height={entityH}
                            rx={4}
                          />
                        </clipPath>
                      </defs>
                      <rect
                        x={-entityW / 2 - 1}
                        y={-entityH - 3}
                        width={entityW + 2}
                        height={entityH + 2}
                        rx={5}
                        fill="#0f172a"
                        stroke={isSel ? '#facc15' : token.color}
                        strokeWidth={isSel ? 2.4 : 1.5}
                      />
                      <image
                        href={imgHref}
                        x={-entityW / 2}
                        y={-entityH - 2}
                        width={entityW}
                        height={entityH}
                        preserveAspectRatio="xMidYMid meet"
                        clipPath={`url(#${clipId})`}
                      />
                    </>
                  ) : (
                    <g transform={`translate(0, ${-entityH * 0.52})`}>
                      <rect
                        x={-entityW * 0.42}
                        y={-entityH * 0.46}
                        width={entityW * 0.84}
                        height={entityH * 0.92}
                        rx={5}
                        fill={token.color}
                        stroke={isSel ? '#facc15' : '#ffffff'}
                        strokeWidth={isSel ? 2.4 : 1.3}
                      />
                      {isoTokenGlyph(token.category)}
                    </g>
                  )}

                  {/* Floating Nameplate */}
                  <g transform={`translate(0, ${-entityH - 12})`} className="pointer-events-none">
                    <rect
                      x={-Math.max(26, shortLabel.length * 3.3 + 8)}
                      y={-9}
                      width={Math.max(52, shortLabel.length * 6.6 + 16)}
                      height={15}
                      rx={3}
                      fill="rgba(15, 23, 42, 0.88)"
                      stroke={isSel ? '#facc15' : 'rgba(148,163,184,0.35)'}
                      strokeWidth={0.8}
                    />
                    <text
                      textAnchor="middle"
                      y={2}
                      fontSize={9.5}
                      fill="#f8fafc"
                      className="font-semibold"
                    >
                      {shortLabel}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        ))}
      </svg>

      <div className="px-3 py-1.5 bg-slate-900 border-t border-slate-800 flex flex-wrap justify-between gap-2 text-[11px] text-slate-400 font-mono">
        <span>
          Yaw {Math.round(yawDeg)}° · Pitch {Math.round(pitchDeg)}° · Zoom {Math.round(zoom * 100)}%
        </span>
        <span>
          Scale: {hexScaleM}m/hex · Showing {visibleLayers.length} Z-layer{visibleLayers.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );
};
