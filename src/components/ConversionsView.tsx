import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FilePlus2,
  Flame,
  Plus,
  RefreshCw,
  Shield,
  Swords,
  Trash2,
} from 'lucide-react';
import { CharEquipmentItem, CorpsCharacter } from '../engine/characterMath';
import {
  EABA_ATTR_KEYS,
  EABA_ATTR_LABELS,
  EabaAttrKey,
  EabaCharacter,
} from '../engine/eabaConverter';
import {
  ChainedConversionSource,
  ConversionSourceSystem,
  ConversionTargetSystem,
  D20AttrKey,
  D20ManualInput,
  EabaManualInput,
  GurpsAttrKey,
  GurpsManualInput,
  PF1_DAMAGE_TYPE_META,
  PF1_STANDARD_EQUIPMENT_PRESETS,
  Pf1AttackDamageType,
  Pf1DvScaleMode,
  convertPf1DamageFormula,
  convertPf1StandardEquipment,
  createDefaultD20ManualInput,
  createDefaultGurpsManualInput,
  d20RanksToEabaDice,
  runChainedConversion,
} from '../engine/conversionsEngine';
import {
  STArmorItem,
  STHthWeapon,
  STRangedWeapon,
  SpaceTimeCharacter,
  makeStId,
  normalizeSpaceTimeCharacter,
} from '../engine/spacetimeMath';
import { CORPS_CORE_ITEMS } from '../data/corpsCoreItems';
import {
  SavedCharacterRecord,
  SavedEabaRecord,
  SavedSpaceTimeRecord,
  loadLocalSpaceTimeChars,
} from '../lib/storage';
import { CompactNumInput } from './FormFields';

interface ConversionsViewProps {
  activeCorpsChar: CorpsCharacter;
  activeSpaceTimeChar: SpaceTimeCharacter;
  savedCorpsCharacters: SavedCharacterRecord[];
  cloudSpaceTimeRecords: (SavedSpaceTimeRecord & { storage?: 'cloud' })[];
  savedEabaRecords: (SavedEabaRecord & { storage?: 'local' | 'cloud' })[];
  onOpenSpaceTimeSheet: (char: SpaceTimeCharacter) => void;
  onOpenCorpsSheet: (char: CorpsCharacter) => void;
  onSaveEabaCharacter: (char: EabaCharacter, saveToCloud: boolean) => Promise<void>;
  onAddItemToActiveCorps?: (item: CharEquipmentItem) => void;
  onAddItemToActiveSpaceTime?: (payload: {
    kind: 'ranged' | 'hth' | 'armor';
    ranged?: STRangedWeapon;
    hth?: STHthWeapon;
    armor?: STArmorItem;
  }) => void;
  isSignedIn: boolean;
  onNotify: (msg: string) => void;
}

const SOURCE_SYSTEMS: { id: ConversionSourceSystem; label: string; short: string }[] = [
  { id: 'd20', label: 'Pathfinder 1e (PF1 / d20)', short: 'PF1 / d20' },
  { id: 'gurps3', label: 'GURPS 3e', short: 'GURPS 3e' },
  { id: 'gurps4', label: 'GURPS 4e', short: 'GURPS 4e' },
  { id: 'corps', label: 'CORPS', short: 'CORPS' },
  { id: 'spacetime', label: 'SpaceTime (1988)', short: 'SpaceTime' },
  { id: 'timelords', label: 'TimeLords 2E', short: 'TimeLords' },
  { id: 'eaba', label: 'EABA', short: 'EABA' },
];

const TARGET_SYSTEMS: { id: ConversionTargetSystem; label: string }[] = [
  { id: 'spacetime', label: 'SpaceTime (1988)' },
  { id: 'timelords', label: 'TimeLords 2E' },
  { id: 'corps', label: 'CORPS' },
  { id: 'eaba', label: 'EABA' },
];

function createDefaultEabaManualInput(): EabaManualInput {
  return {
    name: 'EABA Operative',
    attrs: { STR: 8, AGL: 9, AWR: 8, HLT: 7, WIL: 7, FATE: 4 },
    hasSupernaturalFate: false,
    skills: [
      { id: 'em_1', name: 'Handgun', attr: 'AGL', bonusDice: 2 },
      { id: 'em_2', name: 'Stealth', attr: 'AGL', bonusDice: 1 },
      { id: 'em_3', name: 'Spanish', attr: 'AWR', bonusDice: 0, isLanguage: true },
    ],
    traits: [{ id: 'emt_1', name: 'Acute Hearing', value: 1, note: '+1d Forte' }],
    notes: '',
  };
}

