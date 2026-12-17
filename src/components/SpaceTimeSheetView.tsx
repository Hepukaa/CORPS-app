import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Dices,
  Download,
  FolderOpen,
  Grid2x2,
  Image as ImageIcon,
  Lock,
  Plus,
  Save,
  Share2,
  Shield,
  Sparkles,
  Square,
  Swords,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  ST_IMPAIR_LOCS,
  ST_IMPAIR_STATS,
  STArmorItem,
  STAttrKey,
  STDamageClass,
  STEnhancementItem,
  STGearItem,
  STHthWeapon,
  STImpairLocKey,
  STImpairStatKey,
  STPoolType,
  STRangedWeapon,
  STSkill,
  STTrait,
  SpaceTimeCharacter,
  calcSpaceTimeCharacter,
  convertCorpsEquipToSpaceTime,
  convertCorpsToSpaceTime,
  convertSavedBuildToTimeLords,
  convertSpaceTimeItemToCorps,
  convertSpaceTimeToCorps,
  createBlankSpaceTimeCharacter,
  makeStId,
  normalizeSpaceTimeCharacter,
  stApplyUmc,
  stDamageLevel,
  stMeleeWeaponWithStr,
  stSplitDamage,
} from '../engine/spacetimeMath';
import {
  ST_CHARACTER_TEMPLATES,
  ST_CORE_ARMOR,
  ST_CORE_ENHANCEMENTS,
  ST_CORE_GEAR,
  ST_CORE_HTH,
  ST_CORE_RANGED,
  ST_SKILL_CATALOG,
} from '../data/spacetimeCatalog';
import {
  CharEquipmentItem,
  CharPhoto,
  CorpsCharacter,
} from '../engine/characterMath';
import {
  SavedBuild,
  SavedCharacterRecord,
  SavedSpaceTimeRecord,
  deleteLocalSpaceTimeChar,
  hydrateSpaceTimePayload,
  loadLocalSpaceTimeChars,
  readImagePreservingGif,
  upsertLocalSpaceTimeCharAsync,
} from '../lib/storage';
import { isRenderableMediaUrl } from '../lib/localMediaStore';
import { formatSpaceTimeCharacterExport } from '../utils/formatters';

interface SpaceTimeSheetViewProps {
  character: SpaceTimeCharacter;
  onChangeCharacter: (updater: SpaceTimeCharacter | ((prev: SpaceTimeCharacter) => SpaceTimeCharacter)) => void;
  savedBuilds: SavedBuild[];
  corpsCharacter: CorpsCharacter;
  savedCorpsCharacters: SavedCharacterRecord[];
  onConvertToCorps: (converted: CorpsCharacter, report: string[]) => void;
  onSendItemToCorps: (item: CharEquipmentItem) => void;
  onNotify: (msg: string) => void;
}

type STSubTab = 'sheet' | 'equipment' | 'combat' | 'roster';

interface RollLogEntry {
  id: string;
  time: string;
  label: string;
  roll: number;
  target: number;
  mod: number;
  success: boolean;
  detail: string;
}

const DAMAGE_CLASSES: STDamageClass[] = ['I', 'II', 'III', 'IV', 'V'];

