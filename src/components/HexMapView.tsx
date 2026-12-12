import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  Crosshair,
  Flame,
  HardDrive,
  Layers,
  MapPin,
  MousePointer2,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  HexTerrainCell,
  HexToken,
  SavedBuild,
  SavedHexMap,
  TerrainType,
  makeSafeId,
} from '../lib/storage';
import { corpsRangeCheck } from '../engine/weaponMath';
import { User } from '../lib/firebase';

interface HexMapViewProps {
  savedBuilds: SavedBuild[];
  savedMaps: SavedHexMap[];
  activeBuildToken: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'>;
  pendingDropToken: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> | null;
  onConsumePendingDrop: () => void;
  user: User | null;
  onSaveMap: (map: SavedHexMap, target: 'local' | 'cloud', isUpdate: boolean) => Promise<void>;
  onDeleteMap: (map: SavedHexMap) => Promise<void>;
}

// Odd-r offset <-> cube helpers (pointy-top hexes)
function offsetToCube(q: number, r: number): { x: number; y: number; z: number } {
  const x = q - ((r - (r & 1)) >> 1);
  const z = r;
  const y = -x - z;
  return { x, y, z };
}

function cubeToOffset(x: number, z: number): { q: number; r: number } {
  const q = x + ((z - (z & 1)) >> 1);
  return { q, r: z };
}

function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  const ca = offsetToCube(a.q, a.r);
  const cb = offsetToCube(b.q, b.r);
  return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.y - cb.y), Math.abs(ca.z - cb.z));
}

function cubeRound(xf: number, yf: number, zf: number): { x: number; y: number; z: number } {
  let rx = Math.round(xf);
  let ry = Math.round(yf);
  let rz = Math.round(zf);
  const dx = Math.abs(rx - xf);
  const dy = Math.abs(ry - yf);
  const dz = Math.abs(rz - zf);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy > dz) ry = -rx - rz;
  else rz = -rx - ry;
  return { x: rx, y: ry, z: rz };
}

function hexLine(a: { q: number; r: number }, b: { q: number; r: number }): { q: number; r: number }[] {
  const n = hexDistance(a, b);
  if (n === 0) return [a];
  const ca = offsetToCube(a.q, a.r);
  const cb = offsetToCube(b.q, b.r);
  const out: { q: number; r: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const cr = cubeRound(
      ca.x + (cb.x - ca.x) * t + 1e-6,
      ca.y + (cb.y - ca.y) * t + 1e-6,
      ca.z + (cb.z - ca.z) * t - 2e-6
    );
    out.push(cubeToOffset(cr.x, cr.z));
  }
  return out;
}

const SQRT3 = Math.sqrt(3);

function hexCenter(q: number, r: number, size: number): { cx: number; cy: number } {
  const cx = size * SQRT3 * (q + 0.5 * (r & 1)) + size * 1.4;
  const cy = size * 1.5 * r + size * 1.4;
  return { cx, cy };
}

