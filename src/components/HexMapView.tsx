import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  getLocalMediaBlobs,
  isRenderableMediaUrl,
} from '../lib/localMediaStore';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Crop,
  Crosshair,
  Flame,
  HardDrive,
  Image as ImageIcon,
  Layers,
  MapPin,
  MousePointer2,
  Package,
  Paintbrush,
  Radio,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Skull,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CompactNumInput } from './FormFields';
import {
  HexTerrainCell,
  HexTileOverlay,
  HexToken,
  NpcEncounterEntry,
  NpcEncounterGroup,
  PartyCollection,
  PartyLiveMap,
  PartyMapCursor,
  SavedBuild,
  SavedCharacterRecord,
  SavedHexMap,
  SavedSubscription,
  SharedCharacterSnapshot,
  TerrainType,
  clearPartyMapCursor,
  compressCharImage,
  deletePartyLiveMap,
  makeSafeId,
  resolveCloudMediaThumbnail,
  subscribeToPartyLiveMaps,
  subscribeToPartyMapCursors,
  upsertPartyLiveMap,
  upsertPartyMapCursor,
} from '../lib/storage';
import { CorpsCharacter } from '../engine/characterMath';
import { corpsRangeCheck } from '../engine/weaponMath';
import { User } from '../lib/firebase';
import { HexTileCropModal } from './HexTileCropModal';
import { HexMapIsoCanvas } from './HexMapIsoCanvas';
import { extractRawPortraitSrc } from './CharacterPortrait';

const MAX_MAP_TOKENS = 120;
const MAX_MAP_TERRAIN = 2400;