export const SpaceTimeSheetView: React.FC<SpaceTimeSheetViewProps> = ({
  character,
  onChangeCharacter,
  savedBuilds,
  corpsCharacter,
  savedCorpsCharacters,
  onConvertToCorps,
  onSendItemToCorps,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<STSubTab>('sheet');
  const [savedRecords, setSavedRecords] = useState<SavedSpaceTimeRecord[]>(() =>
    loadLocalSpaceTimeChars()
  );
  const [saving, setSaving] = useState(false);

  // Skill catalog picker & notes-column collapsible sections
  const [skillCatalogOpen, setSkillCatalogOpen] = useState(false);
  const [skillCatalogSearch, setSkillCatalogSearch] = useState('');
  const [impairmentsOpen, setImpairmentsOpen] = useState(false);
  const [psionicsOpen, setPsionicsOpen] = useState(false);
  const [equipDockTab, setEquipDockTab] = useState<'forge' | 'catalog' | 'corps' | 'custom'>('forge');
  const [equipDockSearch, setEquipDockSearch] = useState('');

  // Photo gallery state (confirm-before-delete + share/copy/download parity with CORPS sheet)
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [photoUrlOpen, setPhotoUrlOpen] = useState(false);
  const [pendingDeletePhotoIdx, setPendingDeletePhotoIdx] = useState<number | null>(null);
  const [pendingDeleteRecordId, setPendingDeleteRecordId] = useState<string | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string>('');

  // Combat / UMC Roller state
  const [rollTargetMode, setRollTargetMode] = useState<'skill' | 'attr'>('skill');
  const [rollSelectedId, setRollSelectedId] = useState<string>('');
  const [rollSelectedAttr, setRollSelectedAttr] = useState<STAttrKey>('DEX');
  const [rollUmcMod, setRollUmcMod] = useState<number>(0);
  const [rollLogs, setRollLogs] = useState<RollLogEntry[]>([]);
  const [dmgInputDv, setDmgInputDv] = useState<number>(15);
  const [dmgInputClass, setDmgInputClass] = useState<STDamageClass>('II');
  const [dmgArmorTotal, setDmgArmorTotal] = useState<number>(10);
  const [dmgArmorBlunt, setDmgArmorBlunt] = useState<number>(3);

  // Custom item quick-add state
  const [customKind, setCustomKind] = useState<'ranged' | 'hth' | 'armor' | 'gear' | 'enh'>('gear');
  const [customName, setCustomName] = useState('');
  const [customCost, setCustomCost] = useState(100);
  const [customMass, setCustomMass] = useState(1);
  const [customDv, setCustomDv] = useState(12);
  const [customAv, setCustomAv] = useState(8);

  const derived = useMemo(() => calcSpaceTimeCharacter(character), [character]);
  const locked = Boolean(character.locked);

  // Guarded character mutator that warns when locked
  const updateChar = (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter, allowWhenLocked = false) => {
    if (locked && !allowWhenLocked) {
      onNotify(`"${character.name || 'Character'}" is locked. Click Unlock Sheet to make edits.`);
      return;
    }
    onChangeCharacter(updater);
  };

  // Keep selected roll skill valid
  useEffect(() => {
    if (!rollSelectedId && character.skills.length > 0) {
      setRollSelectedId(character.skills[0].id);
    }
  }, [character.skills, rollSelectedId]);

  const showTempCopied = (tag: string, msg: string) => {
    setCopiedBanner(tag);
    onNotify(msg);
    setTimeout(() => setCopiedBanner((c) => (c === tag ? '' : c)), 1800);
  };

  // ── SAVE / LOAD / IMPORT / EXPORT ──────────────────────────────────────────

  const handleSaveLocal = async () => {
    setSaving(true);
    try {
      const now = Date.now();
      const existing = savedRecords.find((r) => r.id === character.id);
      const rec: SavedSpaceTimeRecord = {
        id: character.id || makeStId('stchar'),
        name: character.name || 'Unnamed Operative',
        background: character.background || '',
        age: character.age || '',
        folder: character.folder || 'General',
        payloadJson: JSON.stringify(character),
        createdAtMs: existing?.createdAtMs || now,
        updatedAtMs: now,
      };
      const next = await upsertLocalSpaceTimeCharAsync(rec);
      setSavedRecords(next);
      onNotify(`Saved "${rec.name}" to SpaceTime roster.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save SpaceTime character.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadRecord = async (rec: SavedSpaceTimeRecord) => {
    try {
      const hydrated = await hydrateSpaceTimePayload(rec.payloadJson);
      const parsed = normalizeSpaceTimeCharacter(JSON.parse(hydrated));
      onChangeCharacter(parsed);
      setSubTab('sheet');
      onNotify(`Loaded "${parsed.name}".`);
    } catch {
      onNotify('Could not parse saved SpaceTime character.');
    }
  };

  const handleDeleteRecord = (id: string) => {
    const next = deleteLocalSpaceTimeChar(id);
    setSavedRecords(next);
    setPendingDeleteRecordId(null);
    onNotify('Deleted SpaceTime character from roster.');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(character.name || 'spacetime_character').replace(/[^a-zA-Z0-9_-]+/g, '_')}_spacetime.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported SpaceTime JSON.');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed && parsed.attrs && 'AGL' in parsed.attrs && !('DEX' in parsed.attrs)) {
        // Detected a CORPS JSON file — auto-convert!
        const { character: converted, report } = convertCorpsToSpaceTime(parsed as CorpsCharacter);
        onChangeCharacter(converted);
        onNotify(`Imported & converted CORPS JSON "${converted.name}" (${report.length} rules applied).`);
        return;
      }
      const normalized = normalizeSpaceTimeCharacter(parsed);
      onChangeCharacter(normalized);
      onNotify(`Imported "${normalized.name}".`);
    } catch {
      onNotify('Invalid JSON file. Expected a SpaceTime or CORPS character JSON.');
    }
  };

  const handleCopySheet = async (fmt: 'markdown' | 'plain') => {
    try {
      await navigator.clipboard.writeText(formatSpaceTimeCharacterExport(character, fmt));
      showTempCopied(fmt, `Copied SpaceTime sheet (${fmt === 'markdown' ? 'Markdown' : 'Plain Text'}).`);
    } catch {
      onNotify('Clipboard copy failed in this browser context.');
    }
  };

  // ── PHOTO GALLERY HANDLERS (UNLIMITED, CONFIRM-DELETE, SHARE/COPY/DOWNLOAD) ─

  const validPhotos = character.photos || [];
  const activePhotoIdx = Math.max(0, Math.min(character.activePhotoIdx || 0, Math.max(0, validPhotos.length - 1)));
  const activePhoto = validPhotos[activePhotoIdx] || null;

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add pictures.`);
      return;
    }
    const added: CharPhoto[] = [];
    for (const file of Array.from(files)) {
      try {
        const dataUrl = await readImagePreservingGif(file, 450000, 960);
        added.push({
          id: makeStId('ph'),
          imageData: dataUrl,
          caption: file.name.replace(/\.[^.]+$/, ''),
          mediaType: 'image',
        });
      } catch (err) {
        onNotify(err instanceof Error ? err.message : `Could not read ${file.name}.`);
      }
    }
    if (added.length > 0) {
      updateChar((prev) => ({
        ...prev,
        photos: [...(prev.photos || []), ...added],
        activePhotoIdx: (prev.photos || []).length,
      }));
      onNotify(`Added ${added.length} picture${added.length > 1 ? 's' : ''}.`);
    }
  };

  const handleAddPhotoUrl = () => {
    const url = photoUrlDraft.trim();
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://') && !url.startsWith('data:image/'))) {
      onNotify('Enter a valid http(s):// image URL.');
      return;
    }
    updateChar((prev) => ({
      ...prev,
      photos: [...(prev.photos || []), { id: makeStId('ph'), imageData: url, caption: '', mediaType: 'image' }],
      activePhotoIdx: (prev.photos || []).length,
    }));
    setPhotoUrlDraft('');
    setPhotoUrlOpen(false);
  };

  const confirmDeletePhoto = (idx: number) => {
    updateChar((prev) => {
      const next = (prev.photos || []).filter((_, i) => i !== idx);
      return {
        ...prev,
        photos: next,
        activePhotoIdx: Math.max(0, Math.min(prev.activePhotoIdx || 0, next.length - 1)),
      };
    });
    setPendingDeletePhotoIdx(null);
    onNotify('Picture removed.');
  };

  const getPhotoBlob = async (src: string): Promise<Blob> => {
    const res = await fetch(src);
    return res.blob();
  };

  const handleDownloadPhoto = async (photo: CharPhoto, idx: number) => {
    try {
      const blob = await getPhotoBlob(photo.imageData);
      const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : blob.type.includes('gif') ? 'gif' : 'jpg';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(character.name || 'character').replace(/[^a-zA-Z0-9_-]+/g, '_')}_pic${idx + 1}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Downloaded character picture.');
    } catch {
      onNotify('Could not download this picture (external host may block CORS).');
    }
  };

  const handleCopyPhoto = async (photo: CharPhoto) => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const blob = await getPhotoBlob(photo.imageData);
        let pngBlob = blob;
        if (blob.type !== 'image/png') {
          const bmp = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(bmp, 0, 0);
          pngBlob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
          );
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        onNotify('Copied picture to clipboard!');
        return;
      }
    } catch {
      // Fallback to copying URL
    }
    try {
      await navigator.clipboard.writeText(photo.imageData);
      onNotify('Copied image link/data to clipboard.');
    } catch {
      onNotify('Could not copy picture in this browser.');
    }
  };

  const handleSharePhoto = async (photo: CharPhoto, idx: number) => {
    try {
      if (navigator.share) {
        if (photo.imageData.startsWith('http')) {
          await navigator.share({ title: `${character.name || 'Character'} #${idx + 1}`, url: photo.imageData });
          return;
        }
        const blob = await getPhotoBlob(photo.imageData);
        const file = new File([blob], `${character.name || 'character'}_${idx + 1}.png`, { type: blob.type || 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ title: character.name || 'Character Picture', files: [file] });
          return;
        }
      }
      await handleCopyPhoto(photo);
    } catch {
      // user cancelled share sheet
    }
  };

  // ── 1D20 + UMC ROLLER ──────────────────────────────────────────────────────

  const executeRoll = (label: string, baseVal: number, mod = 0) => {
    const target = Math.max(1, stApplyUmc(baseVal, mod));
    const roll = Math.floor(Math.random() * 20) + 1;
    const critSuccess = roll === 1;
    const critFail = roll === 20;
    const success = critSuccess ? true : critFail ? false : roll <= target;
    const margin = target - roll;
    const detail = critSuccess
      ? 'CRITICAL SUCCESS (Natural 1)!'
      : critFail
        ? 'CRITICAL FAILURE (Natural 20)!'
        : success
          ? `SUCCESS by ${margin}`
          : `FAIL by ${Math.abs(margin)}`;

    const entry: RollLogEntry = {
      id: makeStId('rl'),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      label,
      roll,
      target,
      mod,
      success,
      detail,
    };
    setRollLogs((prev) => [entry, ...prev].slice(0, 20));
    onNotify(`${label}: Rolled ${roll} vs ${target} — ${detail}`);
  };

  // ── FILTERED SKILL CATALOG & FORGE BUILDS ──────────────────────────────────

  const filteredSkillCatalog = useMemo(() => {
    const q = skillCatalogSearch.trim().toLowerCase();
    if (!q) return ST_SKILL_CATALOG;
    return ST_SKILL_CATALOG.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.attr.toLowerCase().includes(q)
    );
  }, [skillCatalogSearch]);

  const filteredForgeBuilds = useMemo(() => {
    const q = equipDockSearch.trim().toLowerCase();
    return savedBuilds
      .filter((b) => b.category !== 'power')
      .filter((b) => !q || b.name.toLowerCase().includes(q) || b.category.toLowerCase().includes(q));
  }, [savedBuilds, equipDockSearch]);

  // Quick flat equipment summary rows for Column 3 wireframe table
  const wireframeEquipRows = useMemo(() => {
    const list: { id: string; kind: 'ranged' | 'hth' | 'armor' | 'gear' | 'enh'; name: string; cost: number }[] = [];
    for (const w of character.rangedWeapons) list.push({ id: w.id, kind: 'ranged', name: `${w.name} (${w.dv}${w.dmgClass})`, cost: w.costCr });
    for (const w of character.hthWeapons) list.push({ id: w.id, kind: 'hth', name: `${w.name} (${w.dv}${w.dmgClass})`, cost: w.costCr });
    for (const a of character.armors) list.push({ id: a.id, kind: 'armor', name: `${a.name} (${a.avTotal}/${a.avBlunt})`, cost: a.costCr });
    for (const g of character.equipment) list.push({ id: g.id, kind: 'gear', name: g.name, cost: g.costCr });
    for (const e of character.enhancements) list.push({ id: e.id, kind: 'enh', name: `[Enh] ${e.name}`, cost: e.costCr });
    return list;
  }, [character.rangedWeapons, character.hthWeapons, character.armors, character.equipment, character.enhancements]);

  // Armor/Damage resolution helper calculation
  const dmgResolution = useMemo(() => {
    let penDv = Math.max(0, dmgInputDv - dmgArmorTotal);
    let stoppedByTotal = Math.min(dmgInputDv, dmgArmorTotal);
    let bluntThrough = Math.max(0, stoppedByTotal - dmgArmorBlunt);
    const shiftedIdx = Math.min(4, DAMAGE_CLASSES.indexOf(dmgInputClass) + 2);
    const bluntClass = DAMAGE_CLASSES[shiftedIdx];
    const penSplit = stSplitDamage(penDv, dmgInputClass);
    const bluntSplit = stSplitDamage(bluntThrough, bluntClass);
    const totalBp = penSplit.bp + bluntSplit.bp;
    const totalBr = penSplit.br + bluntSplit.br;
    const lvl = stDamageLevel(totalBp + Math.floor(totalBr * 0.5), derived.bodyPoints);
    return { penDv, bluntThrough, bluntClass, totalBp, totalBr, lvl };
  }, [dmgInputDv, dmgInputClass, dmgArmorTotal, dmgArmorBlunt, derived.bodyPoints]);

  // ── ADD FORGE BUILD DIRECTLY TO SPACETIME SHEET ────────────────────────────

  const handleImportForgeBuild = (b: SavedBuild) => {
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add equipment.`);
      return;
    }
    const conv = convertSavedBuildToTimeLords(b);
    updateChar((prev) => ({
      ...prev,
      rangedWeapons: conv.ranged ? [conv.ranged, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: conv.hth ? [conv.hth, ...prev.hthWeapons] : prev.hthWeapons,
      armors: conv.armor ? [conv.armor, ...prev.armors] : prev.armors,
      equipment: conv.gear ? [conv.gear, ...prev.equipment] : prev.equipment,
    }));
    onNotify(`Converted & added "${b.name}" (${conv.systemLabel}) to ${character.name}!`);
  };

  const handleImportCorpsItem = (it: CharEquipmentItem) => {
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add equipment.`);
      return;
    }
    const conv = convertCorpsEquipToSpaceTime(it);
    updateChar((prev) => ({
      ...prev,
      rangedWeapons: conv.ranged ? [conv.ranged, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: conv.hth ? [conv.hth, ...prev.hthWeapons] : prev.hthWeapons,
      armors: conv.armor ? [conv.armor, ...prev.armors] : prev.armors,
      equipment: conv.gear ? [conv.gear, ...prev.equipment] : prev.equipment,
    }));
    onNotify(`Converted CORPS item "${it.name}" into SpaceTime/TimeLords stats!`);
  };

  const handleAddCustomItem = () => {
    if (!customName.trim()) {
      onNotify('Enter an item name first.');
      return;
    }
    updateChar((prev) => {
      if (customKind === 'ranged') {
        const w: STRangedWeapon = {
          id: makeStId('rng'),
          name: customName.trim(),
          caliber: 'Std',
          aimRc: 2,
          dmgRc: 2,
          dv: customDv,
          dmgClass: 'II',
          ia: 0,
          init: 0,
          skill: 'Pistol',
          massKg: customMass,
          size: 'S',
          tl: 10,
          costCr: customCost,
          shots: 12,
          loaded: 12,
          act: 'SA',
          maxShots: '3',
          hands: '1H',
          clipMassKg: 0.2,
          av: 6,
          bp: 8,
          equipped: true,
        };
        return { ...prev, rangedWeapons: [w, ...prev.rangedWeapons] };
      }
      if (customKind === 'hth') {
        const w: STHthWeapon = {
          id: makeStId('hth'),
          name: customName.trim(),
          dv: customDv,
          dmgClass: 'I',
          ia: 0,
          init: 1,
          skill: 'Melee Weapon',
          massKg: customMass,
          size: 'S',
          lengthM: 0.5,
          tl: 7,
          costCr: customCost,
          hands: '1H',
          av: 8,
          bp: 8,
          equipped: true,
        };
        return { ...prev, hthWeapons: [w, ...prev.hthWeapons] };
      }
      if (customKind === 'armor') {
        const a: STArmorItem = {
          id: makeStId('arm'),
          name: customName.trim(),
          locations: 'Torso',
          avTotal: customAv,
          avBlunt: Math.max(1, Math.round(customAv * 0.5)),
          bpPerLoc: Math.max(4, Math.round(customAv * 1.5)),
          massKg: customMass,
          tl: 10,
          costCr: customCost,
          equipped: true,
        };
        return { ...prev, armors: [a, ...prev.armors] };
      }
      if (customKind === 'enh') {
        const e: STEnhancementItem = {
          id: makeStId('enh'),
          name: customName.trim(),
          type: 'Cyberware / Augment',
          costCr: customCost,
          apCost: 0,
          spCost: 0,
        };
        return { ...prev, enhancements: [e, ...prev.enhancements] };
      }
      const g: STGearItem = {
        id: makeStId('gear'),
        name: customName.trim(),
        av: 4,
        bp: 4,
        massKg: customMass,
        size: 'S',
        tl: 10,
        costCr: customCost,
        location: 'Carried',
        equipped: true,
      };
      return { ...prev, equipment: [g, ...prev.equipment] };
    });
    setCustomName('');
    onNotify('Added custom item to SpaceTime sheet.');
  };

  // ── RENDER ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-3">
      {/* Top SpaceTime Sheet Action & Sub-Tab Bar */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-Tab Switcher */}
          <div className="flex flex-wrap items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
            {(
              [
                ['sheet', 'Main Sheet'],
                ['equipment', `Equipment & Weapons (${wireframeEquipRows.length})`],
                ['combat', 'Combat & 1d20 UMC'],
                ['roster', `Roster & Converter (${savedRecords.length})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`px-2.5 py-1 text-xs font-medium border-r last:border-r-0 border-[var(--border-line)] cursor-pointer whitespace-nowrap transition-colors ${
                  subTab === k
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              updateChar((prev) => ({ ...prev, locked: !prev.locked }), true)
            }
            title={locked ? 'Unlock sheet to allow edits' : 'Lock sheet against accidental edits'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
              locked
                ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
            }`}
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{locked ? 'Locked' : 'Unlocked'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveLocal()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const { character: corpsConv, report } = convertSpaceTimeToCorps(character);
              onConvertToCorps(corpsConv, report);
            }}
            title="Convert this SpaceTime/TimeLords character into CORPS using CORPS TimeLords p. 106 rules"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Convert → CORPS</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopySheet('markdown')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            {copiedBanner === 'markdown' ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy MD</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopySheet('plain')}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            {copiedBanner === 'plain' ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>Copy Text</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => importJsonRef.current?.click()}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import</span>
          </button>
          <input
            ref={importJsonRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportJson(f);
              e.currentTarget.value = '';
            }}
          />
        </div>
      </div>

      {/* Locked Warning Strip */}
      {locked && (
        <div className="border border-[var(--warn)] bg-[var(--warn)]/10 px-3 py-1.5 text-xs text-[var(--warn)] flex items-center justify-between gap-2">
          <span>
            <strong>Sheet Locked:</strong> Editing, adding skills/traits, and importing equipment are disabled to prevent accidental changes.
          </span>
          <button
            type="button"
            onClick={() => updateChar((prev) => ({ ...prev, locked: false }), true)}
            className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--warn)] bg-[var(--bg-surface)] text-[var(--warn)] cursor-pointer hover:bg-[var(--warn)] hover:text-white"
          >
            Unlock
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 1: MAIN SHEET — EXACT 4-COLUMN WIREFRAME LAYOUT                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'sheet' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-[340px_minmax(280px,1fr)_minmax(360px,1.15fr)_minmax(240px,0.85fr)] gap-3 items-stretch">
          {/* ── COLUMN 1: SPACE TIME IDENTITY, VITALS, ATTRIBUTES, ACTIONS, TRAITS ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col">
            {/* Title Bar */}
            <div className="px-2.5 py-1.5 border-b-2 border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
              <span className="text-sm font-bold tracking-tight text-[var(--ink-main)]">
                Space Time
              </span>
              <span className="text-[10px] font-mono-num uppercase text-[var(--ink-muted)]">
                {character.skillCostMode === 'timelords_2e' ? 'TimeLords 2E' : 'SpaceTime 1988'}
              </span>
            </div>

            {/* Identity Block */}
            <div className="border-b-2 border-[var(--border-strong)] divide-y divide-[var(--border-line)] text-xs">
              <div className="grid grid-cols-[90px_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Name
                </label>
                <input
                  type="text"
                  value={character.name}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-2 py-1 bg-transparent text-[var(--ink-main)] font-semibold focus:outline-none focus:bg-[var(--bg-well)]"
                  placeholder="Operative Name"
                />
              </div>
              <div className="grid grid-cols-[90px_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Background
                </label>
                <input
                  type="text"
                  value={character.background}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, background: e.target.value }))}
                  className="w-full px-2 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                  placeholder="Spacer, Merc, Tech..."
                />
              </div>
              <div className="grid grid-cols-[90px_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Age
                </label>
                <input
                  type="text"
                  value={character.age}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, age: e.target.value }))}
                  className="w-full px-2 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                  placeholder="22 Years old"
                />
              </div>
              {/* Height Row matching wireframe: "Height | 175cm | Mod | 0 | A" */}
              <div className="grid grid-cols-[90px_1fr_auto_44px_40px] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Height
                </label>
                <div className="px-1.5 py-0.5 flex items-center justify-end gap-1 font-mono-num">
                  <select
                    aria-label="Base height roll"
                    disabled={locked}
                    value={character.heightRoll}
                    onChange={(e) =>
                      updateChar((p) => ({ ...p, heightRoll: Number(e.target.value), customHeightCm: null }))
                    }
                    className="bg-transparent text-right font-mono-num text-xs text-[var(--ink-main)] focus:outline-none cursor-pointer"
                  >
                    {[
                      [1, '150cm'],
                      [2, '160cm'],
                      [3, '165cm'],
                      [4, '170cm'],
                      [5, '175cm'],
                      [6, '180cm'],
                      [7, '185cm'],
                      [8, '190cm'],
                      [9, '195cm'],
                      [10, '200cm'],
                    ].map(([r, lbl]) => (
                      <option key={String(r)} value={r}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="px-1 text-[11px] font-bold text-[var(--ink-muted)]">Mod</span>
                <input
                  type="number"
                  aria-label="Height mod"
                  value={character.heightMod}
                  readOnly={locked}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, heightMod: Number(e.target.value) || 0, customHeightCm: null }))
                  }
                  className="w-full px-1 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                />
                <select
                  aria-label="Height point pool"
                  disabled={locked}
                  value={character.heightPool}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, heightPool: e.target.value as STPoolType }))
                  }
                  className="px-1 py-1 text-xs font-mono-num bg-transparent text-[var(--ink-main)] border-l border-[var(--border-line)] focus:outline-none cursor-pointer"
                >
                  <option value="A">A</option>
                  <option value="S">S</option>
                </select>
              </div>
              {/* Weight Row matching wireframe: "Weight | 73kg | Mod | 0 | A" */}
              <div className="grid grid-cols-[90px_1fr_auto_44px_40px] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Weight
                </label>
                <div className="px-2 py-1 text-right font-mono-num text-[var(--ink-main)]" title="Computed from SpaceTime p. 21 Height × STR table">
                  {derived.weightKg}kg
                </div>
                <span className="px-1 text-[11px] font-bold text-[var(--ink-muted)]">Mod</span>
                <input
                  type="number"
                  aria-label="Weight mod"
                  value={character.weightMod}
                  readOnly={locked}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, weightMod: Number(e.target.value) || 0, customWeightKg: null }))
                  }
                  className="w-full px-1 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                />
                <select
                  aria-label="Weight point pool"
                  disabled={locked}
                  value={character.weightPool}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, weightPool: e.target.value as STPoolType }))
                  }
                  className="px-1 py-1 text-xs font-mono-num bg-transparent text-[var(--ink-main)] border-l border-[var(--border-line)] focus:outline-none cursor-pointer"
                >
                  <option value="A">A</option>
                  <option value="S">S</option>
                </select>
              </div>
            </div>

            {/* Derived Vitals Block: Physical Speed | Initiative, Mental Speed, Body Points, Bruise Points */}
            <div className="border-b-2 border-[var(--border-strong)] text-xs">
              <div className="grid grid-cols-[1fr_1fr] border-b border-[var(--border-line)]">
                <div className="px-2 py-1 flex items-center justify-between border-r border-[var(--border-line)]">
                  <span className="font-bold text-[var(--ink-main)]">Physical Speed</span>
                  <span
                    className={`font-mono-num font-bold ${
                      derived.encumbranceSpeedPenalty > 0 ? 'text-[var(--warn)]' : 'text-[var(--ink-main)]'
                    }`}
                    title={
                      derived.encumbranceSpeedPenalty > 0
                        ? `Base ${derived.physicalSpeedBase} − ${derived.encumbranceSpeedPenalty} Encumbrance`
                        : 'floor((STR + DEX) / 2)'
                    }
                  >
                    {derived.physicalSpeedEff}
                  </span>
                </div>
                <div className="px-2 py-1 flex items-center justify-between gap-1">
                  <span className="font-bold text-[var(--ink-main)]">Initiative</span>
                  <input
                    type="number"
                    aria-label="Initiative modifier"
                    value={character.initiativeMod}
                    readOnly={locked}
                    onChange={(e) =>
                      updateChar((p) => ({ ...p, initiativeMod: Number(e.target.value) || 0 }))
                    }
                    className="w-12 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                  />
                </div>
              </div>
              <div className="px-2 py-1 flex items-center justify-between border-b border-[var(--border-line)]">
                <span className="font-bold text-[var(--ink-main)]">Mental Speed</span>
                <span className="font-mono-num font-semibold text-[var(--ink-main)]">{derived.mentalSpeed}</span>
              </div>
              <div className="px-2 py-1 flex items-center justify-between border-b border-[var(--border-line)]">
                <span className="font-bold text-[var(--ink-main)]">Body Points</span>
                <div className="flex items-center gap-1.5 font-mono-num">
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, bpDamage: Math.max(0, (p.bpDamage || 0) + 1) }))}
                    className="px-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--danger)] cursor-pointer"
                    title="Take 1 BP damage"
                  >
                    −1
                  </button>
                  <span
                    className={`font-bold ${
                      derived.currentBp <= 0
                        ? 'text-[var(--danger)]'
                        : derived.currentBp < derived.bodyPoints
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--ink-main)]'
                    }`}
                  >
                    {character.bpDamage > 0 ? `${derived.currentBp}/${derived.bodyPoints}` : derived.bodyPoints}
                  </span>
                  {character.bpDamage > 0 && (
                    <button
                      type="button"
                      onClick={() => updateChar((p) => ({ ...p, bpDamage: Math.max(0, (p.bpDamage || 0) - 1) }))}
                      className="px-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--ok)] cursor-pointer"
                      title="Heal 1 BP"
                    >
                      +1
                    </button>
                  )}
                </div>
              </div>
              <div className="px-2 py-1 flex items-center justify-between">
                <span className="font-bold text-[var(--ink-main)]">Bruise Points</span>
                <div className="flex items-center gap-1.5 font-mono-num">
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, brDamage: Math.max(0, (p.brDamage || 0) + 1) }))}
                    className="px-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--warn)] cursor-pointer"
                    title="Take 1 BR damage"
                  >
                    −1
                  </button>
                  <span
                    className={`font-bold ${
                      derived.currentBr <= 0
                        ? 'text-[var(--danger)]'
                        : derived.currentBr < derived.bruisePoints
                          ? 'text-[var(--warn)]'
                          : 'text-[var(--ink-main)]'
                    }`}
                  >
                    {character.brDamage > 0 ? `${derived.currentBr}/${derived.bruisePoints}` : derived.bruisePoints}
                  </span>
                  {character.brDamage > 0 && (
                    <button
                      type="button"
                      onClick={() => updateChar((p) => ({ ...p, brDamage: Math.max(0, (p.brDamage || 0) - 1) }))}
                      className="px-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--ok)] cursor-pointer"
                      title="Recover 1 BR"
                    >
                      +1
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Split Row: Primary Attributes Table (Left) + HTH/Kick/Lift/Init & 10-Phase Actions (Right) */}
            <div className="grid grid-cols-[1fr_84px] border-b-2 border-[var(--border-strong)]">
              {/* Primary Attributes Table */}
              <div className="border-r border-[var(--border-strong)]">
                <div className="px-2 py-1 text-xs font-bold text-[var(--ink-main)] bg-[var(--bg-well)] border-b border-[var(--border-strong)]">
                  Primary Attributes
                </div>
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10px] text-[var(--ink-muted)]">
                      <th className="text-left px-1.5 py-0.5 font-semibold">Attr</th>
                      <th className="text-right px-1 py-0.5 font-semibold w-9">Base</th>
                      <th className="text-right px-1 py-0.5 font-semibold w-8">Adj</th>
                      <th className="text-right px-1 py-0.5 font-semibold w-8">Bank</th>
                      <th className="text-right px-1.5 py-0.5 font-semibold w-7">Apt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {ST_ATTR_KEYS.map((k) => {
                      const entry = character.attrs[k];
                      const eff = derived.effectiveAttrs[k];
                      const apt = derived.aptitudes[k];
                      return (
                        <tr key={k} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-1.5 py-0.5 font-medium text-[var(--ink-main)]">
                            <button
                              type="button"
                              onClick={() => executeRoll(`${ST_ATTR_LABELS[k]} Check`, eff, 0)}
                              title={`Click to roll 1d20 vs ${ST_ATTR_LABELS[k]} (${eff})`}
                              className="text-left hover:text-[var(--accent)] cursor-pointer"
                            >
                              {ST_ATTR_LABELS[k]}
                            </button>
                          </td>
                          <td className="p-0 border-l border-[var(--border-line)]">
                            <input
                              type="number"
                              min={0}
                              max={99}
                              aria-label={`${ST_ATTR_LABELS[k]} Base`}
                              value={entry.base}
                              readOnly={locked}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  attrs: {
                                    ...p.attrs,
                                    [k]: { ...p.attrs[k], base: Math.max(0, Number(e.target.value) || 0) },
                                  },
                                }))
                              }
                              className="w-full px-1 py-0.5 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                            />
                          </td>
                          <td className="p-0 border-l border-[var(--border-line)]">
                            <input
                              type="number"
                              aria-label={`${ST_ATTR_LABELS[k]} Adj`}
                              value={entry.adj}
                              readOnly={locked}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  attrs: {
                                    ...p.attrs,
                                    [k]: { ...p.attrs[k], adj: Number(e.target.value) || 0 },
                                  },
                                }))
                              }
                              className="w-full px-1 py-0.5 text-right font-mono-num bg-transparent text-[var(--ink-muted)] focus:outline-none focus:bg-[var(--bg-well)]"
                            />
                          </td>
                          <td className="p-0 border-l border-[var(--border-line)]">
                            <input
                              type="number"
                              min={0}
                              aria-label={`${ST_ATTR_LABELS[k]} Bank`}
                              value={entry.bank || ''}
                              placeholder="0"
                              readOnly={locked}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  attrs: {
                                    ...p.attrs,
                                    [k]: { ...p.attrs[k], bank: Math.max(0, Number(e.target.value) || 0) },
                                  },
                                }))
                              }
                              className="w-full px-1 py-0.5 text-right font-mono-num bg-transparent text-[var(--ink-muted)] focus:outline-none focus:bg-[var(--bg-well)]"
                            />
                          </td>
                          <td className="px-1.5 py-0.5 text-right font-mono-num font-semibold text-[var(--ink-main)] border-l border-[var(--border-line)] bg-[var(--bg-canvas)]">
                            {apt}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Right Mini Column: HTH / Kick / Lift / Init + 10-Phase Actions */}
              <div className="flex flex-col justify-between text-[11px] bg-[var(--bg-canvas)]">
                <div className="p-1.5 space-y-1 border-b border-[var(--border-strong)]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[var(--ink-main)]">HTH</span>
                    <span className="font-mono-num italic text-[var(--ink-main)]">
                      {derived.punchDv}{derived.punchClass}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[var(--ink-main)]">Kick</span>
                    <span className="font-mono-num italic text-[var(--ink-main)]">
                      {derived.kickDv}{derived.kickClass}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-[var(--border-line)]">
                    <span className="font-bold text-[var(--ink-main)]">Lift</span>
                    <span className="font-mono-num text-[var(--ink-main)]">{derived.maxLiftKg}kg</span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[var(--ink-muted)]">Init</span>
                    <span className="font-mono-num font-bold text-[var(--accent)]" title="round((Phys Speed + Best Combat Skill)/2)">
                      {derived.quickInitValue} {derived.quickInitLabel}
                    </span>
                  </div>
                </div>

                {/* 10-Phase Actions Table (SpaceTime p. 42) */}
                <div className="p-1.5 flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[var(--ink-main)]">Actions</span>
                    <span
                      className="font-mono-num text-[10px] font-bold text-[var(--warn)]"
                      title="Off-phase action penalty (UMC)"
                    >
                      {derived.offPhaseMod}
                    </span>
                  </div>
                  <div className="space-y-0.5 font-mono-num text-[10.5px]">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((ph) => {
                      const active = derived.activePhases.includes(ph);
                      return (
                        <div
                          key={ph}
                          className="grid grid-cols-[18px_1fr] items-center leading-tight"
                        >
                          <span className="text-right pr-1 font-bold text-[var(--ink-muted)]">{ph}</span>
                          <span
                            className={`text-center font-bold ${
                              active ? 'text-[var(--ink-main)]' : 'text-transparent select-none'
                            }`}
                          >
                            {active ? 'X' : '·'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom: Traits Table (Name | Value | Type A/S) */}
            <div className="flex-1 flex flex-col">
              <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink-main)]">Traits</span>
                {!locked && (
                  <button
                    type="button"
                    onClick={() =>
                      updateChar((p) => ({
                        ...p,
                        traits: [...p.traits, { id: makeStId('tr'), name: '', value: -2, pool: 'A' }],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add
                  </button>
                )}
              </div>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10px] text-[var(--ink-muted)]">
                    <th className="text-left px-1.5 py-0.5 font-semibold">Trait / Disadvantage</th>
                    <th className="text-right px-1 py-0.5 font-semibold w-11">Value</th>
                    <th className="text-center px-1 py-0.5 font-semibold w-10">Type</th>
                    {!locked && <th className="w-5" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {character.traits.length === 0 ? (
                    <tr>
                      <td colSpan={locked ? 3 : 4} className="px-2 py-2 text-[11px] text-[var(--ink-muted)] italic">
                        No traits or disadvantages yet.
                      </td>
                    </tr>
                  ) : (
                    character.traits.map((tr) => (
                      <tr key={tr.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="p-0">
                          <input
                            type="text"
                            value={tr.name}
                            readOnly={locked}
                            placeholder="e.g. Stubborn-3"
                            onChange={(e) =>
                              updateChar((p) => ({
                                ...p,
                                traits: p.traits.map((x) => (x.id === tr.id ? { ...x, name: e.target.value } : x)),
                              }))
                            }
                            className="w-full px-1.5 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                          />
                        </td>
                        <td className="p-0 border-l border-[var(--border-line)]">
                          <input
                            type="number"
                            value={tr.value}
                            readOnly={locked}
                            onChange={(e) =>
                              updateChar((p) => ({
                                ...p,
                                traits: p.traits.map((x) =>
                                  x.id === tr.id ? { ...x, value: Number(e.target.value) || 0 } : x
                                ),
                              }))
                            }
                            className="w-full px-1 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                          />
                        </td>
                        <td className="p-0 border-l border-[var(--border-line)]">
                          <select
                            disabled={locked}
                            value={tr.pool}
                            onChange={(e) =>
                              updateChar((p) => ({
                                ...p,
                                traits: p.traits.map((x) =>
                                  x.id === tr.id ? { ...x, pool: e.target.value as STPoolType } : x
                                ),
                              }))
                            }
                            className="w-full px-1 py-1 text-center font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none cursor-pointer"
                          >
                            <option value="A">A</option>
                            <option value="S">S</option>
                          </select>
                        </td>
                        {!locked && (
                          <td className="text-center border-l border-[var(--border-line)]">
                            <button
                              type="button"
                              aria-label="Remove trait"
                              onClick={() =>
                                updateChar((p) => ({ ...p, traits: p.traits.filter((x) => x.id !== tr.id) }))
                              }
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── COLUMN 2: CHARACTER PORTRAIT GALLERY + POINT TOTALS ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col justify-between">
            {/* Portrait Gallery Header & Controls */}
            <div className="flex-1 flex flex-col min-h-[340px]">
              <div className="px-2.5 py-1.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Pictures ({validPhotos.length})</span>
                </span>
                <div className="flex items-center gap-1">
                  {validPhotos.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateChar(
                          (p) => ({ ...p, photoViewMode: p.photoViewMode === 'grid' ? 'single' : 'grid' }),
                          true
                        )
                      }
                      title={character.photoViewMode === 'grid' ? 'Switch to Single Portrait View' : 'Switch to Multi-Grid Gallery'}
                      className="p-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {character.photoViewMode === 'grid' ? (
                        <Square className="w-3.5 h-3.5" />
                      ) : (
                        <Grid2x2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {!locked && (
                    <>
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        + Upload
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhotoUrlOpen((o) => !o)}
                        className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                      >
                        URL
                      </button>
                    </>
                  )}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadPhotos(e.target.files);
                      e.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>

              {photoUrlOpen && !locked && (
                <div className="px-2.5 py-1.5 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center gap-1.5">
                  <input
                    type="url"
                    value={photoUrlDraft}
                    onChange={(e) => setPhotoUrlDraft(e.target.value)}
                    placeholder="https://... image URL"
                    className="flex-1 px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              {/* Portrait Canvas */}
              <div className="flex-1 p-2.5 bg-[var(--bg-canvas)] flex flex-col justify-center">
                {validPhotos.length === 0 ? (
                  <div className="flex-1 min-h-[260px] border border-dashed border-[var(--border-line)] flex flex-col items-center justify-center text-center p-4">
                    <ImageIcon className="w-8 h-8 text-[var(--ink-muted)] opacity-50 mb-2" />
                    <p className="text-xs text-[var(--ink-muted)]">No character pictures yet</p>
                    {!locked && (
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="mt-2 px-3 py-1 text-xs font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                      >
                        Upload Character Art
                      </button>
                    )}
                  </div>
                ) : character.photoViewMode === 'grid' ? (
                  <div className="grid grid-cols-2 gap-2 max-h-[460px] overflow-y-auto">
                    {validPhotos.map((ph, idx) => (
                      <div
                        key={ph.id}
                        className={`border bg-[var(--bg-surface)] flex flex-col ${
                          idx === activePhotoIdx ? 'border-[var(--accent)]' : 'border-[var(--border-line)]'
                        }`}
                      >
                        <div
                          onClick={() =>
                            updateChar((p) => ({ ...p, activePhotoIdx: idx, photoViewMode: 'single' }), true)
                          }
                          className="h-36 bg-[var(--bg-well)] flex items-center justify-center overflow-hidden cursor-pointer"
                        >
                          {isRenderableMediaUrl(ph.imageData) ? (
                            <img
                              src={ph.imageData}
                              alt={ph.caption || `Picture ${idx + 1}`}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[11px] text-[var(--ink-muted)]">Image</span>
                          )}
                        </div>
                        <div className="px-1.5 py-1 border-t border-[var(--border-line)] flex items-center justify-between gap-1">
                          <span className="text-[10px] text-[var(--ink-muted)] truncate">
                            {ph.caption || `#${idx + 1}`}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              title="Copy picture"
                              onClick={() => void handleCopyPhoto(ph)}
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              title="Download picture"
                              onClick={() => void handleDownloadPhoto(ph, idx)}
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              title="Share picture"
                              onClick={() => void handleSharePhoto(ph, idx)}
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                title="Delete picture"
                                onClick={() => setPendingDeletePhotoIdx(idx)}
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col justify-between">
                    <div className="relative flex-1 min-h-[290px] max-h-[440px] flex items-center justify-center bg-[var(--bg-well)] border border-[var(--border-line)] overflow-hidden">
                      {activePhoto && isRenderableMediaUrl(activePhoto.imageData) ? (
                        <img
                          src={activePhoto.imageData}
                          alt={activePhoto.caption || character.name || 'Character portrait'}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-[var(--ink-muted)]">No preview</span>
                      )}
                      {validPhotos.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label="Previous picture"
                            onClick={() =>
                              updateChar(
                                (p) => ({
                                  ...p,
                                  activePhotoIdx: (activePhotoIdx - 1 + validPhotos.length) % validPhotos.length,
                                }),
                                true
                              )
                            }
                            className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1 bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next picture"
                            onClick={() =>
                              updateChar(
                                (p) => ({ ...p, activePhotoIdx: (activePhotoIdx + 1) % validPhotos.length }),
                                true
                              )
                            }
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                    {activePhoto && (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <input
                          type="text"
                          value={activePhoto.caption || ''}
                          readOnly={locked}
                          placeholder={`Picture ${activePhotoIdx + 1} of ${validPhotos.length}`}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              photos: p.photos.map((ph, i) =>
                                i === activePhotoIdx ? { ...ph, caption: e.target.value } : ph
                              ),
                            }))
                          }
                          className="flex-1 min-w-[100px] px-1.5 py-0.5 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                        />
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title="Copy picture"
                            onClick={() => void handleCopyPhoto(activePhoto)}
                            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Download picture"
                            onClick={() => void handleDownloadPhoto(activePhoto, activePhotoIdx)}
                            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Share picture"
                            onClick={() => void handleSharePhoto(activePhoto, activePhotoIdx)}
                            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Share2 className="w-3 h-3" />
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              title="Delete picture"
                              onClick={() => setPendingDeletePhotoIdx(activePhotoIdx)}
                              className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Confirm-Before-Delete Banner (Single & Multi-Grid) */}
                {pendingDeletePhotoIdx !== null && (
                  <div className="mt-2 p-2 border border-[var(--danger)] bg-[var(--danger)]/10 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--danger)]">
                      Delete picture #{pendingDeletePhotoIdx + 1}?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPendingDeletePhotoIdx(null)}
                        className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDeletePhoto(pendingDeletePhotoIdx)}
                        className="px-2 py-0.5 text-[11px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom: Point Totals Block (exact wireframe rows!) */}
            <div className="border-t-2 border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="px-2.5 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-main)]">Point Totals</span>
                <select
                  aria-label="Skill cost formula"
                  disabled={locked}
                  value={character.skillCostMode}
                  onChange={(e) =>
                    updateChar((p) => ({
                      ...p,
                      skillCostMode: e.target.value as 'spacetime_raw' | 'timelords_2e',
                    }))
                  }
                  className="text-[10.5px] font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1.5 py-0.5 text-[var(--ink-main)] cursor-pointer"
                >
                  <option value="spacetime_raw">SpaceTime 1988 (L²−Apt²)</option>
                  <option value="timelords_2e">TimeLords 2E (½L²)</option>
                </select>
              </div>
              <div className="divide-y divide-[var(--border-line)] text-xs">
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Starting Attribute Points</span>
                  <input
                    type="number"
                    min={0}
                    value={character.startingAp}
                    readOnly={locked}
                    onChange={(e) =>
                      updateChar((p) => ({ ...p, startingAp: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-20 text-right font-mono-num font-bold bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                  />
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Starting Skill Points</span>
                  <input
                    type="number"
                    min={0}
                    value={character.startingSp}
                    readOnly={locked}
                    onChange={(e) =>
                      updateChar((p) => ({ ...p, startingSp: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-20 text-right font-mono-num font-bold bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                  />
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[var(--bg-canvas)]">
                  <span className="italic text-[var(--ink-muted)]">Attribute Points Spent</span>
                  <span className="font-mono-num italic text-[var(--ink-main)]">{derived.apSpentTotal}</span>
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[var(--bg-canvas)]">
                  <span className="italic text-[var(--ink-muted)]">Skill Points Spent</span>
                  <span className="font-mono-num italic text-[var(--ink-main)]">{derived.spSpentTotal}</span>
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Attribute Points Available</span>
                  <span
                    className={`font-mono-num font-bold ${
                      derived.apAvailable < 0
                        ? 'text-[var(--danger)]'
                        : derived.apAvailable > 0
                          ? 'text-[var(--ok)]'
                          : 'text-[var(--ink-main)]'
                    }`}
                  >
                    {derived.apAvailable}
                  </span>
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Skill Points Available</span>
                  <span
                    className={`font-mono-num font-bold ${
                      derived.spAvailable < 0
                        ? 'text-[var(--danger)]'
                        : derived.spAvailable > 0
                          ? 'text-[var(--ok)]'
                          : 'text-[var(--ink-main)]'
                    }`}
                  >
                    {derived.spAvailable}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={character.useOptionalDiff}
                      onChange={(e) => updateChar((p) => ({ ...p, useOptionalDiff: e.target.checked }))}
                    />
                    <span>Optional Diff &amp; Attr Cost Mod (p. 30)</span>
                  </label>
                  <span className="font-mono-num text-[var(--ink-main)] font-semibold">
                    {derived.remainingCreditsCr.toLocaleString()} Cr
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── COLUMN 3: SKILLS TABLE + EQUIPMENT QUICK LIST ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col justify-between">
            {/* Skills Section */}
            <div className="flex-1 flex flex-col">
              <div className="px-2.5 py-1.5 border-b-2 border-[var(--border-strong)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-sm font-bold text-[var(--ink-main)]">Skills</span>
                {!locked && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSkillCatalogOpen((o) => !o)}
                      className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                    >
                      + Catalog
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateChar((p) => ({
                          ...p,
                          skills: [
                            ...p.skills,
                            {
                              id: makeStId('sk'),
                              name: 'New Skill (DEX)(+0)',
                              attr: 'DEX',
                              level: 10,
                              skillDiff: 0,
                              bank: 0,
                            },
                          ],
                        }))
                      }
                      className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      + Blank
                    </button>
                  </div>
                )}
              </div>

              {/* Searchable SpaceTime Skill Catalog Drawer */}
              {skillCatalogOpen && !locked && (
                <div className="p-2 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={skillCatalogSearch}
                      onChange={(e) => setSkillCatalogSearch(e.target.value)}
                      placeholder="Filter SpaceTime skills (Pistol, Martial Arts, Zero-G...)"
                      className="flex-1 px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => setSkillCatalogOpen(false)}
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredSkillCatalog.map((entry) => (
                      <button
                        key={entry.name}
                        type="button"
                        onClick={() => {
                          const sign = entry.diff >= 0 ? `+${entry.diff}` : `${entry.diff}`;
                          const sk: STSkill = {
                            id: makeStId('sk'),
                            name: `${entry.name} (${entry.attr})(${sign})`,
                            attr: entry.attr,
                            level: Math.max(derived.aptitudes[entry.attr] + 4, 10),
                            skillDiff: entry.diff,
                            bank: 0,
                          };
                          updateChar((p) => ({ ...p, skills: [...p.skills, sk] }));
                          onNotify(`Added ${entry.name}.`);
                        }}
                        className="text-left px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] flex items-center justify-between gap-1 cursor-pointer"
                      >
                        <span className="truncate font-medium text-[var(--ink-main)]">{entry.name}</span>
                        <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                          {entry.attr} {entry.diff >= 0 ? `+${entry.diff}` : entry.diff}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Wireframe Skills Grid: Name | Level | Apt | Diff | Bank */}
              <div className="overflow-x-auto flex-1">
                <table className="w-full border-collapse text-[11.5px]">
                  <thead>
                    <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                      <th className="text-left px-2 py-1 font-semibold">Name</th>
                      <th className="text-center px-1 py-1 font-semibold w-10">Attr</th>
                      <th className="text-right px-1 py-1 font-semibold w-11">Level</th>
                      <th className="text-right px-1 py-1 font-semibold w-9">Apt</th>
                      <th className="text-right px-1 py-1 font-semibold w-11">Diff</th>
                      <th className="text-right px-1 py-1 font-semibold w-10">Bank</th>
                      <th className="w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {character.skills.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-4 text-center text-xs text-[var(--ink-muted)]">
                          No skills yet. Click &ldquo;+ Catalog&rdquo; to add SpaceTime / TimeLords skills.
                        </td>
                      </tr>
                    ) : (
                      character.skills.map((sk) => {
                        const sb = derived.skillBreakdown[sk.id];
                        const isInitDriver = character.initSkillId === sk.id;
                        return (
                          <tr key={sk.id} className="hover:bg-[var(--bg-hover)]">
                            <td className="p-0">
                              <input
                                type="text"
                                value={sk.name}
                                readOnly={locked}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    skills: p.skills.map((x) =>
                                      x.id === sk.id ? { ...x, name: e.target.value } : x
                                    ),
                                  }))
                                }
                                title={`SP Cost: ${sb?.spCost ?? 0} SP${sk.isFreeNative ? ' (Free Native)' : ''}`}
                                className="w-full px-2 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <select
                                disabled={locked}
                                value={sk.attr}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    skills: p.skills.map((x) =>
                                      x.id === sk.id ? { ...x, attr: e.target.value as STAttrKey } : x
                                    ),
                                  }))
                                }
                                className="w-full px-0.5 py-1 text-[10px] font-mono-num text-center bg-transparent text-[var(--ink-muted)] focus:outline-none cursor-pointer"
                              >
                                {ST_ATTR_KEYS.map((k) => (
                                  <option key={k} value={k}>
                                    {k}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <input
                                type="number"
                                min={0}
                                max={99}
                                value={sk.level}
                                readOnly={locked}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    skills: p.skills.map((x) =>
                                      x.id === sk.id ? { ...x, level: Math.max(0, Number(e.target.value) || 0) } : x
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-right font-mono-num font-semibold bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                            <td
                              className="px-1 py-1 text-right font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)] bg-[var(--bg-canvas)]"
                              title={`Aptitude from ${sk.attr} (${sb?.apt ?? 0})`}
                            >
                              {sb?.apt ?? 0}
                            </td>
                            <td
                              className="p-0 border-l border-[var(--border-line)]"
                              title={`Skill Diff (${sk.skillDiff >= 0 ? `+${sk.skillDiff}` : sk.skillDiff}) + ${sk.attr} Cost Mod (${sb?.attrCostMod ?? 0}) = ${sb?.totalDiff ?? 0}`}
                            >
                              <div className="flex items-center justify-end px-1 font-mono-num">
                                <span className="text-[var(--ink-main)]">{sb?.totalDiff ?? 0}</span>
                              </div>
                            </td>
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <input
                                type="number"
                                min={0}
                                value={sk.bank}
                                readOnly={locked}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    skills: p.skills.map((x) =>
                                      x.id === sk.id ? { ...x, bank: Math.max(0, Number(e.target.value) || 0) } : x
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-right font-mono-num bg-transparent text-[var(--ink-muted)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                            <td className="px-1 border-l border-[var(--border-line)] whitespace-nowrap">
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  title={`Roll 1d20 vs ${sk.name} (${sk.level})`}
                                  onClick={() => executeRoll(sk.name, sk.level, derived.impairmentTotals.SKILL)}
                                  className="p-0.5 text-[var(--accent)] hover:opacity-80 cursor-pointer"
                                >
                                  <Dices className="w-3.5 h-3.5" />
                                </button>
                                {!locked && (
                                  <button
                                    type="button"
                                    title={isInitDriver ? 'Active Initiative Skill' : 'Set as Quick Init Skill'}
                                    onClick={() =>
                                      updateChar((p) => ({
                                        ...p,
                                        initSkillId: p.initSkillId === sk.id ? null : sk.id,
                                      }))
                                    }
                                    className={`px-1 text-[9.5px] font-mono-num font-bold cursor-pointer ${
                                      isInitDriver
                                        ? 'text-[var(--accent)]'
                                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                    }`}
                                  >
                                    IN
                                  </button>
                                )}
                                {!locked && (
                                  <button
                                    type="button"
                                    aria-label="Remove skill"
                                    onClick={() =>
                                      updateChar((p) => ({
                                        ...p,
                                        skills: p.skills.filter((x) => x.id !== sk.id),
                                      }))
                                    }
                                    className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bottom: Equipment Quick Ledger (Name | Cost) matching Wireframe */}
            <div className="border-t-2 border-[var(--border-strong)]">
              <div className="px-2.5 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--ink-main)]">Equipment</span>
                <button
                  type="button"
                  onClick={() => setSubTab('equipment')}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Manage &amp; Convert ({derived.carriedMassKg} kg) →
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                      <th className="text-left px-2 py-1 font-semibold">Name</th>
                      <th className="text-right px-2 py-1 font-semibold w-20 border-l border-[var(--border-line)]">
                        Cost
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {wireframeEquipRows.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="px-2.5 py-3 text-[11px] text-[var(--ink-muted)] italic">
                          No gear equipped. Open Equipment &amp; Weapons to add or import from Forge.
                        </td>
                      </tr>
                    ) : (
                      wireframeEquipRows.map((row) => (
                        <tr key={`${row.kind}_${row.id}`} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-2 py-1 text-[var(--ink-main)] truncate max-w-[230px]">{row.name}</td>
                          <td className="px-2 py-1 text-right font-mono-num text-[var(--ink-main)] border-l border-[var(--border-line)]">
                            {row.cost.toLocaleString()} Cr
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ── COLUMN 4: NOTES + COLLAPSIBLE IMPAIRMENTS MATRIX & PSIONICS ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col">
            <div className="px-2.5 py-1.5 border-b-2 border-[var(--border-strong)] bg-[var(--bg-well)] flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--ink-main)]">Notes</span>
              <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                Run {derived.runningSpeedMs} m/s · Free {derived.freeCarryKg} kg
              </span>
            </div>
            <textarea
              value={character.notes}
              readOnly={locked}
              onChange={(e) => updateChar((p) => ({ ...p, notes: e.target.value }))}
              placeholder="Campaign notes, timeline history, contacts, enemies, injuries, gear details..."
              className="flex-1 min-h-[280px] w-full p-2.5 text-xs bg-transparent text-[var(--ink-main)] resize-none focus:outline-none leading-relaxed"
            />

            {/* Collapsible SpaceTime p. 122 Impairments Matrix */}
            <div className="border-t-2 border-[var(--border-strong)]">
              <button
                type="button"
                onClick={() => setImpairmentsOpen((o) => !o)}
                className="w-full px-2.5 py-1.5 bg-[var(--bg-well)] flex items-center justify-between text-xs font-bold text-[var(--ink-main)] cursor-pointer hover:bg-[var(--bg-hover)]"
              >
                <span>
                  Impairments Matrix (p. 122)
                  {Object.values(derived.impairmentTotals).some((v) => v !== 0) && (
                    <span className="ml-1.5 font-mono-num text-[var(--danger)]">ACTIVE</span>
                  )}
                </span>
                {impairmentsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {impairmentsOpen && (
                <div className="overflow-x-auto border-t border-[var(--border-line)]">
                  <table className="w-full border-collapse text-[10px] font-mono-num">
                    <thead>
                      <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-line)] text-[var(--ink-muted)]">
                        <th className="text-left px-1 py-0.5">LOC</th>
                        {ST_IMPAIR_STATS.map((st) => (
                          <th key={st} className="text-right px-1 py-0.5">
                            {st}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-line)]">
                      {ST_IMPAIR_LOCS.map((loc) => (
                        <tr key={loc.key}>
                          <td className="px-1 py-0.5 font-bold text-[var(--ink-muted)]">{loc.label}</td>
                          {ST_IMPAIR_STATS.map((st) => (
                            <td key={st} className="p-0 border-l border-[var(--border-line)]">
                              <input
                                type="number"
                                value={character.impairments[loc.key]?.[st] || 0}
                                readOnly={locked}
                                onChange={(e) => {
                                  const val = Number(e.target.value) || 0;
                                  updateChar((p) => ({
                                    ...p,
                                    impairments: {
                                      ...p.impairments,
                                      [loc.key]: { ...p.impairments[loc.key], [st]: val },
                                    },
                                  }));
                                }}
                                className="w-full px-0.5 py-0.5 text-right bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                      <tr className="bg-[var(--bg-well)] font-bold">
                        <td className="px-1 py-0.5 text-[var(--ink-main)]">TOTAL</td>
                        {ST_IMPAIR_STATS.map((st) => (
                          <td
                            key={st}
                            className={`px-1 py-0.5 text-right border-l border-[var(--border-line)] ${
                              derived.impairmentTotals[st] < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'
                            }`}
                          >
                            {derived.impairmentTotals[st]}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Collapsible Psionics (pp. 96-98) */}
            <div className="border-t border-[var(--border-strong)]">
              <button
                type="button"
                onClick={() => setPsionicsOpen((o) => !o)}
                className="w-full px-2.5 py-1.5 bg-[var(--bg-well)] flex items-center justify-between text-xs font-bold text-[var(--ink-main)] cursor-pointer hover:bg-[var(--bg-hover)]"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>
                    Psionics (POW {derived.effectiveAttrs.POW} · PL {derived.powerLevel})
                  </span>
                </span>
                {psionicsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {psionicsOpen && (
                <div className="p-2 border-t border-[var(--border-line)] space-y-1.5 text-xs">
                  {character.psionics.length === 0 ? (
                    <p className="text-[11px] text-[var(--ink-muted)] italic">
                      No psionic abilities. Set Power ≥ 10 for Power Level 1+.
                    </p>
                  ) : (
                    character.psionics.map((ps) => (
                      <div key={ps.id} className="flex items-center gap-1 border border-[var(--border-line)] p-1 bg-[var(--bg-canvas)]">
                        <input
                          type="text"
                          value={ps.name}
                          readOnly={locked}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              psionics: p.psionics.map((x) => (x.id === ps.id ? { ...x, name: e.target.value } : x)),
                            }))
                          }
                          className="flex-1 text-xs bg-transparent text-[var(--ink-main)] focus:outline-none"
                          placeholder="Telepathy / TK"
                        />
                        <select
                          disabled={locked}
                          value={ps.kind}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              psionics: p.psionics.map((x) =>
                                x.id === ps.id ? { ...x, kind: e.target.value as 'active' | 'passive' } : x
                              ),
                            }))
                          }
                          className="text-[10px] bg-transparent border border-[var(--border-line)] px-1"
                        >
                          <option value="active">Active</option>
                          <option value="passive">Passive</option>
                        </select>
                        <input
                          type="number"
                          value={ps.level}
                          readOnly={locked}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              psionics: p.psionics.map((x) =>
                                x.id === ps.id ? { ...x, level: Number(e.target.value) || 0 } : x
                              ),
                            }))
                          }
                          className="w-10 text-right font-mono-num bg-transparent border border-[var(--border-line)] px-1"
                        />
                        {!locked && (
                          <button
                            type="button"
                            onClick={() =>
                              updateChar((p) => ({ ...p, psionics: p.psionics.filter((x) => x.id !== ps.id) }))
                            }
                            className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() =>
                        updateChar((p) => ({
                          ...p,
                          psionics: [
                            ...p.psionics,
                            { id: makeStId('psi'), name: 'Telepathy', kind: 'active', level: 10, powerCost: 2 },
                          ],
                        }))
                      }
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + Add Psionic Ability
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 2: FULL EQUIPMENT, WEAPONS, ARMOR & BIDIRECTIONAL CONVERTER    */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'equipment' && (
        <div className="space-y-4">
          {/* Credits & Encumbrance Summary Strip */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4 font-mono-num">
              <span>
                <strong className="text-[var(--ink-muted)]">Carried Mass:</strong>{' '}
                <strong className={derived.encumbranceSteps > 0 ? 'text-[var(--warn)]' : 'text-[var(--ink-main)]'}>
                  {derived.carriedMassKg} kg
                </strong>{' '}
                / {derived.freeCarryKg} kg free (Max Lift {derived.maxLiftKg} kg)
              </span>
              {derived.encumbranceSteps > 0 && (
                <span className="text-[var(--warn)] font-semibold">
                  Encumbered: −{derived.encumbranceSpeedPenalty} Speed &amp; Run
                </span>
              )}
              <span>
                <strong className="text-[var(--ink-muted)]">Credits:</strong>{' '}
                <strong className={derived.remainingCreditsCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'}>
                  {derived.remainingCreditsCr.toLocaleString()} Cr
                </strong>{' '}
                (Budget {derived.totalCreditsCr.toLocaleString()} Cr · Gear {derived.totalEquipmentCostCr.toLocaleString()} Cr)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]">
                Base Cr:
                <input
                  type="number"
                  value={character.baseCreditsCr}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, baseCreditsCr: Number(e.target.value) || 0 }))}
                  className="w-20 px-1.5 py-0.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]" title="p. 22: 50 Cr per unspent AP traded in">
                Trade AP:
                <input
                  type="number"
                  min={0}
                  value={character.apTradedForCr}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, apTradedForCr: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-14 px-1.5 py-0.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-[var(--ink-muted)]" title="p. 22: 50 Cr per unspent SP traded in">
                Trade SP:
                <input
                  type="number"
                  min={0}
                  value={character.spTradedForCr}
                  readOnly={locked}
                  onChange={(e) => updateChar((p) => ({ ...p, spTradedForCr: Math.max(0, Number(e.target.value) || 0) }))}
                  className="w-14 px-1.5 py-0.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
            </div>
          </div>

          {/* Equipment Source & Conversion Dock (Hidden when Locked) */}
          {!locked && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="px-3 py-2 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-stretch border border-[var(--border-line)] bg-[var(--bg-canvas)]">
                  {(
                    [
                      ['forge', `From Forge (3G3→TL) (${filteredForgeBuilds.length})`],
                      ['catalog', 'SpaceTime Core Catalog'],
                      ['corps', `From CORPS Sheet (${corpsCharacter.equipment.length})`],
                      ['custom', '+ Custom Item'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setEquipDockTab(k)}
                      className={`px-2.5 py-1 text-xs font-medium border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        equipDockTab === k
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {equipDockTab === 'forge' && (
                  <input
                    type="text"
                    value={equipDockSearch}
                    onChange={(e) => setEquipDockSearch(e.target.value)}
                    placeholder="Filter saved Forge builds..."
                    className="px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] w-52 focus:outline-none focus:border-[var(--accent)]"
                  />
                )}
              </div>

              <div className="p-3">
                {equipDockTab === 'forge' && (
                  filteredForgeBuilds.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      No saved Forge items found. Create weapons, armor, or shields in Item &amp; Vehicle Forge to auto-convert them into native TimeLords/SpaceTime stats!
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
                      {filteredForgeBuilds.map((b) => (
                        <div
                          key={b.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ink-main)] truncate">{b.name}</div>
                            <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)] truncate">
                              TL{b.tl} · {b.category} · {b.summary.massKg}kg · {b.summary.costCr.toLocaleString()} Cr
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleImportForgeBuild(b)}
                            className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer shrink-0"
                          >
                            + Add (TL)
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                )}

                {equipDockTab === 'catalog' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-h-64 overflow-y-auto text-xs">
                    <div>
                      <div className="font-bold text-[var(--ink-main)] mb-1">Ranged Weapons</div>
                      <div className="space-y-1">
                        {ST_CORE_RANGED.map((w) => (
                          <div key={w.name} className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                            <span className="truncate">
                              <strong>{w.name}</strong> · DV {w.dv}{w.dmgClass} · RC {w.aimRc}/{w.dmgRc} · {w.costCr} Cr
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: [{ ...w, id: makeStId('rng'), loaded: w.shots, equipped: true }, ...p.rangedWeapons],
                                }));
                                onNotify(`Added ${w.name}.`);
                              }}
                              className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                            >
                              + Add
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <div className="font-bold text-[var(--ink-main)] mb-1">HTH &amp; Armor</div>
                        <div className="space-y-1">
                          {ST_CORE_HTH.map((w) => (
                            <div key={w.name} className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <span className="truncate">
                                <strong>{w.name}</strong> · DV {w.dv}{w.dmgClass} · {w.costCr} Cr
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  updateChar((p) => ({
                                    ...p,
                                    hthWeapons: [{ ...w, id: makeStId('hth'), equipped: true }, ...p.hthWeapons],
                                  }));
                                  onNotify(`Added ${w.name}.`);
                                }}
                                className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                          {ST_CORE_ARMOR.map((a) => (
                            <div key={a.name} className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <span className="truncate">
                                <strong>{a.name}</strong> · AV {a.avTotal}/{a.avBlunt} · {a.costCr} Cr
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  updateChar((p) => ({
                                    ...p,
                                    armors: [{ ...a, id: makeStId('arm'), equipped: true }, ...p.armors],
                                  }));
                                  onNotify(`Added ${a.name}.`);
                                }}
                                className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="font-bold text-[var(--ink-main)] mb-1">Gear &amp; Personal Enhancements</div>
                        <div className="space-y-1">
                          {ST_CORE_GEAR.map((g) => (
                            <div key={g.name} className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <span className="truncate">
                                <strong>{g.name}</strong> · {g.massKg}kg · {g.costCr} Cr
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  updateChar((p) => ({
                                    ...p,
                                    equipment: [{ ...g, id: makeStId('gear'), equipped: true }, ...p.equipment],
                                  }));
                                  onNotify(`Added ${g.name}.`);
                                }}
                                className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                          {ST_CORE_ENHANCEMENTS.map((e) => (
                            <div key={e.name} className="flex items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <span className="truncate">
                                <strong>[Enh] {e.name}</strong> · {e.costCr.toLocaleString()} Cr
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  updateChar((p) => ({
                                    ...p,
                                    enhancements: [{ ...e, id: makeStId('enh') }, ...p.enhancements],
                                  }));
                                  onNotify(`Added ${e.name}.`);
                                }}
                                className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {equipDockTab === 'corps' && (
                  corpsCharacter.equipment.length === 0 ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Active CORPS character ({corpsCharacter.name || 'Unnamed'}) has no equipment items to convert.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
                      {corpsCharacter.equipment.map((it) => (
                        <div key={it.id} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ink-main)] truncate">{it.name}</div>
                            <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)] truncate">
                              {it.summaryText || `${it.massKg}kg · ${it.costCr} Cr`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleImportCorpsItem(it)}
                            className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent-sec)] text-white cursor-pointer shrink-0"
                          >
                            Convert → TL
                          </button>
                        </div>
                      ))}
                    </div>
                  )
                )}

                {equipDockTab === 'custom' && (
                  <div className="flex flex-wrap items-end gap-2 text-xs">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10.5px] text-[var(--ink-muted)]">Category</span>
                      <select
                        value={customKind}
                        onChange={(e) => setCustomKind(e.target.value as typeof customKind)}
                        className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      >
                        <option value="ranged">Ranged Weapon</option>
                        <option value="hth">HTH / Melee</option>
                        <option value="armor">Armor</option>
                        <option value="gear">General Gear</option>
                        <option value="enh">Enhancement / Cyberware</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5 flex-1 min-w-[160px]">
                      <span className="text-[10.5px] text-[var(--ink-muted)]">Name</span>
                      <input
                        type="text"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Item name"
                        className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </label>
                    {(customKind === 'ranged' || customKind === 'hth') && (
                      <label className="flex flex-col gap-0.5 w-20">
                        <span className="text-[10.5px] text-[var(--ink-muted)]">TL DV</span>
                        <input
                          type="number"
                          value={customDv}
                          onChange={(e) => setCustomDv(Number(e.target.value) || 0)}
                          className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                        />
                      </label>
                    )}
                    {customKind === 'armor' && (
                      <label className="flex flex-col gap-0.5 w-20">
                        <span className="text-[10.5px] text-[var(--ink-muted)]">TL AV</span>
                        <input
                          type="number"
                          value={customAv}
                          onChange={(e) => setCustomAv(Number(e.target.value) || 0)}
                          className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                        />
                      </label>
                    )}
                    <label className="flex flex-col gap-0.5 w-20">
                      <span className="text-[10.5px] text-[var(--ink-muted)]">Mass (kg)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={customMass}
                        onChange={(e) => setCustomMass(Number(e.target.value) || 0)}
                        className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 w-24">
                      <span className="text-[10.5px] text-[var(--ink-muted)]">Cost (Cr)</span>
                      <input
                        type="number"
                        value={customCost}
                        onChange={(e) => setCustomCost(Number(e.target.value) || 0)}
                        className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleAddCustomItem}
                      className="px-3 py-1 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                    >
                      + Add Item
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Ranged Weapons Table (SpaceTime p. 123) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-[var(--accent)]" />
                Ranged Weapons ({character.rangedWeapons.length})
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-line)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2 py-1">Name</th>
                    <th className="text-left px-2 py-1">Cal</th>
                    <th className="text-center px-1.5 py-1">RC</th>
                    <th className="text-center px-1.5 py-1">DV</th>
                    <th className="text-right px-1.5 py-1">IA</th>
                    <th className="text-right px-1.5 py-1">Init</th>
                    <th className="text-center px-1.5 py-1">Shots</th>
                    <th className="text-center px-1.5 py-1">ACT/MS</th>
                    <th className="text-right px-1.5 py-1">AV/BP</th>
                    <th className="text-right px-1.5 py-1">Mass</th>
                    <th className="text-right px-1.5 py-1">Cost</th>
                    <th className="text-right px-2 py-1">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)] font-mono-num">
                  {character.rangedWeapons.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="px-3 py-3 text-center font-sans text-[var(--ink-muted)]">
                        No ranged weapons equipped.
                      </td>
                    </tr>
                  ) : (
                    character.rangedWeapons.map((w) => (
                      <tr key={w.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-2 py-1.5 font-sans font-semibold text-[var(--ink-main)]">
                          <label className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={w.equipped}
                              disabled={locked}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: p.rangedWeapons.map((x) =>
                                    x.id === w.id ? { ...x, equipped: e.target.checked } : x
                                  ),
                                }))
                              }
                            />
                            <span>{w.name}</span>
                          </label>
                        </td>
                        <td className="px-2 py-1.5 font-sans text-[var(--ink-muted)]">{w.caliber}</td>
                        <td className="px-1.5 py-1.5 text-center">{w.aimRc}/{w.dmgRc}</td>
                        <td className="px-1.5 py-1.5 text-center font-bold text-[var(--accent)]">
                          {w.dv}{w.dmgClass}
                        </td>
                        <td className="px-1.5 py-1.5 text-right">{w.ia >= 0 ? `+${w.ia}` : w.ia}</td>
                        <td className="px-1.5 py-1.5 text-right">{w.init >= 0 ? `+${w.init}` : w.init}</td>
                        <td className="px-1.5 py-1.5 text-center whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              updateChar((p) => ({
                                ...p,
                                rangedWeapons: p.rangedWeapons.map((x) =>
                                  x.id === w.id ? { ...x, loaded: Math.max(0, x.loaded - 1) } : x
                                ),
                              }))
                            }
                            className="px-1 border border-[var(--border-line)] mr-1 hover:border-[var(--accent)] cursor-pointer"
                            title="Fire 1 shot"
                          >
                            −
                          </button>
                          <span>{w.loaded}/{w.shots}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateChar((p) => ({
                                ...p,
                                rangedWeapons: p.rangedWeapons.map((x) =>
                                  x.id === w.id ? { ...x, loaded: x.shots } : x
                                ),
                              }))
                            }
                            className="px-1 border border-[var(--border-line)] ml-1 hover:border-[var(--ok)] cursor-pointer"
                            title="Reload full mag"
                          >
                            R
                          </button>
                        </td>
                        <td className="px-1.5 py-1.5 text-center">{w.act} ({w.maxShots})</td>
                        <td className="px-1.5 py-1.5 text-right">{w.av}/{w.bp}</td>
                        <td className="px-1.5 py-1.5 text-right">{w.massKg}kg</td>
                        <td className="px-1.5 py-1.5 text-right">{w.costCr.toLocaleString()}</td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap font-sans">
                          <button
                            type="button"
                            title="Convert to CORPS and send to active CORPS Character Sheet"
                            onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(w, 'ranged'))}
                            className="px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer mr-1"
                          >
                            → CORPS
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              onClick={() =>
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: p.rangedWeapons.filter((x) => x.id !== w.id),
                                }))
                              }
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* HTH / Melee Weapons Table (auto-calculates w/STR!) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--ink-main)]">
                HTH / Melee Weapons ({character.hthWeapons.length}) — STR {derived.effectiveAttrs.STR} Mod:{' '}
                {(derived.effectiveAttrs.STR - 10) * 2 >= 0
                  ? `+${(derived.effectiveAttrs.STR - 10) * 2}`
                  : (derived.effectiveAttrs.STR - 10) * 2}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-line)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2 py-1">Name</th>
                    <th className="text-center px-1.5 py-1">Base DV</th>
                    <th className="text-center px-1.5 py-1">w/STR</th>
                    <th className="text-right px-1.5 py-1">IA</th>
                    <th className="text-right px-1.5 py-1">Init</th>
                    <th className="text-center px-1.5 py-1">Hands</th>
                    <th className="text-right px-1.5 py-1">Len</th>
                    <th className="text-right px-1.5 py-1">AV/BP</th>
                    <th className="text-right px-1.5 py-1">Mass</th>
                    <th className="text-right px-1.5 py-1">Cost</th>
                    <th className="text-right px-2 py-1">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)] font-mono-num">
                  {character.hthWeapons.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-3 py-3 text-center font-sans text-[var(--ink-muted)]">
                        No HTH or melee weapons equipped.
                      </td>
                    </tr>
                  ) : (
                    character.hthWeapons.map((w) => {
                      const withStr = stMeleeWeaponWithStr(w.dv, derived.effectiveAttrs.STR, w.hands, w.useTwoHanded);
                      return (
                        <tr key={w.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-2 py-1.5 font-sans font-semibold text-[var(--ink-main)]">
                            <label className="inline-flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={w.equipped}
                                disabled={locked}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    hthWeapons: p.hthWeapons.map((x) =>
                                      x.id === w.id ? { ...x, equipped: e.target.checked } : x
                                    ),
                                  }))
                                }
                              />
                              <span>{w.name}</span>
                            </label>
                          </td>
                          <td className="px-1.5 py-1.5 text-center">{w.dv}{w.dmgClass}</td>
                          <td className="px-1.5 py-1.5 text-center font-bold text-[var(--accent)]">
                            {withStr}{w.dmgClass}
                          </td>
                          <td className="px-1.5 py-1.5 text-right">{w.ia >= 0 ? `+${w.ia}` : w.ia}</td>
                          <td className="px-1.5 py-1.5 text-right">{w.init >= 0 ? `+${w.init}` : w.init}</td>
                          <td className="px-1.5 py-1.5 text-center">{w.hands}</td>
                          <td className="px-1.5 py-1.5 text-right">{w.lengthM}m</td>
                          <td className="px-1.5 py-1.5 text-right">{w.av}/{w.bp}</td>
                          <td className="px-1.5 py-1.5 text-right">{w.massKg}kg</td>
                          <td className="px-1.5 py-1.5 text-right">{w.costCr.toLocaleString()}</td>
                          <td className="px-2 py-1.5 text-right whitespace-nowrap font-sans">
                            <button
                              type="button"
                              onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(w, 'hth'))}
                              className="px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer mr-1"
                            >
                              → CORPS
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateChar((p) => ({
                                    ...p,
                                    hthWeapons: p.hthWeapons.filter((x) => x.id !== w.id),
                                  }))
                                }
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Armor & General Gear Side-by-Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Armor Table */}
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center gap-1.5 text-xs font-bold text-[var(--ink-main)]">
                <Shield className="w-3.5 h-3.5 text-[var(--accent)]" />
                Armor ({character.armors.length})
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-line)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2 py-1">Name</th>
                    <th className="text-left px-2 py-1">Locations</th>
                    <th className="text-center px-1.5 py-1">AV (x/y)</th>
                    <th className="text-right px-1.5 py-1">BP</th>
                    <th className="text-right px-1.5 py-1">Mass</th>
                    <th className="text-right px-2 py-1">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)] font-mono-num">
                  {character.armors.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-3 text-center font-sans text-[var(--ink-muted)]">
                        No armor equipped.
                      </td>
                    </tr>
                  ) : (
                    character.armors.map((a) => (
                      <tr key={a.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-2 py-1.5 font-sans font-semibold text-[var(--ink-main)]">
                          <label className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={a.equipped}
                              disabled={locked}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  armors: p.armors.map((x) =>
                                    x.id === a.id ? { ...x, equipped: e.target.checked } : x
                                  ),
                                }))
                              }
                            />
                            <span>{a.name}</span>
                          </label>
                        </td>
                        <td className="px-2 py-1.5 font-sans text-[var(--ink-muted)]">{a.locations}</td>
                        <td className="px-1.5 py-1.5 text-center font-bold text-[var(--accent)]">
                          {a.avTotal}/{a.avBlunt}
                        </td>
                        <td className="px-1.5 py-1.5 text-right">{a.bpPerLoc}</td>
                        <td className="px-1.5 py-1.5 text-right">{a.massKg}kg</td>
                        <td className="px-2 py-1.5 text-right whitespace-nowrap font-sans">
                          <button
                            type="button"
                            onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(a, 'armor'))}
                            className="px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer mr-1"
                          >
                            → CORPS
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              onClick={() =>
                                updateChar((p) => ({ ...p, armors: p.armors.filter((x) => x.id !== a.id) }))
                              }
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* General Equipment & Enhancements Table */}
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-xs font-bold text-[var(--ink-main)]">
                General Gear &amp; Personal Enhancements ({character.equipment.length + character.enhancements.length})
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--bg-canvas)] border-b border-[var(--border-line)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2 py-1">Name</th>
                    <th className="text-left px-2 py-1">Loc / Type</th>
                    <th className="text-right px-1.5 py-1">Mass</th>
                    <th className="text-right px-1.5 py-1">Cost</th>
                    <th className="text-right px-2 py-1">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)] font-mono-num">
                  {character.equipment.length === 0 && character.enhancements.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-3 text-center font-sans text-[var(--ink-muted)]">
                        No general gear or personal enhancements listed.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {character.equipment.map((g) => (
                        <tr key={g.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-2 py-1.5 font-sans font-semibold text-[var(--ink-main)]">
                            <label className="inline-flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={g.equipped}
                                disabled={locked}
                                onChange={(e) =>
                                  updateChar((p) => ({
                                    ...p,
                                    equipment: p.equipment.map((x) =>
                                      x.id === g.id ? { ...x, equipped: e.target.checked } : x
                                    ),
                                  }))
                                }
                              />
                              <span>{g.name}</span>
                            </label>
                          </td>
                          <td className="px-2 py-1.5 font-sans text-[var(--ink-muted)]">{g.location}</td>
                          <td className="px-1.5 py-1.5 text-right">{g.massKg}kg</td>
                          <td className="px-1.5 py-1.5 text-right">{g.costCr.toLocaleString()}</td>
                          <td className="px-2 py-1.5 text-right whitespace-nowrap font-sans">
                            <button
                              type="button"
                              onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(g, 'gear'))}
                              className="px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer mr-1"
                            >
                              → CORPS
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateChar((p) => ({
                                    ...p,
                                    equipment: p.equipment.filter((x) => x.id !== g.id),
                                  }))
                                }
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {character.enhancements.map((e) => (
                        <tr key={e.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-2 py-1.5 font-sans font-semibold text-[var(--accent)]">
                            [Enh] {e.name}
                          </td>
                          <td className="px-2 py-1.5 font-sans text-[var(--ink-muted)]">{e.type}</td>
                          <td className="px-1.5 py-1.5 text-right">—</td>
                          <td className="px-1.5 py-1.5 text-right">{e.costCr.toLocaleString()}</td>
                          <td className="px-2 py-1.5 text-right whitespace-nowrap font-sans">
                            {!locked && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateChar((p) => ({
                                    ...p,
                                    enhancements: p.enhancements.filter((x) => x.id !== e.id),
                                  }))
                                }
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 3: COMBAT, 1D20 UMC DICE ROLLER & DAMAGE RESOLVER               */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'combat' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left: 1d20 Roll-Under + Universal Modifier Chart (p. 31) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="border-b border-[var(--border-line)] pb-2 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <Dices className="w-4 h-4 text-[var(--accent)]" />
                SpaceTime 1d20 Roll-Under &amp; UMC Calculator
              </h3>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">Each ±1 = ±5%</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRollTargetMode('skill')}
                className={`py-1.5 font-semibold border cursor-pointer ${
                  rollTargetMode === 'skill'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                }`}
              >
                Skill Check
              </button>
              <button
                type="button"
                onClick={() => setRollTargetMode('attr')}
                className={`py-1.5 font-semibold border cursor-pointer ${
                  rollTargetMode === 'attr'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                }`}
              >
                Attribute Check
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-2 text-xs">
              {rollTargetMode === 'skill' ? (
                <select
                  value={rollSelectedId}
                  onChange={(e) => setRollSelectedId(e.target.value)}
                  className="px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {character.skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Level {s.level})
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={rollSelectedAttr}
                  onChange={(e) => setRollSelectedAttr(e.target.value as STAttrKey)}
                  className="px-2 py-1.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {ST_ATTR_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {ST_ATTR_LABELS[k]} ({derived.effectiveAttrs[k]})
                    </option>
                  ))}
                </select>
              )}

              <label className="flex items-center justify-between gap-1 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]">
                <span className="text-[var(--ink-muted)]">UMC:</span>
                <input
                  type="number"
                  value={rollUmcMod}
                  onChange={(e) => setRollUmcMod(Number(e.target.value) || 0)}
                  className="w-12 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none"
                />
              </label>
            </div>

            {(() => {
              const sk = character.skills.find((s) => s.id === rollSelectedId);
              const baseVal =
                rollTargetMode === 'skill'
                  ? sk?.level ?? 10
                  : derived.effectiveAttrs[rollSelectedAttr] ?? 10;
              const label =
                rollTargetMode === 'skill'
                  ? sk?.name || 'Skill'
                  : ST_ATTR_LABELS[rollSelectedAttr];
              const totalMod = rollUmcMod + (rollTargetMode === 'skill' ? derived.impairmentTotals.SKILL : 0);
              const effTarget = Math.max(1, stApplyUmc(baseVal, totalMod));
              return (
                <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs space-y-0.5">
                    <div className="text-[var(--ink-muted)]">
                      Base <strong className="font-mono-num text-[var(--ink-main)]">{baseVal}</strong> · UMC{' '}
                      <strong className="font-mono-num text-[var(--ink-main)]">
                        {totalMod >= 0 ? `+${totalMod}` : totalMod} ({Math.round((1 + totalMod * 0.05) * 100)}%)
                      </strong>
                    </div>
                    <div className="text-sm font-bold text-[var(--accent)] font-mono-num">
                      Effective Target: ≤ {effTarget} on 1d20
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => executeRoll(label, baseVal, totalMod)}
                    className="px-4 py-2 text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer flex items-center gap-1.5"
                  >
                    <Dices className="w-4 h-4" /> Roll 1d20
                  </button>
                </div>
              );
            })()}

            {/* Quick Initiative Roll */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 flex items-center justify-between gap-2 text-xs">
              <div>
                <strong>Initiative Roll (p. 42):</strong>{' '}
                <span className="font-mono-num">
                  Base {derived.quickInitValue} ({derived.quickInitLabel}) + 1d6
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const d6 = Math.floor(Math.random() * 6) + 1;
                  const total = derived.quickInitValue + d6;
                  setRollLogs((prev) => [
                    {
                      id: makeStId('rl'),
                      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                      label: `Initiative (${derived.quickInitLabel})`,
                      roll: total,
                      target: derived.quickInitValue,
                      mod: d6,
                      success: true,
                      detail: `Base ${derived.quickInitValue} + 1d6 (${d6}) = ${total}`,
                    },
                    ...prev,
                  ]);
                  onNotify(`Initiative: ${total} (${derived.quickInitValue} + ${d6})`);
                }}
                className="px-3 py-1 font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-surface)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
              >
                Roll Init + 1d6
              </button>
            </div>

            {/* Roll Log */}
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {rollLogs.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)] italic">Roll history will appear here.</p>
              ) : (
                rollLogs.map((rl) => (
                  <div
                    key={rl.id}
                    className="px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--ink-main)]">{rl.label}</span>{' '}
                      <span className="text-[10.5px] text-[var(--ink-muted)]">({rl.time})</span>
                    </div>
                    <div
                      className={`font-mono-num font-semibold shrink-0 ${
                        rl.success ? 'text-[var(--ok)]' : 'text-[var(--danger)]'
                      }`}
                    >
                      {rl.roll} · {rl.detail}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Armor Penetration & Damage Class (I–V) Resolver (pp. 60, 68) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="border-b border-[var(--border-line)] pb-2">
              <h3 className="text-sm font-bold text-[var(--ink-main)]">
                SpaceTime Armor &amp; Damage Type Resolver (pp. 60, 68)
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                Class I (100% BP), II (75/25), III (50/50), IV (25/75), V (100% BR). Armor x/y stops y completely and shifts (x − y) by +2 Classes!
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] text-[var(--ink-muted)]">Incoming DV</span>
                <input
                  type="number"
                  min={0}
                  value={dmgInputDv}
                  onChange={(e) => setDmgInputDv(Math.max(0, Number(e.target.value) || 0))}
                  className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] text-[var(--ink-muted)]">Damage Class</span>
                <select
                  value={dmgInputClass}
                  onChange={(e) => setDmgInputClass(e.target.value as STDamageClass)}
                  className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  {DAMAGE_CLASSES.map((dc) => (
                    <option key={dc} value={dc}>
                      Class {dc}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] text-[var(--ink-muted)]">Armor x (Total)</span>
                <input
                  type="number"
                  min={0}
                  value={dmgArmorTotal}
                  onChange={(e) => setDmgArmorTotal(Math.max(0, Number(e.target.value) || 0))}
                  className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10.5px] text-[var(--ink-muted)]">Armor y (Blunt)</span>
                <input
                  type="number"
                  min={0}
                  value={dmgArmorBlunt}
                  onChange={(e) => setDmgArmorBlunt(Math.max(0, Number(e.target.value) || 0))}
                  className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
            </div>

            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 space-y-1.5 text-xs font-mono-num">
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ink-muted)]">Penetrating DV (Class {dmgInputClass}):</span>
                <strong>{dmgResolution.penDv}</strong>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[var(--ink-muted)]">Blunt-Through (shifted to Class {dmgResolution.bluntClass}):</span>
                <strong>{dmgResolution.bluntThrough}</strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-[var(--border-line)] text-sm">
                <span className="font-sans font-bold text-[var(--ink-main)]">Final Damage Taken:</span>
                <strong className="text-[var(--danger)]">
                  {dmgResolution.totalBp} BP / {dmgResolution.totalBr} BR
                </strong>
              </div>
              <div className="text-[11px] font-sans text-[var(--warn)] font-semibold">
                {dmgResolution.lvl.label} (vs {derived.bodyPoints} Max BP)
              </div>
            </div>

            {!locked && (
              <button
                type="button"
                onClick={() => {
                  updateChar((p) => ({
                    ...p,
                    bpDamage: (p.bpDamage || 0) + dmgResolution.totalBp,
                    brDamage: (p.brDamage || 0) + dmgResolution.totalBr,
                  }));
                  onNotify(`Applied ${dmgResolution.totalBp} BP & ${dmgResolution.totalBr} BR damage.`);
                }}
                className="w-full py-2 text-xs font-bold bg-[var(--danger)] text-white hover:opacity-90 cursor-pointer"
              >
                Apply {dmgResolution.totalBp} BP / {dmgResolution.totalBr} BR Damage to Character
              </button>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 4: ROSTER, TEMPLATES & BIDIRECTIONAL CORPS CONVERTER            */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {subTab === 'roster' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Column 1: Saved SpaceTime Roster */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-[var(--accent)]" />
                Saved SpaceTime Roster ({savedRecords.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  onChangeCharacter(createBlankSpaceTimeCharacter());
                  setSubTab('sheet');
                  onNotify('Created fresh SpaceTime character.');
                }}
                className="px-2 py-0.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                + New
              </button>
            </div>

            {savedRecords.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No saved SpaceTime/TimeLords characters yet. Click Save in the top bar to store your current sheet.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
                {savedRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className={`border p-2 text-xs flex flex-col gap-1.5 ${
                      rec.id === character.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">{rec.name}</div>
                        <div className="text-[11px] text-[var(--ink-muted)] truncate">
                          {rec.background || 'SpaceTime Operative'} · Age {rec.age || '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleLoadRecord(rec)}
                          className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteRecordId(rec.id)}
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {pendingDeleteRecordId === rec.id && (
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--danger)]/40 text-[11px]">
                        <span className="text-[var(--danger)] font-semibold">Delete permanently?</span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setPendingDeleteRecordId(null)}
                            className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(rec.id)}
                            className="px-2 py-0.5 bg-[var(--danger)] text-white font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Column 2: Quick Templates (including Wireframe Karissa & Brock Wilson) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="border-b border-[var(--border-line)] pb-2">
              <h3 className="text-sm font-bold text-[var(--ink-main)]">SpaceTime / TimeLords Templates</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Load official presets or the Karissa Hepuka wireframe sheet to inspect all formulas.
              </p>
            </div>
            <div className="space-y-2">
              {ST_CHARACTER_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--ink-main)]">{tpl.name}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{tpl.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeCharacter(tpl.build());
                      setSubTab('sheet');
                      onNotify(`Loaded template "${tpl.name}".`);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Official Bidirectional SpaceTime/TimeLords <-> CORPS Converter */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-3">
            <div className="border-b border-[var(--border-line)] pb-2">
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <ArrowLeftRight className="w-4 h-4 text-[var(--accent-sec)]" />
                TimeLords ↔ CORPS Converter
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                Uses official CORPS TimeLords (p. 106), BTRC Conversions 1 (p. 1.1), and 3G3 weapon/armor rules.
              </p>
            </div>

            {/* SpaceTime -> CORPS */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2 text-xs">
              <div className="font-bold text-[var(--ink-main)]">
                1. Convert Current SpaceTime Sheet → CORPS
              </div>
              <div className="text-[11px] font-mono-num text-[var(--ink-muted)] leading-relaxed">
                STR {Math.max(1, Math.floor(derived.effectiveAttrs.STR / 2))} · AGL{' '}
                {Math.max(1, Math.floor(derived.effectiveAttrs.DEX / 2))} · AWR{' '}
                {Math.max(1, Math.floor((derived.effectiveAttrs.INT + derived.effectiveAttrs.PER) / 4))} · WIL{' '}
                {Math.max(1, Math.floor((derived.effectiveAttrs.WIL + derived.effectiveAttrs.BRV) / 4))} · HLT{' '}
                {Math.max(1, Math.floor((derived.effectiveAttrs.CON + derived.effectiveAttrs.STA) / 4))}
                {derived.effectiveAttrs.POW > 0
                  ? ` · POW ${Math.max(1, Math.floor(derived.effectiveAttrs.POW / 2))}`
                  : ''}
              </div>
              <button
                type="button"
                onClick={() => {
                  const { character: corpsConv, report } = convertSpaceTimeToCorps(character);
                  onConvertToCorps(corpsConv, report);
                }}
                className="w-full py-1.5 text-xs font-semibold bg-[var(--accent-sec)] text-white hover:opacity-90 cursor-pointer"
              >
                Convert &amp; Open in CORPS Sheet →
              </button>
            </div>

            {/* CORPS -> SpaceTime */}
            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-2 text-xs">
              <div className="font-bold text-[var(--ink-main)]">
                2. Import &amp; Convert CORPS Character → SpaceTime
              </div>
              <button
                type="button"
                onClick={() => {
                  const { character: stConv, report } = convertCorpsToSpaceTime(corpsCharacter);
                  onChangeCharacter(stConv);
                  setSubTab('sheet');
                  onNotify(`Converted "${corpsCharacter.name || 'CORPS Operative'}" to SpaceTime (${report.length} steps).`);
                }}
                className="w-full py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                Convert Active CORPS Sheet ({corpsCharacter.name || 'Unnamed'})
              </button>

              {savedCorpsCharacters.length > 0 && (
                <div className="pt-1.5 border-t border-[var(--border-line)] space-y-1 max-h-48 overflow-y-auto">
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                    Or convert from saved CORPS roster:
                  </div>
                  {savedCorpsCharacters.map((rec) => (
                    <div
                      key={`${rec.storage}_${rec.id}`}
                      className="flex items-center justify-between gap-2 px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)]"
                    >
                      <span className="truncate font-medium text-[var(--ink-main)]">{rec.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const parsed = JSON.parse(rec.payloadJson) as CorpsCharacter;
                            const { character: stConv } = convertCorpsToSpaceTime(parsed);
                            onChangeCharacter(stConv);
                            setSubTab('sheet');
                            onNotify(`Converted "${rec.name}" to SpaceTime!`);
                          } catch {
                            onNotify('Could not parse CORPS character for conversion.');
                          }
                        }}
                        className="px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                      >
                        Convert
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