export const ConversionsView: React.FC<ConversionsViewProps> = ({
  activeCorpsChar,
  activeSpaceTimeChar,
  savedCorpsCharacters,
  cloudSpaceTimeRecords,
  savedEabaRecords,
  onOpenSpaceTimeSheet,
  onOpenCorpsSheet,
  onSaveEabaCharacter,
  onAddItemToActiveCorps,
  onAddItemToActiveSpaceTime,
  isSignedIn,
  onNotify,
}) => {
  const [sourceMode, setSourceMode] = useState<'manual' | 'saved'>('manual');
  const [sourceSystem, setSourceSystem] = useState<ConversionSourceSystem>('d20');
  const [targetSystem, setTargetSystem] = useState<ConversionTargetSystem>('spacetime');

  // PF1e Damage & Attacks Converter UI state
  const [pf1DmgMode, setPf1DmgMode] = useState<'standard' | 'formula'>('standard');
  const [pf1LookupFilter, setPf1LookupFilter] = useState<string>('');
  const [pf1PresetId, setPf1PresetId] = useState<string>('pf_longsword');
  const [pf1CoreItemId, setPf1CoreItemId] = useState<string>('');
  const [pf1CustomEquipName, setPf1CustomEquipName] = useState<string>('');
  const [pf1EquipEnhancement, setPf1EquipEnhancement] = useState<number>(1);
  const [pf1FormulaName, setPf1FormulaName] = useState<string>('Fireball');
  const [pf1FormulaInputMode, setPf1FormulaInputMode] = useState<'dice' | 'average'>('dice');
  const [pf1DiceExpr, setPf1DiceExpr] = useState<string>('6d10');
  const [pf1ManualAvg, setPf1ManualAvg] = useState<number>(14);
  const [pf1ScaleMode, setPf1ScaleMode] = useState<Pf1DvScaleMode>('standard_sqrt');
  const [pf1DamageType, setPf1DamageType] = useState<Pf1AttackDamageType>('area_blast');
  const [pf1FormulaEnhancement, setPf1FormulaEnhancement] = useState<number>(0);
  const [pf1FormulaRangeM, setPf1FormulaRangeM] = useState<number>(0);

  // Saved character selection
  const savedCharOptions = useMemo(() => {
    const items: {
      key: string;
      system: 'corps' | 'spacetime' | 'timelords' | 'eaba';
      label: string;
      corps?: CorpsCharacter;
      st?: SpaceTimeCharacter;
      eaba?: EabaCharacter;
    }[] = [];

    items.push({
      key: 'active:corps',
      system: 'corps',
      label: `[Active CORPS] ${activeCorpsChar.name || 'Unnamed Operative'}`,
      corps: activeCorpsChar,
    });
    const activeStMode =
      activeSpaceTimeChar.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime';
    items.push({
      key: 'active:spacetime',
      system: activeStMode,
      label: `[Active ${activeStMode === 'timelords' ? 'TimeLords' : 'SpaceTime'}] ${activeSpaceTimeChar.name || 'Unnamed Operative'}`,
      st: activeSpaceTimeChar,
    });

    for (const rec of savedCorpsCharacters) {
      try {
        const parsed = JSON.parse(rec.payloadJson) as CorpsCharacter;
        if (parsed && parsed.attrs) {
          items.push({
            key: `corps:${rec.storage || 'local'}:${rec.id}`,
            system: 'corps',
            label: `[CORPS] ${rec.name}`,
            corps: parsed,
          });
        }
      } catch {
        // ignore invalid payload
      }
    }

    const stMap = new Map<string, SavedSpaceTimeRecord>();
    for (const r of loadLocalSpaceTimeChars()) stMap.set(r.id, r);
    for (const r of cloudSpaceTimeRecords) stMap.set(r.id, r);
    stMap.forEach((rec) => {
      try {
        const st = normalizeSpaceTimeCharacter(JSON.parse(rec.payloadJson));
        const sys = st.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime';
        items.push({
          key: `st:${rec.id}`,
          system: sys,
          label: `[${sys === 'timelords' ? 'TimeLords' : 'SpaceTime'}] ${rec.name}`,
          st,
        });
      } catch {
        // ignore invalid payload
      }
    });

    for (const er of savedEabaRecords) {
      try {
        const parsed = JSON.parse(er.payloadJson) as EabaCharacter;
        if (parsed && parsed.attributes) {
          items.push({
            key: `eaba:${er.id}`,
            system: 'eaba',
            label: `[EABA] ${er.name}`,
            eaba: parsed,
          });
        }
      } catch {
        // ignore invalid payload
      }
    }
    return items;
  }, [activeCorpsChar, activeSpaceTimeChar, savedCorpsCharacters, cloudSpaceTimeRecords, savedEabaRecords]);

  const [selectedSavedKey, setSelectedSavedKey] = useState<string>('active:corps');

  // Manual inputs per source system
  const [d20Input, setD20Input] = useState<D20ManualInput>(() => createDefaultD20ManualInput());
  const [gurps3Input, setGurps3Input] = useState<GurpsManualInput>(() => createDefaultGurpsManualInput('3e'));
  const [gurps4Input, setGurps4Input] = useState<GurpsManualInput>(() => createDefaultGurpsManualInput('4e'));
  const [eabaManualInput, setEabaManualInput] = useState<EabaManualInput>(() => createDefaultEabaManualInput());
  const [eabaKeepFateAsPow, setEabaKeepFateAsPow] = useState<boolean>(false);
  const [preferredHighKeys, setPreferredHighKeys] = useState<EabaAttrKey[]>([]);
  const [copiedFlag, setCopiedFlag] = useState<string | null>(null);
  const [savingEaba, setSavingEaba] = useState(false);

  const selectedSavedEntry = useMemo(
    () => savedCharOptions.find((x) => x.key === selectedSavedKey) || savedCharOptions[0],
    [savedCharOptions, selectedSavedKey]
  );

  // Build active source object
  const conversionSource = useMemo<ChainedConversionSource>(() => {
    if (sourceMode === 'saved' && selectedSavedEntry) {
      if (selectedSavedEntry.system === 'corps' && selectedSavedEntry.corps) {
        return { kind: 'corps', character: selectedSavedEntry.corps };
      }
      if (selectedSavedEntry.system === 'timelords' && selectedSavedEntry.st) {
        return { kind: 'timelords', character: selectedSavedEntry.st };
      }
      if (selectedSavedEntry.system === 'spacetime' && selectedSavedEntry.st) {
        return { kind: 'spacetime', character: selectedSavedEntry.st };
      }
      if (selectedSavedEntry.system === 'eaba' && selectedSavedEntry.eaba) {
        return { kind: 'eaba_char', character: selectedSavedEntry.eaba, keepFateAsPow: eabaKeepFateAsPow };
      }
    }
    if (sourceSystem === 'd20') return { kind: 'd20', manual: d20Input };
    if (sourceSystem === 'gurps3') return { kind: 'gurps3', manual: gurps3Input };
    if (sourceSystem === 'gurps4') return { kind: 'gurps4', manual: gurps4Input };
    if (sourceSystem === 'eaba') return { kind: 'eaba_manual', manual: eabaManualInput };
    if (sourceSystem === 'corps') return { kind: 'corps', character: activeCorpsChar };
    if (sourceSystem === 'timelords') return { kind: 'timelords', character: activeSpaceTimeChar };
    return { kind: 'spacetime', character: activeSpaceTimeChar };
  }, [
    sourceMode,
    selectedSavedEntry,
    sourceSystem,
    d20Input,
    gurps3Input,
    gurps4Input,
    eabaManualInput,
    eabaKeepFateAsPow,
    activeCorpsChar,
    activeSpaceTimeChar,
  ]);

  const result = useMemo(
    () =>
      runChainedConversion(conversionSource, targetSystem, {
        preferredHighKeys,
      }),
    [conversionSource, targetSystem, preferredHighKeys]
  );

  const activeGurpsInput = sourceSystem === 'gurps4' ? gurps4Input : gurps3Input;
  const setActiveGurpsInput = (updater: (prev: GurpsManualInput) => GurpsManualInput) => {
    if (sourceSystem === 'gurps4') setGurps4Input(updater);
    else setGurps3Input(updater);
  };

  // Filtered CORPS Core Items for optional direct equipment lookup
  const corpsCoreEquipOptions = useMemo(() => {
    const q = pf1LookupFilter.trim().toLowerCase();
    return CORPS_CORE_ITEMS.filter(
      (it) =>
        it.category === 'melee' ||
        it.category === 'archaic' ||
        it.category === 'armor' ||
        it.category === 'pistol' ||
        it.category === 'rifle'
    ).filter(
      (it) =>
        !q ||
        it.name.toLowerCase().includes(q) ||
        (it.notes || '').toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
    );
  }, [pf1LookupFilter]);

  const pf1StandardResult = useMemo(
    () =>
      convertPf1StandardEquipment({
        presetId: pf1CoreItemId ? undefined : pf1PresetId,
        coreItemId: pf1CoreItemId || undefined,
        enhancementBonus: pf1EquipEnhancement,
        customName: pf1CustomEquipName,
      }),
    [pf1PresetId, pf1CoreItemId, pf1EquipEnhancement, pf1CustomEquipName]
  );

  const pf1FormulaResult = useMemo(
    () =>
      convertPf1DamageFormula({
        name: pf1FormulaName,
        inputMode: pf1FormulaInputMode,
        diceExpression: pf1DiceExpr,
        manualAverage: pf1ManualAvg,
        scaleMode: pf1ScaleMode,
        damageType: pf1DamageType,
        enhancementBonus: pf1FormulaEnhancement,
        rangeMeters: pf1FormulaRangeM,
      }),
    [
      pf1FormulaName,
      pf1FormulaInputMode,
      pf1DiceExpr,
      pf1ManualAvg,
      pf1ScaleMode,
      pf1DamageType,
      pf1FormulaEnhancement,
      pf1FormulaRangeM,
    ]
  );

  const handleAttachPf1GearToConverted = () => {
    const entry = pf1DmgMode === 'standard' ? pf1StandardResult.entry : pf1FormulaResult.entry;
    if (pf1DmgMode === 'formula' && pf1FormulaResult.avgDamage <= 0) {
      onNotify('Enter a valid dice formula or positive average damage first.');
      return;
    }
    const freshEntry = {
      ...entry,
      id: makeStId('pf1g'),
      corpsItem: { ...entry.corpsItem, id: makeStId('pf1eq') },
      stRanged: entry.stRanged ? { ...entry.stRanged, id: makeStId('rng') } : undefined,
      stHth: entry.stHth ? { ...entry.stHth, id: makeStId('hth') } : undefined,
      stArmor: entry.stArmor ? { ...entry.stArmor, id: makeStId('arm') } : undefined,
    };
    setD20Input((p) => ({
      ...p,
      convertedGear: [...(p.convertedGear || []), freshEntry],
    }));
    onNotify(`Added "${freshEntry.corpsItem.name}" to converted PF1e character loadout!`);
  };

  const handleSendPf1GearToActiveCorps = () => {
    if (!onAddItemToActiveCorps) return;
    const entry = pf1DmgMode === 'standard' ? pf1StandardResult.entry : pf1FormulaResult.entry;
    if (pf1DmgMode === 'formula' && pf1FormulaResult.avgDamage <= 0) {
      onNotify('Enter a valid dice formula or positive average damage first.');
      return;
    }
    onAddItemToActiveCorps({ ...entry.corpsItem, id: makeStId('eq') });
  };

  const handleSendPf1GearToActiveSpaceTime = () => {
    if (!onAddItemToActiveSpaceTime) return;
    const entry = pf1DmgMode === 'standard' ? pf1StandardResult.entry : pf1FormulaResult.entry;
    if (pf1DmgMode === 'formula' && pf1FormulaResult.avgDamage <= 0) {
      onNotify('Enter a valid dice formula or positive average damage first.');
      return;
    }
    onAddItemToActiveSpaceTime({
      kind: entry.stKind,
      ranged: entry.stRanged ? { ...entry.stRanged, id: makeStId('rng') } : undefined,
      hth: entry.stHth ? { ...entry.stHth, id: makeStId('hth') } : undefined,
      armor: entry.stArmor ? { ...entry.stArmor, id: makeStId('arm') } : undefined,
    });
  };

  const handleOpenConverted = async () => {
    if (targetSystem === 'spacetime' || targetSystem === 'timelords') {
      if (result.spaceTimeCharacter) {
        onOpenSpaceTimeSheet(result.spaceTimeCharacter);
      }
    } else if (targetSystem === 'corps') {
      if (result.corpsCharacter) {
        onOpenCorpsSheet(result.corpsCharacter);
      }
    } else if (targetSystem === 'eaba' && result.eabaPreview) {
      setSavingEaba(true);
      try {
        await onSaveEabaCharacter(result.eabaPreview.eabaCharacter, isSignedIn);
        onNotify(
          `Saved "${result.eabaPreview.eabaCharacter.name}" (${isSignedIn ? 'Cloud & Local' : 'Local'})!`
        );
      } finally {
        setSavingEaba(false);
      }
    }
  };

  const getExportJson = () => {
    const payload =
      targetSystem === 'eaba'
        ? result.eabaPreview?.eabaCharacter
        : targetSystem === 'corps'
          ? result.corpsCharacter
          : result.spaceTimeCharacter;
    return JSON.stringify(payload || result, null, 2);
  };

  const handleCopy = async (key: string, text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFlag(key);
      setTimeout(() => setCopiedFlag(null), 1600);
      onNotify(msg);
    } catch {
      onNotify('Clipboard copy blocked — please copy manually.');
    }
  };

  const handleDownloadJson = () => {
    const json = getExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const baseName =
      (result.spaceTimeCharacter?.name ||
        result.corpsCharacter?.name ||
        result.eabaPreview?.eabaCharacter.name ||
        'converted_character')
        .replace(/[^a-z0-9_-]+/gi, '_');
    a.href = url;
    a.download = `${baseName}_${targetSystem}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${a.download}`);
  };

  return (
    <div className="space-y-4">
      {/* Top Control Header */}
      <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-line)] pb-2.5">
          <div>
            <h1 className="text-base font-bold text-[var(--ink-main)]">
              Multi-System Character Conversions
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              BTRC Conversions 1–3 · Direct &amp; chained conversion across Pathfinder 1e (PF1 / d20), GURPS 3e &amp; 4e, EABA, CORPS, SpaceTime (1988), and TimeLords 2E
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleCopy('report', result.reportText, 'Copied full calculation breakdown!')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              {copiedFlag === 'report' ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy Breakdown</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('json', getExportJson(), `Copied ${targetSystem.toUpperCase()} JSON!`)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              {copiedFlag === 'json' ? <Check className="w-3.5 h-3.5 text-[var(--ok)]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>Copy JSON</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              disabled={savingEaba}
              onClick={() => void handleOpenConverted()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>
                {targetSystem === 'eaba'
                  ? savingEaba
                    ? 'Saving EABA…'
                    : 'Save Converted EABA Record'
                  : `Create & Open ${TARGET_SYSTEMS.find((t) => t.id === targetSystem)?.label}`}
              </span>
            </button>
          </div>
        </div>

        {/* Source vs Target Routing Bar */}
        <div className="pt-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end min-w-0">
          <div className="lg:col-span-5 min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                1. Source Input
              </span>
              <div className="flex border border-[var(--border-line)] text-[11px]">
                <button
                  type="button"
                  onClick={() => setSourceMode('manual')}
                  className={`px-2 py-0.5 cursor-pointer ${
                    sourceMode === 'manual'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                  }`}
                >
                  Manual Stats
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('saved')}
                  className={`px-2 py-0.5 cursor-pointer border-l border-[var(--border-line)] ${
                    sourceMode === 'saved'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                  }`}
                >
                  Saved / Active Character
                </button>
              </div>
            </div>

            {sourceMode === 'saved' ? (
              <select
                value={selectedSavedKey}
                onChange={(e) => setSelectedSavedKey(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
              >
                {savedCharOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex flex-wrap border border-[var(--border-line)] bg-[var(--bg-well)]">
                {SOURCE_SYSTEMS.map((sys) => (
                  <button
                    key={sys.id}
                    type="button"
                    onClick={() => setSourceSystem(sys.id)}
                    className={`px-2 py-1 text-[11px] border-r border-b border-[var(--border-line)] cursor-pointer transition-colors ${
                      sourceSystem === sys.id
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {sys.short}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              2. Target System
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-strong)] bg-[var(--bg-well)]">
              {TARGET_SYSTEMS.map((tgt) => (
                <button
                  key={tgt.id}
                  type="button"
                  onClick={() => setTargetSystem(tgt.id)}
                  className={`px-2 py-1.5 text-xs border-r last:border-r-0 border-[var(--border-line)] cursor-pointer transition-colors ${
                    targetSystem === tgt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {tgt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              3. Conversion Chain
            </span>
            <div className="px-2.5 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--ink-main)] flex flex-wrap items-center gap-1">
              {result.chainPath.map((node, i) => (
                <React.Fragment key={`${node}_${i}`}>
                  {i > 0 && <ArrowRight className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                  <span className={i === result.chainPath.length - 1 ? 'text-[var(--accent)]' : ''}>
                    {node}
                  </span>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Left = Source Editor, Right = Live Step-by-Step Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start min-w-0 max-w-full">
        {/* LEFT COLUMN: Source Form or Active Character Summary */}
        <div className="xl:col-span-5 min-w-0 max-w-full border-2 border-[var(--border-strong)] bg-[var(--bg-surface)]">
          {sourceMode === 'saved' && selectedSavedEntry ? (
            <div className="p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
                <div>
                  <div className="text-xs font-bold uppercase text-[var(--ink-muted)]">
                    Selected Source Character
                  </div>
                  <div className="text-sm font-bold text-[var(--ink-main)]">
                    {selectedSavedEntry.label}
                  </div>
                </div>
                <span className="px-2 py-0.5 text-[10.5px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)]">
                  {selectedSavedEntry.system.toUpperCase()}
                </span>
              </div>

              {selectedSavedEntry.system === 'eaba' && (
                <label className="flex items-center gap-2 text-xs text-[var(--ink-main)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={eabaKeepFateAsPow}
                    onChange={(e) => setEabaKeepFateAsPow(e.target.checked)}
                  />
                  <span>Keep Fate ≤ 3 as CORPS/SpaceTime POW (instead of 0 POW baseline)</span>
                </label>
              )}

              {selectedSavedEntry.system === 'corps' &&
                result.eabaPreview &&
                result.eabaPreview.corpsTieGroups.some((g) => g.attrKeys.length >= 2) && (
                  <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2.5 space-y-2">
                    <div className="text-xs font-bold text-[var(--ink-main)]">
                      CORPS → EABA Tie-Breaker Higher Slots (p. 1.1)
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      When attributes share an ambiguous CORPS level, floor(k/2) get the higher EABA value. Click to pick which attributes take the higher slots:
                    </p>
                    {result.eabaPreview.corpsTieGroups
                      .filter((g) => g.attrKeys.length >= 2)
                      .map((g) => (
                        <div key={g.corpsLevel} className="space-y-1">
                          <div className="text-[11px] font-mono-num font-semibold text-[var(--ink-main)]">
                            CORPS Lvl {g.corpsLevel} [{g.lowVal} / {g.highVal}] — pick {g.highQuota} higher:
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {g.attrKeys.map((ak) => {
                              const active = result.eabaPreview?.eabaCharacter.attributeRows.find(
                                (r) => r.eabaKey === ak
                              )?.isUsingHigherSlot;
                              return (
                                <button
                                  key={ak}
                                  type="button"
                                  onClick={() =>
                                    setPreferredHighKeys((prev) =>
                                      prev.includes(ak)
                                        ? prev.filter((x) => x !== ak)
                                        : [ak, ...prev.filter((x) => !g.attrKeys.includes(x) || x !== ak)].slice(0, 6)
                                    )
                                  }
                                  className={`px-2 py-0.5 text-[11px] font-mono-num border cursor-pointer ${
                                    active
                                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {ak} ({active ? g.highVal : g.lowVal})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                )}

              <p className="text-xs text-[var(--ink-muted)]">
                Switch to <strong>Manual Stats</strong> above to enter Pathfinder 1e (PF1 / d20), GURPS 3e / 4e, or custom EABA characters directly, or edit the active CORPS / SpaceTime character sheets to see live updates here.
              </p>
            </div>
          ) : sourceSystem === 'd20' ? (
            /* ── PATHFINDER 1E (PF1 / D20) MANUAL INPUT ── */
            <div className="p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
                <div>
                  <span className="text-xs font-bold text-[var(--ink-main)]">
                    Pathfinder 1e (PF1 / d20) Source (Conversions 2)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setD20Input(createDefaultD20ManualInput())}
                  title="Reset sample Pathfinder 1e hero"
                  className="p-1 border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Identity & Level -> Fate */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="col-span-2 block">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Character Name
                  </span>
                  <input
                    type="text"
                    value={d20Input.name}
                    onChange={(e) => setD20Input((p) => ({ ...p, name: e.target.value }))}
                    className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Level (Fate = L+4)
                  </span>
                  <CompactNumInput
                    value={d20Input.level}
                    min={1}
                    max={30}
                    onChange={(v) => setD20Input((p) => ({ ...p, level: v }))}
                    className="w-full px-2 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  />
                </label>
                <label className="block" title="Class-associated special feats may use double Fate dice, keep best 3">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Fate Feat Bonus
                  </span>
                  <CompactNumInput
                    value={d20Input.fateFeatBonus}
                    min={-5}
                    max={20}
                    onChange={(v) => setD20Input((p) => ({ ...p, fateFeatBonus: v }))}
                    className="w-full px-2 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d20Input.isCreature}
                    onChange={(e) => setD20Input((p) => ({ ...p, isCreature: e.target.checked }))}
                  />
                  <span>Creature (+1/3 STR &amp; CON rounded up)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d20Input.hasSpellcasting}
                    onChange={(e) => setD20Input((p) => ({ ...p, hasSpellcasting: e.target.checked }))}
                  />
                  <span>Caster / Powers (4×Fate/day −10)</span>
                </label>
              </div>

              {/* 6 Raw PF1 / d20 Ability Scores (1-28+) */}
              <div>
                <div className="text-[11px] font-bold text-[var(--ink-muted)] mb-1">
                  Ability Scores (1–28+ · Awareness = ⌈(INT + WIS)/2⌉)
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as D20AttrKey[]).map((ak) => (
                    <div key={ak} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
                      <div className="text-[10px] font-bold text-[var(--ink-muted)]">{ak}</div>
                      <CompactNumInput
                        value={d20Input.attrs[ak]}
                        min={1}
                        max={50}
                        onChange={(v) =>
                          setD20Input((p) => ({ ...p, attrs: { ...p.attrs, [ak]: v } }))
                        }
                        className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num font-bold text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Base Attack Bonus (BAB) + Weapon Feat Bonus */}
              <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    Base Attack Bonus (BAB) + Weapon Feat Bonus
                  </span>
                  <span className="text-[10.5px] font-mono-num text-[var(--accent)] font-semibold">
                    {d20Input.bab + d20Input.weaponFeatBonus} eff. ranks →{' '}
                    {d20RanksToEabaDice(d20Input.bab + d20Input.weaponFeatBonus)}d+ ({d20Input.babAttr})
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                  <label className="sm:col-span-5 block">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                      Combat Skill Label
                    </span>
                    <input
                      type="text"
                      value={d20Input.weaponAttackName || ''}
                      onChange={(e) =>
                        setD20Input((p) => ({ ...p, weaponAttackName: e.target.value }))
                      }
                      placeholder="Melee / Ranged Attack"
                      className="w-full mt-0.5 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="sm:col-span-2 block">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                      Stat
                    </span>
                    <select
                      value={d20Input.babAttr}
                      onChange={(e) =>
                        setD20Input((p) => ({
                          ...p,
                          babAttr: e.target.value === 'DEX' ? 'DEX' : 'STR',
                        }))
                      }
                      className="w-full mt-0.5 px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] font-mono-num text-[11px]"
                    >
                      <option value="STR">STR (Melee)</option>
                      <option value="DEX">DEX (Ranged)</option>
                    </select>
                  </label>
                  <label className="sm:col-span-2 block">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                      BAB (0–20+)
                    </span>
                    <CompactNumInput
                      value={d20Input.bab}
                      min={0}
                      max={30}
                      onChange={(v) => setD20Input((p) => ({ ...p, bab: v }))}
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="sm:col-span-3 block">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                      Weapon Feat +
                    </span>
                    <CompactNumInput
                      value={d20Input.weaponFeatBonus}
                      min={0}
                      max={15}
                      onChange={(v) => setD20Input((p) => ({ ...p, weaponFeatBonus: v }))}
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>
              </div>

              {/* Feat-Based Save Bonuses Only + Magic Gear */}
              <div>
                <div className="text-[10.5px] font-bold text-[var(--ink-muted)] mb-1">
                  Feat Save Bonuses Only (ignore base class saves: ≥ +2 Forte, ≤ −2 Weakness) &amp; Magic Gear
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-xs">
                  {(
                    [
                      ['fort', 'Fort Feat +'],
                      ['ref', 'Ref Feat +'],
                      ['will', 'Will Feat +'],
                    ] as const
                  ).map(([key, lbl]) => (
                    <label key={key} className="block border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
                      <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">{lbl}</span>
                      <CompactNumInput
                        value={d20Input.saveFeatBonuses[key]}
                        min={-10}
                        max={20}
                        onChange={(v) =>
                          setD20Input((p) => ({
                            ...p,
                            saveFeatBonuses: { ...p.saveFeatBonuses, [key]: v },
                          }))
                        }
                        className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </label>
                  ))}
                  <label className="block border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">Magic Arm +</span>
                    <CompactNumInput
                      value={d20Input.magicArmorBonus}
                      min={0}
                      max={10}
                      onChange={(v) => setD20Input((p) => ({ ...p, magicArmorBonus: v }))}
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="block border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
                    <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">Magic Wpn +</span>
                    <CompactNumInput
                      value={d20Input.magicWeaponBonus}
                      min={0}
                      max={10}
                      onChange={(v) => setD20Input((p) => ({ ...p, magicWeaponBonus: v }))}
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>
              </div>

              {/* PF1 Skill Ranks (NOT counting ability modifiers) */}
              <div className="border border-[var(--border-line)]">
                <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    PF1 Skill Ranks (NOT counting ability modifiers)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setD20Input((p) => ({
                        ...p,
                        skills: [
                          ...p.skills,
                          { id: makeStId('d20sk'), name: 'Knowledge (Arcana)', attr: 'INT', value: 4 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Skill
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-line)]">
                  {d20Input.skills.map((sk) => (
                    <div key={sk.id} className="p-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={sk.name}
                        onChange={(e) =>
                          setD20Input((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 min-w-[110px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                      />
                      <select
                        value={sk.attr}
                        onChange={(e) =>
                          setD20Input((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, attr: e.target.value as D20AttrKey } : x
                            ),
                          }))
                        }
                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-[11px]"
                      >
                        {(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as D20AttrKey[]).map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <span className="text-[10px] text-[var(--ink-muted)]">Ranks</span>
                      <CompactNumInput
                        value={sk.value}
                        min={0}
                        max={40}
                        onChange={(v) =>
                          setD20Input((p) => ({
                            ...p,
                            skills: p.skills.map((x) => (x.id === sk.id ? { ...x, value: v } : x)),
                          }))
                        }
                        className="w-12 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <label className="inline-flex items-center gap-0.5 text-[10px] text-[var(--ink-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sk.isLanguage)}
                          onChange={(e) =>
                            setD20Input((p) => ({
                              ...p,
                              skills: p.skills.map((x) =>
                                x.id === sk.id ? { ...x, isLanguage: e.target.checked } : x
                              ),
                            }))
                          }
                        />
                        Lang
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setD20Input((p) => ({
                            ...p,
                            skills: p.skills.filter((x) => x.id !== sk.id),
                          }))
                        }
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Traits / Feats (3:1) */}
              <div className="border border-[var(--border-line)]">
                <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    Feats &amp; Level/Dice Traits (3:1 &amp; ±2 Forte/Weakness)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setD20Input((p) => ({
                        ...p,
                        traits: [
                          ...p.traits,
                          { id: makeStId('d20tr'), name: 'Alertness', value: 3 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Trait
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-line)]">
                  {d20Input.traits.map((tr) => (
                    <div key={tr.id} className="p-1.5 flex items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={tr.name}
                        onChange={(e) =>
                          setD20Input((p) => ({
                            ...p,
                            traits: p.traits.map((x) =>
                              x.id === tr.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                      />
                      <CompactNumInput
                        value={tr.value}
                        min={-20}
                        max={20}
                        onChange={(v) =>
                          setD20Input((p) => ({
                            ...p,
                            traits: p.traits.map((x) => (x.id === tr.id ? { ...x, value: v } : x)),
                          }))
                        }
                        className="w-14 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setD20Input((p) => ({
                            ...p,
                            traits: p.traits.filter((x) => x.id !== tr.id),
                          }))
                        }
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* PF1e Damage & Attacks Converter (Conversions 2, p. 1.2 + CORPS pp. 45-46, 70) */}
              <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-well)] p-2.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span className="text-xs font-bold text-[var(--ink-main)]">
                      PF1e Damage &amp; Attacks Converter
                    </span>
                  </div>
                  <div className="flex border border-[var(--border-line)] text-[11px] bg-[var(--bg-canvas)]">
                    <button
                      type="button"
                      onClick={() => setPf1DmgMode('standard')}
                      className={`px-2 py-0.5 cursor-pointer flex items-center gap-1 ${
                        pf1DmgMode === 'standard'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      <span>Standard Equipment</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPf1DmgMode('formula')}
                      className={`px-2 py-0.5 cursor-pointer flex items-center gap-1 ${
                        pf1DmgMode === 'formula'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      <Flame className="w-3 h-3" />
                      <span>Spell / Monster / Dice Formula</span>
                    </button>
                  </div>
                </div>

                {pf1DmgMode === 'standard' ? (
                  <div className="space-y-2 text-xs">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      <strong>Conversions 2 (p. 1.2):</strong> Mundane weapons &amp; armor map directly to the CORPS equipment table (instead of converting d20 dice directly). Magic bonus <strong>+N</strong> adds <strong>+N AV</strong> (&amp; Hits) on armor, and <strong>+⌈N/2⌉ DV</strong> (&amp; +N Item AV) on weapons.
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <label className="sm:col-span-7 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          PF1e Standard Weapon / Armor / Shield Preset
                        </span>
                        <select
                          value={pf1CoreItemId ? '' : pf1PresetId}
                          onChange={(e) => {
                            setPf1CoreItemId('');
                            setPf1PresetId(e.target.value);
                          }}
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] text-xs"
                        >
                          <optgroup label="Weapons (Melee & Bows/Crossbows)">
                            {PF1_STANDARD_EQUIPMENT_PRESETS.filter((p) => p.kind === 'weapon').map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.pf1Name} [{p.pf1DamageNote}]
                              </option>
                            ))}
                          </optgroup>
                          <optgroup label="Armor & Shields">
                            {PF1_STANDARD_EQUIPMENT_PRESETS.filter((p) => p.kind !== 'weapon').map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.pf1Name} [{p.pf1DamageNote}]
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </label>
                      <label className="sm:col-span-5 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Enhancement Bonus (+0 to +5+)
                        </span>
                        <div className="mt-0.5 flex items-center gap-1">
                          {[0, 1, 2, 3, 4, 5].map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setPf1EquipEnhancement(b)}
                              className={`px-1.5 py-1 text-[10.5px] font-mono-num border cursor-pointer ${
                                pf1EquipEnhancement === b
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                              }`}
                            >
                              +{b}
                            </button>
                          ))}
                          <CompactNumInput
                            value={pf1EquipEnhancement}
                            min={0}
                            max={10}
                            onChange={(v) => setPf1EquipEnhancement(v)}
                            className="w-10 px-1 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                          />
                        </div>
                      </label>
                    </div>

                    {/* Optional direct CORPS item search override */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <label className="sm:col-span-4 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Filter All CORPS Gear
                        </span>
                        <input
                          type="text"
                          value={pf1LookupFilter}
                          onChange={(e) => setPf1LookupFilter(e.target.value)}
                          placeholder="Search sword, mail, bow…"
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        />
                      </label>
                      <label className="sm:col-span-5 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Or Pick Specific CORPS Core Item
                        </span>
                        <select
                          value={pf1CoreItemId}
                          onChange={(e) => setPf1CoreItemId(e.target.value)}
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] text-xs"
                        >
                          <option value="">— Use PF1e Preset Above —</option>
                          {corpsCoreEquipOptions.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.dv ? `DV ${c.dv}` : `AV ${c.soak ?? 0}/${c.bt ?? 0}`})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="sm:col-span-3 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Custom Label
                        </span>
                        <input
                          type="text"
                          value={pf1CustomEquipName}
                          onChange={(e) => setPf1CustomEquipName(e.target.value)}
                          placeholder="Optional…"
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        />
                      </label>
                    </div>

                    {/* Standard Lookup Result Card */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-[var(--ink-main)]">
                            {pf1StandardResult.corpsItem.name}
                          </span>
                          <span className="ml-2 text-[10.5px] text-[var(--ink-muted)]">
                            Mapped from <em>{pf1StandardResult.coreItem.name}</em> (TL {pf1StandardResult.coreItem.tl} · {pf1StandardResult.coreItem.massKg} kg)
                          </span>
                        </div>
                        {pf1EquipEnhancement > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono-num bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--accent)] font-semibold">
                            {pf1StandardResult.coreItem.category === 'armor'
                              ? `+${pf1EquipEnhancement} AV & Hits`
                              : `+${pf1StandardResult.dvMagicBonus} DV (⌈${pf1EquipEnhancement}/2⌉) & +${pf1EquipEnhancement} AV`}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                          <div className="text-[9.5px] text-[var(--ink-muted)]">CORPS DV</div>
                          <div className="font-mono-num font-bold text-[var(--accent)]">
                            {pf1StandardResult.corpsDvDisplay}
                          </div>
                        </div>
                        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                          <div className="text-[9.5px] text-[var(--ink-muted)]">CORPS AV / Protection</div>
                          <div className="font-mono-num font-bold text-[var(--ink-main)]">
                            {pf1StandardResult.corpsAvDisplay}
                          </div>
                        </div>
                        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                          <div className="text-[9.5px] text-[var(--ink-muted)]">SpaceTime / TL DV</div>
                          <div className="font-mono-num font-bold text-[var(--accent)]">
                            {pf1StandardResult.spacetimeDvDisplay}
                          </div>
                        </div>
                        <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                          <div className="text-[9.5px] text-[var(--ink-muted)]">SpaceTime / TL AV</div>
                          <div className="font-mono-num font-bold text-[var(--ink-main)]">
                            {pf1StandardResult.spacetimeAvDisplay}
                          </div>
                        </div>
                      </div>
                      <div className="text-[10.5px] text-[var(--ink-muted)]">
                        {pf1StandardResult.corpsItem.notes}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      <strong>Quadratic Energy Rule (CORPS p. 70):</strong> Because CORPS DV is quadratic in energy (4× energy = 2× DV), linear PF1e average damage converts via <strong>√avg</strong> (or optional <strong>2.5 avg = 1 DV</strong> anchor) and chains to SpaceTime/TL via <strong>CORPS DV × 3</strong>.
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <label className="sm:col-span-5 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Spell / Monster Attack Name
                        </span>
                        <input
                          type="text"
                          value={pf1FormulaName}
                          onChange={(e) => setPf1FormulaName(e.target.value)}
                          placeholder="Fireball, Dragon Bite, Lightning Bolt…"
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        />
                      </label>
                      <div className="sm:col-span-3">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Damage Input
                        </span>
                        <div className="mt-0.5 flex border border-[var(--border-line)] bg-[var(--bg-surface)]">
                          <button
                            type="button"
                            onClick={() => setPf1FormulaInputMode('dice')}
                            className={`flex-1 py-1 text-[10.5px] cursor-pointer ${
                              pf1FormulaInputMode === 'dice'
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            Dice
                          </button>
                          <button
                            type="button"
                            onClick={() => setPf1FormulaInputMode('average')}
                            className={`flex-1 py-1 text-[10.5px] cursor-pointer ${
                              pf1FormulaInputMode === 'average'
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            Avg
                          </button>
                        </div>
                      </div>
                      <label className="sm:col-span-4 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          {pf1FormulaInputMode === 'dice' ? 'PF1e Dice Formula' : 'Numeric Avg Damage'}
                        </span>
                        {pf1FormulaInputMode === 'dice' ? (
                          <input
                            type="text"
                            value={pf1DiceExpr}
                            onChange={(e) => setPf1DiceExpr(e.target.value)}
                            placeholder="e.g. 2d6+7 or 6d10"
                            className="w-full mt-0.5 px-1.5 py-1 font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                          />
                        ) : (
                          <CompactNumInput
                            value={pf1ManualAvg}
                            min={0}
                            max={10000}
                            step={0.5}
                            onChange={(v) => setPf1ManualAvg(v)}
                            className="w-full mt-0.5 px-1.5 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                          />
                        )}
                      </label>
                    </div>

                    {/* Quick formula chips */}
                    <div className="flex flex-wrap items-center gap-1 text-[10.5px]">
                      <span className="text-[var(--ink-muted)] font-semibold mr-1">Examples:</span>
                      {[
                        { expr: '1d3', label: '1d3', name: 'Unarmed / Light Strike', type: 'nonlethal_blunt' as Pf1AttackDamageType },
                        { expr: '1d4', label: '1d4', name: 'Dagger / Claw', type: 'slashing' as Pf1AttackDamageType },
                        { expr: '1d8+3', label: '1d8+3', name: 'Monster Claw / Jaw', type: 'slashing' as Pf1AttackDamageType },
                        { expr: '2d6+7', label: '2d6+7', name: 'T. Rex / Great Bite', type: 'piercing' as Pf1AttackDamageType },
                        { expr: '6d10', label: '6d10', name: 'Dragon Breath (6d10)', type: 'area_blast' as Pf1AttackDamageType },
                        { expr: '10d6', label: '10d6', name: 'Fireball (10d6)', type: 'area_blast' as Pf1AttackDamageType },
                        { expr: '40d6', label: '40d6', name: 'Meteor Swarm (40d6)', type: 'area_blast' as Pf1AttackDamageType },
                      ].map((ex) => (
                        <button
                          key={ex.expr}
                          type="button"
                          onClick={() => {
                            setPf1FormulaInputMode('dice');
                            setPf1DiceExpr(ex.expr);
                            setPf1FormulaName(ex.name);
                            setPf1DamageType(ex.type);
                          }}
                          className={`px-1.5 py-0.5 font-mono-num border cursor-pointer ${
                            pf1FormulaInputMode === 'dice' && pf1DiceExpr.replace(/\s+/g, '') === ex.expr
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {ex.label}
                        </button>
                      ))}
                    </div>

                    {/* Scaling formula + Damage Type + Magic Bonus + Range */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <label className="sm:col-span-4 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          DV Scaling Mode
                        </span>
                        <select
                          value={pf1ScaleMode}
                          onChange={(e) => setPf1ScaleMode(e.target.value as Pf1DvScaleMode)}
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        >
                          <option value="standard_sqrt">Standard √avg (1d4→2, 2d6+7→4, 6d10→6)</option>
                          <option value="anchor_2_5">2.5 avg = 1 DV Anchor √(avg/2.5)</option>
                        </select>
                      </label>
                      <label className="sm:col-span-4 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          PF1e Attack / Damage Type
                        </span>
                        <select
                          value={pf1DamageType}
                          onChange={(e) => setPf1DamageType(e.target.value as Pf1AttackDamageType)}
                          className="w-full mt-0.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        >
                          {(Object.keys(PF1_DAMAGE_TYPE_META) as Pf1AttackDamageType[]).map((k) => (
                            <option key={k} value={k}>
                              {PF1_DAMAGE_TYPE_META[k].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="sm:col-span-2 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Magic +N
                        </span>
                        <CompactNumInput
                          value={pf1FormulaEnhancement}
                          min={0}
                          max={10}
                          onChange={(v) => setPf1FormulaEnhancement(v)}
                          className="w-full mt-0.5 px-1.5 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        />
                      </label>
                      <label className="sm:col-span-2 block">
                        <span className="block text-[9.5px] font-semibold text-[var(--ink-muted)]">
                          Range (m)
                        </span>
                        <CompactNumInput
                          value={pf1FormulaRangeM}
                          min={0}
                          max={2000}
                          onChange={(v) => setPf1FormulaRangeM(v)}
                          className="w-full mt-0.5 px-1.5 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        />
                      </label>
                    </div>

                    {/* Formula Conversion Output Card */}
                    <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5">
                      {pf1FormulaInputMode === 'dice' && pf1FormulaResult.parsedDice && !pf1FormulaResult.parsedDice.valid ? (
                        <div className="text-[11px] text-[var(--danger)] font-semibold">
                          Could not parse dice formula "{pf1DiceExpr}". Use notation like 1d8+3, 2d6+1d4+7, 6d10, or 40d6.
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <div className="text-[9.5px] text-[var(--ink-muted)]">PF1e Avg Damage</div>
                              <div className="font-mono-num font-bold text-[var(--ink-main)]">
                                {pf1FormulaResult.avgDamage}
                                {pf1FormulaResult.parsedDice?.valid && (
                                  <span className="ml-1 text-[9.5px] font-normal text-[var(--ink-muted)]">
                                    ({pf1FormulaResult.parsedDice.normalized})
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <div className="text-[9.5px] text-[var(--ink-muted)]">CORPS DV</div>
                              <div className="font-mono-num font-bold text-[var(--accent)]">
                                {pf1FormulaResult.corpsDvLabel}
                              </div>
                            </div>
                            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <div className="text-[9.5px] text-[var(--ink-muted)]">SpaceTime / TL DV</div>
                              <div className="font-mono-num font-bold text-[var(--accent)]">
                                {pf1FormulaResult.spacetimeDv} (Class {pf1FormulaResult.spacetimeClass})
                              </div>
                            </div>
                            <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1">
                              <div className="text-[9.5px] text-[var(--ink-muted)]">EABA Approx</div>
                              <div className="font-mono-num font-bold text-[var(--ink-main)]">
                                {pf1FormulaResult.eabaApproxLabel}
                              </div>
                            </div>
                          </div>
                          <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                            Math: {pf1FormulaResult.formulaSummary}
                          </div>
                          <div className="border-l-2 border-[var(--accent)] bg-[var(--bg-canvas)] px-2 py-1 text-[10.5px] text-[var(--ink-main)]">
                            <strong>{pf1FormulaResult.typeMeta.corpsCategory}:</strong> {pf1FormulaResult.typeMeta.armorRule}{' '}
                            <span className="text-[var(--ink-muted)]">({pf1FormulaResult.typeMeta.spacetimeClassNote}.)</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {/* Add to Sheet Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleAttachPf1GearToConverted}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add to Converted Character</span>
                  </button>
                  {onAddItemToActiveCorps && (
                    <button
                      type="button"
                      onClick={handleSendPf1GearToActiveCorps}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3 text-[var(--accent)]" />
                      <span>Add to Active CORPS ({activeCorpsChar.name || 'Operative'})</span>
                    </button>
                  )}
                  {onAddItemToActiveSpaceTime && (
                    <button
                      type="button"
                      onClick={handleSendPf1GearToActiveSpaceTime}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <ArrowRight className="w-3 h-3 text-[var(--accent)]" />
                      <span>Add to Active SpaceTime ({activeSpaceTimeChar.name || 'Sheet'})</span>
                    </button>
                  )}
                </div>

                {/* Attached Converted Gear Loadout List */}
                {(d20Input.convertedGear || []).length > 0 && (
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    <div className="px-2 py-1 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] flex items-center justify-between text-[10.5px] font-bold text-[var(--ink-main)]">
                      <span>Attached PF1e Attacks &amp; Gear ({(d20Input.convertedGear || []).length})</span>
                      <button
                        type="button"
                        onClick={() => setD20Input((p) => ({ ...p, convertedGear: [] }))}
                        className="text-[10px] font-normal text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                    <div className="divide-y divide-[var(--border-line)]">
                      {(d20Input.convertedGear || []).map((g) => (
                        <div key={g.id} className="px-2 py-1 flex items-center justify-between gap-2 text-[11px]">
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--ink-main)] truncate">
                              {g.corpsItem.name}
                            </div>
                            <div className="text-[10px] text-[var(--ink-muted)] truncate">
                              {g.eabaSummary.notes}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setD20Input((p) => ({
                                ...p,
                                convertedGear: (p.convertedGear || []).filter((x) => x.id !== g.id),
                              }))
                            }
                            className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                            title="Remove converted item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Calibration Reference Strip */}
                <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[10px] text-[var(--ink-muted)]">
                  <span className="font-bold text-[var(--ink-main)] mr-1">CORPS Calibration Reference:</span>
                  <span className="font-mono-num">
                    Human Punch: 1 DV | Broadsword (STR 5): 4 DV | Western Dragon Bite: 5 DV / Fire Breath: 3 DV whole-body | T. Rex Bite: 6 DV | 9mm Pistol: 6 DV | .25 kg TNT: 5 DV whole-body | 1 kg TNT: 10 DV whole-body | 5.56mm Rifle: 16 DV
                  </span>
                </div>
              </div>
            </div>
          ) : sourceSystem === 'gurps3' || sourceSystem === 'gurps4' ? (
            /* ── GURPS 3E & 4E MANUAL INPUT ── */
            <div className="p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
                <span className="text-xs font-bold text-[var(--ink-main)]">
                  GURPS {sourceSystem === 'gurps4' ? '4e → CORPS' : '3e → EABA'} (Conversions 3)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActiveGurpsInput(() =>
                      createDefaultGurpsManualInput(sourceSystem === 'gurps4' ? '4e' : '3e')
                    )
                  }
                  className="p-1 border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <label className="col-span-2 block">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Character Name
                  </span>
                  <input
                    type="text"
                    value={activeGurpsInput.name}
                    onChange={(e) =>
                      setActiveGurpsInput((p) => ({ ...p, name: e.target.value }))
                    }
                    className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Magery (0–3)
                  </span>
                  <select
                    value={activeGurpsInput.mageryLevel}
                    onChange={(e) =>
                      setActiveGurpsInput((p) => ({
                        ...p,
                        mageryLevel: Number(e.target.value) as 0 | 1 | 2 | 3,
                      }))
                    }
                    className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]"
                  >
                    <option value={0}>None (Fate 3+)</option>
                    <option value={1}>Magery 1 (Min Fate 5)</option>
                    <option value={2}>Magery 2 (Min Fate 8)</option>
                    <option value={3}>Magery 3 (Min Fate 11)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                    Magic Fatigue +
                  </span>
                  <CompactNumInput
                    value={activeGurpsInput.magicalFatigueBonus}
                    min={0}
                    max={40}
                    onChange={(v) =>
                      setActiveGurpsInput((p) => ({ ...p, magicalFatigueBonus: v }))
                    }
                    className="w-full px-2 py-1 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                  />
                </label>
              </div>

              {/* Attributes */}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {(['ST', 'DX', 'IQ', 'HT', 'WIL'] as const).map((k) => (
                  <label
                    key={k}
                    className="block border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5"
                  >
                    <span className="block text-[10px] font-bold text-[var(--ink-muted)]">{k}</span>
                    <CompactNumInput
                      value={activeGurpsInput.attrs[k]}
                      min={1}
                      max={100}
                      onChange={(v) =>
                        setActiveGurpsInput((p) => ({
                          ...p,
                          attrs: { ...p.attrs, [k]: v },
                        }))
                      }
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num font-bold text-xs bg-[var(--bg-surface)] border border-[var(--border-line)]"
                    />
                  </label>
                ))}
              </div>

              {sourceSystem === 'gurps3' && (
                <div className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink-main)]">Will Formula:</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={activeGurpsInput.willFormula}
                        onChange={(e) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            willFormula: e.target.value as 'avg' | 'strong_weak' | 'compendia_wil',
                          }))
                        }
                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px]"
                      >
                        <option value="avg">ceil((IQ + HT) / 2)</option>
                        <option value="strong_weak">IQ + Strong/Weak Will</option>
                        <option value="compendia_wil">Compendia Will (5th Attr)</option>
                      </select>
                      {activeGurpsInput.willFormula === 'strong_weak' && (
                        <CompactNumInput
                          value={activeGurpsInput.strongWeakWillMod}
                          min={-10}
                          max={10}
                          onChange={(v) =>
                            setActiveGurpsInput((p) => ({ ...p, strongWeakWillMod: v }))
                          }
                          className="w-12 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                        />
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)] mb-1">
                      +4 Advantages → +1 EABA Attribute Trade
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                      {(['STR', 'AGL', 'AWR', 'HLT', 'WIL'] as const).map((ek) => (
                        <label key={ek} className="block text-[10px]">
                          <span className="text-[var(--ink-muted)]">{ek} +</span>
                          <CompactNumInput
                            value={activeGurpsInput.tradeAdvPlus4Attr[ek]}
                            min={0}
                            max={10}
                            onChange={(v) =>
                              setActiveGurpsInput((p) => ({
                                ...p,
                                tradeAdvPlus4Attr: { ...p.tradeAdvPlus4Attr, [ek]: v },
                              }))
                            }
                            className="w-full px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-surface)]"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* GURPS Skills */}
              <div className="border border-[var(--border-line)]">
                <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">GURPS Skills</span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveGurpsInput((p) => ({
                        ...p,
                        skills: [
                          ...p.skills,
                          { id: makeStId('gsk'), name: 'Stealth', attr: 'DX', level: 12 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Skill
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-line)]">
                  {activeGurpsInput.skills.map((sk) => (
                    <div key={sk.id} className="p-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={sk.name}
                        onChange={(e) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 min-w-[100px] px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <select
                        value={sk.attr}
                        onChange={(e) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, attr: e.target.value as GurpsAttrKey } : x
                            ),
                          }))
                        }
                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-[11px]"
                      >
                        {(['ST', 'DX', 'IQ', 'HT', 'WIL'] as GurpsAttrKey[]).map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <CompactNumInput
                        value={sk.level}
                        min={1}
                        max={40}
                        onChange={(v) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) => (x.id === sk.id ? { ...x, level: v } : x)),
                          }))
                        }
                        className="w-12 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <label className="inline-flex items-center gap-0.5 text-[10px] text-[var(--ink-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sk.isSubSkill)}
                          onChange={(e) =>
                            setActiveGurpsInput((p) => ({
                              ...p,
                              skills: p.skills.map((x) =>
                                x.id === sk.id ? { ...x, isSubSkill: e.target.checked } : x
                              ),
                            }))
                          }
                        />
                        Sub(+1d)
                      </label>
                      <label className="inline-flex items-center gap-0.5 text-[10px] text-[var(--ink-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sk.isLanguage)}
                          onChange={(e) =>
                            setActiveGurpsInput((p) => ({
                              ...p,
                              skills: p.skills.map((x) =>
                                x.id === sk.id ? { ...x, isLanguage: e.target.checked } : x
                              ),
                            }))
                          }
                        />
                        Lang
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            skills: p.skills.filter((x) => x.id !== sk.id),
                          }))
                        }
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* GURPS Traits */}
              <div className="border border-[var(--border-line)]">
                <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    Advantages &amp; Disadvantages (2:1)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveGurpsInput((p) => ({
                        ...p,
                        traits: [
                          ...p.traits,
                          { id: makeStId('gtr'), name: 'Luck / Overconfidence', value: -2 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Trait
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-line)]">
                  {activeGurpsInput.traits.map((tr) => (
                    <div key={tr.id} className="p-1.5 flex items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={tr.name}
                        onChange={(e) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            traits: p.traits.map((x) =>
                              x.id === tr.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <CompactNumInput
                        value={tr.value}
                        min={-20}
                        max={20}
                        onChange={(v) =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            traits: p.traits.map((x) => (x.id === tr.id ? { ...x, value: v } : x)),
                          }))
                        }
                        className="w-14 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setActiveGurpsInput((p) => ({
                            ...p,
                            traits: p.traits.filter((x) => x.id !== tr.id),
                          }))
                        }
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : sourceSystem === 'eaba' ? (
            /* ── MANUAL EABA SOURCE (INVERSE TO CORPS/SPACETIME) ── */
            <div className="p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
                <span className="text-xs font-bold text-[var(--ink-main)]">
                  Manual EABA Source (Conversions 1 Bidirectional)
                </span>
                <button
                  type="button"
                  onClick={() => setEabaManualInput(createDefaultEabaManualInput())}
                  className="p-1 border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              <label className="block text-xs">
                <span className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-0.5">
                  Character Name
                </span>
                <input
                  type="text"
                  value={eabaManualInput.name}
                  onChange={(e) => setEabaManualInput((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                />
              </label>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {EABA_ATTR_KEYS.map((ek) => (
                  <label key={ek} className="block border border-[var(--border-line)] bg-[var(--bg-canvas)] p-1.5">
                    <span className="block text-[10px] font-bold text-[var(--ink-muted)]">
                      {ek}
                    </span>
                    <CompactNumInput
                      value={eabaManualInput.attrs[ek]}
                      min={-10}
                      max={30}
                      onChange={(v) =>
                        setEabaManualInput((p) => ({
                          ...p,
                          attrs: { ...p.attrs, [ek]: v },
                        }))
                      }
                      className="w-full mt-0.5 px-1 py-0.5 text-right font-mono-num font-bold text-xs bg-[var(--bg-surface)] border border-[var(--border-line)]"
                    />
                  </label>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={eabaManualInput.hasSupernaturalFate}
                  onChange={(e) =>
                    setEabaManualInput((p) => ({ ...p, hasSupernaturalFate: e.target.checked }))
                  }
                />
                <span>Convert Fate ≤ 3 into CORPS/SpaceTime POW (instead of 0)</span>
              </label>

              <div className="border border-[var(--border-line)]">
                <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[var(--ink-main)]">
                    EABA Skills (Bonus Dice: +0d, +1d, …, or -1 Unskilled)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEabaManualInput((p) => ({
                        ...p,
                        skills: [
                          ...p.skills,
                          { id: makeStId('em'), name: 'Rifle', attr: 'AGL', bonusDice: 1 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Skill
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-line)]">
                  {eabaManualInput.skills.map((sk) => (
                    <div key={sk.id} className="p-1.5 flex items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        value={sk.name}
                        onChange={(e) =>
                          setEabaManualInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <select
                        value={sk.attr}
                        onChange={(e) =>
                          setEabaManualInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, attr: e.target.value as EabaAttrKey } : x
                            ),
                          }))
                        }
                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] font-mono-num text-[11px]"
                      >
                        {EABA_ATTR_KEYS.map((ak) => (
                          <option key={ak} value={ak}>
                            {ak}
                          </option>
                        ))}
                      </select>
                      <CompactNumInput
                        value={sk.bonusDice}
                        min={-1}
                        max={12}
                        onChange={(v) =>
                          setEabaManualInput((p) => ({
                            ...p,
                            skills: p.skills.map((x) =>
                              x.id === sk.id ? { ...x, bonusDice: v } : x
                            ),
                          }))
                        }
                        className="w-12 px-1 py-0.5 text-right font-mono-num border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEabaManualInput((p) => ({
                            ...p,
                            skills: p.skills.filter((x) => x.id !== sk.id),
                          }))
                        }
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 space-y-2 text-xs">
              <div className="font-bold text-[var(--ink-main)]">
                Using Active {sourceSystem.toUpperCase()} Character
              </div>
              <p className="text-[var(--ink-muted)]">
                Currently reading live data from your active{' '}
                <strong>
                  {sourceSystem === 'corps'
                    ? activeCorpsChar.name || 'CORPS Character'
                    : activeSpaceTimeChar.name || 'SpaceTime / TimeLords Character'}
                </strong>
                . Or switch to <strong>Saved / Active Character</strong> above to pick any saved character from your library.
              </p>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Step-by-Step Conversion Breakdown */}
        <div className="xl:col-span-7 min-w-0 max-w-full space-y-3">
          {/* Chain Hops Summary */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Step-by-Step Conversion Pipeline
            </div>
            <div className="space-y-1.5">
              {result.hops.map((hop, idx) => (
                <div
                  key={idx}
                  className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-[var(--ink-main)]">
                    <span>
                      Step {idx + 1}: {hop.from} → {hop.to}
                    </span>
                    <span className="text-[11px] font-normal text-[var(--accent)]">
                      {hop.summary}
                    </span>
                  </div>
                  {hop.notes.length > 0 && (
                    <ul className="mt-1 space-y-0.5 text-[11px] text-[var(--ink-muted)] list-disc list-inside">
                      {hop.notes.map((n, ni) => (
                        <li key={ni}>{n}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Attributes Table */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-x-auto">
            <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-xs font-bold text-[var(--ink-main)]">
              Attributes Conversion
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                  <th className="text-left px-2.5 py-1">Target Attr</th>
                  <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">Source Formula</th>
                  <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">Intermediate</th>
                  <th className="text-right px-2.5 py-1 border-l border-[var(--border-line)]">Converted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {result.attrRows.map((row) => (
                  <tr key={row.targetAttr} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-2.5 py-1 font-semibold text-[var(--ink-main)]">
                      {row.targetAttr}
                      {row.note && (
                        <div className="text-[10px] font-normal text-[var(--ink-muted)]">
                          {row.note}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-1 font-mono-num text-[var(--ink-main)] border-l border-[var(--border-line)]">
                      {row.sourceFormula}
                    </td>
                    <td className="px-2.5 py-1 font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                      {row.intermediate}
                    </td>
                    <td className="px-2.5 py-1 text-right font-mono-num font-bold text-[var(--accent)] border-l border-[var(--border-line)]">
                      {row.targetValue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Skills Table */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-x-auto">
            <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-xs font-bold text-[var(--ink-main)]">
              Skills Conversion ({result.skillRows.length})
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                  <th className="text-left px-2.5 py-1">Skill</th>
                  <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">Source</th>
                  <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">Intermediate</th>
                  <th className="text-right px-2.5 py-1 border-l border-[var(--border-line)]">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-line)]">
                {result.skillRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-2.5 py-2 text-[var(--ink-muted)] italic">
                      No skills to convert.
                    </td>
                  </tr>
                ) : (
                  result.skillRows.map((sk, idx) => (
                    <tr key={`${sk.name}_${idx}`} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-2.5 py-1 font-medium text-[var(--ink-main)]">
                        {sk.name}
                        {sk.note && (
                          <div className="text-[10px] text-[var(--ink-muted)]">{sk.note}</div>
                        )}
                      </td>
                      <td className="px-2.5 py-1 font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                        {sk.sourceVal}
                      </td>
                      <td className="px-2.5 py-1 font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                        {sk.intermediate}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono-num font-bold text-[var(--ink-main)] border-l border-[var(--border-line)]">
                        {sk.targetVal}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Traits & Special Rules */}
          {result.traitRows.length > 0 && (
            <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-x-auto">
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-xs font-bold text-[var(--ink-main)]">
                Traits, Saves, Advantages &amp; Disadvantages
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2.5 py-1">Name</th>
                    <th className="text-right px-2.5 py-1 border-l border-[var(--border-line)]">Source</th>
                    <th className="text-right px-2.5 py-1 border-l border-[var(--border-line)]">Converted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {result.traitRows.map((tr, i) => (
                    <tr key={`${tr.name}_${i}`} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-2.5 py-1 text-[var(--ink-main)]">
                        <span className="font-medium">{tr.name}</span>
                        {tr.note && (
                          <div className="text-[10px] text-[var(--ink-muted)]">{tr.note}</div>
                        )}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                        {tr.sourceVal}
                      </td>
                      <td className="px-2.5 py-1 text-right font-mono-num font-bold text-[var(--ink-main)] border-l border-[var(--border-line)]">
                        {tr.targetVal}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Converted PF1e Weapons, Armor & Attacks Preview */}
          {sourceSystem === 'd20' && sourceMode === 'manual' && (d20Input.convertedGear || []).length > 0 && (
            <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-x-auto">
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-xs font-bold text-[var(--ink-main)]">
                Converted Attacks, Spells &amp; Gear ({(d20Input.convertedGear || []).length})
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] text-[var(--ink-muted)]">
                    <th className="text-left px-2.5 py-1">Name</th>
                    <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">CORPS Stats</th>
                    <th className="text-left px-2.5 py-1 border-l border-[var(--border-line)]">SpaceTime / TL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {(d20Input.convertedGear || []).map((g) => (
                    <tr key={g.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-2.5 py-1 font-medium text-[var(--ink-main)]">
                        {g.corpsItem.name}
                        <div className="text-[10px] text-[var(--ink-muted)]">{g.corpsItem.damageType || g.mode}</div>
                      </td>
                      <td className="px-2.5 py-1 font-mono-num text-[var(--ink-main)] border-l border-[var(--border-line)]">
                        {g.corpsItem.dvSummary || (g.corpsItem.av ? `AV ${g.corpsItem.soak ?? 0}/${g.corpsItem.bt ?? 0}` : g.corpsItem.summaryText)}
                      </td>
                      <td className="px-2.5 py-1 font-mono-num text-[var(--accent)] border-l border-[var(--border-line)]">
                        {g.stKind === 'ranged' && g.stRanged
                          ? `DV ${g.stRanged.dv} (Class ${g.stRanged.dmgClass})`
                          : g.stKind === 'hth' && g.stHth
                            ? `DV ${g.stHth.dv} (Class ${g.stHth.dmgClass})`
                            : g.stKind === 'armor' && g.stArmor
                              ? `AV ${g.stArmor.avTotal}/${g.stArmor.avBlunt}`
                              : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Special Notes & Damage/Armor Comparison Table */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            {result.specialNotes.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-[var(--ink-main)]">
                  Rule Notes &amp; Modifiers
                </div>
                <ul className="space-y-0.5 text-xs text-[var(--ink-muted)] list-disc list-inside">
                  {result.specialNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto border border-[var(--border-line)]">
              <div className="px-2.5 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-[11px] font-bold text-[var(--ink-main)]">
                Damage &amp; Armor Equivalence Reference
              </div>
              <table className="w-full border-collapse text-[11px] font-mono-num">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)]">
                    <th className="text-left px-2 py-1">Source Metric</th>
                    <th className="text-left px-2 py-1 border-l border-[var(--border-line)]">EABA</th>
                    <th className="text-left px-2 py-1 border-l border-[var(--border-line)]">CORPS</th>
                    <th className="text-left px-2 py-1 border-l border-[var(--border-line)]">SpaceTime / TL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {result.damageArmorTable.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-1 text-[var(--ink-main)]">{row.sourceMetric}</td>
                      <td className="px-2 py-1 text-[var(--ink-main)] border-l border-[var(--border-line)]">{row.eabaMetric}</td>
                      <td className="px-2 py-1 text-[var(--ink-main)] border-l border-[var(--border-line)]">{row.corpsMetric}</td>
                      <td className="px-2 py-1 text-[var(--ink-main)] border-l border-[var(--border-line)]">{row.spacetimeMetric}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