function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + size * Math.cos(angle)).toFixed(1)},${(cy + size * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

const TERRAIN_META: Record<TerrainType, { label: string; fill: string; darkFill: string; blocksLos?: boolean; av?: string }> = {
  clear:       { label: 'Clear',            fill: '#ffffff', darkFill: '#121f36' },
  light_cover: { label: 'Light Cover (AV2)', fill: '#dcfce7', darkFill: '#143322', av: 'AV 2' },
  heavy_cover: { label: 'Heavy Cover (AV10)', fill: '#fde68a', darkFill: '#3b2e0a', av: 'AV 10' },
  wall:        { label: 'Wall (Blocks LOS)', fill: '#64748b', darkFill: '#334155', blocksLos: true, av: 'AV 20+' },
  water:       { label: 'Water',            fill: '#bae6fd', darkFill: '#0c2d48' },
  difficult:   { label: 'Difficult / Rubble', fill: '#fed7aa', darkFill: '#3f230d' },
  smoke:       { label: 'Smoke (Blocks LOS)', fill: '#e2e8f0', darkFill: '#2b303a', blocksLos: true },
};

const TOKEN_COLORS = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#be185d'];

const QUICK_MARKERS: { label: string; token: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> }[] = [
  {
    label: 'Infantry (Rifle)',
    token: {
      buildId: 'preset_inf',
      name: 'Infantry (Rifle)',
      category: 'marker',
      color: '#2563eb',
      rangeM: 169,
      blastM: 0,
      lengthM: 0.6,
      widthM: 0.6,
      speedMs: 6,
      dvSummary: 'DV 8 (RMod 5)',
      avSummary: 'AV 2/3',
      notes: 'Standard CORPS human trooper (2m hex, 6 m/s sprint)',
    },
  },
  {
    label: 'Sedan (4.6m)',
    token: {
      buildId: 'preset_car',
      name: 'Sedan (4.6m)',
      category: 'vehicle',
      color: '#0891b2',
      rangeM: 0,
      blastM: 0,
      lengthM: 4.6,
      widthM: 1.9,
      speedMs: 42,
      dvSummary: 'Ram DV 16',
      avSummary: 'AV 2/1/1',
      notes: 'TL10 passenger car',
    },
  },
  {
    label: 'MBT Tank (8m)',
    token: {
      buildId: 'preset_tank',
      name: 'MBT Tank (8m)',
      category: 'vehicle',
      color: '#059669',
      rangeM: 2116,
      blastM: 8,
      lengthM: 8.0,
      widthM: 3.7,
      speedMs: 19,
      dvSummary: '120mm DV 350',
      avSummary: 'AV 150/60/30',
      notes: 'Main battle tank footprint & cannon',
    },
  },
  {
    label: 'Frag Grenade',
    token: {
      buildId: 'preset_gren',
      name: 'Frag Grenade',
      category: 'systems',
      color: '#dc2626',
      rangeM: 25,
      blastM: 10,
      lengthM: 0.1,
      widthM: 0.1,
      speedMs: 0,
      dvSummary: 'Core DV 12 / Frag 10m',
      avSummary: '—',
      notes: 'Hand grenade blast marker (5m lethal, 10m frag)',
    },
  },
];

export function buildToHexToken(build: SavedBuild): Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> {
  const colorByCat: Record<string, string> = {
    conventional: '#2563eb',
    energy: '#7c3aed',
    melee: '#d97706',
    special: '#be185d',
    vehicle: '#059669',
    systems: '#dc2626',
    reverse: '#0891b2',
  };
  return {
    buildId: build.id,
    name: build.name,
    category: build.category,
    color: colorByCat[build.category] || '#2563eb',
    imageData: build.imageData || undefined,
    rangeM: build.summary.rangeM || 0,
    blastM: build.summary.blastM || 0,
    lengthM: build.summary.lengthM || 0,
    widthM: build.summary.widthM || 0,
    speedMs: build.summary.speedMs || 0,
    dvSummary: build.summary.dvSummary || build.summary.primaryStat || '',
    avSummary: build.summary.avSummary || '',
    notes: build.notes || build.summary.secondaryStat || '',
  };
}

export const HexMapView: React.FC<HexMapViewProps> = ({
  savedBuilds,
  savedMaps,
  activeBuildToken,
  pendingDropToken,
  onConsumePendingDrop,
  user,
  onSaveMap,
  onDeleteMap,
}) => {
  const [mapId, setMapId] = useState<string>(() => makeSafeId('map'));
  const [mapName, setMapName] = useState('CORPS Tactical Grid');
  const [mapStorage, setMapStorage] = useState<'local' | 'cloud' | null>(null);
  const [hexScaleM, setHexScaleM] = useState(2); // CORPS standard = 2m/hex
  const [gridCols, setGridCols] = useState(18);
  const [gridRows, setGridRows] = useState(12);
  const [zoom, setZoom] = useState(1);

  const [tool, setTool] = useState<'select' | 'measure' | 'terrain'>('select');
  const [terrainBrush, setTerrainBrush] = useState<TerrainType>('wall');
  const [tokens, setTokens] = useState<HexToken[]>([]);
  const [terrain, setTerrain] = useState<HexTerrainCell[]>([]);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [placingToken, setPlacingToken] = useState<Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> | null>(null);

  const [measureA, setMeasureA] = useState<{ q: number; r: number } | null>(null);
  const [measureB, setMeasureB] = useState<{ q: number; r: number } | null>(null);

  const [showRanges, setShowRanges] = useState(true);
  const [showBlasts, setShowBlasts] = useState(true);
  const [showMoveReach, setShowMoveReach] = useState(true);
  const [showCoords, setShowCoords] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [savingMap, setSavingMap] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // If user clicked "Place on Map" from Library or Calculator, auto-drop or ready placement
  React.useEffect(() => {
    if (!pendingDropToken) return;
    const centerQ = Math.floor(gridCols / 2);
    const centerR = Math.floor(gridRows / 2);
    const newTok: HexToken = {
      ...pendingDropToken,
      id: makeSafeId('tok'),
      q: centerQ,
      r: centerR,
      facing: 0,
    };
    setTokens((prev) => [...prev.slice(0, 39), newTok]);
    setSelectedTokenId(newTok.id);
    setTool('select');
    setStatusMsg(`Placed "${newTok.name}" at (${centerQ}, ${centerR}). Click any hex to move it.`);
    onConsumePendingDrop();
  }, [pendingDropToken, gridCols, gridRows, onConsumePendingDrop]);

  const terrainMap = useMemo(() => {
    const m = new Map<string, TerrainType>();
    for (const c of terrain) {
      if (c.type !== 'clear') m.set(`${c.q},${c.r}`, c.type);
    }
    return m;
  }, [terrain]);

  const selectedToken = useMemo(
    () => tokens.find((t) => t.id === selectedTokenId) || null,
    [tokens, selectedTokenId]
  );

  // Resolve image thumbnail from savedBuilds if token came from a saved build
  const tokenImages = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of savedBuilds) {
      if (b.imageData) m.set(b.id, b.imageData);
    }
    return m;
  }, [savedBuilds]);

  const baseHexSize = 26;
  const hexSize = baseHexSize * zoom;
  const pxPerMeter = (hexSize * SQRT3) / Math.max(0.5, hexScaleM);
  const svgW = Math.ceil(hexSize * SQRT3 * (gridCols + 0.5) + hexSize * 2.4);
  const svgH = Math.ceil(hexSize * 1.5 * gridRows + hexSize * 2.4);

  const losInfo = useMemo(() => {
    if (!measureA || !measureB) return null;
    const distHex = hexDistance(measureA, measureB);
    const distM = distHex * hexScaleM;
    const line = hexLine(measureA, measureB);
    const blockers = line
      .slice(1, -1)
      .filter((cell) => {
        const t = terrainMap.get(`${cell.q},${cell.r}`);
        return t ? Boolean(TERRAIN_META[t].blocksLos) : false;
      });
    // Derive RMod from selected token's effRangeM = (RMod + 8)^2 => RMod = round(sqrt(rangeM) - 8)
    let rmod = 5;
    let baseDv = 0;
    if (selectedToken) {
      if (selectedToken.rangeM > 0) {
        rmod = Math.max(0, Math.round(Math.sqrt(selectedToken.rangeM) - 8));
      }
      const dvMatch = selectedToken.dvSummary.match(/DV\s*(\d+)/i);
      if (dvMatch) baseDv = Number(dvMatch[1]) || 0;
    }
    const corps = corpsRangeCheck(distM, rmod, baseDv);
    return { distHex, distM, line, blockers, corps, rmod, hasWeapon: Boolean(selectedToken && selectedToken.rangeM > 0) };
  }, [measureA, measureB, hexScaleM, terrainMap, selectedToken]);

  function handleHexClick(q: number, r: number) {
    if (placingToken) {
      const newTok: HexToken = {
        ...placingToken,
        id: makeSafeId('tok'),
        q,
        r,
        facing: 0,
      };
      setTokens((prev) => [...prev.slice(0, 39), newTok]);
      setSelectedTokenId(newTok.id);
      setPlacingToken(null);
      setStatusMsg(`Placed "${newTok.name}" at (${q}, ${r}).`);
      return;
    }

    if (tool === 'terrain') {
      setTerrain((prev) => {
        const filtered = prev.filter((c) => !(c.q === q && c.r === r));
        if (terrainBrush === 'clear') return filtered;
        return [...filtered.slice(0, 249), { q, r, type: terrainBrush }];
      });
      return;
    }

    if (tool === 'measure') {
      if (!measureA || (measureA && measureB)) {
        setMeasureA({ q, r });
        setMeasureB(null);
      } else {
        setMeasureB({ q, r });
      }
      return;
    }

    // Select / Move mode: check if clicking an existing token
    const clickedTok = tokens.find((t) => t.q === q && t.r === r);
    if (clickedTok) {
      setSelectedTokenId(clickedTok.id === selectedTokenId ? null : clickedTok.id);
      return;
    }
    // Otherwise move selected token to clicked hex
    if (selectedTokenId) {
      setTokens((prev) => prev.map((t) => (t.id === selectedTokenId ? { ...t, q, r } : t)));
    }
  }

  function rotateSelected(delta: number) {
    if (!selectedTokenId) return;
    setTokens((prev) =>
      prev.map((t) => (t.id === selectedTokenId ? { ...t, facing: (((t.facing + delta) % 6) + 6) % 6 } : t))
    );
  }

  function deleteSelected() {
    if (!selectedTokenId) return;
    setTokens((prev) => prev.filter((t) => t.id !== selectedTokenId));
    setSelectedTokenId(null);
  }

  function duplicateSelected() {
    if (!selectedToken) return;
    const copy: HexToken = {
      ...selectedToken,
      id: makeSafeId('tok'),
      q: Math.min(gridCols - 1, selectedToken.q + 1),
    };
    setTokens((prev) => [...prev.slice(0, 39), copy]);
    setSelectedTokenId(copy.id);
  }

  async function handleSaveCurrentMap(target: 'local' | 'cloud') {
    if (target === 'cloud' && !user) {
      setStatusMsg('Sign in with Google (in the Library tab or header) to save maps to your cloud account.');
      return;
    }
    setSavingMap(true);
    try {
      const isUpdate = mapStorage === target;
      const now = Date.now();
      const mapDoc: SavedHexMap = {
        id: isUpdate ? mapId : makeSafeId('map'),
        ownerId: target === 'cloud' && user ? user.uid : 'local',
        name: (mapName.trim() || 'CORPS Tactical Grid').slice(0, 100),
        hexScaleM,
        gridCols,
        gridRows,
        tokens,
        terrain,
        storage: target,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onSaveMap(mapDoc, target, isUpdate);
      setMapId(mapDoc.id);
      setMapStorage(target);
      setStatusMsg(`Saved map "${mapDoc.name}" to ${target === 'cloud' ? 'Cloud Account' : 'Local Browser'}.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save map.');
    } finally {
      setSavingMap(false);
    }
  }

  function loadMap(m: SavedHexMap) {
    setMapId(m.id);
    setMapName(m.name);
    setMapStorage(m.storage);
    setHexScaleM(m.hexScaleM || 2);
    setGridCols(m.gridCols || 18);
    setGridRows(m.gridRows || 12);
    setTokens(m.tokens || []);
    setTerrain(m.terrain || []);
    setSelectedTokenId(null);
    setMeasureA(null);
    setMeasureB(null);
    setStatusMsg(`Loaded map "${m.name}" (${m.hexScaleM}m/hex).`);
  }

  // Range ring radii for selected token
  const selectedRangeRings = useMemo(() => {
    if (!selectedToken || !showRanges || selectedToken.rangeM <= 0) return [];
    const rmod = Math.max(0, Math.round(Math.sqrt(selectedToken.rangeM) - 8));
    const zeroPenM = rmod * rmod;
    const effMaxM = selectedToken.rangeM;
    const rings: { rM: number; label: string; color: string; dash: string }[] = [];
    if (zeroPenM > 0) rings.push({ rM: zeroPenM, label: `0-Pen ${zeroPenM}m`, color: '#16a34a', dash: '4 3' });
    if (36 < effMaxM) rings.push({ rM: 36, label: '−1 DV 36m', color: '#d97706', dash: '5 4' });
    rings.push({ rM: effMaxM, label: `Eff Max ${effMaxM}m`, color: '#dc2626', dash: '7 4' });
    return rings;
  }, [selectedToken, showRanges]);

  return (
    <div className="space-y-3">
      {/* Top Map Toolbar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              maxLength={100}
              aria-label="Tactical map name"
              className="px-2.5 py-1 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] w-48"
            />
            <select
              aria-label="Meters per hex scale"
              value={hexScaleM}
              onChange={(e) => setHexScaleM(Number(e.target.value))}
              className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            >
              <option value={1}>1 m / hex (Close CQB)</option>
              <option value={2}>2 m / hex (CORPS Standard)</option>
              <option value={5}>5 m / hex (Street / Squad)</option>
              <option value={10}>10 m / hex (Vehicle Combat)</option>
              <option value={50}>50 m / hex (Armor / Artillery)</option>
              <option value={100}>100 m / hex (Long Range)</option>
              <option value={1000}>1 km / hex (Air / Naval)</option>
            </select>
            <select
              aria-label="Grid dimensions"
              value={`${gridCols}x${gridRows}`}
              onChange={(e) => {
                const [c, rr] = e.target.value.split('x').map(Number);
                setGridCols(c);
                setGridRows(rr);
              }}
              className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            >
              <option value="14x10">14 × 10 Hexes</option>
              <option value="18x12">18 × 12 Hexes</option>
              <option value="24x16">24 × 16 Hexes</option>
            </select>
            <div className="inline-flex items-center border border-[var(--border-line)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 text-[11px] font-mono-num">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                className="p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSaveCurrentMap('local')}
              disabled={savingMap}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5" /> Save Local
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void handleSaveCurrentMap('cloud')}
                disabled={savingMap}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" /> Save Cloud
              </button>
            )}
            {savedMaps.length > 0 && (
              <select
                aria-label="Load a saved map"
                value=""
                onChange={(e) => {
                  const found = savedMaps.find((m) => `${m.storage}:${m.id}` === e.target.value);
                  if (found) loadMap(found);
                }}
                className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="">Load Map ({savedMaps.length})…</option>
                {savedMaps.map((m) => (
                  <option key={`${m.storage}:${m.id}`} value={`${m.storage}:${m.id}`}>
                    {m.name} ({m.hexScaleM}m/hex · {m.storage})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3000);
                  return;
                }
                setConfirmClear(false);
                setTokens([]);
                setTerrain([]);
                setSelectedTokenId(null);
                setMeasureA(null);
                setMeasureB(null);
                setStatusMsg('Cleared map tokens and terrain.');
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs border cursor-pointer ${
                confirmClear
                  ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                  : 'border-[var(--border-line)] text-[var(--danger)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" /> {confirmClear ? 'Confirm Clear?' : 'Clear'}
            </button>
          </div>
        </div>

        {/* Modes & Overlay Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)] text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTool('select');
                setPlacingToken(null);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 border cursor-pointer ${
                tool === 'select' && !placingToken
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" /> Select / Move
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('measure');
                setPlacingToken(null);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 border cursor-pointer ${
                tool === 'measure'
                  ? 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" /> Measure LOS & Range
            </button>
            <button
              type="button"
              onClick={() => {
                setTool('terrain');
                setPlacingToken(null);
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 border cursor-pointer ${
                tool === 'terrain'
                  ? 'border-[var(--warn)] bg-[var(--warn)] text-white font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" /> Paint Terrain
            </button>

            {tool === 'terrain' && (
              <select
                aria-label="Terrain brush type"
                value={terrainBrush}
                onChange={(e) => setTerrainBrush(e.target.value as TerrainType)}
                className="px-2 py-1 text-xs border border-[var(--warn)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                {Object.entries(TERRAIN_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-main)]">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={showRanges} onChange={(e) => setShowRanges(e.target.checked)} className="accent-[var(--accent)]" />
              Range Rings
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={showBlasts} onChange={(e) => setShowBlasts(e.target.checked)} className="accent-[var(--accent)]" />
              Blast Radii
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={showMoveReach} onChange={(e) => setShowMoveReach(e.target.checked)} className="accent-[var(--accent)]" />
              1s Move
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input type="checkbox" checked={showCoords} onChange={(e) => setShowCoords(e.target.checked)} className="accent-[var(--accent)]" />
              Coords
            </label>
          </div>
        </div>
      </div>

      {/* Main Split: Left Palette/Inspector + Right Interactive SVG Hex Map */}
      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-3 items-start">
        {/* Left Sidebar: Add Items & Selected Token Inspector */}
        <aside className="space-y-3">
          {/* Drop Builds onto Map */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
            <div className="font-semibold flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" /> Add Builds to Map
            </div>

            <button
              type="button"
              onClick={() => {
                setPlacingToken(activeBuildToken);
                setStatusMsg(`Click any hex to place "${activeBuildToken.name}".`);
              }}
              className="w-full px-2.5 py-2 text-left border border-[var(--ok)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <div className="font-semibold text-[var(--ok)] truncate">
                + Place Active Calculator Build
              </div>
              <div className="text-[11px] text-[var(--ink-muted)] truncate">
                {activeBuildToken.name}
              </div>
            </button>

            <div>
              <label className="block text-[11px] text-[var(--ink-muted)] mb-1">From Saved Library ({savedBuilds.length})</label>
              {savedBuilds.length === 0 ? (
                <div className="text-[11px] text-[var(--ink-muted)] italic">
                  Save any weapon, vehicle, or grenade to place it directly from here.
                </div>
              ) : (
                <select
                  aria-label="Place a saved build on map"
                  value=""
                  onChange={(e) => {
                    const found = savedBuilds.find((b) => `${b.storage}:${b.id}` === e.target.value);
                    if (found) {
                      const tok = buildToHexToken(found);
                      setPlacingToken(tok);
                      setStatusMsg(`Click any hex to place "${tok.name}".`);
                    }
                  }}
                  className="w-full px-2 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                >
                  <option value="">Choose a saved build to place…</option>
                  {savedBuilds.map((b) => (
                    <option key={`${b.storage}:${b.id}`} value={`${b.storage}:${b.id}`}>
                      {b.name} (TL{b.tl} · {b.folder || 'General'})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <div className="text-[11px] text-[var(--ink-muted)] mb-1">Quick Tactical Markers</div>
              <div className="grid grid-cols-2 gap-1">
                {QUICK_MARKERS.map((qm) => (
                  <button
                    key={qm.label}
                    type="button"
                    onClick={() => {
                      setPlacingToken(qm.token);
                      setStatusMsg(`Click any hex to place "${qm.label}".`);
                    }}
                    className="px-2 py-1 text-[11px] text-left border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] truncate cursor-pointer"
                  >
                    + {qm.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Selected Token Inspector */}
          {selectedToken && (
            <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm leading-tight text-[var(--ink-main)]">{selectedToken.name}</div>
                  <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    Hex ({selectedToken.q}, {selectedToken.r}) · Facing {selectedToken.facing * 60}°
                  </div>
                </div>
                <span
                  className="w-3.5 h-3.5 shrink-0 border border-[var(--border-strong)]"
                  style={{ backgroundColor: selectedToken.color }}
                />
              </div>

              {(selectedToken.imageData || tokenImages.get(selectedToken.buildId)) && (
                <img
                  src={selectedToken.imageData || tokenImages.get(selectedToken.buildId)}
                  alt={selectedToken.name}
                  className="w-full h-28 object-cover border border-[var(--border-line)]"
                />
              )}

              <div className="space-y-1 font-mono-num text-[11px] bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
                {selectedToken.dvSummary && <div><span className="text-[var(--ink-muted)]">DV:</span> {selectedToken.dvSummary}</div>}
                {selectedToken.avSummary && <div><span className="text-[var(--ink-muted)]">AV:</span> {selectedToken.avSummary}</div>}
                {selectedToken.rangeM > 0 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Eff Range:</span> {selectedToken.rangeM}m ({(selectedToken.rangeM / hexScaleM).toFixed(1)} hex)
                  </div>
                )}
                {selectedToken.blastM > 0 && (
                  <div className="text-[var(--danger)]">
                    <span className="text-[var(--ink-muted)]">Blast Radius:</span> {selectedToken.blastM}m ({(selectedToken.blastM / hexScaleM).toFixed(1)} hex)
                  </div>
                )}
                {selectedToken.lengthM > 1 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Footprint:</span> {selectedToken.lengthM.toFixed(1)}m × {selectedToken.widthM.toFixed(1)}m
                  </div>
                )}
                {selectedToken.speedMs > 0 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Top Speed:</span> {selectedToken.speedMs.toFixed(1)} m/s ({(selectedToken.speedMs / hexScaleM).toFixed(1)} hex/s)
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 pt-1">
                <button
                  type="button"
                  onClick={() => rotateSelected(-1)}
                  className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                  title="Rotate 60° counter-clockwise"
                >
                  <RotateCcw className="w-3 h-3" /> −60°
                </button>
                <button
                  type="button"
                  onClick={() => rotateSelected(1)}
                  className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                  title="Rotate 60° clockwise"
                >
                  <RotateCw className="w-3 h-3" /> +60°
                </button>
                <button
                  type="button"
                  onClick={duplicateSelected}
                  className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1 cursor-pointer"
                  title="Duplicate token"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="px-2 py-1 border border-[var(--danger)] text-[var(--danger)] inline-flex items-center gap-1 ml-auto cursor-pointer"
                  title="Remove token"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1 pt-1">
                <span className="text-[10px] text-[var(--ink-muted)] mr-1">Color:</span>
                {TOKEN_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Set token color ${c}`}
                    onClick={() =>
                      setTokens((prev) => prev.map((t) => (t.id === selectedToken.id ? { ...t, color: c } : t)))
                    }
                    className={`w-4 h-4 border cursor-pointer ${selectedToken.color === c ? 'border-[var(--ink-main)] scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <p className="text-[10px] text-[var(--ink-muted)]">Click any empty hex on the map to move this token there.</p>
            </div>
          )}

          {/* Measure / LOS Readout */}
          {losInfo && (
            <div className="border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] p-3 space-y-1 text-xs">
              <div className="font-semibold flex items-center gap-1.5 text-[var(--accent-sec)]">
                <Crosshair className="w-3.5 h-3.5" /> CORPS LOS & Range Check
              </div>
              <div className="font-mono-num text-[11px]">
                Distance: <strong>{losInfo.distHex} hexes</strong> ({losInfo.distM.toFixed(1)} m)
              </div>
              <div className="font-mono-num text-[11px]">
                LOS:{' '}
                <strong className={losInfo.blockers.length > 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'}>
                  {losInfo.blockers.length > 0 ? `BLOCKED (${losInfo.blockers.length} obstacle hexes)` : 'CLEAR'}
                </strong>
              </div>
              <div className="font-mono-num text-[11px]">
                Base Range Diff: <strong>{losInfo.corps.baseDiff}</strong> (Band {losInfo.corps.rangeBand})
              </div>
              {losInfo.hasWeapon && (
                <>
                  <div className="font-mono-num text-[11px]">
                    Net Diff (RMod {losInfo.rmod}): <strong>{losInfo.corps.netDiff}</strong>
                    {losInfo.corps.beyondEff ? ' (BEYOND EFF RANGE!)' : ''}
                  </div>
                  <div className="font-mono-num text-[11px]">
                    DV Drop: <strong>−{losInfo.corps.dvDrop}</strong>
                    {losInfo.corps.dvAtRange > 0 ? ` (Hit DV ${losInfo.corps.dvAtRange})` : ''} · Max Called Shot +{losInfo.corps.maxCalledShot}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Tokens Roster */}
          {tokens.length > 0 && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" /> On Map ({tokens.length})
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-line)]">
                {tokens.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedTokenId(t.id);
                      setTool('select');
                    }}
                    className={`w-full py-1.5 px-1.5 flex items-center justify-between text-left hover:bg-[var(--bg-well)] cursor-pointer ${
                      t.id === selectedTokenId ? 'bg-[var(--accent-soft)] font-semibold' : ''
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: t.color }} />
                      <span className="truncate">{t.name}</span>
                    </span>
                    <span className="text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0 ml-2">
                      ({t.q},{t.r})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Right: Interactive SVG Hex Map Canvas */}
        <div className="border border-[var(--border-line)] bg-[var(--bg-well)] overflow-hidden flex flex-col">
          {(placingToken || statusMsg) && (
            <div className="px-3 py-1.5 text-xs border-b border-[var(--border-line)] bg-[var(--accent-soft)] text-[var(--ink-main)] flex items-center justify-between gap-2">
              <span>
                {placingToken
                  ? `Click any hex on the grid to place "${placingToken.name}"…`
                  : statusMsg}
              </span>
              {placingToken && (
                <button
                  type="button"
                  onClick={() => setPlacingToken(null)}
                  className="text-[11px] underline shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          )}

          <div className="overflow-auto max-h-[72vh] p-2">
            <svg
              width={svgW}
              height={svgH}
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="select-none block mx-auto"
              role="img"
              aria-label={`CORPS tactical hex map (${gridCols} by ${gridRows} hexes, ${hexScaleM} meters per hex)`}
            >
              {/* 1. Hex Cells */}
              {Array.from({ length: gridRows }).map((_, r) =>
                Array.from({ length: gridCols }).map((__, q) => {
                  const { cx, cy } = hexCenter(q, r, hexSize);
                  const tType = terrainMap.get(`${q},${r}`) || 'clear';
                  const isLosCell = losInfo?.line.some((c) => c.q === q && c.r === r);
                  const fillClass =
                    tType === 'clear'
                      ? 'fill-[#faf9f6] dark:fill-[#181c20]'
                      : tType === 'light_cover'
                        ? 'fill-emerald-100 dark:fill-emerald-950'
                        : tType === 'heavy_cover'
                          ? 'fill-amber-200 dark:fill-amber-950'
                          : tType === 'wall'
                            ? 'fill-slate-500 dark:fill-slate-700'
                            : tType === 'water'
                              ? 'fill-sky-200 dark:fill-sky-950'
                              : tType === 'difficult'
                                ? 'fill-orange-200 dark:fill-orange-950'
                                : 'fill-slate-300 dark:fill-slate-600';
                  return (
                    <g
                      key={`${q}-${r}`}
                      onClick={() => handleHexClick(q, r)}
                      className="cursor-pointer group"
                    >
                      <polygon
                        points={hexPoints(cx, cy, hexSize - 0.5)}
                        className={`${fillClass} stroke-neutral-300 dark:stroke-neutral-700 group-hover:stroke-blue-500`}
                        strokeWidth={isLosCell ? 1.8 : 0.9}
                      />
                      {showCoords && (
                        <text
                          x={cx}
                          y={cy + hexSize * 0.55}
                          textAnchor="middle"
                          fontSize={Math.max(7, hexSize * 0.28)}
                          className="fill-neutral-400 dark:fill-neutral-500 pointer-events-none font-mono"
                        >
                          {q},{r}
                        </text>
                      )}
                    </g>
                  );
                })
              )}

              {/* 2. Explosion Blast Radii for all blast tokens */}
              {showBlasts &&
                tokens
                  .filter((t) => t.blastM > 0)
                  .map((t) => {
                    const { cx, cy } = hexCenter(t.q, t.r, hexSize);
                    const outerPx = Math.max(hexSize * 0.6, t.blastM * pxPerMeter);
                    const corePx = outerPx * 0.45;
                    return (
                      <g key={`blast-${t.id}`} className="pointer-events-none">
                        <circle
                          cx={cx}
                          cy={cy}
                          r={outerPx}
                          fill="rgba(239, 68, 68, 0.14)"
                          stroke="#ef4444"
                          strokeWidth={1.5}
                          strokeDasharray="5 3"
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={corePx}
                          fill="rgba(234, 88, 12, 0.26)"
                          stroke="#ea580c"
                          strokeWidth={1.2}
                        />
                        <text
                          x={cx}
                          y={cy - outerPx - 3}
                          textAnchor="middle"
                          fontSize={10}
                          className="fill-red-600 dark:fill-red-400 font-mono font-semibold"
                        >
                          Blast {t.blastM}m
                        </text>
                      </g>
                    );
                  })}

              {/* 3. Selected Token Range Rings & 1-Turn Move Reach */}
              {selectedToken && (() => {
                const { cx, cy } = hexCenter(selectedToken.q, selectedToken.r, hexSize);
                const movePx = showMoveReach && selectedToken.speedMs > 0 ? selectedToken.speedMs * pxPerMeter : 0;
                return (
                  <g className="pointer-events-none">
                    {movePx > 0 && (
                      <>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={movePx}
                          fill="rgba(14, 165, 233, 0.08)"
                          stroke="#0284c7"
                          strokeWidth={1.4}
                          strokeDasharray="3 3"
                        />
                        <text
                          x={cx + movePx * 0.7}
                          y={cy - movePx * 0.7}
                          fontSize={10}
                          className="fill-sky-600 dark:fill-sky-400 font-mono font-semibold"
                        >
                          1s Move ({selectedToken.speedMs.toFixed(0)}m)
                        </text>
                      </>
                    )}
                    {selectedRangeRings.map((ring) => {
                      const rPx = ring.rM * pxPerMeter;
                      return (
                        <g key={ring.label}>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={rPx}
                            fill="none"
                            stroke={ring.color}
                            strokeWidth={1.5}
                            strokeDasharray={ring.dash}
                            opacity={0.85}
                          />
                          <text
                            x={cx}
                            y={cy - rPx - 3}
                            textAnchor="middle"
                            fontSize={10}
                            fill={ring.color}
                            className="font-mono font-semibold"
                          >
                            {ring.label}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })()}

              {/* 4. Tokens (Vehicle Footprints + Markers) */}
              {tokens.map((t) => {
                const { cx, cy } = hexCenter(t.q, t.r, hexSize);
                const isSel = t.id === selectedTokenId;
                const angleDeg = t.facing * 60;
                const showHull = t.lengthM >= hexScaleM * 0.85 && t.widthM > 0;
                const hullL = Math.max(hexSize * 0.9, t.lengthM * pxPerMeter);
                const hullW = Math.max(hexSize * 0.55, t.widthM * pxPerMeter);
                const shortLabel = t.name.length > 14 ? `${t.name.slice(0, 12)}…` : t.name;

                return (
                  <g
                    key={t.id}
                    transform={`translate(${cx}, ${cy})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (tool === 'measure') {
                        handleHexClick(t.q, t.r);
                      } else {
                        setSelectedTokenId(isSel ? null : t.id);
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {showHull ? (
                      <g transform={`rotate(${angleDeg})`}>
                        <rect
                          x={-hullL / 2}
                          y={-hullW / 2}
                          width={hullL}
                          height={hullW}
                          rx={3}
                          fill={t.color}
                          fillOpacity={0.78}
                          stroke={isSel ? '#facc15' : '#ffffff'}
                          strokeWidth={isSel ? 2.5 : 1.4}
                        />
                        {/* Front bow arrow */}
                        <polygon
                          points={`${hullL / 2 - 2},0 ${hullL / 2 - 9},-4 ${hullL / 2 - 9},4`}
                          fill="#ffffff"
                        />
                      </g>
                    ) : (
                      <g>
                        <circle
                          r={hexSize * 0.56}
                          fill={t.color}
                          stroke={isSel ? '#facc15' : '#ffffff'}
                          strokeWidth={isSel ? 2.5 : 1.5}
                        />
                        {/* Facing pip */}
                        <g transform={`rotate(${angleDeg})`}>
                          <polygon
                            points={`${hexSize * 0.54},0 ${hexSize * 0.25},-4 ${hexSize * 0.25},4`}
                            fill="#ffffff"
                          />
                        </g>
                      </g>
                    )}
                    <text
                      y={showHull ? hullW / 2 + 11 : hexSize * 0.56 + 11}
                      textAnchor="middle"
                      fontSize={10}
                      className="fill-neutral-900 dark:fill-neutral-100 font-semibold pointer-events-none"
                      style={{ paintOrder: 'stroke', strokeWidth: 3 }}
                    >
                      {shortLabel}
                    </text>
                  </g>
                );
              })}

              {/* 5. LOS Measurement Beam */}
              {measureA && (() => {
                const pa = hexCenter(measureA.q, measureA.r, hexSize);
                const pb = measureB ? hexCenter(measureB.q, measureB.r, hexSize) : null;
                return (
                  <g className="pointer-events-none">
                    <circle cx={pa.cx} cy={pa.cy} r={5} fill="#2563eb" stroke="#ffffff" strokeWidth={1.5} />
                    {pb && (
                      <>
                        <line
                          x1={pa.cx}
                          y1={pa.cy}
                          x2={pb.cx}
                          y2={pb.cy}
                          stroke={losInfo && losInfo.blockers.length > 0 ? '#dc2626' : '#2563eb'}
                          strokeWidth={2.2}
                          strokeDasharray="6 4"
                        />
                        <circle cx={pb.cx} cy={pb.cy} r={5} fill="#2563eb" stroke="#ffffff" strokeWidth={1.5} />
                        {losInfo && (
                          <g transform={`translate(${(pa.cx + pb.cx) / 2}, ${(pa.cy + pb.cy) / 2 - 10})`}>
                            <rect x={-46} y={-11} width={92} height={18} rx={3} fill="#111827" fillOpacity={0.88} />
                            <text textAnchor="middle" y={2} fontSize={10} fill="#ffffff" className="font-mono font-semibold">
                              {losInfo.distHex} hex · {losInfo.distM}m
                            </text>
                          </g>
                        )}
                      </>
                    )}
                  </g>
                );
              })()}
            </svg>
          </div>

          {/* Map Legend Footer */}
          <div className="px-3 py-2 border-t border-[var(--border-line)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1"><Flame className="w-3 h-3 text-[var(--danger)]" /> Red Dashed: Blast / Eff. Max</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 border border-[var(--border-strong)] bg-green-600 inline-block" /> Green: 0-Penalty Range</span>
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 border border-[var(--border-strong)] bg-sky-500 inline-block" /> Blue: 1s Move Reach</span>
            </div>
            <div className="font-mono-num">
              Scale: 1 hex = {hexScaleM}m · Grid: {gridCols}×{gridRows} ({gridCols * hexScaleM}m × {gridRows * hexScaleM}m)
            </div>
          </div>
        </div>
      </div>

      {/* Saved Maps Management Strip */}
      {savedMaps.length > 0 && (
        <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-2 flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5" /> Saved Tactical Maps ({savedMaps.length})
          </div>
          <div className="flex flex-wrap gap-2">
            {savedMaps.map((m) => (
              <div
                key={`${m.storage}:${m.id}`}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 border border-[var(--border-line)] text-xs bg-[var(--bg-well)]"
              >
                <button type="button" onClick={() => loadMap(m)} className="font-medium hover:underline cursor-pointer">
                  {m.name}
                </button>
                <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                  {m.hexScaleM}m/hex · {m.tokens.length} tok · {m.storage}
                </span>
                <button
                  type="button"
                  onClick={() => void onDeleteMap(m)}
                  aria-label={`Delete map ${m.name}`}
                  className="text-[var(--danger)] hover:opacity-80 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