interface HexMapViewProps {
  savedBuilds: SavedBuild[];
  savedMaps: SavedHexMap[];
  activeBuildToken: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'>;
  pendingDropToken: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> | null;
  onConsumePendingDrop: () => void;
  user: User | null;
  onSaveMap: (map: SavedHexMap, target: 'local' | 'cloud', isUpdate: boolean) => Promise<void>;
  onDeleteMap: (map: SavedHexMap) => Promise<void>;
  activeCharacter?: CorpsCharacter;
  savedCharacters?: SavedCharacterRecord[];
  activePartyMembers?: SharedCharacterSnapshot[];
  npcEncounters?: NpcEncounterGroup[];
  activePartyCode?: string | null;
  activePartyName?: string;
  myParties?: PartyCollection[];
  subscriptions?: SavedSubscription[];
  onSelectPartyCode?: (code: string) => void;
  onNotify?: (msg: string) => void;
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

function approxHexFromSvgXY(x: number, y: number, size: number): { q: number; r: number } {
  const r = Math.max(0, Math.round((y - size * 1.4) / (size * 1.5)));
  const q = Math.max(0, Math.round((x - size * 1.4) / (size * SQRT3) - 0.5 * (r & 1)));
  return { q, r };
}

function hexPoints(cx: number, cy: number, size: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 30) * Math.PI) / 180;
    pts.push(`${(cx + size * Math.cos(angle)).toFixed(1)},${(cy + size * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function hashColorForUid(uid: string): string {
  const palette = ['#0284c7', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2', '#ea580c'];
  let h = 0;
  for (let i = 0; i < uid.length; i++) {
    h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return palette[h % palette.length];
}

const TERRAIN_META: Record<
  TerrainType,
  { label: string; fill: string; darkFill: string; blocksLos?: boolean; opaqueFloor?: boolean; av?: string }
> = {
  clear: { label: 'Clear (Open / See-Through Z)', fill: '#ffffff', darkFill: '#121f36' },
  floor: { label: 'Floor / Deck (Opaque Layer)', fill: '#cbd5e1', darkFill: '#1e293b', opaqueFloor: true },
  light_cover: { label: 'Light Cover (AV2)', fill: '#dcfce7', darkFill: '#143322', av: 'AV 2' },
  heavy_cover: { label: 'Heavy Cover (AV10)', fill: '#fde68a', darkFill: '#3b2e0a', av: 'AV 10' },
  wall: { label: 'Wall (Blocks LOS)', fill: '#64748b', darkFill: '#334155', blocksLos: true, opaqueFloor: true, av: 'AV 20+' },
  water: { label: 'Water', fill: '#bae6fd', darkFill: '#0c2d48' },
  difficult: { label: 'Difficult / Rubble', fill: '#fed7aa', darkFill: '#3f230d' },
  smoke: { label: 'Smoke (Blocks LOS)', fill: '#e2e8f0', darkFill: '#2b303a', blocksLos: true },
};

function renderTerrainSymbol(tType: TerrainType, cx: number, cy: number, s: number): React.ReactNode {
  const r = s * 0.44;
  switch (tType) {
    case 'wall':
      return (
        <g className="pointer-events-none" stroke="rgba(255,255,255,0.45)" strokeWidth={1}>
          <rect x={cx - r} y={cy - r * 0.72} width={r * 2} height={r * 1.44} fill="none" />
          <line x1={cx - r} y1={cy} x2={cx + r} y2={cy} />
          <line x1={cx} y1={cy - r * 0.72} x2={cx} y2={cy} />
          <line x1={cx - r * 0.45} y1={cy} x2={cx - r * 0.45} y2={cy + r * 0.72} />
          <line x1={cx + r * 0.45} y1={cy} x2={cx + r * 0.45} y2={cy + r * 0.72} />
        </g>
      );
    case 'floor':
      return (
        <g className="pointer-events-none" stroke="rgba(100,116,139,0.45)" strokeWidth={0.85}>
          <line x1={cx - r} y1={cy - r * 0.45} x2={cx + r} y2={cy - r * 0.45} />
          <line x1={cx - r} y1={cy + r * 0.45} x2={cx + r} y2={cy + r * 0.45} />
          <line x1={cx - r * 0.35} y1={cy - r * 0.45} x2={cx - r * 0.35} y2={cy + r * 0.45} />
          <line x1={cx + r * 0.35} y1={cy - r * 0.45} x2={cx + r * 0.35} y2={cy + r * 0.45} />
        </g>
      );
    case 'difficult':
      return (
        <g className="pointer-events-none" fill="rgba(154,52,18,0.42)" stroke="rgba(124,45,18,0.65)" strokeWidth={0.8}>
          <polygon points={`${cx - r * 0.75},${cy + r * 0.4} ${cx - r * 0.3},${cy - r * 0.4} ${cx + r * 0.15},${cy + r * 0.35}`} />
          <polygon points={`${cx - r * 0.05},${cy + r * 0.45} ${cx + r * 0.45},${cy - r * 0.2} ${cx + r * 0.85},${cy + r * 0.45}`} />
          <circle cx={cx + r * 0.1} cy={cy - r * 0.55} r={Math.max(1.2, s * 0.07)} />
        </g>
      );
    case 'water':
      return (
        <g className="pointer-events-none" fill="none" stroke="rgba(2,132,199,0.65)" strokeWidth={1.1} strokeLinecap="round">
          <path d={`M ${cx - r * 0.8} ${cy - r * 0.25} Q ${cx - r * 0.4} ${cy - r * 0.6}, ${cx} ${cy - r * 0.25} T ${cx + r * 0.8} ${cy - r * 0.25}`} />
          <path d={`M ${cx - r * 0.8} ${cy + r * 0.3} Q ${cx - r * 0.4} ${cy - r * 0.05}, ${cx} ${cy + r * 0.3} T ${cx + r * 0.8} ${cy + r * 0.3}`} />
        </g>
      );
    case 'light_cover':
      return (
        <g className="pointer-events-none" fill="rgba(22,163,74,0.38)" stroke="rgba(21,128,61,0.68)" strokeWidth={0.9}>
          <circle cx={cx - r * 0.35} cy={cy + r * 0.1} r={r * 0.42} />
          <circle cx={cx + r * 0.35} cy={cy + r * 0.1} r={r * 0.42} />
          <circle cx={cx} cy={cy - r * 0.3} r={r * 0.44} />
        </g>
      );
    case 'heavy_cover':
      return (
        <g className="pointer-events-none" fill="rgba(180,83,9,0.45)" stroke="rgba(146,64,14,0.75)" strokeWidth={1}>
          <path d={`M ${cx - r * 0.85} ${cy + r * 0.45} L ${cx - r * 0.65} ${cy - r * 0.4} L ${cx + r * 0.65} ${cy - r * 0.4} L ${cx + r * 0.85} ${cy + r * 0.45} Z`} />
          <line x1={cx - r * 0.72} y1={cy} x2={cx + r * 0.72} y2={cy} />
        </g>
      );
    case 'smoke':
      return (
        <g className="pointer-events-none" fill="rgba(100,116,139,0.28)" stroke="rgba(148,163,184,0.75)" strokeWidth={0.9} strokeDasharray="2 2">
          <circle cx={cx - r * 0.3} cy={cy} r={r * 0.45} />
          <circle cx={cx + r * 0.32} cy={cy - r * 0.15} r={r * 0.48} />
          <circle cx={cx} cy={cy + r * 0.25} r={r * 0.38} />
        </g>
      );
    default:
      return null;
  }
}

function renderTokenCategoryIcon(category: HexToken['category'], r: number): React.ReactNode {
  const k = r / 14;
  return (
    <g transform={`scale(${k.toFixed(3)})`} className="pointer-events-none">
      {category === 'conventional' && (
        <g stroke="#ffffff" strokeWidth={1.7} strokeLinecap="round" fill="none">
          <line x1={-8} y1={-0.5} x2={8} y2={-0.5} />
          <line x1={-2} y1={-0.5} x2={-4} y2={5.5} />
          <line x1={2} y1={-0.5} x2={2} y2={4} />
          <line x1={-8} y1={-0.5} x2={-9} y2={3.5} />
        </g>
      )}
      {category === 'energy' && (
        <polygon points="1,-8 -5,1 0,1 -2,8 6,-1 1,-1" fill="#fde047" stroke="#ffffff" strokeWidth={0.9} />
      )}
      {category === 'melee' && (
        <g stroke="#ffffff" strokeWidth={1.8} strokeLinecap="round">
          <line x1={-6} y1={6} x2={6} y2={-6} />
          <line x1={-5.5} y1={1} x2={-1} y2={5.5} />
        </g>
      )}
      {category === 'vehicle' && (
        <g fill="none" stroke="#ffffff" strokeWidth={1.6}>
          <rect x={-7} y={-4} width={14} height={8} rx={2} />
          <line x1={-2.5} y1={-4} x2={-2.5} y2={4} />
          <line x1={4} y1={0} x2={9} y2={0} />
        </g>
      )}
      {category === 'systems' && (
        <path d="M0,-7.5 L6.5,-4 L5.2,3 L0,7.5 L-5.2,3 L-6.5,-4 Z" fill="none" stroke="#ffffff" strokeWidth={1.6} />
      )}
      {category === 'special' && (
        <g fill="none" stroke="#ffffff" strokeWidth={1.6}>
          <circle cx={0} cy={1.5} r={5} />
          <line x1={0} y1={-3.5} x2={3} y2={-7} />
          <circle cx={4} cy={-7.5} r={1.2} fill="#fde047" stroke="none" />
        </g>
      )}
      {category === 'reverse' && (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <circle cx={0} cy={0} r={5.5} />
          <line x1={-7.5} y1={0} x2={7.5} y2={0} />
          <line x1={0} y1={-7.5} x2={0} y2={7.5} />
        </g>
      )}
      {category === 'npc' && (
        <g fill="none" stroke="#ffffff" strokeWidth={1.5}>
          <circle cx={0} cy={-1} r={5} />
          <circle cx={-2} cy={-1} r={0.9} fill="#ffffff" />
          <circle cx={2} cy={-1} r={0.9} fill="#ffffff" />
          <line x1={-2.5} y1={5.5} x2={2.5} y2={5.5} />
        </g>
      )}
      {category === 'item' && (
        <g fill="none" stroke="#ffffff" strokeWidth={1.6}>
          <rect x={-5.5} y={-4.5} width={11} height={9} rx={1} />
          <line x1={-5.5} y1={-1} x2={5.5} y2={-1} />
          <line x1={0} y1={-1} x2={0} y2={4.5} />
        </g>
      )}
      {(category === 'character' || category === 'marker') && (
        <g fill="#ffffff">
          <circle cx={0} cy={-4} r={3.1} />
          <path d="M-5.5,6.5 C-5.5,1 5.5,1 5.5,6.5 Z" />
        </g>
      )}
    </g>
  );
}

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

function pickCharPhoto(ch?: Partial<CorpsCharacter> | null): string | undefined {
  if (!ch || !Array.isArray(ch.photos) || ch.photos.length === 0) return undefined;
  const idx = Math.max(0, Math.min(ch.photos.length - 1, Math.round(Number(ch.activePhotoIdx) || 0)));
  const sel = ch.photos[idx]?.imageData;
  if (isRenderableMediaUrl(sel)) return sel;
  const fallback = ch.photos.find((p) => isRenderableMediaUrl(p?.imageData));
  return fallback?.imageData;
}

function characterToHexToken(
  id: string,
  ch: CorpsCharacter,
  color = '#2563eb'
): Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> {
  const sprintMs = Math.max(4, Math.min(18, Math.round((ch.attrs.AGL || 5) * 1.1 + 1)));
  return {
    buildId: `char:${id}`,
    name: ch.name || 'Operative',
    category: 'character',
    color,
    imageData: pickCharPhoto(ch),
    rangeM: 0,
    blastM: 0,
    lengthM: 0.6,
    widthM: 0.6,
    speedMs: sprintMs,
    dvSummary: `STR ${ch.attrs.STR} · AGL ${ch.attrs.AGL} · AWR ${ch.attrs.AWR}`,
    avSummary: `Size ${ch.sizeLevel || 0} · Imp -${ch.hitLocs?.wholeBody?.imp || 0}`,
    notes: ch.occupation || 'Player Character',
  };
}

function npcToHexToken(entry: NpcEncounterEntry): Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> {
  return {
    buildId: `npc:${entry.id}`,
    name: entry.name || 'NPC',
    category: 'npc',
    color: entry.color || (entry.role === 'enemy' ? '#dc2626' : entry.role === 'ally' ? '#059669' : '#d97706'),
    rangeM: 0,
    blastM: 0,
    lengthM: 0.6,
    widthM: 0.6,
    speedMs: entry.moveM || 6,
    dvSummary: entry.weaponSummary || `STR ${entry.attrs.STR} · AGL ${entry.attrs.AGL}`,
    avSummary: entry.armorSummary || `NL ${entry.nlDamage} / LT ${entry.ltDamage}`,
    notes: entry.notes || entry.archetype || entry.role.toUpperCase(),
  };
}

function mapSignature(
  name: string,
  hexScaleM: number,
  gridCols: number,
  gridRows: number,
  tokens: HexToken[],
  terrain: HexTerrainCell[],
  tileOverlays: HexTileOverlay[] = []
): string {
  return JSON.stringify({
    name,
    hexScaleM,
    gridCols,
    gridRows,
    tokens: tokens.map((t) => ({
      id: t.id,
      buildId: t.buildId,
      name: t.name,
      category: t.category,
      q: t.q,
      r: t.r,
      z: t.z ?? 0,
      facing: t.facing,
      color: t.color,
      imageData: t.imageData ? t.imageData.slice(0, 64) + t.imageData.length : '',
      rangeM: t.rangeM,
      blastM: t.blastM,
      lengthM: t.lengthM,
      widthM: t.widthM,
      speedMs: t.speedMs,
      dvSummary: t.dvSummary,
      avSummary: t.avSummary,
      notes: t.notes,
    })),
    terrain,
    tileOverlays: tileOverlays.map((o) => ({
      id: o.id,
      q: o.q,
      r: o.r,
      z: o.z,
      spanCols: o.spanCols,
      spanRows: o.spanRows,
      opacity: o.opacity,
      len: o.imageData.length,
    })),
  });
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
  activeCharacter,
  savedCharacters = [],
  activePartyMembers = [],
  npcEncounters = [],
  activePartyCode,
  activePartyName,
  myParties = [],
  subscriptions = [],
  onSelectPartyCode,
  onNotify,
}) => {
  const [mapId, setMapId] = useState<string>(() => makeSafeId('map'));
  const [mapName, setMapName] = useState('CORPS Tactical Grid');
  const [mapStorage, setMapStorage] = useState<'local' | 'cloud' | null>(null);
  const [hexScaleM, setHexScaleM] = useState(2); // CORPS standard = 2m/hex
  const [gridCols, setGridCols] = useState(24);
  const [gridRows, setGridRows] = useState(16);
  const [zoom, setZoom] = useState(1);

  const [viewMode, setViewMode] = useState<'2d' | 'iso'>('2d');
  const [activeZ, setActiveZ] = useState<number>(0);
  const [tileOverlays, setTileOverlays] = useState<HexTileOverlay[]>([]);
  const [showCropModal, setShowCropModal] = useState<boolean>(false);

  const [tool, setTool] = useState<'select' | 'terrain'>('select');
  const [terrainBrush, setTerrainBrush] = useState<TerrainType>('wall');
  const [tokens, setTokens] = useState<HexToken[]>([]);
  const [terrain, setTerrain] = useState<HexTerrainCell[]>([]);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [placingToken, setPlacingToken] = useState<Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> | null>(null);
  const [paletteTab, setPaletteTab] = useState<'builds' | 'chars' | 'npcs' | 'items'>('builds');
  const [selectedEncId, setSelectedEncId] = useState<string>('');
  const [customTokenUrl, setCustomTokenUrl] = useState<string>('');

  // Alt+Drag Measure LOS & Range
  const [measureA, setMeasureA] = useState<{ q: number; r: number } | null>(null);
  const [measureB, setMeasureB] = useState<{ q: number; r: number } | null>(null);
  const isMeasuringRef = useRef<boolean>(false);

  // Drag-and-Snap token movement on 2D Hex Grid
  const [draggingToken, setDraggingToken] = useState<{
    id: string;
    hoverQ: number;
    hoverR: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const draggingTokenRef = useRef<typeof draggingToken>(null);
  draggingTokenRef.current = draggingToken;

  const [showRanges, setShowRanges] = useState(true);
  const [showBlasts, setShowBlasts] = useState(true);
  const [showMoveReach, setShowMoveReach] = useState(true);
  const [showCoords, setShowCoords] = useState(false);

  const [statusMsg, setStatusMsg] = useState('');
  const [savingMap, setSavingMap] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Live Party Hex Map sync & bounded cursors
  const [partyLiveMaps, setPartyLiveMaps] = useState<PartyLiveMap[]>([]);
  const [activeLiveMapId, setActiveLiveMapId] = useState<string | null>(null);
  const [liveCursors, setLiveCursors] = useState<PartyMapCursor[]>([]);
  const [cursorTick, setCursorTick] = useState(0);
  const [syncingLive, setSyncingLive] = useState(false);
  const [confirmDelLiveMap, setConfirmDelLiveMap] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const isPaintingRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const lastSyncedSigRef = useRef<string>('');
  const lastCursorSentRef = useRef<number>(0);

  // Combined available parties (owned + joined) for built-in Party switcher
  const availableParties = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    for (const p of myParties) {
      map.set(p.id, { code: p.id, name: p.name || p.id });
    }
    for (const sub of subscriptions) {
      if (sub.kind === 'party' && sub.code && !map.has(sub.code)) {
        map.set(sub.code, { code: sub.code, name: sub.title || sub.code });
      }
    }
    if (activePartyCode && !map.has(activePartyCode)) {
      map.set(activePartyCode, { code: activePartyCode, name: activePartyName || activePartyCode });
    }
    return Array.from(map.values());
  }, [myParties, subscriptions, activePartyCode, activePartyName]);

  // Keyboard Escape clears active LOS measurement or placement mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMeasureA(null);
        setMeasureB(null);
        setPlacingToken(null);
        setDraggingToken(null);
        isMeasuringRef.current = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Global pointer-up cleanup for terrain painting, Alt+Drag measure, and token drag-and-snap
  useEffect(() => {
    const onPointerUp = () => {
      isPaintingRef.current = false;
      isMeasuringRef.current = false;
      const drag = draggingTokenRef.current;
      if (drag) {
        if (drag.moved) {
          setTokens((prev) =>
            prev.map((t) =>
              t.id === drag.id ? { ...t, q: drag.hoverQ, r: drag.hoverR } : t
            )
          );
          setSelectedTokenId(drag.id);
        }
        setDraggingToken(null);
      }
    };
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  // Periodic tick to auto-hide stale teammate cursors (>15s old)
  useEffect(() => {
    if (!activeLiveMapId) return;
    const t = window.setInterval(() => setCursorTick((n) => n + 1), 5000);
    return () => window.clearInterval(t);
  }, [activeLiveMapId]);

  // Subscribe to Party Live Maps whenever a party is active
  useEffect(() => {
    if (!activePartyCode) {
      setPartyLiveMaps([]);
      setActiveLiveMapId(null);
      return;
    }
    const unsub = subscribeToPartyLiveMaps(activePartyCode, (maps) => {
      setPartyLiveMaps(maps);
    });
    return () => unsub();
  }, [activePartyCode]);

  // Apply remote Live Party Map updates (without echo loops)
  const activeLiveMap = useMemo(
    () => partyLiveMaps.find((m) => m.id === activeLiveMapId) || null,
    [partyLiveMaps, activeLiveMapId]
  );

  useEffect(() => {
    if (!activeLiveMap) return;
    const remoteSig = mapSignature(
      activeLiveMap.name,
      activeLiveMap.hexScaleM,
      activeLiveMap.gridCols,
      activeLiveMap.gridRows,
      activeLiveMap.tokens,
      activeLiveMap.terrain,
      activeLiveMap.tileOverlays || []
    );
    if (remoteSig === lastSyncedSigRef.current) return;
    isApplyingRemoteRef.current = true;
    lastSyncedSigRef.current = remoteSig;
    setMapName(activeLiveMap.name);
    setHexScaleM(activeLiveMap.hexScaleM || 2);
    setGridCols(Math.max(6, Math.min(80, activeLiveMap.gridCols || 24)));
    setGridRows(Math.max(6, Math.min(60, activeLiveMap.gridRows || 16)));
    setTokens(activeLiveMap.tokens || []);
    setTerrain(activeLiveMap.terrain || []);
    setTileOverlays(activeLiveMap.tileOverlays || []);
    window.setTimeout(() => {
      isApplyingRemoteRef.current = false;
    }, 50);
  }, [activeLiveMap]);

  // Debounced outbound Live Party Map sync (750ms) when editing an active Party Live Map
  useEffect(() => {
    if (!activeLiveMapId || !activePartyCode || !user) return;
    if (isApplyingRemoteRef.current) return;
    const sig = mapSignature(mapName, hexScaleM, gridCols, gridRows, tokens, terrain, tileOverlays);
    if (sig === lastSyncedSigRef.current) return;

    const timer = window.setTimeout(async () => {
      if (isApplyingRemoteRef.current) return;
      lastSyncedSigRef.current = sig;
      setSyncingLive(true);
      try {
        await upsertPartyLiveMap(
          activePartyCode,
          user.uid,
          user.displayName || user.email || 'Player',
          {
            id: activeLiveMapId,
            name: mapName,
            hexScaleM,
            gridCols,
            gridRows,
            tokens,
            terrain,
            tileOverlays,
          }
        );
      } catch (err) {
        console.warn('Live party map sync failed:', err);
      } finally {
        setSyncingLive(false);
      }
    }, 750);
    return () => window.clearTimeout(timer);
  }, [activeLiveMapId, activePartyCode, user, mapName, hexScaleM, gridCols, gridRows, tokens, terrain, tileOverlays]);

  // Subscribe to bounded teammate cursors for the active Party Live Map
  useEffect(() => {
    if (!activePartyCode || !activeLiveMapId) {
      setLiveCursors([]);
      return;
    }
    const unsub = subscribeToPartyMapCursors(activePartyCode, activeLiveMapId, setLiveCursors);
    return () => {
      unsub();
      if (user) {
        void clearPartyMapCursor(activePartyCode, activeLiveMapId, user.uid);
      }
    };
  }, [activePartyCode, activeLiveMapId, user]);

  // If user clicked "Place on Map" from Library, Calculator, Character Sheet, or NPC Tracker
  useEffect(() => {
    if (!pendingDropToken) return;
    const centerQ = Math.floor(gridCols / 2);
    const centerR = Math.floor(gridRows / 2);
    const newTok: HexToken = {
      ...pendingDropToken,
      id: makeSafeId('tok'),
      q: centerQ,
      r: centerR,
      z: activeZ,
      facing: 0,
    };
    setTokens((prev) => [...prev.slice(0, MAX_MAP_TOKENS - 1), newTok]);
    setSelectedTokenId(newTok.id);
    setTool('select');
    setStatusMsg(`Placed "${newTok.name}" at (${centerQ}, ${centerR}, Z${activeZ}). Drag token to move.`);
    onConsumePendingDrop();
  }, [pendingDropToken, gridCols, gridRows, activeZ, onConsumePendingDrop]);

  // Active Z-layer terrain map
  const terrainMap = useMemo(() => {
    const m = new Map<string, TerrainType>();
    for (const c of terrain) {
      if ((c.z ?? 0) === activeZ && c.type !== 'clear') {
        m.set(`${c.q},${c.r}`, c.type);
      }
    }
    return m;
  }, [terrain, activeZ]);

  // Nearest visible lower Z-layer terrain & tokens (for blur-through under 'clear' hexes)
  const lowerLayers = useMemo(() => {
    const zSet = new Set<number>();
    for (const c of terrain) if ((c.z ?? 0) < activeZ && c.type !== 'clear') zSet.add(c.z ?? 0);
    for (const t of tokens) if ((t.z ?? 0) < activeZ) zSet.add(t.z ?? 0);
    for (const o of tileOverlays) if ((o.z ?? 0) < activeZ) zSet.add(o.z ?? 0);
    return Array.from(zSet).sort((a, b) => a - b);
  }, [terrain, tokens, tileOverlays, activeZ]);

  const activeLayerTokens = useMemo(
    () => tokens.filter((t) => (t.z ?? 0) === activeZ),
    [tokens, activeZ]
  );

  const activeLayerOverlays = useMemo(
    () => tileOverlays.filter((o) => (o.z ?? 0) === activeZ),
    [tileOverlays, activeZ]
  );

  const layerSummary = useMemo(() => {
    const counts = new Map<number, number>();
    for (let z = -2; z <= 4; z++) counts.set(z, 0);
    counts.set(activeZ, 0);
    for (const t of tokens) counts.set(t.z ?? 0, (counts.get(t.z ?? 0) || 0) + 1);
    for (const c of terrain) if (c.type !== 'clear') counts.set(c.z ?? 0, (counts.get(c.z ?? 0) || 0) + 1);
    for (const o of tileOverlays) counts.set(o.z ?? 0, (counts.get(o.z ?? 0) || 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => a[0] - b[0]);
  }, [tokens, terrain, tileOverlays, activeZ]);

  const selectedToken = useMemo(
    () => tokens.find((t) => t.id === selectedTokenId) || null,
    [tokens, selectedTokenId]
  );

  // Async resolution for cloudmedia:// and idbmedia:// character portraits
  const [resolvedCharThumbs, setResolvedCharThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const next: Record<string, string> = {};
      const idbRefs: Array<{ key: string; idbKey: string }> = [];
      const cloudJobs: Array<{
        key: string;
        mediaId: string;
        primary: Parameters<typeof resolveCloudMediaThumbnail>[0];
        fallback?: Parameters<typeof resolveCloudMediaThumbnail>[0];
      }> = [];

      const enqueue = (
        key: string,
        raw: string,
        primary?: Parameters<typeof resolveCloudMediaThumbnail>[0],
        fallback?: Parameters<typeof resolveCloudMediaThumbnail>[0]
      ) => {
        if (!raw) return;
        if (raw.startsWith(IDB_MEDIA_PREFIX)) {
          const idbKey = raw.slice(IDB_MEDIA_PREFIX.length);
          if (idbKey) idbRefs.push({ key, idbKey });
        } else if (raw.startsWith(CLOUD_MEDIA_PREFIX) && primary) {
          const mediaId = raw.slice(CLOUD_MEDIA_PREFIX.length);
          if (mediaId) cloudJobs.push({ key, mediaId, primary, fallback });
        } else if (isRenderableMediaUrl(raw)) {
          next[key] = raw;
        }
      };

      if (activeCharacter) {
        const raw = extractRawPortraitSrc(activeCharacter);
        enqueue(
          'char:active',
          raw,
          user?.uid && activeCharacter.id
            ? { kind: 'user', uid: user.uid, charId: activeCharacter.id }
            : undefined
        );
      }

      for (const rec of savedCharacters) {
        try {
          const parsed = JSON.parse(rec.payloadJson || '{}') as Partial<CorpsCharacter>;
          const raw = extractRawPortraitSrc(parsed);
          const ownerUid = rec.ownerId || user?.uid || '';
          enqueue(
            `char:${rec.id}`,
            raw,
            ownerUid ? { kind: 'user', uid: ownerUid, charId: rec.id } : undefined
          );
        } catch {
          // ignore
        }
      }

      for (const pm of activePartyMembers) {
        try {
          const parsed = JSON.parse(pm.payloadJson || '{}') as Partial<CorpsCharacter>;
          const raw = extractRawPortraitSrc(parsed);
          enqueue(
            `party:${pm.id}`,
            raw,
            activePartyCode
              ? { kind: 'party_member', partyCode: activePartyCode, uid: pm.ownerId, charId: pm.id }
              : undefined,
            user?.uid && pm.ownerId === user.uid
              ? { kind: 'user', uid: user.uid, charId: pm.id }
              : undefined
          );
        } catch {
          // ignore
        }
      }

      if (idbRefs.length > 0) {
        const blobs = await getLocalMediaBlobs(idbRefs.map((r) => r.idbKey));
        for (const r of idbRefs) {
          if (blobs[r.idbKey]) next[r.key] = blobs[r.idbKey];
        }
      }

      await Promise.all(
        cloudJobs.map(async (job) => {
          let url = await resolveCloudMediaThumbnail(job.primary, job.mediaId);
          if (!url && job.fallback) {
            url = await resolveCloudMediaThumbnail(job.fallback, job.mediaId);
          }
          if (url) next[job.key] = url;
        })
      );

      if (!cancelled) {
        setResolvedCharThumbs(next);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [savedCharacters, activeCharacter, activePartyMembers, activePartyCode, user?.uid]);

  // Resolve image thumbnails from savedBuilds, savedCharacters, and activePartyMembers
  const tokenImages = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of savedBuilds) {
      if (b.imageData) m.set(b.id, b.imageData);
    }
    for (const rec of savedCharacters) {
      try {
        const parsed = JSON.parse(rec.payloadJson || '{}') as Partial<CorpsCharacter>;
        const photo = pickCharPhoto(parsed) || resolvedCharThumbs[`char:${rec.id}`];
        if (photo) m.set(`char:${rec.id}`, photo);
      } catch {
        // ignore
      }
    }
    const activePhoto = pickCharPhoto(activeCharacter) || resolvedCharThumbs['char:active'];
    if (activePhoto) {
      m.set('char:active', activePhoto);
    }
    for (const pm of activePartyMembers) {
      try {
        const parsed = JSON.parse(pm.payloadJson || '{}') as Partial<CorpsCharacter>;
        const photo = pickCharPhoto(parsed) || resolvedCharThumbs[`party:${pm.id}`];
        if (photo) m.set(`party:${pm.id}`, photo);
      } catch {
        // ignore
      }
    }
    return m;
  }, [savedBuilds, savedCharacters, activeCharacter, activePartyMembers, resolvedCharThumbs]);

  const baseHexSize = 26;
  const hexSize = baseHexSize * zoom;
  const pxPerMeter = (hexSize * SQRT3) / Math.max(0.5, hexScaleM);
  const svgW = Math.ceil(hexSize * SQRT3 * (gridCols + 0.5) + hexSize * 2.4);
  const svgH = Math.ceil(hexSize * 1.5 * gridRows + hexSize * 2.4);

  const visibleTeammateCursors = useMemo(() => {
    void cursorTick;
    if (!activeLiveMapId || !user) return [];
    const now = Date.now();
    return liveCursors.filter(
      (c) =>
        c.uid !== user.uid &&
        c.active &&
        now - c.updatedAtMs < 15000 &&
        c.x >= 0 &&
        c.x <= svgW &&
        c.y >= 0 &&
        c.y <= svgH
    );
  }, [activeLiveMapId, user, liveCursors, svgW, svgH, cursorTick]);

  const losInfo = useMemo(() => {
    if (!measureA || !measureB) return null;
    const distHex = hexDistance(measureA, measureB);
    const distM = distHex * hexScaleM;
    const line = hexLine(measureA, measureB);
    const blockers = line.slice(1, -1).filter((cell) => {
      const t = terrainMap.get(`${cell.q},${cell.r}`);
      return t ? Boolean(TERRAIN_META[t].blocksLos) : false;
    });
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
    return {
      distHex,
      distM,
      line,
      blockers,
      corps,
      rmod,
      hasWeapon: Boolean(selectedToken && selectedToken.rangeM > 0),
    };
  }, [measureA, measureB, hexScaleM, terrainMap, selectedToken]);

  function paintTerrainCell(q: number, r: number) {
    setTerrain((prev) => {
      const existing = prev.find((c) => c.q === q && c.r === r && (c.z ?? 0) === activeZ);
      if (terrainBrush === 'clear') {
        if (!existing) return prev;
        return prev.filter((c) => !(c.q === q && c.r === r && (c.z ?? 0) === activeZ));
      }
      if (existing && existing.type === terrainBrush) return prev;
      const filtered = prev.filter((c) => !(c.q === q && c.r === r && (c.z ?? 0) === activeZ));
      return [...filtered.slice(0, MAX_MAP_TERRAIN - 1), { q, r, z: activeZ, type: terrainBrush }];
    });
  }

  function handleHexClick(q: number, r: number) {
    if (placingToken) {
      const newTok: HexToken = {
        ...placingToken,
        id: makeSafeId('tok'),
        q,
        r,
        z: activeZ,
        facing: 0,
      };
      setTokens((prev) => [...prev.slice(0, MAX_MAP_TOKENS - 1), newTok]);
      setSelectedTokenId(newTok.id);
      setPlacingToken(null);
      setStatusMsg(`Placed "${newTok.name}" at (${q}, ${r}, Z${activeZ}).`);
      return;
    }

    if (tool === 'terrain') {
      paintTerrainCell(q, r);
      return;
    }

    const clickedTok = activeLayerTokens.find((t) => t.q === q && t.r === r);
    if (clickedTok) {
      setSelectedTokenId(clickedTok.id === selectedTokenId ? null : clickedTok.id);
      return;
    }
    if (selectedTokenId) {
      setTokens((prev) =>
        prev.map((t) => (t.id === selectedTokenId ? { ...t, q, r, z: activeZ } : t))
      );
    }
  }

  function clientPointToHex(clientX: number, clientY: number): { q: number; r: number; x: number; y: number } | null {
    if (!svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * svgW;
    const y = ((clientY - rect.top) / rect.height) * svgH;
    const raw = approxHexFromSvgXY(x, y, hexSize);
    const q = Math.max(0, Math.min(gridCols - 1, raw.q));
    const r = Math.max(0, Math.min(gridRows - 1, raw.r));
    return { q, r, x, y };
  }

  function handleSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const pt = clientPointToHex(e.clientX, e.clientY);
    if (!pt) return;

    // Update live Alt+Drag LOS measurement
    if (isMeasuringRef.current) {
      setMeasureB({ q: pt.q, r: pt.r });
    }

    // Update live token drag-and-snap hover target
    const drag = draggingTokenRef.current;
    if (drag) {
      const moved =
        drag.moved ||
        Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 5;
      if (moved !== drag.moved || pt.q !== drag.hoverQ || pt.r !== drag.hoverR) {
        setDraggingToken({
          ...drag,
          moved,
          hoverQ: pt.q,
          hoverR: pt.r,
        });
      }
    }

    // Broadcast live party teammate cursor (throttled)
    if (!activePartyCode || !activeLiveMapId || !user) return;
    const now = Date.now();
    if (now - lastCursorSentRef.current < 160) return;
    if (pt.x < 0 || pt.y < 0 || pt.x > svgW || pt.y > svgH) return;

    lastCursorSentRef.current = now;
    void upsertPartyMapCursor(activePartyCode, activeLiveMapId, {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Player',
      color: hashColorForUid(user.uid),
      x: pt.x,
      y: pt.y,
      q: pt.q,
      r: pt.r,
      active: true,
    });
  }

  function handleSvgPointerLeave() {
    isPaintingRef.current = false;
    if (!activePartyCode || !activeLiveMapId || !user) return;
    lastCursorSentRef.current = 0;
    void clearPartyMapCursor(activePartyCode, activeLiveMapId, user.uid);
  }

  function rotateSelected(delta: number) {
    if (!selectedTokenId) return;
    setTokens((prev) =>
      prev.map((t) =>
        t.id === selectedTokenId ? { ...t, facing: (((t.facing + delta) % 6) + 6) % 6 } : t
      )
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
    setTokens((prev) => [...prev.slice(0, MAX_MAP_TOKENS - 1), copy]);
    setSelectedTokenId(copy.id);
  }

  async function handleShareCurrentToParty() {
    if (!activePartyCode || !user) {
      setStatusMsg('Join or select a Party first (and sign in) to share a Live Party Hex Map.');
      return;
    }
    setSyncingLive(true);
    try {
      const newLiveId = await upsertPartyLiveMap(
        activePartyCode,
        user.uid,
        user.displayName || user.email || 'Player',
        {
          name: mapName.trim() || 'Party Tactical Map',
          hexScaleM,
          gridCols,
          gridRows,
          tokens,
          terrain,
          tileOverlays,
        }
      );
      lastSyncedSigRef.current = mapSignature(
        mapName.trim() || 'Party Tactical Map',
        hexScaleM,
        gridCols,
        gridRows,
        tokens,
        terrain,
        tileOverlays
      );
      setActiveLiveMapId(newLiveId);
      const msg = `Shared "${mapName}" as a Live Party Map! Teammates can now move tokens and see live cursors.`;
      setStatusMsg(msg);
      onNotify?.(msg);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to share live party map.');
    } finally {
      setSyncingLive(false);
    }
  }

  async function handleDeleteLivePartyMap() {
    if (!activePartyCode || !activeLiveMapId) return;
    if (!confirmDelLiveMap) {
      setConfirmDelLiveMap(true);
      window.setTimeout(() => setConfirmDelLiveMap(false), 3200);
      return;
    }
    setConfirmDelLiveMap(false);
    try {
      await deletePartyLiveMap(activePartyCode, activeLiveMapId);
      setActiveLiveMapId(null);
      setStatusMsg('Deleted live party map and switched back to Personal Map.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not delete live party map.');
    }
  }

  async function handleSaveCurrentMap(target: 'local' | 'cloud') {
    if (target === 'cloud' && !user) {
      setStatusMsg('Sign in with Google to save maps to your cloud account.');
      return;
    }
    setSavingMap(true);
    try {
      const isUpdate = !activeLiveMapId && mapStorage === target;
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
        tileOverlays,
        storage: target,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await onSaveMap(mapDoc, target, isUpdate);
      setMapId(mapDoc.id);
      setMapStorage(target);
      setStatusMsg(
        `Saved map "${mapDoc.name}" to ${target === 'cloud' ? 'Cloud Account' : 'Local Browser'}.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not save map.');
    } finally {
      setSavingMap(false);
    }
  }

  function loadMap(m: SavedHexMap) {
    setActiveLiveMapId(null);
    setMapId(m.id);
    setMapName(m.name);
    setMapStorage(m.storage);
    setHexScaleM(m.hexScaleM || 2);
    setGridCols(Math.max(6, Math.min(80, m.gridCols || 24)));
    setGridRows(Math.max(6, Math.min(60, m.gridRows || 16)));
    setTokens(m.tokens || []);
    setTerrain(m.terrain || []);
    setTileOverlays(m.tileOverlays || []);
    setSelectedTokenId(null);
    setMeasureA(null);
    setMeasureB(null);
    setStatusMsg(`Loaded personal map "${m.name}" (${m.hexScaleM}m/hex).`);
  }

  function dropAllNpcsFromEncounter(enc: NpcEncounterGroup) {
    const activeEntries = enc.entries.filter((e) => e.status !== 'dead' && e.status !== 'fled');
    if (activeEntries.length === 0) {
      setStatusMsg('No active NPCs in this encounter to drop.');
      return;
    }
    const startQ = Math.max(1, Math.floor(gridCols / 2) - 2);
    const startR = Math.max(1, Math.floor(gridRows / 2) - 1);
    const added: HexToken[] = activeEntries.map((entry, idx) => ({
      ...npcToHexToken(entry),
      id: makeSafeId('tok'),
      q: Math.min(gridCols - 1, startQ + (idx % 5)),
      r: Math.min(gridRows - 1, startR + Math.floor(idx / 5)),
      z: activeZ,
      facing: 0,
    }));
    setTokens((prev) => [...prev, ...added].slice(0, MAX_MAP_TOKENS));
    setStatusMsg(`Dropped ${added.length} NPCs from "${enc.name}" onto Z${activeZ}.`);
  }

  const selectedEncounter = useMemo(
    () => npcEncounters.find((e) => e.id === selectedEncId) || npcEncounters[0] || null,
    [npcEncounters, selectedEncId]
  );

  const selectedRangeRings = useMemo(() => {
    if (!selectedToken || !showRanges || selectedToken.rangeM <= 0) return [];
    const rmod = Math.max(0, Math.round(Math.sqrt(selectedToken.rangeM) - 8));
    const zeroPenM = rmod * rmod;
    const effMaxM = selectedToken.rangeM;
    const rings: { rM: number; label: string; color: string; dash: string }[] = [];
    if (zeroPenM > 0)
      rings.push({ rM: zeroPenM, label: `0-Pen ${zeroPenM}m`, color: '#16a34a', dash: '4 3' });
    if (36 < effMaxM)
      rings.push({ rM: 36, label: '−1 DV 36m', color: '#d97706', dash: '5 4' });
    rings.push({ rM: effMaxM, label: `Eff Max ${effMaxM}m`, color: '#dc2626', dash: '7 4' });
    return rings;
  }, [selectedToken, showRanges]);

  return (
    <div className="space-y-3">
      {/* Live Party Hex Map Sync Bar (with built-in Party Selector) */}
      {(activePartyCode || availableParties.length > 0) && (
        <div
          className={`border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
            activeLiveMapId
              ? 'border-[var(--ok)] bg-[var(--ok)]/10'
              : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-main)]">
              <Radio
                className={`w-3.5 h-3.5 ${
                  activeLiveMapId ? 'text-[var(--ok)] animate-pulse' : 'text-[var(--ink-muted)]'
                }`}
              />
              {activeLiveMapId ? 'Live Party Map' : 'Party Sync'}
            </span>
            {onSelectPartyCode && availableParties.length > 0 && (
              <select
                aria-label="Select Active Party"
                value={activePartyCode || ''}
                onChange={(e) => {
                  const nextCode = e.target.value;
                  if (activePartyCode && activeLiveMapId && user) {
                    void clearPartyMapCursor(activePartyCode, activeLiveMapId, user.uid);
                  }
                  setActiveLiveMapId(null);
                  lastSyncedSigRef.current = '';
                  onSelectPartyCode(nextCode);
                }}
                className="px-2 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="">Choose Party…</option>
                {availableParties.map((p) => (
                  <option key={p.code} value={p.code}>
                    Party: {p.name} ({p.code})
                  </option>
                ))}
              </select>
            )}
            {activePartyCode && (
              <select
                aria-label="Select Live Party Map"
                value={activeLiveMapId || ''}
                onChange={(e) => {
                  const nextId = e.target.value || null;
                  if (activeLiveMapId && user) {
                    void clearPartyMapCursor(activePartyCode, activeLiveMapId, user.uid);
                  }
                  lastSyncedSigRef.current = '';
                  setActiveLiveMapId(nextId);
                }}
                className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              >
                <option value="">Personal Map (Local / Private)</option>
                {partyLiveMaps.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    LIVE: {pm.name} ({pm.gridCols}×{pm.gridRows} · {pm.tokens.length} tok)
                  </option>
                ))}
              </select>
            )}
            {activeLiveMap && (
              <span className="text-[11px] text-[var(--ink-muted)]">
                {syncingLive
                  ? 'Syncing…'
                  : `Updated by ${activeLiveMap.updatedByName} · ${visibleTeammateCursors.length} teammate cursor${
                      visibleTeammateCursors.length === 1 ? '' : 's'
                    }`}
              </span>
            )}
          </div>
          {activePartyCode && (
            <div className="flex flex-wrap items-center gap-1.5">
              {!activeLiveMapId ? (
                <button
                  type="button"
                  disabled={!user || syncingLive}
                  onClick={() => void handleShareCurrentToParty()}
                  className="px-2.5 py-1 text-xs font-semibold border border-[var(--ok)] bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  Share Current Map to Party
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (user) void clearPartyMapCursor(activePartyCode, activeLiveMapId, user.uid);
                      setActiveLiveMapId(null);
                    }}
                    className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Leave Live Map
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteLivePartyMap()}
                    className={`px-2 py-1 text-xs border cursor-pointer ${
                      confirmDelLiveMap
                        ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                        : 'border-[var(--border-line)] text-[var(--danger)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {confirmDelLiveMap ? 'Confirm Delete?' : 'Delete Party Map'}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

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
              className="px-2.5 py-1 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] w-44 sm:w-52"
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
              aria-label="Grid dimensions preset"
              value={
                ['14x10', '18x12', '24x16', '32x24', '48x32', '64x48', '80x60'].includes(
                  `${gridCols}x${gridRows}`
                )
                  ? `${gridCols}x${gridRows}`
                  : 'custom'
              }
              onChange={(e) => {
                if (e.target.value === 'custom') return;
                const [c, rr] = e.target.value.split('x').map(Number);
                setGridCols(c);
                setGridRows(rr);
              }}
              className="px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
            >
              <option value="14x10">14 × 10 Hexes</option>
              <option value="18x12">18 × 12 Hexes</option>
              <option value="24x16">24 × 16 Hexes</option>
              <option value="32x24">32 × 24 Hexes</option>
              <option value="48x32">48 × 32 Hexes</option>
              <option value="64x48">64 × 48 Hexes</option>
              <option value="80x60">80 × 60 Hexes (Max)</option>
              <option value="custom">Custom ({gridCols}×{gridRows})</option>
            </select>
            <div className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
              <CompactNumInput
                min={6}
                max={80}
                fallback={6}
                value={gridCols}
                onChange={(n) => setGridCols(Math.max(6, Math.min(80, n)))}
                ariaLabel="Grid columns"
                className="w-12 px-1 py-1 text-center font-mono-num text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
              <span>×</span>
              <CompactNumInput
                min={6}
                max={60}
                fallback={6}
                value={gridRows}
                onChange={(n) => setGridRows(Math.max(6, Math.min(60, n)))}
                ariaLabel="Grid rows"
                className="w-12 px-1 py-1 text-center font-mono-num text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
              />
            </div>
            <div className="inline-flex items-center border border-[var(--border-line)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.15).toFixed(2))))}
                className="p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom to 100%"
                className="px-1.5 text-[11px] font-mono-num hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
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
                setTileOverlays([]);
                setSelectedTokenId(null);
                setMeasureA(null);
                setMeasureB(null);
                setStatusMsg('Cleared map tokens, terrain, and tile overlays.');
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

        {/* Modes, Z-Layer Bar, Tile Upload, 2.5D Toggle & Overlay Toggles */}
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
              <MousePointer2 className="w-3.5 h-3.5" /> Select / Drag Tokens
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

            <button
              type="button"
              onClick={() => setShowCropModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
              title="Upload and crop a floor or terrain texture to snap onto hexes"
            >
              <Crop className="w-3.5 h-3.5 text-[var(--accent)]" /> Upload Tile
            </button>

            {/* 2D / 2.5D Iso View Switcher */}
            <div className="inline-flex border border-[var(--border-line)] bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-2 py-1 text-xs cursor-pointer ${
                  viewMode === '2d'
                    ? 'bg-[var(--accent-sec)] text-white font-semibold'
                    : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                2D Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('iso')}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs border-l border-[var(--border-line)] cursor-pointer ${
                  viewMode === 'iso'
                    ? 'bg-[var(--accent-sec)] text-white font-semibold'
                    : 'text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <Box className="w-3 h-3" /> 2.5D Iso
              </button>
            </div>

            <span
              className="inline-flex items-center gap-1 px-2 py-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[11px] text-[var(--ink-muted)]"
              title="Hold Alt + Left-Click Drag anywhere on the 2D grid to measure LOS and Range"
            >
              <Ruler className="w-3 h-3 text-[var(--accent-sec)]" /> Alt+Drag: LOS &amp; Range
            </span>
            {measureA && (
              <button
                type="button"
                onClick={() => {
                  setMeasureA(null);
                  setMeasureB(null);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 border border-[var(--accent-sec)] text-[var(--accent-sec)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-[11px] cursor-pointer"
              >
                <X className="w-3 h-3" /> Clear Measure
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-main)]">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showRanges}
                onChange={(e) => setShowRanges(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Range Rings
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showBlasts}
                onChange={(e) => setShowBlasts(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Blast Radii
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showMoveReach}
                onChange={(e) => setShowMoveReach(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              1s Move
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={showCoords}
                onChange={(e) => setShowCoords(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Coords
            </label>
          </div>
        </div>

        {/* Multi-Z Elevation Layer Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-line)] text-xs">
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mr-1">
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" /> Z-Layer:
            </span>
            <button
              type="button"
              onClick={() => setActiveZ((z) => Math.max(-3, z - 1))}
              className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
              title="Go down one Z-layer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {layerSummary.map(([zVal, cnt]) => (
              <button
                key={zVal}
                type="button"
                onClick={() => setActiveZ(zVal)}
                className={`px-2 py-0.5 text-[11px] font-mono-num border cursor-pointer ${
                  activeZ === zVal
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                    : cnt > 0
                      ? 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-main)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]'
                }`}
              >
                Z{zVal >= 0 ? `+${zVal}` : zVal}
                {cnt > 0 ? ` (${cnt})` : ''}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveZ((z) => Math.min(5, z + 1))}
              className="p-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
              title="Go up one Z-layer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-[11px] text-[var(--ink-muted)]">
            Clear hexes show blurred lower layers · Paint <strong>Floor</strong> to block lower visibility
          </span>
        </div>
      </div>

      {/* Main Split: Left Palette/Inspector + Right Interactive SVG Hex Map */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-3 items-start">
        {/* Left Sidebar: Add Tokens & Selected Token Inspector */}
        <aside className="space-y-3">
          {/* Placement Palette */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
            <div className="font-semibold flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" /> Place Tokens on Map
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-line)] text-[11px]">
              {(
                [
                  ['builds', 'Builds'],
                  ['chars', 'Party'],
                  ['npcs', 'NPCs'],
                  ['items', 'Gear'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPaletteTab(id)}
                  className={`py-1 font-medium border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                    paletteTab === id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {paletteTab === 'builds' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPlacingToken(activeBuildToken);
                    setStatusMsg(`Click any hex to place "${activeBuildToken.name}".`);
                  }}
                  className="w-full px-2.5 py-2 text-left border border-[var(--ok)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <div className="font-semibold text-[var(--ok)] truncate">
                    + Place Active Forge Build
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate">
                    {activeBuildToken.name}
                  </div>
                </button>

                <div>
                  <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                    From Saved Library ({savedBuilds.length})
                  </label>
                  {savedBuilds.length === 0 ? (
                    <div className="text-[11px] text-[var(--ink-muted)] italic">
                      Save any weapon, vehicle, or grenade to place it directly from here.
                    </div>
                  ) : (
                    <select
                      aria-label="Place a saved build on map"
                      value=""
                      onChange={(e) => {
                        const found = savedBuilds.find(
                          (b) => `${b.storage}:${b.id}` === e.target.value
                        );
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
                  <div className="text-[11px] text-[var(--ink-muted)] mb-1">
                    Quick Tactical Markers
                  </div>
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
            )}

            {paletteTab === 'chars' && (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {activeCharacter && (
                  <button
                    type="button"
                    onClick={() => {
                      const tok = characterToHexToken('active', activeCharacter, '#2563eb');
                      const resolvedImg = tokenImages.get('char:active') || tok.imageData;
                      setPlacingToken({ ...tok, imageData: resolvedImg });
                      setStatusMsg(`Click any hex to place "${tok.name}".`);
                    }}
                    className="w-full px-2.5 py-1.5 text-left border border-[var(--accent)] bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] cursor-pointer flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {tokenImages.get('char:active') && (
                        <img
                          src={tokenImages.get('char:active')}
                          alt={activeCharacter.name || 'Operative'}
                          className="w-6 h-6 object-contain bg-[var(--bg-surface)] border border-[var(--border-line)] shrink-0"
                        />
                      )}
                      <span className="font-semibold text-[var(--ink-main)] truncate">
                        + Active: {activeCharacter.name || 'Operative'}
                      </span>
                    </span>
                    <span className="text-[10px] text-[var(--ink-muted)] shrink-0">Sheet</span>
                  </button>
                )}

                {activePartyMembers.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] flex items-center gap-1">
                      <Users className="w-3 h-3" /> Party Members ({activePartyMembers.length})
                    </div>
                    {activePartyMembers.map((pm, idx) => {
                      let parsed: Partial<CorpsCharacter> = {};
                      try {
                        parsed = JSON.parse(pm.payloadJson || '{}') as Partial<CorpsCharacter>;
                      } catch {
                        // ignore
                      }
                      const attrs = parsed.attrs || { STR: 5, AGL: 5, AWR: 5 };
                      const color = TOKEN_COLORS[idx % TOKEN_COLORS.length];
                      const thumb = tokenImages.get(`party:${pm.id}`) || pickCharPhoto(parsed);
                      return (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => {
                            const tok: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> = {
                              buildId: `party:${pm.id}`,
                              name: pm.name || 'Party Member',
                              category: 'character',
                              color,
                              imageData: thumb,
                              rangeM: 0,
                              blastM: 0,
                              lengthM: 0.6,
                              widthM: 0.6,
                              speedMs: Math.max(4, Math.round((Number(attrs.AGL) || 5) * 1.1 + 1)),
                              dvSummary: `STR ${attrs.STR ?? 0} · AGL ${attrs.AGL ?? 0} · AWR ${attrs.AWR ?? 0}`,
                              avSummary: `Owner: ${pm.ownerName || 'Player'}`,
                              notes: pm.occupation || 'Party Operative',
                            };
                            setPlacingToken(tok);
                            setStatusMsg(`Click any hex to place "${tok.name}".`);
                          }}
                          className="w-full px-2 py-1 text-left border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={pm.name}
                                className="w-5 h-5 object-contain bg-[var(--bg-well)] border border-[var(--border-line)] shrink-0"
                              />
                            )}
                            <span className="truncate font-medium">{pm.name}</span>
                          </span>
                          <span className="text-[10px] text-[var(--ink-muted)] truncate max-w-[90px]">
                            {pm.ownerName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {savedCharacters.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
                      Saved Roster ({savedCharacters.length})
                    </div>
                    {savedCharacters.map((rec) => {
                      const thumb = tokenImages.get(`char:${rec.id}`);
                      return (
                        <button
                          key={`${rec.storage}:${rec.id}`}
                          type="button"
                          onClick={() => {
                            let parsed: Partial<CorpsCharacter> = {};
                            try {
                              parsed = JSON.parse(rec.payloadJson || '{}') as Partial<CorpsCharacter>;
                            } catch {
                              // ignore
                            }
                            const attrs = parsed.attrs || { STR: 5, AGL: 5, AWR: 5, WIL: 5, HLT: 5, PWR: 0 };
                            const tok: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> = {
                              buildId: `char:${rec.id}`,
                              name: rec.name || 'Operative',
                              category: 'character',
                              color: '#0891b2',
                              imageData: thumb || pickCharPhoto(parsed),
                              rangeM: 0,
                              blastM: 0,
                              lengthM: 0.6,
                              widthM: 0.6,
                              speedMs: Math.max(4, Math.round((Number(attrs.AGL) || 5) * 1.1 + 1)),
                              dvSummary: `STR ${attrs.STR ?? 0} · AGL ${attrs.AGL ?? 0} · AWR ${attrs.AWR ?? 0}`,
                              avSummary: `Size ${parsed.sizeLevel || 0}`,
                              notes: rec.occupation || 'Saved Character',
                            };
                            setPlacingToken(tok);
                            setStatusMsg(`Click any hex to place "${tok.name}".`);
                          }}
                          className="w-full px-2 py-1 text-left border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {thumb && (
                              <img
                                src={thumb}
                                alt={rec.name}
                                className="w-5 h-5 object-contain bg-[var(--bg-well)] border border-[var(--border-line)] shrink-0"
                              />
                            )}
                            <span className="truncate">{rec.name}</span>
                          </span>
                          <span className="text-[10px] text-[var(--ink-muted)]">{rec.folder}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {paletteTab === 'npcs' && (
              <div className="space-y-2">
                {npcEncounters.length === 0 ? (
                  <div className="text-[11px] text-[var(--ink-muted)] italic">
                    Create NPCs &amp; Enemies in the Character Sheet → NPCs &amp; Enemies tab to drop them here.
                  </div>
                ) : (
                  <>
                    <select
                      aria-label="Choose NPC encounter"
                      value={selectedEncounter?.id || ''}
                      onChange={(e) => setSelectedEncId(e.target.value)}
                      className="w-full px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                    >
                      {npcEncounters.map((enc) => (
                        <option key={enc.id} value={enc.id}>
                          {enc.name} ({enc.entries.length})
                        </option>
                      ))}
                    </select>
                    {selectedEncounter && (
                      <>
                        <button
                          type="button"
                          onClick={() => dropAllNpcsFromEncounter(selectedEncounter)}
                          className="w-full px-2 py-1 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Skull className="w-3 h-3" /> Drop All Active NPCs ({selectedEncounter.entries.filter((e) => e.status !== 'dead' && e.status !== 'fled').length})
                        </button>
                        <div className="space-y-1 max-h-48 overflow-y-auto">
                          {selectedEncounter.entries.map((entry) => (
                            <button
                              key={entry.id}
                              type="button"
                              onClick={() => {
                                const tok = npcToHexToken(entry);
                                setPlacingToken(tok);
                                setStatusMsg(`Click any hex to place "${tok.name}".`);
                              }}
                              className="w-full px-2 py-1 text-left border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2.5 h-2.5 shrink-0"
                                  style={{ backgroundColor: entry.color || '#dc2626' }}
                                />
                                <span className="truncate">{entry.name}</span>
                              </span>
                              <span className="text-[10px] text-[var(--ink-muted)] uppercase">
                                {entry.role}
                              </span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {paletteTab === 'items' && (
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {!activeCharacter || activeCharacter.equipment.length === 0 ? (
                  <div className="text-[11px] text-[var(--ink-muted)] italic">
                    Add gear to your active character to drop individual items, weapons, or packs onto the hex map.
                  </div>
                ) : (
                  activeCharacter.equipment.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        const tok: Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> = {
                          buildId: `item:${item.id}`,
                          name: item.name,
                          category: 'item',
                          color: '#d97706',
                          rangeM: 0,
                          blastM: 0,
                          lengthM: 0.3,
                          widthM: 0.3,
                          speedMs: 0,
                          dvSummary: item.dvSummary || '',
                          avSummary: item.av ? `AV ${item.av}` : `${item.massKg} kg`,
                          notes: item.summaryText || `Dropped from ${activeCharacter.name || 'Character'}`,
                        };
                        setPlacingToken(tok);
                        setStatusMsg(`Click any hex to place item "${tok.name}".`);
                      }}
                      className="w-full px-2 py-1 text-left border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Package className="w-3 h-3 text-amber-600 shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0">
                        {item.massKg}kg
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Selected Token Inspector */}
          {selectedToken && (
            <div className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm leading-tight text-[var(--ink-main)]">
                    {selectedToken.name}
                  </div>
                  <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    Hex ({selectedToken.q}, {selectedToken.r}) · Z{(selectedToken.z ?? 0) >= 0 ? `+${selectedToken.z ?? 0}` : selectedToken.z} · {selectedToken.facing * 60}°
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
                  className="w-full h-28 object-contain bg-[var(--bg-well)] border border-[var(--border-line)]"
                />
              )}

              {/* Custom Token Image Upload / URL */}
              <div className="space-y-1 bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
                <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider font-semibold text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="w-3 h-3" /> Token Custom Image
                  </span>
                  {selectedToken.imageData && (
                    <button
                      type="button"
                      onClick={() =>
                        setTokens((prev) =>
                          prev.map((t) => (t.id === selectedToken.id ? { ...t, imageData: undefined } : t))
                        )
                      }
                      className="text-[var(--danger)] hover:underline cursor-pointer normal-case"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <label className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        try {
                          const dataUrl = await compressCharImage(f, 32000, 160);
                          setTokens((prev) =>
                            prev.map((t) =>
                              t.id === selectedToken.id ? { ...t, imageData: dataUrl } : t
                            )
                          );
                          setStatusMsg(`Updated custom image for "${selectedToken.name}".`);
                        } catch {
                          setStatusMsg('Could not read image file.');
                        }
                      }}
                    />
                  </label>
                  <input
                    type="url"
                    value={customTokenUrl}
                    onChange={(e) => setCustomTokenUrl(e.target.value)}
                    placeholder="https:// image URL…"
                    className="flex-1 min-w-0 px-1.5 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const u = customTokenUrl.trim();
                      if (!/^https?:\/\//i.test(u)) return;
                      setTokens((prev) =>
                        prev.map((t) => (t.id === selectedToken.id ? { ...t, imageData: u } : t))
                      );
                      setCustomTokenUrl('');
                    }}
                    className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
                  >
                    Set
                  </button>
                </div>
              </div>

              <div className="space-y-1 font-mono-num text-[11px] bg-[var(--bg-well)] p-2 border border-[var(--border-line)]">
                {selectedToken.dvSummary && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Stats/DV:</span>{' '}
                    {selectedToken.dvSummary}
                  </div>
                )}
                {selectedToken.avSummary && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Armor/Info:</span>{' '}
                    {selectedToken.avSummary}
                  </div>
                )}
                {selectedToken.rangeM > 0 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Eff Range:</span>{' '}
                    {selectedToken.rangeM}m ({(selectedToken.rangeM / hexScaleM).toFixed(1)} hex)
                  </div>
                )}
                {selectedToken.blastM > 0 && (
                  <div className="text-[var(--danger)]">
                    <span className="text-[var(--ink-muted)]">Blast Radius:</span>{' '}
                    {selectedToken.blastM}m ({(selectedToken.blastM / hexScaleM).toFixed(1)} hex)
                  </div>
                )}
                {selectedToken.lengthM > 1 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Footprint:</span>{' '}
                    {selectedToken.lengthM.toFixed(1)}m × {selectedToken.widthM.toFixed(1)}m
                  </div>
                )}
                {selectedToken.speedMs > 0 && (
                  <div>
                    <span className="text-[var(--ink-muted)]">Top Speed:</span>{' '}
                    {selectedToken.speedMs.toFixed(1)} m/s (
                    {(selectedToken.speedMs / hexScaleM).toFixed(1)} hex/s)
                  </div>
                )}
                {selectedToken.notes && (
                  <div className="text-[10px] text-[var(--ink-muted)] font-sans pt-0.5">
                    {selectedToken.notes}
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
                  onClick={() => {
                    const nextZ = Math.max(-3, (selectedToken.z ?? 0) - 1);
                    setTokens((prev) =>
                      prev.map((t) => (t.id === selectedToken.id ? { ...t, z: nextZ } : t))
                    );
                    setActiveZ(nextZ);
                  }}
                  className="px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-[11px] font-mono-num cursor-pointer"
                  title="Move token down 1 Z-layer"
                >
                  Z−
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextZ = Math.min(5, (selectedToken.z ?? 0) + 1);
                    setTokens((prev) =>
                      prev.map((t) => (t.id === selectedToken.id ? { ...t, z: nextZ } : t))
                    );
                    setActiveZ(nextZ);
                  }}
                  className="px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] text-[11px] font-mono-num cursor-pointer"
                  title="Move token up 1 Z-layer"
                >
                  Z+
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
                      setTokens((prev) =>
                        prev.map((t) => (t.id === selectedToken.id ? { ...t, color: c } : t))
                      )
                    }
                    className={`w-4 h-4 border cursor-pointer ${
                      selectedToken.color === c
                        ? 'border-[var(--ink-main)] scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <p className="text-[10px] text-[var(--ink-muted)]">
                Drag this token directly onto any hex to snap-move it, or click an empty hex.
              </p>
            </div>
          )}

          {/* Measure / LOS Readout */}
          {losInfo && (
            <div className="border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] p-3 space-y-1 text-xs">
              <div className="font-semibold flex items-center gap-1.5 text-[var(--accent-sec)]">
                <Crosshair className="w-3.5 h-3.5" /> CORPS LOS &amp; Range Check
              </div>
              <div className="font-mono-num text-[11px]">
                Distance: <strong>{losInfo.distHex} hexes</strong> ({losInfo.distM.toFixed(1)} m)
              </div>
              <div className="font-mono-num text-[11px]">
                LOS:{' '}
                <strong
                  className={
                    losInfo.blockers.length > 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'
                  }
                >
                  {losInfo.blockers.length > 0
                    ? `BLOCKED (${losInfo.blockers.length} obstacle hexes)`
                    : 'CLEAR'}
                </strong>
              </div>
              <div className="font-mono-num text-[11px]">
                Base Range Diff: <strong>{losInfo.corps.baseDiff}</strong> (Band{' '}
                {losInfo.corps.rangeBand})
              </div>
              {losInfo.hasWeapon && (
                <>
                  <div className="font-mono-num text-[11px]">
                    Net Diff (RMod {losInfo.rmod}): <strong>{losInfo.corps.netDiff}</strong>
                    {losInfo.corps.beyondEff ? ' (BEYOND EFF RANGE!)' : ''}
                  </div>
                  <div className="font-mono-num text-[11px]">
                    DV Drop: <strong>−{losInfo.corps.dvDrop}</strong>
                    {losInfo.corps.dvAtRange > 0 ? ` (Hit DV ${losInfo.corps.dvAtRange})` : ''} ·
                    Max Called Shot +{losInfo.corps.maxCalledShot}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Map Tile Overlays Manager */}
          {tileOverlays.length > 0 && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)] flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Crop className="w-3.5 h-3.5 text-[var(--accent)]" /> Map Tile Textures ({tileOverlays.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {tileOverlays.map((ov) => (
                  <div
                    key={ov.id}
                    className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-medium truncate">{ov.label}</div>
                      <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                        ({ov.q},{ov.r}) · {ov.spanCols}×{ov.spanRows} · Z{ov.z >= 0 ? `+${ov.z}` : ov.z}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveZ(ov.z)}
                        className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => setTileOverlays((prev) => prev.filter((o) => o.id !== ov.id))}
                        className="p-1 text-[var(--danger)] hover:opacity-80 cursor-pointer"
                        title="Remove tile overlay"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tokens Roster */}
          {tokens.length > 0 && (
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 space-y-1.5 text-xs">
              <div className="font-semibold text-[11px] uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" /> On Map ({tokens.length}/{MAX_MAP_TOKENS})
              </div>
              <div className="max-h-40 overflow-y-auto divide-y divide-[var(--border-line)]">
                {tokens.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedTokenId(t.id);
                      setActiveZ(t.z ?? 0);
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
                      ({t.q},{t.r}) Z{(t.z ?? 0) >= 0 ? `+${t.z ?? 0}` : t.z}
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

          {viewMode === 'iso' ? (
            <HexMapIsoCanvas
              gridCols={gridCols}
              gridRows={gridRows}
              hexScaleM={hexScaleM}
              activeZ={activeZ}
              tokens={tokens}
              terrain={terrain}
              tileOverlays={tileOverlays}
              tokenImages={tokenImages}
              selectedTokenId={selectedTokenId}
              onSelectToken={(id) => setSelectedTokenId(id)}
              onClickHex={(q, r, z) => {
                if (z === activeZ && selectedTokenId && !placingToken) {
                  setTokens((prev) =>
                    prev.map((t) => (t.id === selectedTokenId ? { ...t, q, r, z } : t))
                  );
                }
              }}
            />
          ) : (
          <div className="overflow-auto max-h-[74vh] p-2">
            <svg
              ref={svgRef}
              width={svgW}
              height={svgH}
              viewBox={`0 0 ${svgW} ${svgH}`}
              onPointerDown={(e) => {
                // Alt + Left-Click Drag anywhere on the map measures LOS & Range cleanly
                if (e.altKey && e.button === 0) {
                  e.preventDefault();
                  const pt = clientPointToHex(e.clientX, e.clientY);
                  if (pt) {
                    isMeasuringRef.current = true;
                    setMeasureA({ q: pt.q, r: pt.r });
                    setMeasureB({ q: pt.q, r: pt.r });
                  }
                }
              }}
              onPointerMove={handleSvgPointerMove}
              onPointerLeave={handleSvgPointerLeave}
              className="select-none block mx-auto"
              role="img"
              aria-label={`CORPS tactical hex map (${gridCols} by ${gridRows} hexes, ${hexScaleM} meters per hex, Z${activeZ})`}
            >
              <defs>
                <clipPath id="hex-map-viewport-clip">
                  <rect x={0} y={0} width={svgW} height={svgH} />
                </clipPath>
                <filter id="hex-lower-blur">
                  <feGaussianBlur stdDeviation="2.4" />
                </filter>
              </defs>

              {/* 0. Blurred Lower Z-Layers (visible through 'clear' hexes on activeZ) */}
              {lowerLayers.length > 0 && (
                <g filter="url(#hex-lower-blur)" opacity={0.58} className="pointer-events-none">
                  {lowerLayers.map((lz) => (
                    <g key={`lower-z-${lz}`}>
                      {terrain
                        .filter((c) => (c.z ?? 0) === lz && c.type !== 'clear')
                        .map((c) => {
                          const { cx, cy } = hexCenter(c.q, c.r, hexSize);
                          const fillClass =
                            c.type === 'floor'
                              ? 'fill-slate-300 dark:fill-slate-800'
                              : c.type === 'light_cover'
                                ? 'fill-emerald-200 dark:fill-emerald-950'
                                : c.type === 'heavy_cover'
                                  ? 'fill-amber-300 dark:fill-amber-950'
                                  : c.type === 'wall'
                                    ? 'fill-slate-500 dark:fill-slate-700'
                                    : c.type === 'water'
                                      ? 'fill-sky-300 dark:fill-sky-950'
                                      : c.type === 'difficult'
                                        ? 'fill-orange-300 dark:fill-orange-950'
                                        : 'fill-slate-400 dark:fill-slate-600';
                          return (
                            <polygon
                              key={`lz-${lz}-${c.q}-${c.r}`}
                              points={hexPoints(cx, cy, hexSize - 0.5)}
                              className={fillClass}
                            />
                          );
                        })}
                      {tileOverlays
                        .filter((o) => (o.z ?? 0) === lz)
                        .map((ov) => {
                          const tl = hexCenter(ov.q, ov.r, hexSize);
                          const ox = tl.cx - hexSize * SQRT3 * 0.5;
                          const oy = tl.cy - hexSize;
                          const ow = hexSize * SQRT3 * (ov.spanCols + 0.5);
                          const oh = hexSize * (1.5 * ov.spanRows + 0.5);
                          return (
                            <image
                              key={`lz-ov-${ov.id}`}
                              href={ov.imageData}
                              x={ox}
                              y={oy}
                              width={ow}
                              height={oh}
                              opacity={ov.opacity}
                              preserveAspectRatio="none"
                            />
                          );
                        })}
                      {tokens
                        .filter((t) => (t.z ?? 0) === lz)
                        .map((t) => {
                          const { cx, cy } = hexCenter(t.q, t.r, hexSize);
                          return (
                            <circle
                              key={`lz-tok-${t.id}`}
                              cx={cx}
                              cy={cy}
                              r={hexSize * 0.45}
                              fill={t.color}
                              opacity={0.75}
                            />
                          );
                        })}
                    </g>
                  ))}
                </g>
              )}

              {/* 1. Active Layer Hex Cells ('clear' is semi-transparent if lowerLayers exist; 'floor' is fully opaque) */}
              {Array.from({ length: gridRows }).map((_, r) =>
                Array.from({ length: gridCols }).map((__, q) => {
                  const { cx, cy } = hexCenter(q, r, hexSize);
                  const tType = terrainMap.get(`${q},${r}`) || 'clear';
                  const isLosCell = losInfo?.line.some((c) => c.q === q && c.r === r);
                  const isDragHover =
                    draggingToken?.moved &&
                    draggingToken.hoverQ === q &&
                    draggingToken.hoverR === r;
                  const fillClass =
                    tType === 'clear'
                      ? lowerLayers.length > 0
                        ? 'fill-[#faf9f6]/45 dark:fill-[#181c20]/45'
                        : 'fill-[#faf9f6] dark:fill-[#181c20]'
                      : tType === 'floor'
                        ? 'fill-slate-200 dark:fill-slate-800'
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
                      onPointerDown={(e) => {
                        if (e.altKey) return;
                        if (tool === 'terrain' && !placingToken) {
                          e.preventDefault();
                          isPaintingRef.current = true;
                          paintTerrainCell(q, r);
                        }
                      }}
                      onPointerEnter={() => {
                        if (isPaintingRef.current && tool === 'terrain' && !placingToken) {
                          paintTerrainCell(q, r);
                        }
                      }}
                      onClick={(e) => {
                        if (e.altKey) return;
                        if (tool !== 'terrain' || placingToken) {
                          handleHexClick(q, r);
                        }
                      }}
                      className="cursor-pointer group"
                    >
                      <polygon
                        points={hexPoints(cx, cy, hexSize - 0.5)}
                        className={`${fillClass} ${
                          isDragHover
                            ? 'stroke-cyan-400'
                            : 'stroke-neutral-300 dark:stroke-neutral-700 group-hover:stroke-blue-500'
                        }`}
                        strokeWidth={isDragHover ? 2.4 : isLosCell ? 1.8 : 0.9}
                      />
                      {tType !== 'clear' && renderTerrainSymbol(tType, cx, cy, hexSize)}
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

              {/* 1.5 Active Z-Layer Uploaded & Cropped Map Tile Overlays */}
              {activeLayerOverlays.map((ov) => {
                const tl = hexCenter(ov.q, ov.r, hexSize);
                const ox = tl.cx - hexSize * SQRT3 * 0.5;
                const oy = tl.cy - hexSize;
                const ow = hexSize * SQRT3 * (ov.spanCols + 0.5);
                const oh = hexSize * (1.5 * ov.spanRows + 0.5);
                return (
                  <image
                    key={ov.id}
                    href={ov.imageData}
                    x={ox}
                    y={oy}
                    width={ow}
                    height={oh}
                    opacity={ov.opacity}
                    preserveAspectRatio="none"
                    className="pointer-events-none"
                  />
                );
              })}

              {/* 2. Explosion Blast Radii for active-layer blast tokens */}
              {showBlasts &&
                activeLayerTokens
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
              {selectedToken &&
                (selectedToken.z ?? 0) === activeZ &&
                (() => {
                  const { cx, cy } = hexCenter(selectedToken.q, selectedToken.r, hexSize);
                  const movePx =
                    showMoveReach && selectedToken.speedMs > 0
                      ? selectedToken.speedMs * pxPerMeter
                      : 0;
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

              {/* 4. Tokens (Vehicle Footprints + Distinct Category Icons + Drag-and-Snap) */}
              {activeLayerTokens.map((t) => {
                const isBeingDragged = draggingToken?.id === t.id && draggingToken.moved;
                const drawQ = isBeingDragged ? draggingToken.hoverQ : t.q;
                const drawR = isBeingDragged ? draggingToken.hoverR : t.r;
                const { cx, cy } = hexCenter(drawQ, drawR, hexSize);
                const isSel = t.id === selectedTokenId;
                const angleDeg = t.facing * 60;
                const showHull = t.lengthM >= hexScaleM * 0.85 && t.widthM > 0;
                const hullL = Math.max(hexSize * 0.9, t.lengthM * pxPerMeter);
                const hullW = Math.max(hexSize * 0.55, t.widthM * pxPerMeter);
                const shortLabel = t.name.length > 14 ? `${t.name.slice(0, 12)}…` : t.name;
                const imgHref = t.imageData || tokenImages.get(t.buildId);
                const tokR = hexSize * 0.58;
                const clipId = `tok-clip-${t.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

                return (
                  <g
                    key={t.id}
                    transform={`translate(${cx}, ${cy})`}
                    opacity={isBeingDragged ? 0.78 : 1}
                    onPointerDown={(e) => {
                      if (e.altKey || tool === 'terrain' || placingToken) return;
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      setDraggingToken({
                        id: t.id,
                        hoverQ: t.q,
                        hoverR: t.r,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        moved: false,
                      });
                    }}
                    onClick={(e) => {
                      if (e.altKey) return;
                      e.stopPropagation();
                      if (draggingTokenRef.current?.moved) return;
                      setSelectedTokenId(isSel ? null : t.id);
                    }}
                    className="cursor-grab active:cursor-grabbing"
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
                          fillOpacity={0.82}
                          stroke={isSel ? '#facc15' : '#ffffff'}
                          strokeWidth={isSel ? 2.5 : 1.4}
                        />
                        {renderTokenCategoryIcon(t.category, Math.min(hullW * 0.45, 13))}
                        <polygon
                          points={`${hullL / 2 - 2},0 ${hullL / 2 - 9},-4 ${hullL / 2 - 9},4`}
                          fill="#ffffff"
                        />
                      </g>
                    ) : t.category === 'item' ? (
                      <g>
                        {imgHref ? (
                          <>
                            <defs>
                              <clipPath id={clipId}>
                                <rect
                                  x={-hexSize * 0.46}
                                  y={-hexSize * 0.46}
                                  width={hexSize * 0.92}
                                  height={hexSize * 0.92}
                                  rx={3}
                                />
                              </clipPath>
                            </defs>
                            <rect
                              x={-hexSize * 0.48}
                              y={-hexSize * 0.48}
                              width={hexSize * 0.96}
                              height={hexSize * 0.96}
                              rx={4}
                              fill="#0f172a"
                              stroke={isSel ? '#facc15' : t.color}
                              strokeWidth={isSel ? 2.5 : 1.6}
                            />
                            <image
                              href={imgHref}
                              x={-hexSize * 0.46}
                              y={-hexSize * 0.46}
                              width={hexSize * 0.92}
                              height={hexSize * 0.92}
                              preserveAspectRatio="xMidYMid meet"
                              clipPath={`url(#${clipId})`}
                            />
                          </>
                        ) : (
                          <>
                            <rect
                              x={-hexSize * 0.44}
                              y={-hexSize * 0.44}
                              width={hexSize * 0.88}
                              height={hexSize * 0.88}
                              rx={3}
                              fill={t.color}
                              stroke={isSel ? '#facc15' : '#ffffff'}
                              strokeWidth={isSel ? 2.5 : 1.4}
                            />
                            {renderTokenCategoryIcon('item', hexSize * 0.36)}
                          </>
                        )}
                      </g>
                    ) : (
                      <g>
                        {imgHref ? (
                          <>
                            <defs>
                              <clipPath id={clipId}>
                                <circle r={tokR - 1.5} />
                              </clipPath>
                            </defs>
                            <circle
                              r={tokR}
                              fill="#0f172a"
                              stroke={isSel ? '#facc15' : t.color}
                              strokeWidth={isSel ? 2.8 : 2}
                            />
                            <image
                              href={imgHref}
                              x={-(tokR - 1.5)}
                              y={-(tokR - 1.5)}
                              width={(tokR - 1.5) * 2}
                              height={(tokR - 1.5) * 2}
                              preserveAspectRatio="xMidYMid meet"
                              clipPath={`url(#${clipId})`}
                            />
                          </>
                        ) : (
                          <>
                            <circle
                              r={tokR}
                              fill={t.color}
                              stroke={isSel ? '#facc15' : '#ffffff'}
                              strokeWidth={isSel ? 2.5 : 1.5}
                            />
                            {renderTokenCategoryIcon(t.category, tokR * 0.72)}
                          </>
                        )}
                        <g transform={`rotate(${angleDeg})`}>
                          <polygon
                            points={`${tokR},0 ${tokR - 6},-3.5 ${tokR - 6},3.5`}
                            fill="#ffffff"
                          />
                        </g>
                      </g>
                    )}
                    <text
                      y={showHull ? hullW / 2 + 11 : tokR + 11}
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

              {/* 5. LOS Measurement Beam (Alt + Drag) */}
              {measureA &&
                (() => {
                  const pa = hexCenter(measureA.q, measureA.r, hexSize);
                  const pb = measureB ? hexCenter(measureB.q, measureB.r, hexSize) : null;
                  return (
                    <g className="pointer-events-none">
                      <circle
                        cx={pa.cx}
                        cy={pa.cy}
                        r={5}
                        fill="#2563eb"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      {pb && (
                        <>
                          <line
                            x1={pa.cx}
                            y1={pa.cy}
                            x2={pb.cx}
                            y2={pb.cy}
                            stroke={
                              losInfo && losInfo.blockers.length > 0 ? '#dc2626' : '#2563eb'
                            }
                            strokeWidth={2.2}
                            strokeDasharray="6 4"
                          />
                          <circle
                            cx={pb.cx}
                            cy={pb.cy}
                            r={5}
                            fill="#2563eb"
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                          {losInfo && (
                            <g
                              transform={`translate(${(pa.cx + pb.cx) / 2}, ${
                                (pa.cy + pb.cy) / 2 - 10
                              })`}
                            >
                              <rect
                                x={-46}
                                y={-11}
                                width={92}
                                height={18}
                                rx={3}
                                fill="#111827"
                                fillOpacity={0.88}
                              />
                              <text
                                textAnchor="middle"
                                y={2}
                                fontSize={10}
                                fill="#ffffff"
                                className="font-mono font-semibold"
                              >
                                {losInfo.distHex} hex · {losInfo.distM}m
                              </text>
                            </g>
                          )}
                        </>
                      )}
                    </g>
                  );
                })()}

              {/* 6. Bounded Live Party Teammate Mouse Cursors (strictly clipped inside SVG map) */}
              {visibleTeammateCursors.length > 0 && (
                <g clipPath="url(#hex-map-viewport-clip)" className="pointer-events-none">
                  {visibleTeammateCursors.map((cur) => {
                    const label =
                      cur.displayName.length > 14
                        ? `${cur.displayName.slice(0, 13)}…`
                        : cur.displayName;
                    const labelW = Math.max(44, label.length * 6.4 + 12);
                    const flipLeft = cur.x + labelW + 16 > svgW;
                    const labelX = flipLeft ? -labelW - 6 : 12;
                    return (
                      <g key={cur.uid} transform={`translate(${cur.x}, ${cur.y})`}>
                        <polygon
                          points="0,0 0,14 4,10 8,17 10,16 6,9 12,9"
                          fill={cur.color || '#0284c7'}
                          stroke="#ffffff"
                          strokeWidth={1.2}
                        />
                        <rect
                          x={labelX}
                          y={8}
                          width={labelW}
                          height={16}
                          rx={3}
                          fill={cur.color || '#0284c7'}
                        />
                        <text
                          x={labelX + 6}
                          y={19}
                          fontSize={10}
                          fill="#ffffff"
                          className="font-semibold"
                        >
                          {label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </svg>
          </div>
          )}

          {/* Map Legend Footer */}
          <div className="px-3 py-2 border-t border-[var(--border-line)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Flame className="w-3 h-3 text-[var(--danger)]" /> Red Dashed: Blast / Eff. Max
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 border border-[var(--border-strong)] bg-green-600 inline-block" />{' '}
                Green: 0-Penalty Range
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 border border-[var(--border-strong)] bg-sky-500 inline-block" />{' '}
                Blue: 1s Move Reach
              </span>
            </div>
            <div className="font-mono-num">
              Scale: 1 hex = {hexScaleM}m · Grid: {gridCols}×{gridRows} ({gridCols * hexScaleM}m ×{' '}
              {gridRows * hexScaleM}m)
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
                <button
                  type="button"
                  onClick={() => loadMap(m)}
                  className="font-medium hover:underline cursor-pointer"
                >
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

      {/* Upload & Crop Map Tile Modal */}
      <HexTileCropModal
        open={showCropModal}
        onClose={() => setShowCropModal(false)}
        activeZ={activeZ}
        gridCols={gridCols}
        gridRows={gridRows}
        onConfirm={(ov) => {
          setTileOverlays((prev) => [...prev.slice(-11), ov]);
          setActiveZ(ov.z);
          setStatusMsg(
            `Applied tile "${ov.label}" (${ov.spanCols}×${ov.spanRows} hexes) to Z${ov.z >= 0 ? `+${ov.z}` : ov.z}.`
          );
        }}
      />
    </div>
  );
};
