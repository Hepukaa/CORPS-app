import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Copy,
  FolderOpen,
  HardDrive,
  Pencil,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  PowerBuilderInput,
  PowerBuilderResult,
  calcCorpsPower,
  findDuplicatePowerBuilds,
  normalizePowerInput,
  powerToCharEntry,
} from '../engine/powerMath';
import { CharAttrKey, CharPowerEntry } from '../engine/characterMath';
import { SavedBuild, makeSafeId } from '../lib/storage';
import { User } from '../lib/firebase';
import { STPsionicAbility } from '../engine/spacetimeMath';
import { PowerBuilderPanel } from './PowerBuilderPanel';
import { SpaceTimePowersForgePanel } from './SpaceTimePowersForgePanel';

const POWERS_FORGE_DRAFT_KEY = 'corps_powers_forge_draft_v1';
const POWERS_FORGE_FOLDER_KEY = 'corps_powers_forge_folder_v1';

interface PowersForgeViewProps {
  powerBuilds: SavedBuild[];
  loadedPowerBuild: SavedBuild | null;
  onSelectLoadedPowerBuild: (build: SavedBuild | null) => void;
  user: User | null;
  activeCharacterName?: string;
  activeCharacterPow?: number;
  activeCharacterAttrs?: Record<CharAttrKey, number>;
  canAddToActiveCharacter: boolean;
  activeCharacterLocked?: boolean;
  activeCharacterShared?: boolean;
  onSavePowerBuild: (build: SavedBuild, target: 'local' | 'cloud', isUpdate: boolean) => Promise<void>;
  onDeletePowerBuild: (build: SavedBuild) => Promise<void>;
  onBatchDeletePowerBuilds?: (builds: SavedBuild[]) => Promise<void>;
  onAddPowerToActiveCharacter: (entry: CharPowerEntry) => void;
  spaceTimeCharName?: string;
  spaceTimeLocked?: boolean;
  spaceTimeWil?: number;
  spaceTimePow?: number;
  spaceTimeSta?: number;
  spaceTimeConcentration?: number;
  onAddSpaceTimePsionic?: (item: STPsionicAbility) => void;
  availableParties?: { code: string; name: string }[];
  activePartyCode?: string | null;
  onShareFolderToParty?: (partyCode: string, folder: string, builds: SavedBuild[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

type PowersSystemMode = 'corps' | 'spacetime' | 'timelords';

export const PowersForgeView: React.FC<PowersForgeViewProps> = ({
  powerBuilds,
  loadedPowerBuild,
  onSelectLoadedPowerBuild,
  user,
  activeCharacterName,
  activeCharacterPow,
  activeCharacterAttrs,
  canAddToActiveCharacter,
  activeCharacterLocked = false,
  activeCharacterShared = false,
  onSavePowerBuild,
  onDeletePowerBuild,
  onBatchDeletePowerBuilds,
  onAddPowerToActiveCharacter,
  spaceTimeCharName = 'SpaceTime Sheet',
  spaceTimeLocked = false,
  spaceTimeWil = 14,
  spaceTimePow = 24,
  spaceTimeSta = 12,
  spaceTimeConcentration = 0,
  onAddSpaceTimePsionic,
  availableParties = [],
  activePartyCode = null,
  onShareFolderToParty,
  onNotify,
}) => {
  const [systemMode, setSystemMode] = useState<PowersSystemMode>('corps');
  const [folderName, setFolderName] = useState<string>(() => {
    if (loadedPowerBuild?.folder) return loadedPowerBuild.folder;
    try {
      return sessionStorage.getItem(POWERS_FORGE_FOLDER_KEY) || 'Powers';
    } catch {
      return 'Powers';
    }
  });
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('ALL');
  const [storageFilter, setStorageFilter] = useState<'all' | 'local' | 'cloud'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loadSeq, setLoadSeq] = useState(0);
  const [blankResetSeq, setBlankResetSeq] = useState(0);
  const [sharePartyCode, setSharePartyCode] = useState<string>(
    () => activePartyCode || availableParties[0]?.code || ''
  );
  const [sharingFolderToParty, setSharingFolderToParty] = useState(false);
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);

  const duplicateInfo = useMemo(() => findDuplicatePowerBuilds(powerBuilds), [powerBuilds]);

  const handleCleanDuplicates = async () => {
    if (duplicateInfo.duplicates.length === 0) {
      onNotify('No duplicate powers detected in your Powers Library.');
      return;
    }
    setCleaningDuplicates(true);
    try {
      if (onBatchDeletePowerBuilds) {
        await onBatchDeletePowerBuilds(duplicateInfo.duplicates);
      } else {
        for (const dup of duplicateInfo.duplicates) {
          await onDeletePowerBuild(dup);
        }
        onNotify(`Cleaned ${duplicateInfo.duplicates.length} duplicate power(s).`);
      }
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const handleFolderChange = (nextFolder: string) => {
    setFolderName(nextFolder);
    try {
      sessionStorage.setItem(POWERS_FORGE_FOLDER_KEY, nextFolder);
    } catch {
      // ignore storage quota errors
    }
  };

  const handleNewBlankPower = () => {
    onSelectLoadedPowerBuild(null);
    handleFolderChange('Powers');
    try {
      sessionStorage.removeItem(POWERS_FORGE_DRAFT_KEY);
    } catch {
      // ignore
    }
    setBlankResetSeq((n) => n + 1);
    onNotify('Started a clean blank power (detached from any library/character copy).');
  };

  const folders = useMemo(() => {
    const set = new Set<string>(['Powers']);
    for (const b of powerBuilds) {
      if (b.folder) set.add(b.folder);
    }
    return Array.from(set).sort();
  }, [powerBuilds]);

  const filteredPowers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return powerBuilds.filter((b) => {
      if (folderFilter !== 'ALL' && (b.folder || 'Powers') !== folderFilter) return false;
      if (storageFilter !== 'all' && b.storage !== storageFilter) return false;
      if (!q) return true;
      const hay = `${b.name} ${b.folder} ${b.subTab} ${b.notes} ${b.summary.primaryStat} ${b.summary.secondaryStat} ${b.summary.dvSummary} ${b.summary.avSummary}`.toLowerCase();
      return hay.includes(q);
    });
  }, [powerBuilds, search, folderFilter, storageFilter]);

  const loadedInputProp = useMemo(() => {
    if (!loadedPowerBuild) return null;
    const rawPayload = (loadedPowerBuild.payload || {}) as Partial<PowerBuilderInput>;
    return {
      key: `${loadedPowerBuild.id}_${loadSeq}`,
      input: normalizePowerInput({
        ...rawPayload,
        name: rawPayload.name || loadedPowerBuild.name,
        notes: rawPayload.notes ?? loadedPowerBuild.notes ?? '',
      }),
      buildId: loadedPowerBuild.id,
      buildName: loadedPowerBuild.name,
    };
  }, [loadedPowerBuild, loadSeq]);

  const buildFromPowerInput = (
    rawInput: PowerBuilderInput,
    result: PowerBuilderResult,
    mode: 'new' | 'update',
    storageTarget: 'local' | 'cloud'
  ): { build: SavedBuild; isUpdate: boolean; target: 'local' | 'cloud' } => {
    const input = normalizePowerInput(rawInput);
    const canUpdateExisting =
      mode === 'update' &&
      Boolean(loadedPowerBuild) &&
      (loadedPowerBuild!.storage === 'local' || (user && loadedPowerBuild!.ownerId === user.uid));
    const target: 'local' | 'cloud' = storageTarget === 'cloud' && user ? 'cloud' : 'local';
    const id = canUpdateExisting ? loadedPowerBuild!.id : makeSafeId('pwr');
    const isUpdate = Boolean(canUpdateExisting && target === loadedPowerBuild!.storage);
    const cleanName = input.name.trim() || result.typeDef.shortLabel;
    const cleanFolder = (folderName.trim() || 'Powers').slice(0, 48);
    const now = Date.now();
    const build: SavedBuild = {
      id,
      ownerId: target === 'cloud' && user ? user.uid : 'local',
      name: cleanName.slice(0, 100),
      category: 'power',
      subTab: input.powerType,
      folder: cleanFolder,
      notes: (input.notes || '').trim().slice(0, 500),
      tl: 1,
      summary: {
        primaryStat: `${result.typeDef.shortLabel} · ${result.aptitudeOnly ? `${result.attrLabel} Apt` : result.attrLabel} ${result.effectivePow}`,
        secondaryStat: `${result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}${result.finalSpCost} SP · Diff ${result.difficulty}`,
        massKg: 0,
        costCr: 0,
        rangeM: 0,
        blastM: 0,
        lengthM: 0,
        widthM: 0,
        speedMs: 0,
        sizeMod: 0,
        avSummary: result.rangeLabel.slice(0, 80),
        dvSummary: result.effectSummary.slice(0, 80),
        speedSummary: `${result.areaLabel} · ${result.durationLabel}`.slice(0, 80),
      },
      payload: input as unknown as Record<string, unknown>,
      imageData: '',
      storage: target,
      createdAtMs: canUpdateExisting ? loadedPowerBuild!.createdAtMs : now,
      updatedAtMs: now,
    };
    return { build, isUpdate, target };
  };

  const handleSaveToLibrary = async (
    input: PowerBuilderInput,
    result: PowerBuilderResult,
    mode: 'new' | 'update',
    storageTarget: 'local' | 'cloud'
  ) => {
    try {
      const { build, isUpdate, target } = buildFromPowerInput(input, result, mode, storageTarget);
      await onSavePowerBuild(build, target, isUpdate);
      onSelectLoadedPowerBuild(build);
      setFolderName(build.folder || 'Powers');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save power.');
    }
  };

  const handleAddLibraryPowerToCharacter = (b: SavedBuild) => {
    const parsed = normalizePowerInput((b.payload || {}) as Partial<PowerBuilderInput>);
    if (!parsed.name.trim()) parsed.name = b.name;
    const calc = calcCorpsPower(parsed);
    const entry = powerToCharEntry(
      parsed,
      calc,
      undefined,
      {
        sourceBuildId: b.id,
        sourceBuildName: b.name,
      },
      { showOnMainSheet: true }
    );
    onAddPowerToActiveCharacter(entry);
  };

  const handleDuplicatePower = async (b: SavedBuild) => {
    const target: 'local' | 'cloud' = b.storage === 'cloud' && user ? 'cloud' : 'local';
    const copy: SavedBuild = {
      ...b,
      id: makeSafeId('pwr'),
      ownerId: target === 'cloud' && user ? user.uid : 'local',
      name: `${b.name} (Copy)`.slice(0, 100),
      storage: target,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    await onSavePowerBuild(copy, target, false);
  };

  return (
    <div className="space-y-4">
      {/* System Mode Switcher: CORPS 2e | SpaceTime Psionics | TimeLords Psionics & Magic */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--ink-main)]">
              Powers Forge &amp; Psionics / Magic Engine
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">
              {systemMode === 'corps'
                ? 'Build CORPS 2nd Edition powers (Core pp. 95–98), save reusable powers to your Library, and add local variants onto any character sheet.'
                : systemMode === 'spacetime'
                  ? 'SpaceTime (1988) Psionics (pp. 96–98): Power Level scaling, 1d% random abilities, Active Power Use calculator, and all 12 Active & 5 Passive abilities.'
                  : 'TimeLords 2nd Ed. Psionics & Magic (pp. 99–101): Concentration bonus, Power Aptitude free turns, Power burn recovery, and all 15 TimeLords powers.'}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'corps', label: 'CORPS 2e Powers' },
              { key: 'spacetime', label: 'SpaceTime Psionics' },
              { key: 'timelords', label: 'TimeLords Magic / Psi' },
            ] as { key: PowersSystemMode; label: string }[]
          ).map((tabOpt) => {
            const active = systemMode === tabOpt.key;
            return (
              <button
                key={tabOpt.key}
                type="button"
                onClick={() => setSystemMode(tabOpt.key)}
                className={`px-3 py-1.5 text-xs font-medium border cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {tabOpt.label}
              </button>
            );
          })}
        </div>
      </div>

      {systemMode !== 'corps' ? (
        <SpaceTimePowersForgePanel
          mode={systemMode}
          characterName={spaceTimeCharName}
          characterLocked={spaceTimeLocked}
          defaultWil={spaceTimeWil}
          defaultPow={spaceTimePow}
          defaultSta={spaceTimeSta}
          defaultConcentration={spaceTimeConcentration}
          onAddPsionic={(item) => {
            if (onAddSpaceTimePsionic) {
              onAddSpaceTimePsionic(item);
            } else {
              onNotify('No SpaceTime sheet callback available.');
            }
          }}
          onNotify={onNotify}
        />
      ) : (
        <>
          {/* CORPS Powers Forge Save Folder Controls */}
          <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-3.5 py-2 flex flex-wrap items-center justify-end gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[11px] text-[var(--ink-muted)]">Save Folder:</span>
              <input
                type="text"
                list="powers-forge-folders"
                value={folderName}
                onChange={(e) => handleFolderChange(e.target.value)}
                placeholder="Powers"
                className="w-36 px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
              />
              <datalist id="powers-forge-folders">
                {folders.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </label>
            <button
              type="button"
              onClick={handleNewBlankPower}
              className="px-2.5 py-1 text-xs font-semibold border border-[var(--border-strong)] bg-[var(--bg-well)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
              title="Start a clean blank power detached from any loaded library power or character sheet"
            >
              <Plus className="w-3.5 h-3.5" /> New Blank Power
            </button>
          </div>

          {!canAddToActiveCharacter && (activeCharacterLocked || activeCharacterShared) && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-3 py-2 text-xs text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
              <span>
                {activeCharacterShared
                  ? `Active sheet "${activeCharacterName || 'Shared Character'}" is read-only — save a personal copy to add powers to it.`
                  : `Active sheet "${activeCharacterName || 'Character'}" is locked — unlock it on the Character Sheet tab to add powers directly.`}
              </span>
            </div>
          )}

      {/* Main Power Builder */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5">
        <PowerBuilderPanel
          characterPow={activeCharacterPow}
          characterAttrs={activeCharacterAttrs}
          loadedLibraryInput={loadedInputProp}
          blankResetSeq={blankResetSeq}
          draftStorageKey={POWERS_FORGE_DRAFT_KEY}
          editingLibraryBuildName={loadedPowerBuild?.name || null}
          loadedBuildStorage={loadedPowerBuild?.storage || null}
          isCloudSignedIn={Boolean(user)}
          onSaveToLibrary={(inp, res, mode, target) => void handleSaveToLibrary(inp, res, mode, target)}
          onSaveToCharacter={
            canAddToActiveCharacter
              ? (entry) => onAddPowerToActiveCharacter(entry)
              : undefined
          }
          saveToCharacterLabel={
            activeCharacterName
              ? `Add to "${activeCharacterName}" (Local Copy)`
              : 'Add to Active Character (Local Copy)'
          }
          onNotify={onNotify}
        />
      </div>

      {/* Saved Powers Library */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-bold text-sm text-[var(--ink-main)]">
              Saved Powers Library ({powerBuilds.length})
            </h3>
            {duplicateInfo.duplicates.length > 0 && (
              <button
                type="button"
                disabled={cleaningDuplicates}
                onClick={() => void handleCleanDuplicates()}
                title={`Remove ${duplicateInfo.duplicates.length} cloned duplicate power(s) across ${duplicateInfo.groupCount} group(s), keeping cloud-synced / newest copies`}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" />
                <span>
                  {cleaningDuplicates
                    ? 'Cleaning...'
                    : `Clean Duplicates (${duplicateInfo.duplicates.length})`}
                </span>
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved powers..."
                className="pl-7 pr-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] w-48"
              />
            </div>
            <select
              aria-label="Filter powers by folder"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
            >
              <option value="ALL">All Folders</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter powers by storage"
              value={storageFilter}
              onChange={(e) => setStorageFilter(e.target.value as 'all' | 'local' | 'cloud')}
              className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
            >
              <option value="all">Local + Cloud</option>
              <option value="cloud">Cloud Only</option>
              <option value="local">Local Only</option>
            </select>
            {onShareFolderToParty && availableParties.length > 0 && powerBuilds.length > 0 && (
              <div className="flex items-center gap-1 pl-1 border-l border-[var(--border-line)]">
                <select
                  aria-label="Select Party to share powers folder"
                  value={
                    sharePartyCode && availableParties.some((p) => p.code === sharePartyCode)
                      ? sharePartyCode
                      : activePartyCode || availableParties[0]?.code || ''
                  }
                  onChange={(e) => setSharePartyCode(e.target.value)}
                  className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] max-w-[150px]"
                >
                  {availableParties.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={sharingFolderToParty}
                  onClick={async () => {
                    const targetFolder = folderFilter !== 'ALL' ? folderFilter : folders[0] || 'Powers';
                    const targetBuilds = powerBuilds.filter((b) => (b.folder || 'Powers') === targetFolder);
                    const targetParty =
                      (sharePartyCode && availableParties.some((p) => p.code === sharePartyCode)
                        ? sharePartyCode
                        : activePartyCode || availableParties[0]?.code) || '';
                    if (!targetParty || targetBuilds.length === 0) {
                      onNotify(`No powers inside folder "${targetFolder}" to share.`);
                      return;
                    }
                    setSharingFolderToParty(true);
                    try {
                      await onShareFolderToParty(targetParty, targetFolder, targetBuilds);
                    } finally {
                      setSharingFolderToParty(false);
                    }
                  }}
                  title="Share every power in this folder directly to the selected Party"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[var(--accent-sec)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Share2 className="w-3 h-3" />
                  <span>
                    {sharingFolderToParty
                      ? 'Sharing...'
                      : `Share "${folderFilter !== 'ALL' ? folderFilter : folders[0] || 'Powers'}" → Party`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>

        {filteredPowers.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--ink-muted)] border border-dashed border-[var(--border-line)]">
            {powerBuilds.length === 0
              ? 'No saved powers in your Powers Library yet. Build a power above and click "Save Local" or "Save Cloud".'
              : 'No saved powers match your search/filter.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filteredPowers.map((b) => {
              const isLoaded = loadedPowerBuild?.id === b.id;
              const parsed = normalizePowerInput((b.payload || {}) as Partial<PowerBuilderInput>);
              const calc = calcCorpsPower(parsed);
              return (
                <div
                  key={`${b.storage}-${b.id}`}
                  className={`border p-2.5 space-y-1.5 text-xs flex flex-col justify-between ${
                    isLoaded
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-line)] bg-[var(--bg-well)]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[var(--ink-main)] truncate flex items-center gap-1.5">
                          <span className="truncate">{b.name}</span>
                          {b.storage === 'cloud' ? (
                            <span title="Saved in Cloud">
                              <Cloud className="w-3 h-3 text-[var(--accent-sec)] shrink-0" />
                            </span>
                          ) : (
                            <span title="Saved Locally">
                              <HardDrive className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-num text-[var(--accent)]">
                          {calc.typeDef.shortLabel} ·{' '}
                          {calc.aptitudeOnly ? `${calc.attrLabel} Apt ${calc.effectivePow}` : `Eff. ${calc.attrLabel} ${calc.effectivePow}`} · Diff {calc.difficulty} ·{' '}
                          {calc.finalApCost > 0 ? `${calc.finalApCost} AP / ` : ''}
                          {calc.finalSpCost} SP{parsed.rulesMode === 'expansion' ? ' · Expanded' : ''}
                        </div>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-muted)] shrink-0">
                        {b.folder || 'Powers'}
                      </span>
                    </div>

                    <div className="text-[11px] text-[var(--ink-main)]">{calc.effectSummary}</div>
                    <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                      {calc.rangeLabel} · {calc.areaLabel} · {calc.durationLabel} ·{' '}
                      {calc.exertionCost > 0 ? `${calc.exertionCost} Exert` : 'Constant'}
                    </div>
                    {calc.limitationsSummary !== 'None' && (
                      <div className="text-[10px] text-[var(--ink-muted)] line-clamp-2">
                        <strong>Lim:</strong> {calc.limitationsSummary}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectLoadedPowerBuild(b);
                          setFolderName(b.folder || 'Powers');
                          setLoadSeq((n) => n + 1);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      {canAddToActiveCharacter && (
                        <button
                          type="button"
                          onClick={() => handleAddLibraryPowerToCharacter(b)}
                          title={`Add decoupled copy to ${activeCharacterName || 'active character'}`}
                          className="px-2 py-1 text-[11px] font-semibold border border-[var(--accent-sec)] bg-[var(--bg-surface)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add to Sheet
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDuplicatePower(b)}
                        title="Duplicate power in Library"
                        className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {confirmDeleteId === b.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeletePowerBuild(b);
                            if (loadedPowerBuild?.id === b.id) onSelectLoadedPowerBuild(null);
                          }}
                          className="px-1.5 py-1 text-[10px] font-semibold bg-[var(--danger)] text-white cursor-pointer"
                        >
                          Confirm?
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(b.id)}
                          title="Delete power from Library"
                          className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
