import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpDown,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Code2,
  Copy,
  Dices,
  Download,
  Film,
  FolderOpen,
  Globe,
  GripVertical,
  Hand,
  History,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  Settings,
  Share2,
  Shield,
  Sliders,
  Sparkles,
  Star,
  Swords,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import { useSheetUndoAndCheckpoints } from './SheetCheckpointsControl';
import {
  DEFAULT_ST_ENVIRONMENT,
  ST_ATTR_KEYS,
  ST_ATTR_LABELS,
  ST_DISAD_CATEGORY_INFO,
  ST_IMPAIR_LOCS,
  ST_IMPAIR_STATS,
  ST_ORIGIN_INFO,
  ST_SEX_INFO,
  STArmorItem,
  STArmorLocKey,
  STAttrKey,
  STCarryState,
  STCharSnapshot,
  STContactEntry,
  STDamageClass,
  STDisadCategory,
  STEnhancementItem,
  STGearItem,
  STHthWeapon,
  STLoadoutPreset,
  STOrigin,
  STPoolType,
  STRangedWeapon,
  STRollHistoryEntry,
  STSessionLogEntry,
  STSex,
  STSkill,
  STSkillCostMode,
  STTraitStatModifier,
  STWalletAccount,
  STWalletTx,
  SpaceTimeCharacter,
  buildSpaceTimeDebugSnapshot,
  calcSpaceTimeCharacter,
  calcSpaceTimeTlPenalty,
  convertCorpsEquipToSpaceTime,
  convertCorpsToSpaceTime,
  convertSavedBuildToTimeLords,
  convertSpaceTimeItemToCorps,
  convertSpaceTimeToCorps,
  createBlankSpaceTimeCharacter,
  createEmptyImpairments,
  formatSTTraitModChip,
  getSTCarryState,
  getSkillGovAttrs,
  makeStId,
  normalizeSpaceTimeCharacter,
  stApplyUmc,
  stUmcDelta,
} from '../engine/spacetimeMath';
import {
  STHazardDamageResult,
  advanceSpaceTimeGlobalTime,
  createSpaceTimeSnapshot,
  restoreSpaceTimeSnapshot,
} from '../engine/spacetimeRulesEngine';
import { TraitModifierModal } from './TraitModifierModal';
import { SpaceTimeAgePopover } from './SpaceTimeAgePopover';
import {
  ST_CHARACTER_TEMPLATES,
  ST_CORE_ARMOR,
  ST_CORE_ENHANCEMENTS,
  ST_CORE_GEAR,
  ST_CORE_HTH,
  ST_CORE_RANGED,
  ST_NATIVE_LANGUAGES,
  ST_SKILL_CATALOG,
  ST_TRAITS_CATALOG,
  STSkillCategory,
  STTraitCatalogEntry,
  resolveSkillForSystem,
} from '../data/spacetimeCatalog';
import {
  CharEquipmentItem,
  CharPhoto,
  CorpsCharacter,
} from '../engine/characterMath';
import {
  PartySplitPurchase,
  PartyStashItem,
  SavedBuild,
  SavedCharacterRecord,
  SavedEabaRecord,
  SavedSpaceTimeRecord,
  SharedCharacterSnapshot,
  SplitContribution,
  deleteLocalSpaceTimeChar,
  hydrateSpaceTimePayload,
  loadLocalSpaceTimeChars,
  readImagePreservingGif,
  updatePartySplitPurchase,
  updatePartyStashItem,
  upsertLocalSpaceTimeCharAsync,
} from '../lib/storage';
import {
  PartyMonthlyShareEntry,
  findLinkedSplitPurchase,
  getSharedHeldMassKg,
  getSharedPartyStashItems,
  getStashItemTotalMonthlyCr,
  parsePartySharedMeta,
  parseSplitContributions,
  withPartySharedMeta,
} from '../lib/partySharedGear';
import { isMediaPointer, isRenderableMediaUrl } from '../lib/localMediaStore';
import { importImageUrlAsStoredMedia } from '../lib/mediaImport';
import {
  SPACETIME_DISCORD_MODES,
  SpaceTimeDiscordMode,
  formatSpaceTimeCharacterExport,
  formatSpaceTimeDiscord,
  splitDiscordMessages,
} from '../utils/formatters';
import { useStickyPortraitFitMode } from '../utils/portraitFit';
import { PortraitLightboxModal } from './PortraitLightboxModal';
import {
  SpaceTimeDamageRecoveryPanel,
  type STPartyDamageRequestPayload,
  type STTargetCharacterOption,
} from './SpaceTimeDamageRecoveryPanel';
import { SpaceTimeCyberspacePanel } from './SpaceTimeCyberspacePanel';
import { SpaceTimePlayHelpersPanel } from './SpaceTimePlayHelpersPanel';
import { SystemConverterModal } from './SystemConverterModal';
import { CompactNumInput } from './FormFields';
import { EabaCharacter, isLanguageSkillName } from '../engine/eabaConverter';

export interface SpaceTimeTabSession {
  tabId: string;
  character: SpaceTimeCharacter;
  recordId: string | null;
  storage: 'local' | 'cloud' | null;
  dirty: boolean;
  syncedUpdatedAtMs?: number;
  cloudUpdateAvailable?: { updatedAtMs: number; name: string } | null;
}

interface SpaceTimeSheetViewProps {
  character: SpaceTimeCharacter;
  onChangeCharacter: (updater: SpaceTimeCharacter | ((prev: SpaceTimeCharacter) => SpaceTimeCharacter)) => void;
  stTabs?: SpaceTimeTabSession[];
  activeStTabId?: string;
  onSelectStTab?: (tabId: string) => void;
  onNewStTab?: () => void;
  onCloseStTab?: (tabId: string) => void;
  onReorderStTabs?: (fromTabId: string, toTabId: string, position: 'before' | 'after') => void;
  onUpdateStTabCharacter?: (tabId: string, updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter) => void;
  onOpenRecordInTab?: (char: SpaceTimeCharacter, recordId: string | null, storage: 'local' | 'cloud' | null) => void;
  onMarkSaved?: (recordId: string, storage: 'local' | 'cloud') => void;
  savedBuilds: SavedBuild[];
  corpsCharacter: CorpsCharacter;
  savedCorpsCharacters: SavedCharacterRecord[];
  onConvertToCorps: (converted: CorpsCharacter, report: string[]) => void;
  onSendItemToCorps: (item: CharEquipmentItem) => void;
  onNotify: (msg: string) => void;
  /** Cloud persistence & EABA conversion hooks */
  isSignedIn?: boolean;
  cloudSavedRecords?: (SavedSpaceTimeRecord & { storage?: 'cloud' })[];
  cloudSaving?: boolean;
  cloudSaveStatus?: string;
  cloudSaveIsError?: boolean;
  onSaveToCloud?: (ch: SpaceTimeCharacter) => Promise<void>;
  onDeleteCloudRecord?: (id: string) => Promise<void>;
  onRequestSignIn?: () => void;
  savedEabaRecords?: SavedEabaRecord[];
  onSaveEabaCharacter?: (eabaChar: EabaCharacter, saveToCloud: boolean) => Promise<void>;
  onDeleteEabaRecord?: (id: string, storage?: 'local' | 'cloud') => Promise<void> | void;
  activePartyMembers?: SharedCharacterSnapshot[];
  activePartyCode?: string | null;
  activePartyName?: string;
  activePartyStash?: PartyStashItem[];
  activePartySplitPurchases?: PartySplitPurchase[];
  activeStRecordId?: string | null;
  onApplySpaceTimeWalletTx?: (tx: STWalletTx) => void;
  currentUserUid?: string | null;
  onSendPartyDamageRequest?: (payload: STPartyDamageRequestPayload) => void | Promise<void>;
}

type STSubTab = 'sheet' | 'equipment' | 'play' | 'roster';
type STPlaySubMode = 'combat' | 'damage' | 'movement' | 'skills_umc' | 'xp' | 'cyberspace';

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

const WALLET_ACCOUNT_LABELS: Record<STWalletAccount, string> = {
  credit_card: 'Credit Card',
  debit_card: 'Debit Card',
  last: 'Last (Cash)',
};

const NullableNumInput: React.FC<{
  value: number | null;
  onChange: (n: number | null) => void;
  min?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}> = ({ value, onChange, min = 1, placeholder = 'Auto from table', disabled, className = '' }) => {
  const [text, setText] = useState<string>(value === null ? '' : String(value));
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) {
      setText(value === null ? '' : String(value));
    }
  }, [value]);
  return (
    <input
      type="text"
      inputMode="numeric"
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw !== '' && !/^\d+$/.test(raw)) return;
        setText(raw);
        if (raw === '') {
          onChange(null);
          return;
        }
        const parsed = parseInt(raw, 10);
        if (Number.isFinite(parsed) && parsed >= min) {
          onChange(parsed);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      onBlur={() => {
        focusedRef.current = false;
        const raw = text.trim();
        if (!raw) {
          setText('');
          if (value !== null) onChange(null);
          return;
        }
        const parsed = Math.max(min, parseInt(raw, 10) || min);
        setText(String(parsed));
        if (parsed !== value) onChange(parsed);
      }}
      className={className}
    />
  );
};

const SpaceTimeTabStrip: React.FC<{
  tabs: SpaceTimeTabSession[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onReorderTabs?: (fromTabId: string, toTabId: string, position: 'before' | 'after') => void;
}> = ({ tabs, activeTabId, onSelectTab, onCloseTab, onNewTab, onReorderTabs }) => {
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dropIndicator, setDropIndicator] = useState<{ tabId: string; position: 'before' | 'after' } | null>(null);

  useEffect(() => {
    if (!confirmCloseId) return;
    const t = window.setTimeout(() => setConfirmCloseId(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmCloseId]);

  return (
    <div
      className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 flex items-center gap-1 overflow-x-auto"
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDropIndicator(null);
        }
      }}
    >
      {tabs.map((tab) => {
        const isActive = tab.tabId === activeTabId;
        const displayName = tab.character.name.trim() || 'Untitled Operative';
        const isConfirming = confirmCloseId === tab.tabId;
        const isDragging = dragTabId === tab.tabId;
        const isDropBefore = dropIndicator?.tabId === tab.tabId && dropIndicator.position === 'before';
        const isDropAfter = dropIndicator?.tabId === tab.tabId && dropIndicator.position === 'after';

        return (
          <div
            key={tab.tabId}
            draggable={Boolean(onReorderTabs && tabs.length > 1)}
            onDragStart={(e) => {
              if (!onReorderTabs || tabs.length <= 1) return;
              setDragTabId(tab.tabId);
              e.dataTransfer.effectAllowed = 'move';
              try {
                e.dataTransfer.setData('text/plain', tab.tabId);
              } catch {
                // ignore
              }
            }}
            onDragOver={(e) => {
              if (!onReorderTabs || !dragTabId || dragTabId === tab.tabId) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              const rect = e.currentTarget.getBoundingClientRect();
              const pos: 'before' | 'after' = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
              setDropIndicator((prev) =>
                prev && prev.tabId === tab.tabId && prev.position === pos ? prev : { tabId: tab.tabId, position: pos }
              );
            }}
            onDrop={(e) => {
              e.preventDefault();
              const fromId = dragTabId || e.dataTransfer.getData('text/plain');
              if (onReorderTabs && fromId && fromId !== tab.tabId) {
                const rect = e.currentTarget.getBoundingClientRect();
                const pos: 'before' | 'after' = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
                onReorderTabs(fromId, tab.tabId, pos);
              }
              setDragTabId(null);
              setDropIndicator(null);
            }}
            onDragEnd={() => {
              setDragTabId(null);
              setDropIndicator(null);
            }}
            className={`group relative flex items-center gap-1.5 px-2.5 py-1 text-xs border shrink-0 max-w-[260px] transition-colors ${
              isActive
                ? 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--ink-main)] font-semibold border-b-2'
                : 'border-[var(--border-line)] bg-[var(--bg-canvas)]/70 text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-surface)]'
            } ${isDragging ? 'opacity-45' : ''} ${onReorderTabs && tabs.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''} ${
              isDropBefore ? 'border-l-[3px] border-l-[var(--accent)]' : ''
            } ${isDropAfter ? 'border-r-[3px] border-r-[var(--accent)]' : ''}`}
          >
            <button
              type="button"
              onClick={() => onSelectTab(tab.tabId)}
              className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
              title={`${displayName}${tab.dirty ? ' (Unsaved changes)' : ''} — Drag to reorder`}
            >
              {tab.character.locked && <Lock className="w-3 h-3 text-[var(--ink-muted)] shrink-0" />}
              <span className="truncate">{displayName}</span>
              {tab.dirty && (
                <span className="text-[var(--accent)] font-bold shrink-0" title="Unsaved changes in this tab">
                  *
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (tab.dirty && !isConfirming) {
                  setConfirmCloseId(tab.tabId);
                  return;
                }
                setConfirmCloseId(null);
                onCloseTab(tab.tabId);
              }}
              aria-label={`Close tab ${displayName}`}
              title={isConfirming ? 'Click again to discard unsaved changes and close tab' : 'Close tab'}
              className={`ml-0.5 px-1 text-[10px] cursor-pointer shrink-0 transition-colors ${
                isConfirming
                  ? 'bg-[var(--danger)] text-white font-semibold'
                  : 'text-[var(--ink-muted)] hover:text-[var(--danger)]'
              }`}
            >
              {isConfirming ? 'Close?' : '×'}
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={onNewTab}
        title="Open a new blank SpaceTime / TimeLords tab"
        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer shrink-0"
      >
        <Plus className="w-3 h-3" />
        <span>New</span>
      </button>
    </div>
  );
};

export const SpaceTimeSheetView: React.FC<SpaceTimeSheetViewProps> = ({
  character,
  onChangeCharacter,
  stTabs,
  activeStTabId,
  onSelectStTab,
  onNewStTab,
  onCloseStTab,
  onReorderStTabs,
  onUpdateStTabCharacter,
  onOpenRecordInTab,
  onMarkSaved,
  savedBuilds,
  corpsCharacter,
  savedCorpsCharacters,
  onConvertToCorps,
  onSendItemToCorps,
  onNotify,
  isSignedIn = false,
  cloudSavedRecords = [],
  cloudSaving = false,
  cloudSaveStatus = '',
  cloudSaveIsError = false,
  onSaveToCloud,
  onDeleteCloudRecord,
  onRequestSignIn,
  savedEabaRecords = [],
  onSaveEabaCharacter,
  onDeleteEabaRecord,
  activePartyMembers = [],
  activePartyCode = null,
  activePartyName = '',
  activePartyStash = [],
  activePartySplitPurchases = [],
  activeStRecordId = null,
  onApplySpaceTimeWalletTx,
  currentUserUid = null,
  onSendPartyDamageRequest,
}) => {
  const [subTab, setSubTab] = useState<STSubTab>('sheet');
  const [playSubMode, setPlaySubMode] = useState<STPlaySubMode>('combat');
  const [walletOpen, setWalletOpen] = useState<boolean>(false);
  const [equipDropZone, setEquipDropZone] = useState<'equipped' | 'stowed' | null>(null);
  const [savedRecords, setSavedRecords] = useState<SavedSpaceTimeRecord[]>(() =>
    loadLocalSpaceTimeChars()
  );
  const [saving, setSaving] = useState(false);
  const [photoFitMode, setPhotoFitMode] = useStickyPortraitFitMode();
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  // Skill catalog picker, folding, sorting & drag-to-reorder state
  const [skillCatalogOpen, setSkillCatalogOpen] = useState(false);
  const [skillCatalogSearch, setSkillCatalogSearch] = useState('');
  const [skillCatalogCatFilter, setSkillCatalogCatFilter] = useState<'all' | STSkillCategory>('all');
  const [skillCatalogSourceFilter, setSkillCatalogSourceFilter] = useState<'active' | 'all'>('active');
  const [skillSort, setSkillSort] = useState<'custom' | 'name' | 'level' | 'cost' | 'attr'>('custom');
  const [collapsedSkillIds, setCollapsedSkillIds] = useState<Record<string, boolean>>({});
  const [dragSkillId, setDragSkillId] = useState<string | null>(null);
  const [dragOverSkillId, setDragOverSkillId] = useState<string | null>(null);
  const [derivedSkillsOpen, setDerivedSkillsOpen] = useState(false);

  // Bottom Notes collapsible sections & dock
  const [impairmentsOpen, setImpairmentsOpen] = useState(false);
  const [psionicsOpen, setPsionicsOpen] = useState(false);
  const [journalContactsOpen, setJournalContactsOpen] = useState(false);
  const [equipDockTab, setEquipDockTab] = useState<'forge' | 'catalog' | 'corps' | 'custom'>('forge');
  const [equipDockSearch, setEquipDockSearch] = useState('');

  // Quick-Roll UMC bar, Roll Log drawer, Checkpoints, Loadout Presets, Journal, Contacts, Hazard Bridge & Print Dossier
  const [quickRollUmcMod, setQuickRollUmcMod] = useState<number>(0);
  const [quickRollNonCombat, setQuickRollNonCombat] = useState<boolean>(false);
  const [applyNativeTlPenalty, setApplyNativeTlPenalty] = useState<boolean>(true);
  const [rollDrawerOpen, setRollDrawerOpen] = useState<boolean>(false);
  const [checkpointsOpen, setCheckpointsOpen] = useState<boolean>(false);
  const [snapshotNameDraft, setSnapshotNameDraft] = useState<string>('');
  const [loadoutNameDraft, setLoadoutNameDraft] = useState<string>('');
  const [sessionTitleDraft, setSessionTitleDraft] = useState<string>('');
  const [sessionNoteDraft, setSessionNoteDraft] = useState<string>('');
  const [contactNameDraft, setContactNameDraft] = useState<string>('');
  const [contactRoleDraft, setContactRoleDraft] = useState<string>('');
  const [contactEraDraft, setContactEraDraft] = useState<string>('');
  const [contactRelDraft, setContactRelDraft] = useState<STContactEntry['relation']>('contact');
  const [contactNotesDraft, setContactNotesDraft] = useState<string>('');
  const [pendingHazardHit, setPendingHazardHit] = useState<STHazardDamageResult | null>(null);
  const [printDossierOpen, setPrintDossierOpen] = useState<boolean>(false);

  // Modals: Campaign/GM Settings, Debug JSON, and System Converter (SpaceTime/TimeLords -> EABA)
  const [gmSettingsOpen, setGmSettingsOpen] = useState(false);
  const [converterModalOpen, setConverterModalOpen] = useState(false);
  const [debugModalOpen, setDebugModalOpen] = useState(false);
  const [debugPreviewMode, setDebugPreviewMode] = useState<'raw' | 'snapshot'>('snapshot');
  const [debugPasteText, setDebugPasteText] = useState('');
  const [debugError, setDebugError] = useState('');
  const [debugSuccess, setDebugSuccess] = useState('');

  // Wallet & Credit Transaction state
  const [walletKind, setWalletKind] = useState<'income' | 'spend' | 'launder' | 'transfer'>('income');
  const [walletAccount, setWalletAccount] = useState<STWalletAccount>('credit_card');
  const [walletTargetAccount, setWalletTargetAccount] = useState<STWalletAccount>('debit_card');
  const [walletAmount, setWalletAmount] = useState<number>(500);
  const [walletNote, setWalletNote] = useState<string>('');
  const [buyPaymentMode, setBuyPaymentMode] = useState<'creation' | STWalletAccount>('creation');

  // Photo gallery state (exact CORPS parity: drag+drop files/URLs, video, reorder, permanent URL copies)
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const internalGalleryDragRef = useRef(false);
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');
  const [photoCaptionInput, setPhotoCaptionInput] = useState('');
  const [showMediaUploader, setShowMediaUploader] = useState(false);
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoUploadProgress, setPhotoUploadProgress] = useState('');
  const [videoMuted, setVideoMuted] = useState(true);
  const [photoActionDone, setPhotoActionDone] = useState('');
  const [pendingDeletePhotoIdx, setPendingDeletePhotoIdx] = useState<number | null>(null);
  const [pendingDeleteRecordId, setPendingDeleteRecordId] = useState<string | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string>('');
  const [discordModalOpen, setDiscordModalOpen] = useState(false);
  const [discordMode, setDiscordMode] = useState<SpaceTimeDiscordMode>('full_pretty');

  // Quick Sheet Roll log state
  const [rollLogs, setRollLogs] = useState<RollLogEntry[]>([]);
  const [traitModModalId, setTraitModModalId] = useState<string | null>(null);
  const [traitCatalogOpen, setTraitCatalogOpen] = useState(false);
  const [traitSearch, setTraitSearch] = useState('');
  const [traitCatFilter, setTraitCatFilter] = useState<'all' | STDisadCategory>('all');
  const [traitSourceFilter, setTraitSourceFilter] = useState<'active' | 'all' | 'spacetime' | 'timelords'>('active');
  const [traitPoolOverride, setTraitPoolOverride] = useState<'auto' | STPoolType>('auto');
  const [dragTrait, setDragTrait] = useState<STTraitCatalogEntry | null>(null);
  const [traitDropOver, setTraitDropOver] = useState(false);
  const [customAttrMaxKey, setCustomAttrMaxKey] = useState<STAttrKey>('STR');
  const [customAttrMaxCap, setCustomAttrMaxCap] = useState<number>(15);

  // Custom item quick-add state
  const [customKind, setCustomKind] = useState<'ranged' | 'hth' | 'armor' | 'gear' | 'enh'>('gear');
  const [customName, setCustomName] = useState('');
  const [customCost, setCustomCost] = useState(100);
  const [customMass, setCustomMass] = useState(1);
  const [customDv, setCustomDv] = useState(12);
  const [customAv, setCustomAv] = useState(8);

  const activeRuleset: 'spacetime' | 'timelords' =
    character.skillCostMode === 'timelords_2e' ? 'timelords' : 'spacetime';
  const isTimeLords = activeRuleset === 'timelords';
  const nativeTl = character.techLevel ?? (isTimeLords ? 10 : 12);

  const getDisadCategoryCap = (cat: STDisadCategory): number | null => {
    if (cat === 'advantage' || cat === 'other') return null;
    if (cat === 'weight') return 10;
    if (cat === 'attr_max') return isTimeLords ? 10 : 20;
    if (cat === 'friends') return 40;
    return 20;
  };

  const [sharedGearBusyId, setSharedGearBusyId] = useState<string | null>(null);
  const effectiveStCharId = activeStRecordId || character.id;

  const sharedPartyItems = useMemo(
    () => getSharedPartyStashItems(activePartyStash || []),
    [activePartyStash]
  );

  const sharedHeldMassKg = useMemo(
    () => getSharedHeldMassKg(activePartyStash || [], effectiveStCharId),
    [activePartyStash, effectiveStCharId]
  );

  const derived = useMemo(
    () =>
      calcSpaceTimeCharacter(
        character,
        sharedHeldMassKg > 0 ? { extraCarriedMassKg: sharedHeldMassKg } : undefined
      ),
    [character, sharedHeldMassKg]
  );
  const locked = Boolean(character.locked);

  const handleToggleHoldSharedItem = async (st: PartyStashItem, currentlyHeldByMe: boolean) => {
    if (!activePartyCode || !currentUserUid || locked) return;
    if (!effectiveStCharId) {
      onNotify('Save this SpaceTime character first so party holder sync can track who is carrying it.');
      return;
    }
    setSharedGearBusyId(st.id);
    try {
      const nextJson = withPartySharedMeta(st.itemJson, {
        sharedAcrossParty: true,
        holderCharId: currentlyHeldByMe ? undefined : effectiveStCharId,
        holderCharName: currentlyHeldByMe ? undefined : character.name || 'Operative',
        holderUid: currentlyHeldByMe ? undefined : currentUserUid,
        holderSystem: currentlyHeldByMe ? undefined : 'spacetime',
      });
      await updatePartyStashItem(activePartyCode, st.id, { itemJson: nextJson });
      const totalMass = Math.round((Number(st.unitMassKg) || 0) * Math.max(1, st.qty || 1) * 100) / 100;
      onNotify(
        currentlyHeldByMe
          ? `Returned "${st.name}" to Party Stash (-${totalMass} kg).`
          : `Now holding shared item "${st.name}" (+${totalMass} kg added to encumbrance).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update shared item holder.');
    } finally {
      setSharedGearBusyId(null);
    }
  };

  const handlePayMySharedItemShare = async (
    sp: PartySplitPurchase,
    contrib: SplitContribution
  ) => {
    if (!activePartyCode || !currentUserUid || locked) return;
    if (contrib.applied) return;
    setSharedGearBusyId(sp.id);
    try {
      const preferredAccount: STWalletAccount =
        derived.walletBalances.debit_card >= contrib.amountCr
          ? 'debit_card'
          : derived.walletBalances.credit_card >= contrib.amountCr
            ? 'credit_card'
            : derived.walletBalances.last >= contrib.amountCr
              ? 'last'
              : 'debit_card';
      const tx: STWalletTx = {
        id: makeStId('wtx'),
        date: new Date().toISOString().slice(0, 10),
        kind: 'spend',
        account: preferredAccount,
        amountCr: Math.abs(contrib.amountCr),
        netCr: Math.abs(contrib.amountCr),
        lossCr: 0,
        note: `Party Split: ${sp.itemName}`,
      };
      if (onApplySpaceTimeWalletTx) {
        onApplySpaceTimeWalletTx(tx);
      } else {
        onChangeCharacter((prev) => ({
          ...prev,
          walletTxs: [tx, ...(prev.walletTxs || [])],
        }));
      }
      const contribs = parseSplitContributions(sp);
      const updatedContribs = contribs.map((c) =>
        c.charId === contrib.charId && c.uid === contrib.uid && c.source === contrib.source
          ? { ...c, applied: true }
          : c
      );
      const allPaid =
        updatedContribs.length > 0 && updatedContribs.every((c) => c.applied || c.amountCr <= 0);
      await updatePartySplitPurchase(activePartyCode, sp.id, {
        contributions: updatedContribs,
        status: allPaid ? 'settled' : sp.status,
      });
      onNotify(`Paid your ${contrib.amountCr.toLocaleString()} Cr share for "${sp.itemName}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setSharedGearBusyId(null);
    }
  };

  const handlePayMyMonthlyUpkeepShare = async (
    st: PartyStashItem,
    share: PartyMonthlyShareEntry,
    cycle: number
  ) => {
    if (!activePartyCode || !currentUserUid || locked) return;
    if (share.source === 'party_credits') return;
    if ((share.paidCycle || 0) >= cycle) return;
    setSharedGearBusyId(st.id);
    try {
      const preferredAccount: STWalletAccount =
        derived.walletBalances.debit_card >= share.amountCr
          ? 'debit_card'
          : derived.walletBalances.credit_card >= share.amountCr
            ? 'credit_card'
            : derived.walletBalances.last >= share.amountCr
              ? 'last'
              : 'debit_card';
      const tx: STWalletTx = {
        id: makeStId('wtx'),
        date: new Date().toISOString().slice(0, 10),
        kind: 'spend',
        account: preferredAccount,
        amountCr: Math.abs(share.amountCr),
        netCr: Math.abs(share.amountCr),
        lossCr: 0,
        note: `Monthly Upkeep: ${st.name} (Month #${cycle})`,
      };
      if (onApplySpaceTimeWalletTx) {
        onApplySpaceTimeWalletTx(tx);
      } else {
        onChangeCharacter((prev) => ({
          ...prev,
          walletTxs: [tx, ...(prev.walletTxs || [])],
        }));
      }
      const meta = parsePartySharedMeta(st);
      const nextShares = (meta.monthlyShares || []).map((s) =>
        s.charId === share.charId && s.uid === share.uid && s.source === share.source
          ? { ...s, paidCycle: cycle }
          : s
      );
      const nextJson = withPartySharedMeta(st.itemJson, {
        sharedAcrossParty: true,
        monthlyCycle: cycle,
        monthlyShares: nextShares,
      });
      await updatePartyStashItem(activePartyCode, st.id, { itemJson: nextJson });
      onNotify(`Paid Month #${cycle} upkeep (${share.amountCr.toLocaleString()} Cr) for "${st.name}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not record monthly upkeep payment.');
    } finally {
      setSharedGearBusyId(null);
    }
  };

  const filteredTraitCatalog = useMemo(() => {
    const q = traitSearch.trim().toLowerCase();
    return ST_TRAITS_CATALOG.filter((entry) => {
      if (traitCatFilter !== 'all' && entry.category !== traitCatFilter) return false;
      if (traitSourceFilter === 'active') {
        if (entry.source !== 'both' && entry.source !== activeRuleset) return false;
      } else if (traitSourceFilter !== 'all') {
        if (entry.source !== 'both' && entry.source !== traitSourceFilter) return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.pageRef.toLowerCase().includes(q) ||
        ST_DISAD_CATEGORY_INFO[entry.category].label.toLowerCase().includes(q)
      );
    });
  }, [traitSearch, traitCatFilter, traitSourceFilter, activeRuleset]);

  const handleAddCatalogTrait = (entry: STTraitCatalogEntry) => {
    const chosenPool: STPoolType = entry.apOnly
      ? 'A'
      : traitPoolOverride === 'auto'
        ? entry.defaultPool
        : traitPoolOverride;

    // Illiterate (ST p. 37) syncs directly with character.illiterate / illiteratePool
    if (entry.togglesIlliterate) {
      updateChar((p) => {
        const nextIllit = !p.illiterate;
        onNotify(
          nextIllit
            ? `Enabled Illiterate (ST p. 37 — refunds 50% of level-14 base language into ${
                chosenPool === 'A' ? 'AP' : 'SP'
              }).`
            : 'Cleared Illiterate disadvantage.'
        );
        return {
          ...p,
          illiterate: nextIllit,
          illiteratePool: chosenPool,
        };
      });
      return;
    }

    // Weight catalog traits directly control the Weight box (weightMod / weightPool) so actual kg,
    // Body/Bruise Points, and permanent encumbrance update without double-counting points.
    if (entry.weightShiftCols !== undefined) {
      const targetShift = entry.weightShiftCols;
      updateChar((p) => {
        const currentShift = Math.max(-2, Math.min(2, Math.round(p.weightMod || 0)));
        if (currentShift === targetShift && p.weightPool === chosenPool) {
          onNotify(`Cleared Weight Disadvantage "${entry.name}" (reset Weight to 0 / Std).`);
          return { ...p, weightMod: 0, customWeightKg: null };
        }
        onNotify(
          `Set Weight Disadvantage to "${entry.name}" (+${Math.abs(targetShift) * 5} ${
            chosenPool === 'A' ? 'AP' : 'SP'
          } — synced with Weight box).`
        );
        return {
          ...p,
          weightMod: targetShift,
          weightPool: chosenPool,
          customWeightKg: null,
        };
      });
      return;
    }

    const mods =
      entry.modifiers && entry.modifiers.length > 0
        ? entry.modifiers.map((m) => ({
            id: makeStId('tmod'),
            target: m.target,
            delta: m.delta,
            ...(m.customLabel ? { customLabel: m.customLabel } : {}),
          }))
        : undefined;

    // Paired AP + SP entry (e.g. TimeLords 2e Age, TL p. 39: +4 AP & +30 SP per year over 16)
    if (entry.pairedSpValue !== undefined) {
      updateChar((p) => {
        const apRow = {
          id: makeStId('tr'),
          name: `${entry.name} [AP]`,
          value: entry.defaultValue,
          pool: 'A' as STPoolType,
          category: entry.category,
          note: entry.summary,
          ...(mods ? { modifiers: mods } : {}),
          ...(entry.highlightColor ? { highlightColor: entry.highlightColor } : {}),
        };
        const spRow = {
          id: makeStId('tr'),
          name: `${entry.name} [SP]`,
          value: entry.pairedSpValue!,
          pool: 'S' as STPoolType,
          category: entry.category,
          note: entry.summary,
          ...(entry.highlightColor ? { highlightColor: entry.highlightColor } : {}),
        };
        const apStr = entry.defaultValue > 0 ? `+${entry.defaultValue}` : `${entry.defaultValue}`;
        const spStr = entry.pairedSpValue! > 0 ? `+${entry.pairedSpValue}` : `${entry.pairedSpValue}`;
        onNotify(`Added "${entry.name}" (${apStr} AP & ${spStr} SP).`);
        return { ...p, traits: [...p.traits, apRow, spRow] };
      });
      return;
    }

    updateChar((p) => {
      const nextTraits = [
        ...p.traits,
        {
          id: makeStId('tr'),
          name: entry.name,
          value: entry.defaultValue,
          pool: chosenPool,
          category: entry.category,
          note: entry.summary,
          ...(mods ? { modifiers: mods } : {}),
          ...(entry.highlightColor ? { highlightColor: entry.highlightColor } : {}),
        },
      ];
      const cap = getDisadCategoryCap(entry.category);
      if (entry.defaultValue < 0 && cap !== null) {
        const weightBase = entry.category === 'weight' ? Math.abs(p.weightMod || 0) * 5 : 0;
        const sumCat =
          weightBase +
          nextTraits
            .filter((x) => (x.category || 'other') === entry.category && x.value < 0)
            .reduce((acc, x) => acc + Math.abs(x.value), 0);
        if (sumCat > cap) {
          onNotify(
            `Added "${entry.name}" — Warning: ${ST_DISAD_CATEGORY_INFO[entry.category].label} now totals ${sumCat} pts (cap is ${cap} AP/SP).`
          );
          return { ...p, traits: nextTraits };
        }
      }
      const valStr = entry.defaultValue > 0 ? `+${entry.defaultValue}` : `${entry.defaultValue}`;
      onNotify(
        `Added "${entry.name}" (${valStr} ${chosenPool === 'A' ? 'AP' : 'SP'}${entry.apOnly ? ' — AP ONLY' : ''}).`
      );
      return { ...p, traits: nextTraits };
    });
  };

  const handleAddCustomAttrMax = () => {
    const minCap = isTimeLords ? 10 : 10;
    const cap = Math.max(minCap, Math.min(19, Math.round(customAttrMaxCap)));
    const pts = -((20 - cap) * 2); // ST p. 22 / TL p. 39: +2 AP/SP per point below normal human max of 20
    const attrMaxCap = isTimeLords ? 10 : 20;
    const chosenPool: STPoolType = traitPoolOverride === 'auto' ? 'A' : traitPoolOverride;
    const name = `${customAttrMaxKey} Maximum ${cap}`;
    updateChar((p) => {
      const nextTraits = [
        ...p.traits,
        {
          id: makeStId('tr'),
          name,
          value: pts,
          pool: chosenPool,
          category: 'attr_max' as STDisadCategory,
          note: `${isTimeLords ? 'TL p. 39' : 'ST p. 22'}: +2 AP/SP per −1 below normal max 20 (${customAttrMaxKey} cannot exceed ${cap}, also caps augmented max; cap ${attrMaxCap} AP/SP).`,
        },
      ];
      const sumCat = nextTraits
        .filter((x) => (x.category || 'other') === 'attr_max' && x.value < 0)
        .reduce((acc, x) => acc + Math.abs(x.value), 0);
      const curBase = p.attrs[customAttrMaxKey]?.base ?? 10;
      const curAug = curBase + (p.attrs[customAttrMaxKey]?.adj ?? 0);
      if (curBase > cap || curAug > cap) {
        onNotify(
          `Added "${name}" (${pts} ${chosenPool === 'A' ? 'AP' : 'SP'}) — Note: current ${customAttrMaxKey} is ${curBase}${curAug !== curBase ? ` (aug ${curAug})` : ''} (exceeds max ${cap}).`
        );
      } else if (sumCat > attrMaxCap) {
        onNotify(
          `Added "${name}" — Warning: Attribute Maximums now total ${sumCat} pts (${isTimeLords ? 'TimeLords 2E' : 'SpaceTime'} cap is ${attrMaxCap} AP/SP).`
        );
      } else {
        onNotify(`Added "${name}" (${pts} ${chosenPool === 'A' ? 'AP' : 'SP'}).`);
      }
      return { ...p, traits: nextTraits };
    });
  };

  // Guarded character mutator that warns when locked
  const updateChar = (updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter, allowWhenLocked = false) => {
    if (locked && !allowWhenLocked) {
      onNotify(`"${character.name || 'Character'}" is locked. Click Unlock to edit character creation fields.`);
      return;
    }
    onChangeCharacter(updater);
  };

  const stUndo = useSheetUndoAndCheckpoints<SpaceTimeCharacter>({
    sheetKey: `st:${character.id}`,
    currentData: character,
    onRestoreData: (next) => onChangeCharacter(() => next),
    summarize: (ch) => `STA loss ${ch.staminaLoss || 0} · ${(ch.skills || []).length} skills`,
    onNotify,
  });

  const showTempCopied = (tag: string, msg: string) => {
    setCopiedBanner(tag);
    onNotify(msg);
    setTimeout(() => setCopiedBanner((c) => (c === tag ? '' : c)), 1800);
  };

  // ── SAVE / LOAD / IMPORT / EXPORT / DEBUG JSON ─────────────────────────────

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
      onMarkSaved?.(rec.id, 'local');
      onNotify(`Saved "${rec.name}" to SpaceTime roster.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save SpaceTime character.');
    } finally {
      setSaving(false);
    }
  };

  const handleLoadRecord = async (rec: SavedSpaceTimeRecord & { storage?: 'cloud' | 'local' }) => {
    try {
      const cloudScope =
        rec.storage === 'cloud' && currentUserUid
          ? ({ kind: 'user', uid: currentUserUid, charId: rec.id } as const)
          : undefined;
      const hydrated = await hydrateSpaceTimePayload(rec.payloadJson, cloudScope);
      const parsed = normalizeSpaceTimeCharacter(JSON.parse(hydrated));
      if (onOpenRecordInTab) {
        onOpenRecordInTab(parsed, rec.id, rec.storage || 'local');
      } else {
        onChangeCharacter(parsed);
      }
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
      const candidate =
        parsed && typeof parsed === 'object' && parsed.character && typeof parsed.character === 'object'
          ? parsed.character
          : parsed;
      if (candidate && candidate.attrs && 'AGL' in candidate.attrs && !('DEX' in candidate.attrs)) {
        const { character: converted, report } = convertCorpsToSpaceTime(candidate as CorpsCharacter);
        onChangeCharacter(converted);
        onNotify(`Imported & converted CORPS JSON "${converted.name}" (${report.length} rules applied).`);
        return;
      }
      const normalized = normalizeSpaceTimeCharacter(candidate);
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

  const handleCopyDebugJson = async (mode: 'raw' | 'snapshot') => {
    try {
      const payload =
        mode === 'raw'
          ? JSON.stringify(character, null, 2)
          : JSON.stringify(buildSpaceTimeDebugSnapshot(character), null, 2);
      await navigator.clipboard.writeText(payload);
      showTempCopied(
        `debug_${mode}`,
        mode === 'raw' ? 'Copied raw character JSON.' : 'Copied full debug snapshot JSON.'
      );
    } catch {
      onNotify('Clipboard copy failed in this browser context.');
    }
  };

  const handleValidateAndApplyDebugJson = () => {
    setDebugError('');
    setDebugSuccess('');
    const rawText = debugPasteText.trim();
    if (!rawText) {
      setDebugError('Paste a SpaceTime character JSON or Debug Snapshot first.');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      setDebugError(`JSON syntax error: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setDebugError('Root JSON value must be an object.');
      return;
    }
    const obj = parsed as Record<string, unknown>;
    const candidate =
      obj.character && typeof obj.character === 'object' && !Array.isArray(obj.character)
        ? (obj.character as Record<string, unknown>)
        : obj;

    if (
      candidate.attrs &&
      typeof candidate.attrs === 'object' &&
      'AGL' in (candidate.attrs as Record<string, unknown>) &&
      !('DEX' in (candidate.attrs as Record<string, unknown>))
    ) {
      const { character: converted, report } = convertCorpsToSpaceTime(candidate as unknown as CorpsCharacter);
      onChangeCharacter(converted);
      setDebugSuccess(`Detected CORPS JSON and converted "${converted.name}" (${report.length} rules applied).`);
      onNotify(`Converted CORPS JSON into SpaceTime sheet "${converted.name}".`);
      return;
    }

    const hasRecognizedField =
      'attrs' in candidate ||
      'skills' in candidate ||
      'name' in candidate ||
      'system' in candidate;
    if (!hasRecognizedField) {
      setDebugError('Schema error: Missing SpaceTime character fields (expected at least attrs, skills, or name).');
      return;
    }
    if (candidate.attrs !== undefined && (typeof candidate.attrs !== 'object' || candidate.attrs === null || Array.isArray(candidate.attrs))) {
      setDebugError('Schema error: "attrs" must be an object keyed by SpaceTime attributes (STR, DEX, CON, INT, WIL, BRV, PER, APP, STA, POW).');
      return;
    }
    if (candidate.skills !== undefined && !Array.isArray(candidate.skills)) {
      setDebugError('Schema error: "skills" must be an array.');
      return;
    }

    const normalized = normalizeSpaceTimeCharacter(candidate as Partial<SpaceTimeCharacter> & Record<string, unknown>);
    onChangeCharacter(normalized);
    setDebugSuccess(`Validated, migrated, and loaded "${normalized.name}" (${normalized.skills.length} skills).`);
    onNotify(`Applied SpaceTime JSON for "${normalized.name}".`);
  };

  // ── WALLET TRANSACTION HANDLER ─────────────────────────────────────────────

  const handleRecordWalletTx = () => {
    const gross = Math.max(0, Math.round(Number(walletAmount) || 0));
    if (gross <= 0) {
      onNotify('Enter a positive Credit amount.');
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    let tx: STWalletTx;
    if (walletKind === 'launder') {
      const src: STWalletAccount = walletAccount === 'last' ? 'credit_card' : walletAccount;
      const net = Math.floor(gross * 0.5);
      const loss = gross - net;
      tx = {
        id: makeStId('tx'),
        date: today,
        kind: 'launder',
        account: src,
        targetAccount: 'last',
        amountCr: gross,
        netCr: net,
        lossCr: loss,
        note: walletNote.trim() || `Laundered ${WALLET_ACCOUNT_LABELS[src]} → Last (50% fee)`,
      };
    } else if (walletKind === 'transfer') {
      if (walletTargetAccount === walletAccount) {
        onNotify('Pick two different accounts for a transfer.');
        return;
      }
      if (walletTargetAccount === 'last') {
        const net = Math.floor(gross * 0.5);
        tx = {
          id: makeStId('tx'),
          date: today,
          kind: 'launder',
          account: walletAccount,
          targetAccount: 'last',
          amountCr: gross,
          netCr: net,
          lossCr: gross - net,
          note: walletNote.trim() || `Laundered ${WALLET_ACCOUNT_LABELS[walletAccount]} → Last (50% loss)`,
        };
      } else {
        tx = {
          id: makeStId('tx'),
          date: today,
          kind: 'transfer',
          account: walletAccount,
          targetAccount: walletTargetAccount,
          amountCr: gross,
          netCr: gross,
          lossCr: 0,
          note: walletNote.trim() || `Transfer ${WALLET_ACCOUNT_LABELS[walletAccount]} → ${WALLET_ACCOUNT_LABELS[walletTargetAccount]}`,
        };
      }
    } else if (walletKind === 'income') {
      tx = {
        id: makeStId('tx'),
        date: today,
        kind: 'income',
        account: walletAccount,
        amountCr: gross,
        netCr: gross,
        lossCr: 0,
        note: walletNote.trim() || 'Income / Loot',
      };
    } else {
      tx = {
        id: makeStId('tx'),
        date: today,
        kind: 'spend',
        account: walletAccount,
        amountCr: gross,
        netCr: gross,
        lossCr: 0,
        note: walletNote.trim() || 'Expense',
      };
    }

    updateChar((prev) => ({
      ...prev,
      walletTxs: [tx, ...(prev.walletTxs || [])],
    }), true);
    setWalletNote('');
    onNotify(
      tx.kind === 'launder'
        ? `Laundered ${tx.amountCr.toLocaleString()} Cr → +${tx.netCr.toLocaleString()} Cr Last (−${tx.lossCr.toLocaleString()} Cr fee).`
        : `Recorded ${tx.kind} (${tx.amountCr.toLocaleString()} Cr on ${WALLET_ACCOUNT_LABELS[tx.account]}).`
    );
  };

  /** Helper to create an optional wallet 'buy' tx when purchasing gear during play or creation */
  const makeBuyTxIfNeeded = (itemName: string, costCr: number): STWalletTx | null => {
    if (buyPaymentMode === 'creation') return null;
    const cost = Math.max(0, Math.round(Number(costCr) || 0));
    return {
      id: makeStId('tx'),
      date: new Date().toISOString().slice(0, 10),
      kind: 'buy',
      account: buyPaymentMode,
      amountCr: cost,
      netCr: cost,
      lossCr: 0,
      note: `Bought ${itemName}`,
    };
  };

  // ── PHOTO GALLERY HANDLERS (EXACT CORPS PARITY: DRAG+DROP FILES/URLS, VIDEO, REORDER, PERMANENT URL COPIES) ─

  const validPhotos = character.photos || [];
  const activePhotoIdx = Math.max(0, Math.min(character.activePhotoIdx || 0, Math.max(0, validPhotos.length - 1)));
  const activePhoto = validPhotos[activePhotoIdx] || null;

  const isVideoMediaItem = (item: CharPhoto | null | undefined): boolean => {
    if (!item) return false;
    if (item.mediaType === 'video') return true;
    const d = item.imageData || '';
    return d.startsWith('data:video/') || /\.(mp4|webm|mov|ogg)(\?|$)/i.test(d);
  };

  const flashPhotoAction = (msg: string) => {
    setPhotoActionDone(msg);
    setTimeout(() => setPhotoActionDone((cur) => (cur === msg ? '' : cur)), 2000);
  };

  const processPhotoFiles = async (files: File[]) => {
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add pictures.`);
      return;
    }
    setPhotoError('');
    const mediaFiles = files.filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    if (!mediaFiles.length) {
      setPhotoError('Please choose image, GIF, or video files (PNG, JPG, WebP, GIF, MP4, WebM).');
      return;
    }
    const added: CharPhoto[] = [];
    const errors: string[] = [];
    try {
      for (let i = 0; i < mediaFiles.length; i++) {
        const f = mediaFiles[i];
        setPhotoUploadProgress(mediaFiles.length > 1 ? `Processing ${i + 1} / ${mediaFiles.length}…` : 'Processing media…');
        try {
          if (f.type.startsWith('video/')) {
            if (f.size > 560_000) {
              errors.push(`"${f.name}" is over 550 KB (use an https:// .mp4 or .webm URL for larger videos).`);
              continue;
            }
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.onerror = () => reject(new Error(`Could not read "${f.name}".`));
              reader.readAsDataURL(f);
            });
            if (dataUrl) {
              added.push({
                id: makeStId('ph'),
                imageData: dataUrl,
                caption: photoCaptionInput.trim() || f.name.replace(/\.[^.]+$/, ''),
                mediaType: 'video',
              });
            }
          } else {
            const dataUrl = await readImagePreservingGif(f, 380_000, 960);
            added.push({
              id: makeStId('ph'),
              imageData: dataUrl,
              caption: photoCaptionInput.trim() || f.name.replace(/\.[^.]+$/, ''),
              mediaType: 'image',
            });
          }
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Could not read "${f.name}".`);
        }
      }
      if (added.length > 0) {
        updateChar((prev) => ({
          ...prev,
          photos: [...(prev.photos || []), ...added],
          activePhotoIdx: (prev.photos || []).length,
        }));
        setPhotoCaptionInput('');
        onNotify(`Added ${added.length} media item${added.length > 1 ? 's' : ''}.`);
      }
      if (errors.length > 0) {
        setPhotoError(errors.length === 1 ? errors[0] : `${errors[0]} (+${errors.length - 1} more skipped)`);
      }
    } finally {
      setPhotoUploadProgress('');
    }
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setPhotoDragOver(false);
    if (internalGalleryDragRef.current) {
      internalGalleryDragRef.current = false;
      return;
    }
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add pictures.`);
      return;
    }
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) {
      await processPhotoFiles(files);
      return;
    }
    const rawDrop = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '';
    const firstUrl =
      rawDrop
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.startsWith('https://') || line.startsWith('http://')) || '';
    if (firstUrl) {
      setPhotoError('');
      setPhotoUploadProgress('Saving copy from dropped link…');
      try {
        const imported = await importImageUrlAsStoredMedia(firstUrl, {
          maxImageBytes: 380_000,
          maxGifBytes: 740_000,
          maxDim: 960,
          allowVideo: true,
        });
        const cleanCaption =
          imported.filename.replace(/\.[^.]+$/, '') ||
          (imported.mediaType === 'video' ? 'Dropped Video' : 'Dropped Image');
        updateChar((prev) => {
          if ((prev.photos || []).some((p) => p.imageData === imported.dataUrl)) return prev;
          return {
            ...prev,
            photos: [
              ...(prev.photos || []),
              {
                id: makeStId('ph'),
                imageData: imported.dataUrl,
                caption: cleanCaption,
                mediaType: imported.mediaType,
              },
            ],
            activePhotoIdx: (prev.photos || []).length,
          };
        });
        if (imported.notice) setPhotoError(imported.notice);
        onNotify('Saved permanent copy from dropped link.');
      } catch (err) {
        setPhotoError(err instanceof Error ? err.message : 'Could not copy image from that link.');
      } finally {
        setPhotoUploadProgress('');
      }
    }
  };

  const handleAddPhotoUrl = async () => {
    if (locked) {
      onNotify(`"${character.name}" is locked. Unlock to add pictures.`);
      return;
    }
    setPhotoError('');
    const url = photoUrlDraft.trim();
    if (!url) {
      setPhotoError('Enter a valid http:// or https:// image, GIF, or video URL.');
      return;
    }
    if (url.startsWith('data:image/') || url.startsWith('data:video/')) {
      updateChar((prev) => ({
        ...prev,
        photos: [
          ...(prev.photos || []),
          {
            id: makeStId('ph'),
            imageData: url,
            caption: photoCaptionInput.trim(),
            mediaType: url.startsWith('data:video/') ? 'video' : 'image',
          },
        ],
        activePhotoIdx: (prev.photos || []).length,
      }));
      setPhotoUrlDraft('');
      setPhotoCaptionInput('');
      return;
    }
    if (!url.startsWith('https://') && !url.startsWith('http://')) {
      setPhotoError('Please enter a valid http:// or https:// image, GIF, or video URL.');
      return;
    }
    setPhotoUploadProgress('Saving permanent copy from link…');
    try {
      const imported = await importImageUrlAsStoredMedia(url, {
        maxImageBytes: 380_000,
        maxGifBytes: 740_000,
        maxDim: 960,
        allowVideo: true,
      });
      const caption = photoCaptionInput.trim() || imported.filename.replace(/\.[^.]+$/, '');
      updateChar((prev) => ({
        ...prev,
        photos: [
          ...(prev.photos || []),
          {
            id: makeStId('ph'),
            imageData: imported.dataUrl,
            caption,
            mediaType: imported.mediaType,
          },
        ],
        activePhotoIdx: (prev.photos || []).length,
      }));
      setPhotoUrlDraft('');
      setPhotoCaptionInput('');
      if (imported.notice) setPhotoError(imported.notice);
      onNotify(imported.notice || 'Saved a permanent copy of that media.');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not save a copy from that image link.'
      );
    } finally {
      setPhotoUploadProgress('');
    }
  };

  const movePhoto = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= validPhotos.length) return;
    updateChar((prev) => {
      const list = [...(prev.photos || [])];
      const [item] = list.splice(idx, 1);
      list.splice(target, 0, item);
      return { ...prev, photos: list, activePhotoIdx: target };
    }, true);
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

  // ── 1D20 + UMC ROLLER (persisted to character.rollHistory) ────────────────

  const executeRoll = (
    label: string,
    baseVal: number,
    mod = 0,
    _category?: string,
    itemTl?: number
  ) => {
    const tlInfo =
      applyNativeTlPenalty && typeof itemTl === 'number'
        ? calcSpaceTimeTlPenalty(nativeTl, itemTl)
        : null;
    const tlPenalty = tlInfo?.isHigherTl ? tlInfo.rollPenalty : 0;
    const totalMod = mod + quickRollUmcMod + tlPenalty;
    const effectiveBase = quickRollNonCombat ? baseVal * 2 : baseVal;
    const target = Math.max(1, stApplyUmc(effectiveBase, totalMod));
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

    const tlTag = tlInfo?.isHigherTl ? ` [TL ${itemTl}>${nativeTl} (${tlPenalty})]` : '';
    const fullLabel = `${label}${quickRollNonCombat ? ' [2× NC]' : ''}${tlTag}`;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const id = makeStId('rl');
    const entry: RollLogEntry = {
      id,
      time: nowTime,
      label: fullLabel,
      roll,
      target,
      mod: totalMod,
      success,
      detail,
    };
    setRollLogs((prev) => [entry, ...prev].slice(0, 20));
    const persistedEntry: STRollHistoryEntry = {
      id,
      timestamp: nowTime.slice(0, 5),
      label: fullLabel,
      roll,
      target,
      margin,
      success,
      umcMod: totalMod,
      nonCombat: quickRollNonCombat,
      detail,
    };
    updateChar(
      (p) => ({
        ...p,
        rollHistory: [persistedEntry, ...(p.rollHistory || [])].slice(0, 50),
      }),
      true
    );
    onNotify(
      `${fullLabel}: Rolled ${roll} vs ≤${target} — ${detail}`
    );
  };

  // ── UNIFIED TIME ADVANCE, CHECKPOINTS, LOADOUT PRESETS, JOURNAL & CONTACTS ─

  const handleGlobalAdvanceTime = (minutes: number, restingSleep = false) => {
    let summaryOut = '';
    updateChar((prev) => {
      const res = advanceSpaceTimeGlobalTime(prev, derived, minutes, undefined, {
        advanceSurvival: restingSleep,
        restingSleep,
      });
      summaryOut = res.summary;
      return res.next;
    }, true);
    onNotify(summaryOut || `Advanced time by ${minutes}m.`);
  };

  const handleSaveCheckpoint = () => {
    const snap = createSpaceTimeSnapshot(
      character,
      snapshotNameDraft.trim() || `Checkpoint (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
    );
    updateChar(
      (p) => ({
        ...p,
        snapshots: [snap, ...(p.snapshots || [])].slice(0, 15),
      }),
      true
    );
    setSnapshotNameDraft('');
    onNotify(`Saved checkpoint "${snap.name}".`);
  };

  const handleRestoreCheckpoint = (snap: STCharSnapshot) => {
    updateChar((p) => restoreSpaceTimeSnapshot(p, snap), true);
    setCheckpointsOpen(false);
    onNotify(`Restored checkpoint "${snap.name}".`);
  };

  const handleDeleteCheckpoint = (snapId: string) => {
    updateChar(
      (p) => ({
        ...p,
        snapshots: (p.snapshots || []).filter((s) => s.id !== snapId),
      }),
      true
    );
  };

  const handleSaveLoadoutPreset = () => {
    const name = loadoutNameDraft.trim();
    if (!name) return;
    const carryMap: Record<string, STCarryState> = {};
    for (const w of character.rangedWeapons) carryMap[`ranged:${w.id}`] = getSTCarryState(w);
    for (const w of character.hthWeapons) carryMap[`hth:${w.id}`] = getSTCarryState(w);
    for (const a of character.armors) carryMap[`armor:${a.id}`] = getSTCarryState(a);
    for (const g of character.equipment) carryMap[`gear:${g.id}`] = getSTCarryState(g);
    const preset: STLoadoutPreset = {
      id: makeStId('ldo'),
      name,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      carryMap,
    };
    updateChar(
      (p) => ({
        ...p,
        loadoutPresets: [preset, ...(p.loadoutPresets || []).filter((x) => x.name.toLowerCase() !== name.toLowerCase())].slice(0, 12),
      }),
      true
    );
    setLoadoutNameDraft('');
    onNotify(`Saved loadout preset "${name}".`);
  };

  const handleApplyLoadoutPreset = (preset: STLoadoutPreset) => {
    updateChar(
      (p) => ({
        ...p,
        rangedWeapons: p.rangedWeapons.map((w) => {
          const st = preset.carryMap[`ranged:${w.id}`];
          return st ? { ...w, carryState: st, equipped: st === 'equipped' } : w;
        }),
        hthWeapons: p.hthWeapons.map((w) => {
          const st = preset.carryMap[`hth:${w.id}`];
          return st ? { ...w, carryState: st, equipped: st === 'equipped' } : w;
        }),
        armors: p.armors.map((a) => {
          const st = preset.carryMap[`armor:${a.id}`];
          return st ? { ...a, carryState: st, worn: st === 'equipped' } : a;
        }),
        equipment: p.equipment.map((g) => {
          const st = preset.carryMap[`gear:${g.id}`];
          return st ? { ...g, carryState: st, carried: st !== 'stowed' } : g;
        }),
      }),
      true
    );
    onNotify(`Applied loadout preset "${preset.name}".`);
  };

  const handleDeleteLoadoutPreset = (id: string) => {
    updateChar(
      (p) => ({
        ...p,
        loadoutPresets: (p.loadoutPresets || []).filter((x) => x.id !== id),
      }),
      true
    );
  };

  const handleReloadWeapon = (w: STRangedWeapon) => {
    const spare = w.spareMags || 0;
    const consumeSpare = spare > 0;
    updateChar(
      (p) => ({
        ...p,
        rangedWeapons: p.rangedWeapons.map((x) =>
          x.id === w.id
            ? {
                ...x,
                loaded: x.shots,
                spareMags: consumeSpare ? Math.max(0, (x.spareMags || 0) - 1) : x.spareMags || 0,
              }
            : x
        ),
      }),
      true
    );
    onNotify(
      consumeSpare
        ? `Reloaded ${w.name} (${w.shots}/${w.shots}) — 1 spare mag used (${spare - 1} left).`
        : `Reloaded ${w.name} (${w.shots}/${w.shots}).`
    );
  };

  const handleCycleWeaponStatus = (w: STRangedWeapon) => {
    const order: NonNullable<STRangedWeapon['weaponStatus']>[] = ['ready', 'jammed', 'damaged', 'broken'];
    const cur = w.weaponStatus || 'ready';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updateChar(
      (p) => ({
        ...p,
        rangedWeapons: p.rangedWeapons.map((x) => (x.id === w.id ? { ...x, weaponStatus: next } : x)),
      }),
      true
    );
  };

  const handleUnjamWeapon = (w: STRangedWeapon) => {
    const st = derived.rangedWeaponStats[w.id];
    const skLvl = st ? st.effectiveAttackSkill : derived.effectiveAttrs.DEX;
    const target = Math.max(1, stApplyUmc(skLvl, 0));
    const roll = Math.floor(Math.random() * 20) + 1;
    const ok = roll === 1 || (roll !== 20 && roll <= target);
    if (ok) {
      updateChar(
        (p) => ({
          ...p,
          rangedWeapons: p.rangedWeapons.map((x) => (x.id === w.id ? { ...x, weaponStatus: 'ready' } : x)),
        }),
        true
      );
      onNotify(`Unjammed ${w.name}! (Rolled ${roll} vs ≤${target})`);
    } else {
      onNotify(`Failed to unjam ${w.name} (Rolled ${roll} vs ≤${target}) — still jammed!`);
    }
  };

  const handleAddSessionNote = () => {
    const text = sessionNoteDraft.trim();
    if (!text) return;
    const entry: STSessionLogEntry = {
      id: makeStId('slog'),
      timestamp: new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      title: sessionTitleDraft.trim() || 'Session Entry',
      text,
    };
    updateChar(
      (p) => ({
        ...p,
        sessionLog: [entry, ...(p.sessionLog || [])].slice(0, 80),
      }),
      true
    );
    setSessionTitleDraft('');
    setSessionNoteDraft('');
  };

  const handleAddContact = () => {
    const name = contactNameDraft.trim();
    if (!name) return;
    const entry: STContactEntry = {
      id: makeStId('cnt'),
      name,
      role: contactRoleDraft.trim() || 'Contact',
      eraTl: contactEraDraft.trim() || '',
      relation: contactRelDraft,
      notes: contactNotesDraft.trim(),
    };
    updateChar(
      (p) => ({
        ...p,
        contacts: [...(p.contacts || []), entry],
      }),
      true
    );
    setContactNameDraft('');
    setContactRoleDraft('');
    setContactEraDraft('');
    setContactNotesDraft('');
  };

  const handlePrintDossier = () => {
    document.body.classList.add('st-printing-dossier');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('st-printing-dossier');
    }, 300);
  };

  // ── FILTERED SKILL CATALOG & FORGE BUILDS ──────────────────────────────────

  const skillCatalogCategories = useMemo(
    () => Array.from(new Set(ST_SKILL_CATALOG.map((s) => s.category))),
    []
  );

  const filteredSkillCatalog = useMemo(() => {
    const q = skillCatalogSearch.trim().toLowerCase();
    return ST_SKILL_CATALOG.filter((s) => {
      const res = resolveSkillForSystem(s, activeRuleset);
      if (skillCatalogSourceFilter === 'active' && !res.availableInSystem) return false;
      if (skillCatalogCatFilter !== 'all' && s.category !== skillCatalogCatFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.abbr.toLowerCase().includes(q) ||
        (res.abbr || '').toLowerCase().includes(q) ||
        (s.spacetime?.abbr || '').toLowerCase().includes(q) ||
        (s.timelords?.abbr || '').toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.pageRef.toLowerCase().includes(q) ||
        (res.attrs.length > 0 ? res.attrs.join('/') : 'no attr').toLowerCase().includes(q) ||
        (res.note || '').toLowerCase().includes(q)
      );
    });
  }, [skillCatalogSearch, skillCatalogCatFilter, skillCatalogSourceFilter, activeRuleset]);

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
    for (const w of character.hthWeapons) {
      const dvLbl =
        w.dvSecondary !== undefined
          ? `${w.dv}${w.dmgClass}/${w.dvSecondary}${w.dmgClassSecondary || w.dmgClass}`
          : `${w.dv}${w.dmgClass}`;
      list.push({ id: w.id, kind: 'hth', name: `${w.name} (${dvLbl})`, cost: w.costCr });
    }
    for (const a of character.armors) list.push({ id: a.id, kind: 'armor', name: `${a.name} (${a.avTotal}/${a.avBlunt})`, cost: a.costCr });
    for (const g of character.equipment) list.push({ id: g.id, kind: 'gear', name: g.name, cost: g.costCr });
    for (const e of character.enhancements) list.push({ id: e.id, kind: 'enh', name: `[Enh] ${e.name}`, cost: e.costCr });
    return list;
  }, [character.rangedWeapons, character.hthWeapons, character.armors, character.equipment, character.enhancements]);

  // Order skills: support sorting, collapse/expand specific skills, and drag-to-reorder custom order
  const { orderedSkills, childCountByParentId } = useMemo(() => {
    const all = character.skills || [];
    const parentList = all.filter((s) => !s.isSpecific);
    const parentIds = new Set(parentList.map((s) => s.id));
    const childrenByParent = new Map<string, STSkill[]>();
    const orphans: STSkill[] = [];
    for (const sk of all) {
      if (sk.isSpecific && sk.parentSkillId && parentIds.has(sk.parentSkillId)) {
        const arr = childrenByParent.get(sk.parentSkillId) || [];
        arr.push(sk);
        childrenByParent.set(sk.parentSkillId, arr);
      } else if (sk.isSpecific) {
        orphans.push(sk);
      }
    }

    const sortedParents = [...parentList];
    if (skillSort === 'name') {
      sortedParents.sort((a, b) => a.name.localeCompare(b.name));
    } else if (skillSort === 'level') {
      sortedParents.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    } else if (skillSort === 'cost') {
      sortedParents.sort(
        (a, b) =>
          (derived.skillBreakdown[b.id]?.spCost ?? 0) - (derived.skillBreakdown[a.id]?.spCost ?? 0) ||
          a.name.localeCompare(b.name)
      );
    } else if (skillSort === 'attr') {
      sortedParents.sort((a, b) => {
        const aa = getSkillGovAttrs(a).join('/');
        const bb = getSkillGovAttrs(b).join('/');
        return aa.localeCompare(bb) || a.name.localeCompare(b.name);
      });
    }

    const counts: Record<string, number> = {};
    const out: { skill: STSkill; parent: STSkill | null; childCount: number }[] = [];
    for (const sk of sortedParents) {
      const kids = childrenByParent.get(sk.id) || [];
      counts[sk.id] = kids.length;
      out.push({ skill: sk, parent: null, childCount: kids.length });
      if (kids.length > 0 && !collapsedSkillIds[sk.id]) {
        for (const kid of kids) out.push({ skill: kid, parent: sk, childCount: 0 });
      }
    }
    for (const orph of orphans) out.push({ skill: orph, parent: null, childCount: 0 });
    return { orderedSkills: out, childCountByParentId: counts };
  }, [character.skills, skillSort, collapsedSkillIds, derived.skillBreakdown]);

  const reorderParentSkills = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setSkillSort('custom');
    updateChar((prev) => {
      const all = prev.skills || [];
      const parents = all.filter((s) => !s.isSpecific);
      const fromIdx = parents.findIndex((s) => s.id === sourceId);
      const toIdx = parents.findIndex((s) => s.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const reorderedParents = [...parents];
      const [moved] = reorderedParents.splice(fromIdx, 1);
      reorderedParents.splice(toIdx, 0, moved);

      // Rebuild flat array keeping specific skills grouped directly after their parent
      const kidsByParent = new Map<string, STSkill[]>();
      const orphans: STSkill[] = [];
      const parentSet = new Set(reorderedParents.map((p) => p.id));
      for (const sk of all) {
        if (!sk.isSpecific) continue;
        if (sk.parentSkillId && parentSet.has(sk.parentSkillId)) {
          const arr = kidsByParent.get(sk.parentSkillId) || [];
          arr.push(sk);
          kidsByParent.set(sk.parentSkillId, arr);
        } else {
          orphans.push(sk);
        }
      }
      const nextSkills: STSkill[] = [];
      for (const p of reorderedParents) {
        nextSkills.push(p);
        const kids = kidsByParent.get(p.id);
        if (kids) nextSkills.push(...kids);
      }
      nextSkills.push(...orphans);
      return { ...prev, skills: nextSkills };
    });
  };

  const toggleNativeLanguageSkill = (skillId: string) => {
    updateChar((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) => {
        if (sk.id === skillId) {
          const nextNative = !sk.isFreeNative;
          return {
            ...sk,
            isFreeNative: nextNative,
            skillDiff: nextNative ? 0 : sk.skillDiff,
          };
        }
        // Only one language can be the Free Native Language at a time (SpaceTime p. 37)
        return sk.isFreeNative ? { ...sk, isFreeNative: false } : sk;
      }),
    }));
  };

  const isInCloud = useMemo(
    () => cloudSavedRecords.some((r) => r.id === character.id),
    [cloudSavedRecords, character.id]
  );

  const combinedRosterRecords = useMemo(() => {
    const map = new Map<string, SavedSpaceTimeRecord & { storage: 'cloud' | 'local'; inCloud?: boolean; inLocal?: boolean }>();
    for (const c of cloudSavedRecords) {
      map.set(c.id, { ...c, storage: 'cloud', inCloud: true, inLocal: false });
    }
    for (const l of savedRecords) {
      const existing = map.get(l.id);
      if (existing) {
        // Keep the Cloud document authoritative so stale/clock-skewed local browser copies never roll back Cloud sheets
        map.set(l.id, {
          ...existing,
          storage: 'cloud',
          inCloud: true,
          inLocal: true,
        });
      } else {
        map.set(l.id, { ...l, storage: 'local', inCloud: false, inLocal: true });
      }
    }
    return [...map.values()].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [cloudSavedRecords, savedRecords]);

  // Build deduplicated list of other SpaceTime / TimeLords characters for "Deal Damage (To Target)"
  const damageTargetCharacters = useMemo<STTargetCharacterOption[]>(() => {
    const seenIds = new Set<string>();
    const list: STTargetCharacterOption[] = [];
    for (const t of stTabs || []) {
      if (t.tabId === activeStTabId) continue;
      const cid = t.character.id || t.tabId;
      seenIds.add(cid);
      list.push({
        id: cid,
        name: t.character.name || 'Unnamed Operative',
        source: 'tab',
        tabId: t.tabId,
        character: t.character,
      });
    }
    for (const rec of combinedRosterRecords) {
      if (rec.id === character.id || seenIds.has(rec.id)) continue;
      try {
        const parsed = normalizeSpaceTimeCharacter(JSON.parse(rec.payloadJson));
        seenIds.add(rec.id);
        list.push({
          id: rec.id,
          name: parsed.name || rec.name || 'Unnamed Operative',
          source: rec.storage === 'cloud' ? 'cloud' : 'local',
          character: parsed,
        });
      } catch {
        // ignore malformed saved record
      }
    }
    for (const m of activePartyMembers || []) {
      if (!m?.payloadJson) continue;
      if (currentUserUid && m.ownerId === currentUserUid) continue;
      if (seenIds.has(m.id) || (m.parentId && seenIds.has(m.parentId))) continue;
      try {
        const raw = JSON.parse(m.payloadJson);
        const isSt =
          raw &&
          typeof raw === 'object' &&
          ('lethalImpairments' in raw ||
            'bruiseImpairments' in raw ||
            'skillCostMode' in raw ||
            ('rangedWeapons' in raw && !('hitLocs' in raw)));
        if (!isSt) continue;
        const parsed = normalizeSpaceTimeCharacter(raw);
        seenIds.add(m.id);
        list.push({
          id: m.id,
          name: parsed.name || m.name || 'Party Operative',
          source: 'party',
          ownerId: m.ownerId,
          ownerName: m.ownerName,
          partyCode: activePartyCode || undefined,
          memberKey: m.parentId || m.id,
          character: parsed,
        });
      } catch {
        // ignore non-SpaceTime or malformed party snapshot
      }
    }
    return list;
  }, [stTabs, activeStTabId, combinedRosterRecords, character.id, activePartyMembers, activePartyCode, currentUserUid]);

  const handleApplyHitToTargetCharacter = (
    target: STTargetCharacterOption,
    updater: (prev: SpaceTimeCharacter) => SpaceTimeCharacter
  ) => {
    const updated = updater(target.character);
    // 1. Update open tab if this target is open in another SpaceTime tab
    const matchingTab = (stTabs || []).find(
      (t) => t.tabId === target.tabId || (t.character.id && t.character.id === target.id)
    );
    if (matchingTab && onUpdateStTabCharacter) {
      onUpdateStTabCharacter(matchingTab.tabId, updater);
    }
    // 2. Persist to local storage if saved locally (or update local roster state)
    const localRec = savedRecords.find((r) => r.id === updated.id);
    if (localRec || target.source === 'local') {
      const nextRec: SavedSpaceTimeRecord = {
        id: updated.id,
        name: updated.name || 'Unnamed Operative',
        background: updated.background || '',
        age: updated.age || '',
        folder: updated.folder || 'SpaceTime',
        payloadJson: JSON.stringify(updated),
        createdAtMs: localRec?.createdAtMs || Date.now(),
        updatedAtMs: Date.now(),
      };
      void upsertLocalSpaceTimeCharAsync(nextRec).then((list) => setSavedRecords(list)).catch(() => {});
    }
    // 3. Persist to cloud if it is a cloud character
    if (target.source === 'cloud' && onSaveToCloud && isSignedIn) {
      void onSaveToCloud(updated);
    }
  };

  // ── ADD FORGE / CATALOG / CORPS / CUSTOM ITEMS (SUPPORTS WALLET BUY!) ─────

  const canBuyNow = !locked || buyPaymentMode !== 'creation';

  const handleImportForgeBuild = (b: SavedBuild, targetCarry: STCarryState = 'equipped') => {
    if (!canBuyNow) {
      onNotify(`"${character.name}" is locked. Select a Wallet account (Credit/Debit/Last) to buy during play, or unlock sheet.`);
      return;
    }
    const conv = convertSavedBuildToTimeLords(b);
    const itemCost =
      conv.ranged?.costCr ?? conv.hth?.costCr ?? conv.armor?.costCr ?? conv.gear?.costCr ?? b.summary.costCr ?? 0;
    const buyTx = makeBuyTxIfNeeded(b.name, itemCost);
    const paidViaWallet = Boolean(buyTx);
    const eq = targetCarry === 'equipped';
    updateChar((prev) => ({
      ...prev,
      rangedWeapons: conv.ranged ? [{ ...conv.ranged, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: conv.hth ? [{ ...conv.hth, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.hthWeapons] : prev.hthWeapons,
      armors: conv.armor ? [{ ...conv.armor, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.armors] : prev.armors,
      equipment: conv.gear ? [{ ...conv.gear, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.equipment] : prev.equipment,
      walletTxs: buyTx ? [buyTx, ...(prev.walletTxs || [])] : prev.walletTxs,
    }), paidViaWallet);
    onNotify(
      buyTx
        ? `Bought "${b.name}" (${itemCost.toLocaleString()} Cr from ${WALLET_ACCOUNT_LABELS[buyTx.account]})!`
        : `Converted & ${targetCarry === 'stowed' ? 'stowed' : 'equipped'} "${b.name}" (${conv.systemLabel})!`
    );
  };

  const handleImportCorpsItem = (it: CharEquipmentItem, targetCarry: STCarryState = 'equipped') => {
    if (!canBuyNow) {
      onNotify(`"${character.name}" is locked. Select a Wallet account to purchase during play, or unlock sheet.`);
      return;
    }
    const conv = convertCorpsEquipToSpaceTime(it);
    const itemCost = conv.ranged?.costCr ?? conv.hth?.costCr ?? conv.armor?.costCr ?? conv.gear?.costCr ?? it.costCr ?? 0;
    const buyTx = makeBuyTxIfNeeded(it.name, itemCost);
    const paidViaWallet = Boolean(buyTx);
    const eq = targetCarry === 'equipped';
    updateChar((prev) => ({
      ...prev,
      rangedWeapons: conv.ranged ? [{ ...conv.ranged, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: conv.hth ? [{ ...conv.hth, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.hthWeapons] : prev.hthWeapons,
      armors: conv.armor ? [{ ...conv.armor, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.armors] : prev.armors,
      equipment: conv.gear ? [{ ...conv.gear, carryState: targetCarry, equipped: eq, paidViaWallet }, ...prev.equipment] : prev.equipment,
      walletTxs: buyTx ? [buyTx, ...(prev.walletTxs || [])] : prev.walletTxs,
    }), paidViaWallet);
    onNotify(`Converted CORPS item "${it.name}" into SpaceTime/TimeLords stats!`);
  };

  const handleAddCustomItem = (targetCarry: STCarryState = 'equipped') => {
    if (!customName.trim()) {
      onNotify('Enter an item name first.');
      return;
    }
    if (!canBuyNow) {
      onNotify(`"${character.name}" is locked. Select a Wallet account to buy during play, or unlock sheet.`);
      return;
    }
    const buyTx = makeBuyTxIfNeeded(customName.trim(), customCost);
    const paidViaWallet = Boolean(buyTx);
    const eq = targetCarry === 'equipped';
    updateChar((prev) => {
      const nextTxs = buyTx ? [buyTx, ...(prev.walletTxs || [])] : prev.walletTxs;
      if (customKind === 'ranged') {
        const w: STRangedWeapon = {
          id: makeStId('rng'),
          name: customName.trim(),
          caliber: 'Std',
          aimRc: 2,
          dmgRc: 2,
          dv: customDv,
          dmgClass: 'I',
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
          carryState: targetCarry,
          equipped: eq,
          paidViaWallet,
        };
        return { ...prev, rangedWeapons: [w, ...prev.rangedWeapons], walletTxs: nextTxs };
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
          carryState: targetCarry,
          equipped: eq,
          paidViaWallet,
        };
        return { ...prev, hthWeapons: [w, ...prev.hthWeapons], walletTxs: nextTxs };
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
          carryState: targetCarry,
          equipped: eq,
          paidViaWallet,
        };
        return { ...prev, armors: [a, ...prev.armors], walletTxs: nextTxs };
      }
      if (customKind === 'enh') {
        const e: STEnhancementItem = {
          id: makeStId('enh'),
          name: customName.trim(),
          type: 'Cyberware / Augment',
          costCr: customCost,
          apCost: 0,
          spCost: 0,
          paidViaWallet,
        };
        return { ...prev, enhancements: [e, ...prev.enhancements], walletTxs: nextTxs };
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
        location: targetCarry === 'stowed' ? 'Stowed' : 'Carried',
        carryState: targetCarry,
        equipped: eq,
        paidViaWallet,
      };
      return { ...prev, equipment: [g, ...prev.equipment], walletTxs: nextTxs };
    }, paidViaWallet);
    setCustomName('');
    onNotify('Added custom item to SpaceTime sheet.');
  };

  const setSTItemCarryState = (
    kind: 'ranged' | 'hth' | 'armor' | 'gear',
    id: string,
    cs: STCarryState
  ) => {
    const eq = cs === 'equipped';
    updateChar(
      (p) => {
        if (kind === 'ranged') {
          return { ...p, rangedWeapons: p.rangedWeapons.map((x) => (x.id === id ? { ...x, carryState: cs, equipped: eq } : x)) };
        }
        if (kind === 'hth') {
          return { ...p, hthWeapons: p.hthWeapons.map((x) => (x.id === id ? { ...x, carryState: cs, equipped: eq } : x)) };
        }
        if (kind === 'armor') {
          return { ...p, armors: p.armors.map((x) => (x.id === id ? { ...x, carryState: cs, equipped: eq } : x)) };
        }
        return { ...p, equipment: p.equipment.map((x) => (x.id === id ? { ...x, carryState: cs, equipped: eq } : x)) };
      },
      true
    );
  };

  const handleEquipZoneDrop = (e: React.DragEvent, targetZone: 'equipped' | 'stowed') => {
    e.preventDefault();
    setEquipDropZone(null);
    const raw = e.dataTransfer.getData('application/x-st-equip');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as
        | { source: 'forge'; buildId: string }
        | { source: 'corps'; itemId: string }
        | { source: 'owned'; kind: 'ranged' | 'hth' | 'armor' | 'gear'; id: string };
      if (payload.source === 'forge') {
        const b = savedBuilds.find((x) => x.id === payload.buildId);
        if (b) handleImportForgeBuild(b, targetZone);
      } else if (payload.source === 'corps') {
        const it = corpsCharacter.equipment.find((x) => x.id === payload.itemId);
        if (it) handleImportCorpsItem(it, targetZone);
      } else if (payload.source === 'owned') {
        setSTItemCarryState(payload.kind, payload.id, targetZone);
      }
    } catch {
      // ignore invalid drag payload
    }
  };

  // ── RENDER ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-3">
      {/* Multi-Character Sheet Tab Strip */}
      {stTabs && activeStTabId && onSelectStTab && onNewStTab && onCloseStTab && (
        <SpaceTimeTabStrip
          tabs={stTabs}
          activeTabId={activeStTabId}
          onSelectTab={onSelectStTab}
          onCloseTab={onCloseStTab}
          onNewTab={onNewStTab}
          onReorderTabs={onReorderStTabs}
        />
      )}

      {/* Top SpaceTime Sheet Action & Sub-Tab Bar (Compacted to 4 CORPS-style tabs) */}
      <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-Tab Switcher (4 clean tabs) */}
          <div className="flex flex-wrap items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
            {(
              [
                ['sheet', 'Main Sheet'],
                ['equipment', `Equipment & Wallet (${wireframeEquipRows.length})`],
                [
                  'play',
                  `Combat, Damage & Tools${
                    (character.activeConditions?.length || 0) > 0 ||
                    Object.values(derived.impairmentTotals).some((v) => v < 0)
                      ? ` (${character.activeConditions?.length || '!'})`
                      : character.cyberspace?.jackedIn
                        ? ' (CYBER)'
                        : ''
                  }`,
                ],
                ['roster', `Roster & Convert (${combinedRosterRecords.length})`],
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
            title={
              locked
                ? 'Unlock character-creation fields (Base Attrs, Height/Weight, Traits, Starting Skills)'
                : 'Lock character creation (keeps Impairments, Stamina, Ammo, Gear worn, Banks, Wallet, Notes & Rolls active)'
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
              locked
                ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
            }`}
          >
            {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{locked ? 'Locked (In-Play)' : 'Unlocked (Creation)'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveLocal()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors"
            title="Save to local browser roster"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Local'}</span>
          </button>

          <button
            type="button"
            disabled={cloudSaving}
            onClick={() => {
              if (!isSignedIn) {
                onRequestSignIn?.();
                return;
              }
              void onSaveToCloud?.(character);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-50"
            title={
              isSignedIn
                ? isInCloud
                  ? 'Update this character in your Firebase Cloud library'
                  : 'Save this SpaceTime/TimeLords character to Firebase Cloud'
                : 'Sign in with Google to save characters to the Cloud'
            }
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>
              {cloudSaving
                ? 'Syncing...'
                : isSignedIn
                  ? isInCloud
                    ? 'Save to Cloud'
                    : 'Save to Cloud'
                  : 'Cloud Sign-In'}
            </span>
          </button>

          {(cloudSaveStatus || isInCloud) && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border whitespace-nowrap ${
                cloudSaveIsError
                  ? 'border-[var(--danger)]/50 bg-[var(--danger)]/10 text-[var(--danger)]'
                  : 'border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok)]'
              }`}
              title="Cloud sync status"
            >
              {!cloudSaveIsError && <Check className="w-3 h-3" />}
              {cloudSaveStatus || 'Synced in Cloud'}
            </span>
          )}

          <button
            type="button"
            onClick={() => setGmSettingsOpen(true)}
            title="Campaign / GM Settings (Starting AP/SP, Base Credits, Skill Rules, BP/BR & Init overrides)"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>GM Settings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDebugError('');
              setDebugSuccess('');
              setDebugModalOpen(true);
            }}
            title="Inspect/Copy Raw JSON, Copy Full Debug Snapshot, or Paste & Validate JSON"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Debug JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setConverterModalOpen(true)}
            title="Convert SpaceTime/TimeLords ↔ EABA (Conversions 1, p. 1.1) or switch SpaceTime ↔ TimeLords"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer whitespace-nowrap transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Convert System</span>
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
            <span>→ CORPS</span>
          </button>

          <button
            type="button"
            onClick={() => setDiscordModalOpen(true)}
            title="Open formatted Discord export (Full Sheet, Combat Card, or Plain Text)"
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Discord</span>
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

      {/* Locked Warning Strip (Creation locked, In-Play active) */}
      {locked && (
        <div className="border border-[var(--warn)] bg-[var(--warn)]/10 px-3 py-1.5 text-xs text-[var(--warn)] flex items-center justify-between gap-2">
          <span>
            <strong>In-Play Lock Active:</strong> Character creation fields (Base Attributes, Sex/Origin, Height/Weight, Traits, Starting Skills) are locked. Impairments, Stamina loss, Ammo, Worn/Carried gear, Banks, Wallet transactions, Notes, and Dice Rolls remain interactive.
          </span>
          <button
            type="button"
            onClick={() => updateChar((prev) => ({ ...prev, locked: false }), true)}
            className="px-2 py-0.5 text-[11px] font-semibold border border-[var(--warn)] bg-[var(--bg-surface)] text-[var(--warn)] cursor-pointer hover:bg-[var(--warn)] hover:text-white shrink-0"
          >
            Unlock
          </button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 1: MAIN SHEET — WIDE 3-COLUMN UPPER ROW + FULL-WIDTH BOTTOM NOTES */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className={subTab === 'sheet' ? 'space-y-3' : 'hidden'}>
        {/* ── COMPACT PLAY ACTION BAR (Time Clock, Env Toggle, Burned Power, Quick-Roll UMC, Roll Log, Checkpoints, Print Dossier) ── */}
        <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            {/* Left: Unified Time Clock & Live Environment & Burned Power */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                <Clock className="w-3 h-3 text-[var(--accent)]" /> Time:
              </span>
              {(
                [
                  [15, '+15m', false],
                  [60, '+1h', false],
                  [480, '+8h Sleep', true],
                  [1440, '+1d', false],
                ] as [number, string, boolean][]
              ).map(([mins, lbl, sleep]) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => handleGlobalAdvanceTime(mins, sleep)}
                  className="px-1.5 py-0.5 text-[10.5px] font-mono-num font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer"
                  title={`Advance global clock by ${lbl} (recovers Stamina, Bruise, Lethal, Drugs & Burned Power)`}
                >
                  {lbl}
                </button>
              ))}

              {/* Live Environment Badge + Apply Toggle */}
              {(() => {
                const envNow = character.environment || DEFAULT_ST_ENVIRONMENT;
                return (
                  <div className="inline-flex items-center gap-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px]">
                    <Globe className={`w-3 h-3 ${envNow.applyToSheet ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`} />
                    <label className="inline-flex items-center gap-1 cursor-pointer font-mono-num" title="Apply live Gravity & Atmosphere penalties directly to character sheet">
                      <input
                        type="checkbox"
                        checked={Boolean(envNow.applyToSheet)}
                        onChange={(e) =>
                          updateChar(
                            (p) => ({
                              ...p,
                              environment: { ...(p.environment || DEFAULT_ST_ENVIRONMENT), applyToSheet: e.target.checked },
                            }),
                            true
                          )
                        }
                        className="accent-sky-500"
                      />
                      <span className={envNow.applyToSheet ? 'text-[var(--accent)] font-bold' : 'text-[var(--ink-muted)]'}>
                        {envNow.gravityG}G · {envNow.pressureAtm}atm
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setSubTab('play');
                        setPlaySubMode('movement');
                      }}
                      className="text-[9.5px] text-[var(--accent)] hover:underline cursor-pointer pl-0.5 border-l border-[var(--border-line)]"
                      title="Open numeric Gravity, Pressure, O2, Altitude & Temp inputs"
                    >
                      Env
                    </button>
                  </div>
                );
              })()}

              {/* Burned Power quick stepper (if POW > 0) */}
              {derived.effectiveAttrs.POW > 0 && (
                <div className="inline-flex items-center gap-1 border border-[var(--accent)]/40 bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px] font-mono-num">
                  <Zap className="w-3 h-3 text-[var(--accent)]" />
                  <span className="text-[var(--accent)] font-bold">
                    POW {derived.availablePower}/{derived.effectiveAttrs.POW}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, powerBurned: Math.max(0, (p.powerBurned || 0) - 1) }), true)}
                    className="px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ok)] cursor-pointer"
                    title="Recover 1 Burned Power"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, powerBurned: (p.powerBurned || 0) + 1 }), true)}
                    className="px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--warn)] cursor-pointer"
                    title="Burn 1 Power"
                  >
                    −
                  </button>
                </div>
              )}
            </div>

            {/* Right: Quick-Roll UMC Mod, 2x Non-Combat, Roll Log, Checkpoints, Print Dossier */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1 border border-[var(--border-line)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10.5px]">
                <Dices className="w-3 h-3 text-[var(--accent)]" />
                <span className="text-[var(--ink-muted)]">UMC:</span>
                <CompactNumInput
                  min={-100}
                  max={200}
                  showZero
                  value={quickRollUmcMod}
                  onChange={(n) => setQuickRollUmcMod(n)}
                  className="w-11 text-center font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0 text-[10.5px] text-[var(--ink-main)]"
                />
                <label className="inline-flex items-center gap-1 cursor-pointer pl-1 border-l border-[var(--border-line)]" title="Non-Combat 2× skill/attribute target">
                  <input
                    type="checkbox"
                    checked={quickRollNonCombat}
                    onChange={(e) => setQuickRollNonCombat(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span className={quickRollNonCombat ? 'text-[var(--accent)] font-bold' : 'text-[var(--ink-muted)]'}>2× NC</span>
                </label>
                <label
                  className="inline-flex items-center gap-1 cursor-pointer pl-1 border-l border-[var(--border-line)]"
                  title={`Automatically apply -2 per TL penalty when using weapons above your native TL ${nativeTl}`}
                >
                  <input
                    type="checkbox"
                    checked={applyNativeTlPenalty}
                    onChange={(e) => setApplyNativeTlPenalty(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span className={applyNativeTlPenalty ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-[var(--ink-muted)]'}>
                    TL {nativeTl}
                  </span>
                </label>
              </div>

              <button
                type="button"
                onClick={() => setRollDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border cursor-pointer ${
                  rollDrawerOpen
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                <History className="w-3 h-3" />
                Rolls ({(character.rollHistory || []).length})
              </button>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={!stUndo.canUndo}
                  onClick={stUndo.handleUndo}
                  title={stUndo.canUndo ? `Undo last sheet change (${stUndo.undoCount})` : 'Nothing to undo yet'}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3 h-3" />
                  Undo
                </button>
                <button
                  type="button"
                  disabled={!stUndo.canRedo}
                  onClick={stUndo.handleRedo}
                  title={stUndo.canRedo ? `Redo (${stUndo.redoCount})` : 'Nothing to redo'}
                  className="inline-flex items-center px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
                >
                  <Redo2 className="w-3 h-3" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCheckpointsOpen((v) => !v)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border cursor-pointer ${
                  checkpointsOpen
                    ? 'border-[var(--warn)] bg-[var(--warn)] text-white'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--warn)]'
                }`}
                title="Save or restore pre-combat character checkpoints"
              >
                <Bookmark className="w-3 h-3" />
                Checkpoints ({(character.snapshots || []).length})
              </button>

              <button
                type="button"
                onClick={() => setPrintDossierOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                title="Open clean square printable character dossier"
              >
                <Printer className="w-3 h-3" />
                Dossier
              </button>
            </div>
          </div>

          {/* Expandable Persistent Roll Log Drawer */}
          {rollDrawerOpen && (
            <div className="border-t border-[var(--border-line)] pt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Persistent Roll Log (Click any Attribute, Skill, or Weapon to roll 1d20)
                </span>
                {(character.rollHistory || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, rollHistory: [] }), true)}
                    className="text-[var(--danger)] hover:underline cursor-pointer flex items-center gap-0.5"
                  >
                    <Trash2 className="w-3 h-3" /> Clear All
                  </button>
                )}
              </div>
              {(character.rollHistory || []).length === 0 ? (
                <div className="text-[10.5px] text-[var(--ink-muted)] italic py-1">
                  No rolls yet. Click any attribute name, skill dice icon, or weapon to roll.
                </div>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {(character.rollHistory || []).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[9.5px] font-mono-num text-[var(--ink-muted)]">{r.timestamp}</span>
                        <span className="font-semibold text-[var(--ink-main)] truncate">
                          {r.label}
                          {r.nonCombat ? ' [2×]' : ''}
                          {r.umcMod !== 0 ? ` (${r.umcMod > 0 ? `+${r.umcMod}` : r.umcMod})` : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono-num font-bold ${r.success ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
                          {r.roll} vs ≤{r.target} · {r.detail}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateChar(
                              (p) => ({ ...p, rollHistory: (p.rollHistory || []).filter((x) => x.id !== r.id) }),
                              true
                            )
                          }
                          className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          title="Delete roll entry"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Expandable Pre-Combat Checkpoints Drawer */}
          {checkpointsOpen && (
            <div className="border-t border-[var(--border-line)] pt-1.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <input
                  type="text"
                  value={snapshotNameDraft}
                  onChange={(e) => setSnapshotNameDraft(e.target.value)}
                  placeholder="Checkpoint name (e.g. Before Ambush, Start of Session 4)..."
                  className="flex-1 min-w-[180px] bg-[var(--bg-canvas)] border border-[var(--border-line)] px-2 py-0.5 text-[11px] text-[var(--ink-main)]"
                />
                <button
                  type="button"
                  onClick={handleSaveCheckpoint}
                  className="px-2.5 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[11px] cursor-pointer flex items-center gap-1"
                >
                  <Bookmark className="w-3 h-3" /> Save Checkpoint
                </button>
              </div>
              {(character.snapshots || []).length === 0 ? (
                <div className="text-[10.5px] text-[var(--ink-muted)] italic">
                  No checkpoints saved. Save a snapshot before combat to roll back wounds, ammo, stamina, and survival state in one click.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5">
                  {(character.snapshots || []).map((sn) => (
                    <div
                      key={sn.id}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1 flex items-center justify-between gap-2 text-[10.5px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">{sn.name}</div>
                        <div className="text-[9.5px] font-mono-num text-[var(--ink-muted)] truncate">
                          {sn.createdAt} · STA −{sn.staminaLoss} · {sn.activeConditions.length} cond
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreCheckpoint(sn)}
                          className="px-1.5 py-0.5 bg-[var(--warn)]/15 hover:bg-[var(--warn)]/25 border border-[var(--warn)]/50 text-[var(--warn)] font-bold cursor-pointer flex items-center gap-0.5"
                          title="Restore this checkpoint"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCheckpoint(sn.id)}
                          className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          title="Delete checkpoint"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="@container min-w-0">
          <div className="grid grid-cols-1 @[820px]:grid-cols-2 @[1220px]:grid-cols-[minmax(400px,1.08fr)_minmax(290px,0.82fr)_minmax(470px,1.38fr)] gap-3 items-stretch">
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
              <div className="grid grid-cols-[84px_1fr] items-center">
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
              <div className="grid grid-cols-[84px_1fr] items-center">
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
              <div className="grid grid-cols-[84px_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Age
                </label>
                <div className="px-2 py-1 flex items-center justify-between gap-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <input
                      type="text"
                      value={character.age}
                      readOnly={locked}
                      onChange={(e) => updateChar((p) => ({ ...p, age: e.target.value }))}
                      className="w-16 px-1 py-0 bg-transparent font-mono-num font-semibold text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                      placeholder="24"
                      title={`Mechanical / Chronological Age (${derived.mechanicalAge})${derived.apparentAge !== derived.mechanicalAge ? ` · Apparent / Physical Age ${derived.apparentAge}` : ''}`}
                    />
                    {derived.apparentAge !== derived.mechanicalAge && (
                      <span
                        className="text-[10px] font-mono-num font-semibold text-[var(--accent)] whitespace-nowrap"
                        title={`Mechanical Age ${derived.mechanicalAge} → Apparent / Physical Age ${derived.apparentAge}`}
                      >
                        Phys {derived.apparentAge}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-mono-num whitespace-nowrap ${
                        derived.resolvedAgingConfig.countAgeForPoints
                          ? 'text-[var(--accent)] font-semibold'
                          : 'text-[var(--ink-muted)]'
                      }`}
                      title={
                        derived.resolvedAgingConfig.countAgeForPoints
                          ? `Count Age for AP/SP ON: ${derived.ageBonusAp >= 0 ? '+' : ''}${derived.ageBonusAp} AP / ${derived.ageBonusSp >= 0 ? '+' : ''}${derived.ageBonusSp} SP${derived.agingRollApLoss > 0 ? ` (−${derived.agingRollApLoss} AP / −${derived.agingRollSpLoss} SP from aging rolls)` : ''}`
                          : 'Count Age for AP/SP OFF (0 AP / 0 SP)'
                      }
                    >
                      {derived.resolvedAgingConfig.countAgeForPoints
                        ? `${derived.ageBonusAp >= 0 ? '+' : ''}${derived.ageBonusAp}A/${derived.ageBonusSp >= 0 ? '+' : ''}${derived.ageBonusSp}S`
                        : 'Pts OFF'}
                    </span>
                  </div>
                  <SpaceTimeAgePopover
                    ageText={character.age}
                    mechanicalAge={derived.mechanicalAge}
                    apparentAge={derived.apparentAge}
                    ageBonusAp={derived.ageBonusAp}
                    ageBonusSp={derived.ageBonusSp}
                    agingRollApLoss={derived.agingRollApLoss}
                    agingRollSpLoss={derived.agingRollSpLoss}
                    config={derived.resolvedAgingConfig}
                    agingRolls={character.agingRolls || []}
                    skillCostMode={character.skillCostMode}
                    locked={locked}
                    onChangeAgeText={(nextAge) => updateChar((p) => ({ ...p, age: nextAge }))}
                    onChangeConfig={(nextCfg) => updateChar((p) => ({ ...p, agingConfig: nextCfg }))}
                    onUpdateAgingRolls={(nextRolls) => updateChar((p) => ({ ...p, agingRolls: nextRolls }), true)}
                  />
                </div>
              </div>
              {/* Sex & Origin Row (SpaceTime p. 21 height roll modifiers) */}
              <div className="grid grid-cols-[84px_1fr_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Sex / Origin
                </label>
                <select
                  aria-label="Character sex"
                  disabled={locked}
                  value={character.sex}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, sex: e.target.value as STSex, customHeightCm: null, customWeightKg: null }))
                  }
                  className="px-1.5 py-1 text-[11px] bg-transparent text-[var(--ink-main)] border-r border-[var(--border-line)] focus:outline-none cursor-pointer disabled:opacity-75"
                >
                  {(Object.keys(ST_SEX_INFO) as STSex[]).map((sx) => (
                    <option key={sx} value={sx}>
                      {ST_SEX_INFO[sx].label} ({ST_SEX_INFO[sx].heightMod >= 0 ? `+${ST_SEX_INFO[sx].heightMod}` : ST_SEX_INFO[sx].heightMod})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Character origin"
                  disabled={locked}
                  value={character.origin}
                  onChange={(e) =>
                    updateChar((p) => ({ ...p, origin: e.target.value as STOrigin, customHeightCm: null, customWeightKg: null }))
                  }
                  className="px-1.5 py-1 text-[11px] bg-transparent text-[var(--ink-main)] focus:outline-none cursor-pointer disabled:opacity-75"
                >
                  {(Object.keys(ST_ORIGIN_INFO) as STOrigin[]).map((org) => (
                    <option key={org} value={org}>
                      {ST_ORIGIN_INFO[org].label} ({ST_ORIGIN_INFO[org].heightMod >= 0 ? `+${ST_ORIGIN_INFO[org].heightMod}` : ST_ORIGIN_INFO[org].heightMod})
                    </option>
                  ))}
                </select>
              </div>
              {/* Tech Level (TL) Row */}
              <div className="grid grid-cols-[84px_1fr] items-center">
                <label className="px-2 py-1 font-bold text-[var(--ink-main)] border-r border-dashed border-[var(--border-line)]">
                  Tech Level
                </label>
                <div className="px-2 py-1 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono-num font-bold text-[var(--ink-muted)]">TL</span>
                    {locked ? (
                      <span className="font-mono-num font-bold text-[var(--ink-main)]">
                        {character.techLevel ?? (isTimeLords ? 10 : 12)}
                      </span>
                    ) : (
                      <CompactNumInput
                        ariaLabel="Character Tech Level (TL)"
                        title="Character / Native Tech Level (0 = Stone Age, 10 = Modern, 12 = SpaceTime, 13+ = Interstellar / Ultra-Tech)"
                        value={character.techLevel ?? (isTimeLords ? 10 : 12)}
                        min={0}
                        max={25}
                        showZero
                        fallback={isTimeLords ? 10 : 12}
                        onChange={(n) =>
                          updateChar((p) => ({
                            ...p,
                            techLevel: Math.max(0, Math.min(25, Math.round(n))),
                          }))
                        }
                        className="w-12 px-1 py-0.5 text-center font-mono-num font-bold bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--ink-muted)] truncate">
                    {(() => {
                      const tl = character.techLevel ?? (isTimeLords ? 10 : 12);
                      if (tl <= 1) return 'Stone / Prehistoric';
                      if (tl <= 3) return 'Bronze / Iron Age';
                      if (tl <= 5) return 'Medieval / Renaissance';
                      if (tl <= 7) return 'Age of Sail / Early Industrial';
                      if (tl <= 9) return 'Industrial / Atomic Era';
                      if (tl === 10) return 'Modern Era';
                      if (tl === 11) return 'Information / Late 20th–21st C.';
                      if (tl === 12) return 'Near Future / SpaceTime';
                      if (tl <= 14) return 'Interstellar / Cyber Era';
                      return 'Ultra-Tech';
                    })()}
                  </span>
                </div>
              </div>
              {/* Height Row: Computed cm (read-only), 2d6 Roll, Mod (±1 = 1 AP/SP), Pool */}
              <div className="px-2 py-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-bold text-[var(--ink-main)]">Height</span>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span
                      className="font-bold text-[var(--ink-main)]"
                      title={`2d6 roll (${character.heightRoll}) + Sex (${derived.sexHeightMod >= 0 ? `+${derived.sexHeightMod}` : derived.sexHeightMod}) + Origin (${derived.originHeightMod >= 0 ? `+${derived.originHeightMod}` : derived.originHeightMod}) + Mod (${character.heightMod >= 0 ? `+${character.heightMod}` : character.heightMod}) = eff roll ${derived.effectiveHeightRoll}${character.customHeightCm ? ' [GM Override]' : ''}`}
                    >
                      {derived.heightCm} cm
                    </span>
                    <span className="text-[10px] text-[var(--ink-muted)]">Roll</span>
                    <select
                      aria-label="Height 2d6 roll"
                      disabled={locked}
                      value={character.heightRoll}
                      onChange={(e) =>
                        updateChar((p) => ({ ...p, heightRoll: Number(e.target.value), customHeightCm: null }))
                      }
                      className="bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 py-0.5 text-[11px] text-[var(--ink-main)] focus:outline-none cursor-pointer disabled:opacity-75"
                    >
                      {[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    {!locked && (
                      <button
                        type="button"
                        title="Roll 2d6 for Height (SpaceTime p. 21)"
                        onClick={() => {
                          const r = Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1;
                          updateChar((p) => ({ ...p, heightRoll: r, customHeightCm: null }));
                          onNotify(`Rolled 2d6 = ${r} for Height.`);
                        }}
                        className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <Dices className="w-3 h-3" />
                      </button>
                    )}
                    <span className="text-[10px] font-bold text-[var(--ink-muted)]">Mod</span>
                    <CompactNumInput
                      ariaLabel="Height roll modifier (1 AP or SP per ±1)"
                      value={character.heightMod}
                      disabled={locked}
                      showZero
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, heightMod: n, customHeightCm: null }))
                      }
                      className="w-10 px-1 py-0.5 text-right font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none"
                    />
                    <select
                      aria-label="Height point pool"
                      disabled={locked}
                      value={character.heightPool}
                      onChange={(e) =>
                        updateChar((p) => ({ ...p, heightPool: e.target.value as STPoolType }))
                      }
                      className="px-1 py-0.5 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer disabled:opacity-75"
                    >
                      <option value="A">A</option>
                      <option value="S">S</option>
                    </select>
                  </div>
                </div>
                {character.heightMod !== 0 && (
                  <div className="text-[10px] font-mono-num text-[var(--ink-muted)] text-right">
                    Cost: {Math.abs(character.heightMod)} {character.heightPool}P (1 pt per ±1 roll shift)
                  </div>
                )}
              </div>
              {/* Weight Row: Strictly Read-Only Computed kg + Weight Disadvantage (-2..+2 STR cols = +5 AP/SP each) */}
              <div className="px-2 py-1 space-y-1">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-bold text-[var(--ink-main)]">Weight</span>
                  <div className="flex items-center gap-1.5 font-mono-num">
                    <span
                      className="font-bold text-[var(--ink-main)]"
                      title={`SpaceTime p. 21 / TimeLords p. 36 table: ${derived.heightCm} cm @ STR ${character.attrs.STR?.base ?? 10} = ${derived.baseWeightKg} kg base${derived.clampedWeightMod !== 0 ? ` (shifted ${derived.clampedWeightMod > 0 ? `+${derived.clampedWeightMod}` : derived.clampedWeightMod} STR cols → ${derived.weightKg} kg)` : ''}${character.customWeightKg ? ' [GM Override]' : ''}`}
                    >
                      {derived.weightKg} kg
                    </span>
                    <span className="text-[10px] font-bold text-[var(--ink-muted)]" title="Weight Disadvantage (p. 22): -2 to +2 STR column shift, grants +5 AP or SP per column">
                      Disadv
                    </span>
                    <select
                      aria-label="Weight disadvantage STR column shift (-2 to +2)"
                      disabled={locked}
                      value={derived.clampedWeightMod}
                      onChange={(e) =>
                        updateChar((p) => ({
                          ...p,
                          weightMod: Math.max(-2, Math.min(2, Number(e.target.value) || 0)),
                          customWeightKg: null,
                        }))
                      }
                      className="px-1 py-0.5 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer disabled:opacity-75"
                    >
                      <option value={-2}>−2 col</option>
                      <option value={-1}>−1 col</option>
                      <option value={0}>0 (Std)</option>
                      <option value={1}>+1 col</option>
                      <option value={2}>+2 col</option>
                    </select>
                    <select
                      aria-label="Weight disadvantage bonus pool"
                      disabled={locked}
                      value={character.weightPool}
                      onChange={(e) =>
                        updateChar((p) => ({ ...p, weightPool: e.target.value as STPoolType }))
                      }
                      className="px-1 py-0.5 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer disabled:opacity-75"
                    >
                      <option value="A">A</option>
                      <option value="S">S</option>
                    </select>
                  </div>
                </div>
                {derived.clampedWeightMod !== 0 && (
                  <div className="flex flex-wrap items-center justify-end gap-1.5 text-[10px] font-mono-num">
                    <span className="text-[var(--ok)] font-semibold">
                      +{Math.abs(derived.clampedWeightMod) * 5} {character.weightPool}P
                    </span>
                    {derived.permanentWeightEncumbranceKg > 0 && (
                      <span className="text-[var(--warn)] font-semibold">
                        +{derived.permanentWeightEncumbranceKg} kg perm. enc.
                      </span>
                    )}
                  </div>
                )}
              </div>
              {/* Illiterate Disadvantage Toggle (SpaceTime p. 37) */}
              <div className="px-2 py-1 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={Boolean(character.illiterate)}
                    onChange={(e) => updateChar((p) => ({ ...p, illiterate: e.target.checked }))}
                  />
                  <span className="font-semibold text-[var(--ink-main)]">Illiterate (p. 37)</span>
                </label>
                <div className="flex items-center gap-1.5 font-mono-num text-[10.5px]">
                  {character.illiterate && (
                    <span className="text-[var(--ok)] font-semibold">
                      +{character.illiteratePool === 'A' ? derived.apIlliterateRefund : derived.spIlliterateRefund}{' '}
                      {character.illiteratePool}P
                    </span>
                  )}
                  <select
                    aria-label="Illiterate refund pool"
                    disabled={locked || !character.illiterate}
                    value={character.illiteratePool}
                    onChange={(e) =>
                      updateChar((p) => ({ ...p, illiteratePool: e.target.value as STPoolType }))
                    }
                    className="px-1 py-0.5 text-[10.5px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer disabled:opacity-50"
                  >
                    <option value="A">A</option>
                    <option value="S">S</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Derived Vitals Block (STRICTLY READ-ONLY!) + In-Play Stamina Loss */}
            <div className="border-b-2 border-[var(--border-strong)] text-xs">
              <div className="grid grid-cols-[1fr_1fr] border-b border-[var(--border-line)]">
                <div
                  className="px-2 py-1 flex items-center justify-between border-r border-[var(--border-line)] bg-[var(--bg-canvas)]"
                  title={`Unimpaired ${derived.physicalSpeedUnimpaired} · Base (w/impairments) ${derived.physicalSpeedBase} · Encumbrance −${derived.encumbranceSpeedPenalty} · Stamina −${derived.staminaSpeedPenalty}`}
                >
                  <span className="font-bold text-[var(--ink-main)]">Physical Speed</span>
                  <span
                    className={`font-mono-num font-bold ${
                      derived.physicalSpeedEff < derived.physicalSpeedUnimpaired
                        ? 'text-[var(--warn)]'
                        : 'text-[var(--ink-main)]'
                    }`}
                  >
                    {derived.physicalSpeedEff}
                  </span>
                </div>
                <div
                  className="px-2 py-1 flex items-center justify-between bg-[var(--bg-canvas)]"
                  title={`Base Init ${derived.quickInitValue} (${derived.quickInitLabel})${character.initiativeMod ? ` incl. GM mod ${character.initiativeMod >= 0 ? `+${character.initiativeMod}` : character.initiativeMod}` : ''} — edit Initiative Mod in GM Settings`}
                >
                  <span className="font-bold text-[var(--ink-main)]">Initiative</span>
                  <span className="font-mono-num font-bold text-[var(--accent)]">
                    {derived.quickInitValue}
                  </span>
                </div>
              </div>
              <div
                className="px-2 py-1 flex items-center justify-between border-b border-[var(--border-line)] bg-[var(--bg-canvas)]"
                title="Effective INT (incl. INT impairments)"
              >
                <span className="font-bold text-[var(--ink-main)]">Mental Speed</span>
                <span className="font-mono-num font-semibold text-[var(--ink-main)]">{derived.mentalSpeed}</span>
              </div>
              {/* Static Body Points & Bruise Points (UMC Thresholds — NEVER Subtracted!) */}
              <div className="grid grid-cols-2 border-b border-[var(--border-line)] bg-[var(--bg-canvas)]">
                <div
                  className="px-2 py-1 flex items-center justify-between border-r border-[var(--border-line)]"
                  title={`Static UMC Damage Level threshold (SpaceTime pp. 21–22, 60): ceil(sqrt(${derived.weightKg}) × 3.3)${character.bpMod ? ` + ${character.bpMod} GM mod` : ''} = ${derived.bodyPoints} BP. Never decreases when taking damage.`}
                >
                  <span className="font-bold text-[var(--ink-main)]">Body Points</span>
                  <span className="font-mono-num font-bold text-[var(--ink-main)]">{derived.bodyPoints}</span>
                </div>
                <div
                  className="px-2 py-1 flex items-center justify-between"
                  title={`Static UMC Bruise threshold: equals BP (${derived.bodyPoints})${character.brMod ? ` + ${character.brMod} GM mod` : ''} = ${derived.bruisePoints} BR. Never decreases when taking damage.`}
                >
                  <span className="font-bold text-[var(--ink-main)]">Bruise Points</span>
                  <span className="font-mono-num font-bold text-[var(--ink-main)]">{derived.bruisePoints}</span>
                </div>
              </div>
              {/* In-Play Stamina / Exertion Loss — Fixed slot layout so '+' NEVER shifts when clicking from 0 to 1+ */}
              <div className="px-2 py-1 flex items-center justify-between gap-1.5 bg-[var(--bg-surface)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-[var(--ink-main)]">Stamina Loss</span>
                  {derived.exhausted ? (
                    <span className="text-[10px] font-mono-num font-bold text-[var(--danger)]">EXHAUSTED</span>
                  ) : derived.effectiveAttrs.STR <= 0 ? (
                    <span
                      className="text-[10px] font-mono-num font-bold text-[var(--danger)]"
                      title="Effective STR is 0: cannot lift or run (0 m/s)"
                    >
                      STR 0
                    </span>
                  ) : derived.staminaSpeedPenalty > 0 ? (
                    <span className="text-[10px] font-mono-num font-semibold text-[var(--warn)]">
                      −{derived.staminaSpeedPenalty} SPD
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1 font-mono-num shrink-0">
                  <button
                    type="button"
                    disabled={(character.staminaLoss || 0) <= 0}
                    onClick={() => updateChar((p) => ({ ...p, staminaLoss: 0 }), true)}
                    className="px-1.5 py-0.5 text-[10px] border border-[var(--ok)]/60 text-[var(--ok)] hover:border-[var(--ok)] disabled:opacity-30 disabled:border-[var(--border-line)] disabled:text-[var(--ink-muted)] disabled:cursor-default cursor-pointer"
                    title="Full rest (clear Stamina loss)"
                  >
                    Rest
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateChar((p) => ({ ...p, staminaLoss: Math.max(0, (p.staminaLoss || 0) - 1) }), true)
                    }
                    className="w-6 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--ok)] cursor-pointer text-center"
                    title="Recover 1 Stamina"
                  >
                    −
                  </button>
                  <CompactNumInput
                    min={0}
                    showZero
                    ariaLabel="Stamina exertion loss"
                    value={character.staminaLoss || 0}
                    onChange={(n) =>
                      updateChar((p) => ({ ...p, staminaLoss: Math.max(0, n) }), true)
                    }
                    className="w-10 px-1 py-0.5 text-center font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateChar((p) => ({ ...p, staminaLoss: Math.max(0, (p.staminaLoss || 0) + 1) }), true)
                    }
                    className="w-6 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--warn)] cursor-pointer text-center"
                    title="Spend 1 Stamina / take 1 Exertion"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Split Row: Primary Attributes Table (Left) + HTH/Kick/Lift/Free/Run/Init & 10-Phase Actions (Right) */}
            <div className="grid grid-cols-[1fr_108px] border-b-2 border-[var(--border-strong)]">
              {/* Primary Attributes Table (strictly aligned fixed-width numeric columns) */}
              <div className="border-r border-[var(--border-strong)]">
                <div className="px-2.5 py-1.5 text-xs font-bold text-[var(--ink-main)] bg-[var(--bg-well)] border-b border-[var(--border-strong)]">
                  Primary Attributes
                </div>
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px] uppercase tracking-wide text-[var(--ink-muted)]">
                      <th className="text-left px-2 py-1 font-semibold">Attr</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-12 border-l border-[var(--border-line)]">Base</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-11 border-l border-[var(--border-line)]">Adj</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-11 border-l border-[var(--border-line)]" title="In-play Attribute Bank (always editable)">
                        Bank
                      </th>
                      <th className="text-right px-2 py-1 font-semibold w-10 border-l border-[var(--border-line)]" title="Derived Aptitude (read-only)">
                        Apt
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {ST_ATTR_KEYS.map((k) => {
                      const entry = character.attrs[k];
                      const healthy = derived.healthyAttrs[k];
                      const eff = derived.effectiveAttrs[k];
                      const apt = derived.aptitudes[k];
                      const traitDelta = derived.traitAttrDeltas?.[k] || 0;
                      const isImpaired = eff < healthy;
                      const aspects = derived.attrAspects?.[k] || [];
                      return (
                        <React.Fragment key={k}>
                          <tr className="hover:bg-[var(--bg-hover)]">
                            <td className="px-1.5 py-0.5 font-medium text-[var(--ink-main)]">
                              <button
                                type="button"
                                onClick={() => executeRoll(`${ST_ATTR_LABELS[k]} Check`, eff, 0, 'attr')}
                                title={`Click to roll 1d20 vs ${ST_ATTR_LABELS[k]} (Current ${eff}${isImpaired ? ` · Healthy ${healthy}, globally impaired` : ''}${traitDelta !== 0 ? `, includes ${traitDelta > 0 ? `+${traitDelta}` : traitDelta} from full-attribute Traits` : ''})`}
                                className="text-left hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-1"
                              >
                                <span>{ST_ATTR_LABELS[k]}</span>
                                {isImpaired ? (
                                  <span className="text-[9.5px] font-mono-num font-bold text-[var(--danger)]">
                                    →{eff}
                                  </span>
                                ) : traitDelta !== 0 ? (
                                  <span className="text-[9.5px] font-mono-num font-bold text-[var(--accent)]">
                                    →{eff}
                                  </span>
                                ) : null}
                              </button>
                            </td>
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <CompactNumInput
                                min={0}
                                max={99}
                                showZero
                                ariaLabel={`${ST_ATTR_LABELS[k]} Base`}
                                value={entry.base}
                                disabled={locked}
                                onChange={(n) =>
                                  updateChar((p) => ({
                                    ...p,
                                    attrs: {
                                      ...p.attrs,
                                      [k]: { ...p.attrs[k], base: Math.max(0, n) },
                                    },
                                  }))
                                }
                                className={`w-full px-1 py-0.5 text-right font-mono-num bg-transparent focus:outline-none focus:bg-[var(--bg-well)] ${
                                  locked ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-main)]'
                                }`}
                              />
                            </td>
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <CompactNumInput
                                showZero
                                ariaLabel={`${ST_ATTR_LABELS[k]} Adj`}
                                value={entry.adj}
                                disabled={locked}
                                onChange={(n) =>
                                  updateChar((p) => ({
                                    ...p,
                                    attrs: {
                                      ...p.attrs,
                                      [k]: { ...p.attrs[k], adj: n },
                                    },
                                  }))
                                }
                                className="w-full px-1 py-0.5 text-right font-mono-num bg-transparent text-[var(--ink-muted)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                            {/* Attribute Bank stays interactive during In-Play lock */}
                            <td className="p-0 border-l border-[var(--border-line)]">
                              <CompactNumInput
                                min={0}
                                ariaLabel={`${ST_ATTR_LABELS[k]} Bank`}
                                value={entry.bank || 0}
                                placeholder="0"
                                onChange={(n) =>
                                  updateChar(
                                    (p) => ({
                                      ...p,
                                      attrs: {
                                        ...p.attrs,
                                        [k]: { ...p.attrs[k], bank: Math.max(0, n) },
                                      },
                                    }),
                                    true
                                  )
                                }
                                className="w-full px-1 py-0.5 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>
                            {/* Aptitude is strictly read-only */}
                            <td className="px-1.5 py-0.5 text-right font-mono-num font-semibold text-[var(--ink-main)] border-l border-[var(--border-line)] bg-[var(--bg-canvas)] select-none">
                              {apt}
                            </td>
                          </tr>
                          {aspects.map((att) => (
                            <tr
                              key={att.id}
                              className="bg-[var(--bg-well)]/60 text-[10.5px]"
                              title={`Situational Attribute Aspect from "${att.sourceName}" — does not alter base ${k} or base Aptitude`}
                            >
                              <td className="pl-3 pr-1 py-0.5 truncate">
                                <button
                                  type="button"
                                  onClick={() =>
                                    executeRoll(
                                      `${ST_ATTR_LABELS[k]} (${att.label})`,
                                      att.effectiveValue,
                                      0
                                    )
                                  }
                                  className="text-left hover:underline cursor-pointer truncate max-w-full"
                                  style={{ color: att.color }}
                                >
                                  ↳ {att.label}
                                </button>
                              </td>
                              <td
                                className="px-1 py-0.5 text-right font-mono-num font-bold border-l border-[var(--border-line)]"
                                style={{ color: att.color }}
                              >
                                {att.effectiveValue}
                              </td>
                              <td
                                className="px-1 py-0.5 text-right font-mono-num border-l border-[var(--border-line)]"
                                style={{ color: att.color }}
                              >
                                {att.delta > 0 ? `+${att.delta}` : att.delta}
                              </td>
                              <td className="px-1 py-0.5 text-right font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                                —
                              </td>
                              <td
                                className="px-1.5 py-0.5 text-right font-mono-num border-l border-[var(--border-line)] bg-[var(--bg-canvas)] select-none"
                                style={{ color: att.color }}
                              >
                                {att.effectiveApt}
                              </td>
                            </tr>
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Right Mini Column: Strictly Read-Only HTH/Kick/Lift/Free/Run/Init + Dynamic 10-Phase Actions */}
              <div className="flex flex-col justify-between text-[11px] bg-[var(--bg-canvas)]">
                <div className="p-1.5 space-y-1 border-b border-[var(--border-strong)]">
                  <div
                    className="flex items-center justify-between gap-1"
                    title={`Punch DV (Class IV): Healthy ${derived.healthyPunchDv}${derived.punchClass} (STR ${derived.healthyAttrs.STR}${derived.martialArtsLevel > 0 ? ` + 2×MA Lv${derived.martialArtsLevel}` : ''})${derived.punchDv !== derived.healthyPunchDv ? ` · Currently ${derived.punchDv}${derived.punchClass} (impaired STR ${derived.effectiveAttrs.STR})` : ''}`}
                  >
                    <span className="font-bold text-[var(--ink-main)]">HTH</span>
                    <span className="font-mono-num italic text-[var(--ink-main)]">
                      {derived.healthyPunchDv}{derived.punchClass}
                      {derived.punchDv !== derived.healthyPunchDv && (
                        <span className="text-[9px] not-italic text-[var(--danger)] ml-0.5">({derived.punchDv})</span>
                      )}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between gap-1"
                    title={`Kick DV (Class IV): Healthy ${derived.healthyKickDv}${derived.kickClass}${derived.kickDv !== derived.healthyKickDv ? ` · Currently ${derived.kickDv}${derived.kickClass} (impaired STR ${derived.effectiveAttrs.STR})` : ''}`}
                  >
                    <span className="font-bold text-[var(--ink-main)]">Kick</span>
                    <span className="font-mono-num italic text-[var(--ink-main)]">
                      {derived.healthyKickDv}{derived.kickClass}
                      {derived.kickDv !== derived.healthyKickDv && (
                        <span className="text-[9px] not-italic text-[var(--danger)] ml-0.5">({derived.kickDv})</span>
                      )}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between gap-1 pt-0.5 border-t border-[var(--border-line)]"
                    title={`Max Lift: Healthy ${derived.healthyMaxLiftKg}kg${derived.maxLiftKg !== derived.healthyMaxLiftKg ? ` · Currently ${derived.maxLiftKg}kg (impaired)` : ''}`}
                  >
                    <span className="font-bold text-[var(--ink-main)]">Lift</span>
                    <span className="font-mono-num text-[var(--ink-main)]">
                      {derived.healthyMaxLiftKg}kg
                      {derived.maxLiftKg !== derived.healthyMaxLiftKg && (
                        <span className="text-[9px] text-[var(--danger)] ml-0.5">({derived.maxLiftKg})</span>
                      )}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between gap-1"
                    title={`Free Carry (10% Lift): Healthy ${derived.healthyFreeCarryKg}kg${derived.freeCarryKg !== derived.healthyFreeCarryKg ? ` · Currently ${derived.freeCarryKg}kg (impaired)` : ''}`}
                  >
                    <span className="font-bold text-[var(--ink-muted)]">Free</span>
                    <span className="font-mono-num text-[var(--ink-main)]">
                      {derived.healthyFreeCarryKg}kg
                      {derived.freeCarryKg !== derived.healthyFreeCarryKg && (
                        <span className="text-[9px] text-[var(--danger)] ml-0.5">({derived.freeCarryKg})</span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-[var(--ink-muted)]">Run</span>
                    <span className="font-mono-num text-[var(--ink-main)]">{derived.runningSpeedMs}m/s</span>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-[var(--border-line)]">
                    <span className="text-[var(--ink-muted)]">Init</span>
                    <span
                      className="font-mono-num font-bold text-[var(--accent)] truncate"
                      title={`floor((Phys Speed + ${derived.quickInitLabel}) / 2): Healthy ${derived.quickInitHealthy}${derived.quickInitValue !== derived.quickInitHealthy ? ` · Currently ${derived.quickInitValue} (impaired)` : ''}`}
                    >
                      {derived.quickInitHealthy}
                      {derived.quickInitValue !== derived.quickInitHealthy && (
                        <span className="text-[9px] text-[var(--danger)]">→{derived.quickInitValue}</span>
                      )}{' '}
                      {derived.quickInitLabel}
                    </span>
                  </div>
                </div>

                {/* 10-Phase Actions Table (SpaceTime p. 42 — derived dynamically from effective Physical Speed) */}
                <div
                  className="p-1.5 flex-1"
                  title={`Phases derived from effective Physical Speed ${derived.physicalSpeedEff} (Off-phase penalty ${derived.offPhaseMod})`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-[var(--ink-main)]">Actions</span>
                    <span className="font-mono-num text-[10px] font-bold text-[var(--warn)]">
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

            {/* Bottom: Traits & Disadvantages Manager + Catalog (SpaceTime pp. 22–24, 20 AP/SP cap per category) */}
            <div
              onDragOver={(e) => {
                if (!locked && dragTrait) {
                  e.preventDefault();
                  setTraitDropOver(true);
                }
              }}
              onDragLeave={() => setTraitDropOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setTraitDropOver(false);
                if (!locked && dragTrait) {
                  handleAddCatalogTrait(dragTrait);
                  setDragTrait(null);
                }
              }}
              className={`flex-1 flex flex-col transition-colors ${
                traitDropOver ? 'bg-[var(--accent-soft)] ring-2 ring-inset ring-[var(--accent)]' : ''
              }`}
            >
              <div className="px-2 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1">
                <span
                  className="text-xs font-bold text-[var(--ink-main)]"
                  title="Max 20 AP/SP bonus per disadvantage category (SpaceTime pp. 22–23)"
                >
                  Traits &amp; Disads{' '}
                  <span className="text-[9.5px] font-normal text-[var(--ink-muted)]">
                    ({isTimeLords ? 'TL 2E' : 'ST 1988'})
                  </span>
                </span>
                {!locked && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setTraitCatalogOpen((o) => !o)}
                      className={`px-1.5 py-0.5 border text-[10.5px] font-semibold cursor-pointer ${
                        traitCatalogOpen
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {traitCatalogOpen ? 'Hide Catalog' : 'Catalog'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateChar((p) => ({
                          ...p,
                          traits: [
                            ...p.traits,
                            { id: makeStId('tr'), name: '', value: -2, pool: 'A', category: 'psych' },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10.5px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Row
                    </button>
                  </div>
                )}
              </div>

              {/* Collapsible Searchable SpaceTime & TimeLords Advantages / Disadvantages Catalog */}
              {!locked && traitCatalogOpen && (
                <div className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 space-y-1.5">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={traitSearch}
                      onChange={(e) => setTraitSearch(e.target.value)}
                      placeholder={`Search ${ST_TRAITS_CATALOG.length} SpaceTime & TimeLords ads/disads (name, page)…`}
                      className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    {traitSearch && (
                      <button
                        type="button"
                        onClick={() => setTraitSearch('')}
                        className="px-1.5 py-1 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                        title="Clear search"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10.5px]">
                    <select
                      value={traitCatFilter}
                      onChange={(e) => setTraitCatFilter(e.target.value as 'all' | STDisadCategory)}
                      className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="all">All Types ({ST_TRAITS_CATALOG.length})</option>
                      <option value="advantage">Advantages (TL AP)</option>
                      <option value="psych">Psych / Phobias</option>
                      <option value="handicap">Handicaps (ST)</option>
                      <option value="attr_max">Attribute Max</option>
                      <option value="enemy">Enemies / Hunted</option>
                      <option value="friends">Friends / Oblig. (TL)</option>
                      <option value="weight">Weight &amp; Build</option>
                      <option value="other">Age / Illit. / Vuln.</option>
                    </select>
                    <select
                      value={traitSourceFilter}
                      onChange={(e) =>
                        setTraitSourceFilter(e.target.value as 'active' | 'all' | 'spacetime' | 'timelords')
                      }
                      className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="active">Active ({isTimeLords ? 'TL 2E' : 'ST 1988'})</option>
                      <option value="all">All Books</option>
                      <option value="spacetime">SpaceTime (1988)</option>
                      <option value="timelords">TimeLords 2E</option>
                    </select>
                    <select
                      value={traitPoolOverride}
                      onChange={(e) => setTraitPoolOverride(e.target.value as 'auto' | STPoolType)}
                      title="Choose whether added catalog traits use their default pool or go directly into AP or SP (TL 2E Advantages are always AP ONLY)"
                      className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="auto">Pool: Default</option>
                      <option value="A">Force AP (A)</option>
                      <option value="S">Force SP (S)</option>
                    </select>
                  </div>

                  {/* Active Disadvantage Ruleset Category Cap Tracker */}
                  {(['psych', 'handicap', 'attr_max', 'enemy', 'friends', 'weight', 'other'] as STDisadCategory[]).some(
                    (c) => (derived.disadCategoryTotals[c] || 0) > 0
                  ) && (
                    <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono-num">
                      {(['psych', 'handicap', 'attr_max', 'enemy', 'friends', 'weight', 'other'] as STDisadCategory[])
                        .filter((c) => (derived.disadCategoryTotals[c] || 0) > 0)
                        .map((c) => {
                          const tot = derived.disadCategoryTotals[c] || 0;
                          const cap = getDisadCategoryCap(c);
                          const over = cap !== null && tot > cap;
                          return (
                            <span
                              key={c}
                              className={`px-1 py-0.5 border ${
                                over
                                  ? 'border-[var(--danger)] bg-[var(--danger)]/15 text-[var(--danger)] font-bold'
                                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {ST_DISAD_CATEGORY_INFO[c].label.split(' ')[0]} {tot}
                              {cap !== null ? `/${cap}` : ''}
                            </span>
                          );
                        })}
                    </div>
                  )}

                  {/* Custom Attribute Maximum Builder (ST p. 22 / TL p. 39: +2 AP/SP per -1 below normal max 20) */}
                  {traitCatFilter === 'attr_max' && (
                    <div className="p-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-bold text-[var(--ink-main)]">Custom Attribute Max</span>
                        <span className="text-[var(--ink-muted)] font-mono-num">
                          +2 pts per −1 below 20 (cap {isTimeLords ? '10 TL' : '20 ST'})
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px]">
                        <select
                          aria-label="Attribute to cap"
                          value={customAttrMaxKey}
                          onChange={(e) => setCustomAttrMaxKey(e.target.value as STAttrKey)}
                          className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                        >
                          {ST_ATTR_KEYS.map((ak) => (
                            <option key={ak} value={ak}>
                              {ak} ({ST_ATTR_LABELS[ak]})
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Maximum attribute cap"
                          value={customAttrMaxCap}
                          onChange={(e) => setCustomAttrMaxCap(Number(e.target.value))}
                          className="px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] font-mono-num cursor-pointer"
                        >
                          {Array.from({ length: 10 }, (_, idx) => 19 - idx).map((capVal) => (
                            <option key={capVal} value={capVal}>
                              Max {capVal} (−{(20 - capVal) * 2})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAddCustomAttrMax}
                          className="ml-auto px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] hover:border-[var(--accent)] cursor-pointer shrink-0"
                        >
                          + −{(20 - customAttrMaxCap) * 2}
                          {traitPoolOverride === 'auto' ? 'A' : traitPoolOverride}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-line)] border border-[var(--border-line)] bg-[var(--bg-surface)]">
                    {filteredTraitCatalog.length === 0 ? (
                      <div className="px-2 py-3 text-[11px] text-[var(--ink-muted)] italic text-center">
                        No matching advantages or disadvantages.
                      </div>
                    ) : (
                      filteredTraitCatalog.map((entry) => {
                        const targetPool: STPoolType = entry.apOnly
                          ? 'A'
                          : traitPoolOverride === 'auto'
                            ? entry.defaultPool
                            : traitPoolOverride;
                        const isAdv = entry.kind === 'advantage' || entry.defaultValue > 0;
                        const valLabel =
                          entry.pairedSpValue !== undefined
                            ? `${entry.defaultValue > 0 ? '+' : ''}${entry.defaultValue}A/${entry.pairedSpValue > 0 ? '+' : ''}${entry.pairedSpValue}S`
                            : `${entry.defaultValue > 0 ? '+' : ''}${entry.defaultValue}${targetPool}`;
                        const isWeightLinked = entry.weightShiftCols !== undefined;
                        const isWeightActive =
                          isWeightLinked && derived.clampedWeightMod === entry.weightShiftCols;
                        const isIllitLinked = Boolean(entry.togglesIlliterate);
                        const isIllitActive = isIllitLinked && Boolean(character.illiterate);
                        const isSpecialActive = isWeightActive || isIllitActive;
                        return (
                          <div
                            key={entry.id}
                            draggable
                            onDragStart={() => setDragTrait(entry)}
                            onDragEnd={() => {
                              setDragTrait(null);
                              setTraitDropOver(false);
                            }}
                            title={entry.summary}
                            className={`px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] cursor-grab active:cursor-grabbing hover:bg-[var(--bg-well)] ${
                              isSpecialActive ? 'bg-[var(--accent)]/10' : ''
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span className="font-semibold text-[var(--ink-main)] truncate">
                                  {entry.name}
                                </span>
                                <span
                                  className={`text-[9px] font-mono-num px-1 border shrink-0 ${
                                    isAdv
                                      ? 'border-emerald-500/50 text-emerald-500 bg-emerald-500/10'
                                      : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-well)]'
                                  }`}
                                >
                                  {entry.category === 'advantage'
                                    ? 'ADV'
                                    : entry.category === 'attr_max'
                                      ? 'ATTR MAX'
                                      : entry.category === 'friends'
                                        ? 'FRIENDS'
                                        : entry.category.toUpperCase()}
                                </span>
                                {entry.apOnly && (
                                  <span
                                    className="text-[9px] font-mono-num px-1 border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 shrink-0"
                                    title="TimeLords 2E p. 38: Advantages must be bought with Attribute Points (AP) ONLY"
                                  >
                                    AP ONLY
                                  </span>
                                )}
                                {isWeightLinked && (
                                  <span
                                    className={`text-[9px] font-mono-num px-1 border shrink-0 ${
                                      isWeightActive
                                        ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok)]/10 font-bold'
                                        : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-canvas)]'
                                    }`}
                                    title="Directly updates the Weight box (kg, BP/BR & permanent encumbrance)"
                                  >
                                    {isWeightActive ? 'ACTIVE' : 'WEIGHT BOX'}
                                  </span>
                                )}
                                {isIllitLinked && (
                                  <span
                                    className={`text-[9px] font-mono-num px-1 border shrink-0 ${
                                      isIllitActive
                                        ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok)]/10 font-bold'
                                        : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-canvas)]'
                                    }`}
                                    title="Synced with the Illiterate checkbox (ST p. 37)"
                                  >
                                    {isIllitActive ? 'ACTIVE' : 'ILLITERATE'}
                                  </span>
                                )}
                                {entry.source === 'timelords' && (
                                  <span className="text-[9px] font-mono-num px-1 border border-[var(--accent)]/50 text-[var(--accent)] bg-[var(--accent)]/10 shrink-0">
                                    TL2E
                                  </span>
                                )}
                                {entry.source === 'spacetime' && (
                                  <span className="text-[9px] font-mono-num px-1 border border-[var(--warn)]/50 text-[var(--warn)] bg-[var(--warn)]/10 shrink-0">
                                    ST88
                                  </span>
                                )}
                                <span className="text-[9px] font-mono-num text-[var(--ink-muted)] shrink-0">
                                  {entry.pageRef}
                                </span>
                              </div>
                              <div className="text-[10px] text-[var(--ink-muted)] truncate">
                                {entry.summary}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddCatalogTrait(entry)}
                              className={`px-1.5 py-0.5 text-[10.5px] font-mono-num font-bold border shrink-0 cursor-pointer hover:border-[var(--accent)] ${
                                isSpecialActive
                                  ? 'border-[var(--ok)] bg-[var(--ok)]/15 text-[var(--ok)]'
                                  : isAdv
                                    ? 'border-emerald-500/50 bg-[var(--bg-well)] text-emerald-500'
                                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)]'
                              }`}
                              title={
                                isIllitLinked
                                  ? isIllitActive
                                    ? 'Illiterate is currently enabled — click to turn off'
                                    : 'Enable Illiterate (ST p. 37 — refunds 50% of level-14 base language)'
                                  : isWeightLinked
                                    ? isWeightActive
                                      ? 'Currently active in Weight box — click to reset Weight to 0 (Std)'
                                      : `Sets Weight Disadvantage to ${entry.weightShiftCols! > 0 ? `+${entry.weightShiftCols}` : entry.weightShiftCols} STR col (${valLabel}) and updates character weight`
                                    : `Click or drag to add (${valLabel})`
                              }
                            >
                              {isIllitLinked
                                ? isIllitActive
                                  ? '✓ Active'
                                  : 'Toggle'
                                : isWeightActive
                                  ? `✓ ${valLabel}`
                                  : isWeightLinked
                                    ? `Set ${valLabel}`
                                    : `+ ${valLabel}`}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {derived.disadCapViolations.length > 0 && (
                <div className="px-2 py-1 bg-[var(--danger)]/15 border-b border-[var(--danger)]/40 text-[10px] text-[var(--danger)] font-semibold">
                  {derived.disadCapViolations.map((v) => (
                    <div key={v}>⚠ {v}</div>
                  ))}
                </div>
              )}
              <table className="w-full table-fixed border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10px] text-[var(--ink-muted)]">
                    <th className="text-left px-1.5 py-0.5 font-semibold">Trait / Disadvantage</th>
                    <th className="text-center px-1 py-0.5 font-semibold w-20">Cat</th>
                    <th className="text-right px-1.5 py-0.5 font-semibold w-14">Val</th>
                    <th className="text-center px-1 py-0.5 font-semibold w-10">Pool</th>
                    {!locked && <th className="w-11" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-line)]">
                  {/* Live-Synced Weight Disadvantage Row (linked 1:1 with the Weight box) */}
                  {derived.clampedWeightMod !== 0 && (
                    <tr className="bg-[var(--accent)]/5 hover:bg-[var(--bg-hover)]">
                      <td className="px-1.5 py-1">
                        <div className="font-semibold text-[var(--ink-main)] leading-tight">
                          {derived.clampedWeightMod === -2
                            ? 'Very Light / Frail (−2 STR cols)'
                            : derived.clampedWeightMod === -1
                              ? 'Underweight / Slight (−1 STR col)'
                              : derived.clampedWeightMod === 1
                                ? 'Heavy / Overweight (+1 STR col)'
                                : 'Very Heavy / Obese (+2 STR cols)'}
                        </div>
                        <div className="text-[9.5px] font-mono-num text-[var(--ink-muted)] leading-tight">
                          {derived.weightKg} kg (base {derived.baseWeightKg} kg
                          {derived.permanentWeightEncumbranceKg > 0
                            ? ` · +${derived.permanentWeightEncumbranceKg} kg perm. enc.`
                            : ''}
                          ) · synced w/ Weight box
                        </div>
                      </td>
                      <td className="p-0 border-l border-[var(--border-line)]">
                        <select
                          aria-label="Weight disadvantage STR column shift"
                          disabled={locked}
                          value={derived.clampedWeightMod}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              weightMod: Math.max(-2, Math.min(2, Number(e.target.value) || 0)),
                              customWeightKg: null,
                            }))
                          }
                          className="w-full px-0.5 py-1 text-[10px] font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none cursor-pointer disabled:opacity-75"
                          title="Synced with the Weight Disadv dropdown"
                        >
                          <option value={-2}>Wt −2c</option>
                          <option value={-1}>Wt −1c</option>
                          <option value={0}>0 (Std)</option>
                          <option value={1}>Wt +1c</option>
                          <option value={2}>Wt +2c</option>
                        </select>
                      </td>
                      <td className="px-1.5 py-1 border-l border-[var(--border-line)] text-right font-mono-num font-bold text-[var(--ink-main)]">
                        −{Math.abs(derived.clampedWeightMod) * 5}
                      </td>
                      <td className="p-0 border-l border-[var(--border-line)]">
                        <select
                          aria-label="Weight disadvantage bonus pool"
                          disabled={locked}
                          value={character.weightPool}
                          onChange={(e) =>
                            updateChar((p) => ({ ...p, weightPool: e.target.value as STPoolType }))
                          }
                          className="w-full px-0.5 py-1 text-center font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none cursor-pointer disabled:opacity-75"
                        >
                          <option value="A">A</option>
                          <option value="S">S</option>
                        </select>
                      </td>
                      {!locked && (
                        <td className="p-0 border-l border-[var(--border-line)] text-center">
                          <button
                            type="button"
                            onClick={() => {
                              updateChar((p) => ({ ...p, weightMod: 0, customWeightKg: null }));
                              onNotify('Reset Weight Disadvantage to 0 (Std).');
                            }}
                            title="Reset Weight Disadvantage to 0 (Std)"
                            className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  )}
                  {character.traits.length === 0 && derived.clampedWeightMod === 0 ? (
                    <tr>
                      <td colSpan={locked ? 4 : 5} className="px-2 py-2 text-[11px] text-[var(--ink-muted)] italic">
                        {locked
                          ? 'No traits or disadvantages recorded.'
                          : 'Click "Catalog" to pick or drag SpaceTime / TimeLords ads & disads, or "+ Row".'}
                      </td>
                    </tr>
                  ) : (
                    character.traits.map((tr) => {
                      const cat: STDisadCategory = tr.category || (tr.value > 0 ? 'advantage' : 'other');
                      const isPsych = cat === 'psych' && tr.value < 0;
                      const psychPen = Math.abs(tr.value);
                      const wilUmcDelta = stUmcDelta(derived.effectiveAttrs.WIL, psychPen);
                      const wilTarget = Math.max(1, derived.effectiveAttrs.WIL - wilUmcDelta);
                      const dynamicPsychNote =
                        isPsych && tr.note
                          ? tr.note
                              .replace(/([−\-])\d+(\s*(?:UMC modifier(?:\s*\([−\-]\d+%\))?\s*)?to\s+(?:Willpower|WIL))/gi, `−${psychPen} UMC modifier (−${psychPen * 5}%) to WIL`)
                          : tr.note;
                      const trMods = tr.modifiers || [];
                      const trColor = tr.highlightColor || '#16a34a';
                      return (
                        <tr key={tr.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="p-0">
                            <input
                              type="text"
                              value={tr.name}
                              readOnly={locked}
                              placeholder="e.g. Stubborn-3"
                              title={
                                dynamicPsychNote
                                  ? `${dynamicPsychNote}${
                                      isPsych
                                        ? ` · UMC −${psychPen} (−${wilUmcDelta}) → WIL roll ≤ ${wilTarget} (20 always fails)`
                                        : ''
                                    }`
                                  : isPsych
                                    ? `Phobia/Psych Willpower check: UMC −${psychPen} (${psychPen * 5}% → −${wilUmcDelta} from WIL ${derived.effectiveAttrs.WIL}) → Roll ≤ ${wilTarget} (20 always fails)`
                                    : ST_DISAD_CATEGORY_INFO[cat]?.note
                              }
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  traits: p.traits.map((x) => (x.id === tr.id ? { ...x, name: e.target.value } : x)),
                                }))
                              }
                              className="w-full px-1.5 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                            />
                            {isPsych && (
                              <div className="px-1.5 pb-0.5 text-[9.5px] text-[var(--warn)] font-mono-num">
                                WIL ≤ {wilTarget} (UMC −{psychPen} → −{wilUmcDelta}; 20 fails)
                              </div>
                            )}
                            {trMods.length > 0 && (
                              <div className="px-1.5 pb-1 flex flex-wrap gap-1">
                                {trMods.map((m) => (
                                  <span
                                    key={m.id}
                                    className="px-1 py-0 text-[9px] font-mono-num font-bold border"
                                    style={{ borderColor: trColor, color: trColor }}
                                  >
                                    {formatSTTraitModChip(m)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="p-0 border-l border-[var(--border-line)]">
                            <select
                              disabled={locked}
                              value={cat}
                              onChange={(e) =>
                                updateChar((p) => ({
                                  ...p,
                                  traits: p.traits.map((x) =>
                                    x.id === tr.id ? { ...x, category: e.target.value as STDisadCategory } : x
                                  ),
                                }))
                              }
                              className="w-full px-0.5 py-1 text-[10px] bg-transparent text-[var(--ink-muted)] focus:outline-none cursor-pointer disabled:opacity-75"
                            >
                              <option value="psych">Psych</option>
                              <option value="attr_max">AttrMax</option>
                              <option value="handicap">Handicap</option>
                              <option value="enemy">Enemy</option>
                              <option value="friends">Friends</option>
                              <option value="weight">Weight</option>
                              <option value="other">Other</option>
                              <option value="advantage">Adv (+)</option>
                            </select>
                          </td>
                          <td className="p-0 border-l border-[var(--border-line)]">
                            <CompactNumInput
                              showZero
                              value={tr.value}
                              disabled={locked}
                              ariaLabel={`Trait value for ${tr.name || 'trait'}`}
                              onChange={(nextVal) => {
                                updateChar((p) => {
                                  const nextTraits = p.traits.map((x) => {
                                    if (x.id !== tr.id) return x;
                                    let updatedNote = x.note;
                                    if ((x.category || 'other') === 'psych' && nextVal < 0 && updatedNote) {
                                      const absV = Math.abs(nextVal);
                                      updatedNote = updatedNote.replace(
                                        /([−\-])\d+(\s*(?:UMC modifier(?:\s*\([−\-]\d+%\))?\s*)?to\s+(?:Willpower|WIL))/gi,
                                        `−${absV} UMC modifier (−${absV * 5}%) to WIL`
                                      );
                                    }
                                    return { ...x, value: nextVal, note: updatedNote };
                                  });
                                  const cap = getDisadCategoryCap(cat);
                                  if (nextVal < 0 && cap !== null) {
                                    const weightBase = cat === 'weight' ? Math.abs(p.weightMod || 0) * 5 : 0;
                                    const sumCat =
                                      weightBase +
                                      nextTraits
                                        .filter((x) => (x.category || 'other') === cat && x.value < 0)
                                        .reduce((acc, x) => acc + Math.abs(x.value), 0);
                                    if (sumCat > cap) {
                                      onNotify(
                                        `Warning: ${ST_DISAD_CATEGORY_INFO[cat].label} totals ${sumCat} pts (cap is ${cap} AP/SP).`
                                      );
                                    }
                                  }
                                  return { ...p, traits: nextTraits };
                                });
                              }}
                              className="w-full px-1.5 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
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
                              className="w-full px-0.5 py-1 text-center font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none cursor-pointer disabled:opacity-75"
                            >
                              <option value="A">A</option>
                              <option value="S">S</option>
                            </select>
                          </td>
                          {!locked && (
                            <td className="text-center border-l border-[var(--border-line)]">
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label="Edit trait attribute aspects"
                                  title="Attach Attribute or Attribute Aspect modifiers (e.g. PER Sight, STR Upper Body, Custom)"
                                  onClick={() => setTraitModModalId(tr.id)}
                                  className="p-0.5 cursor-pointer"
                                  style={{ color: trMods.length > 0 ? trColor : 'var(--ink-muted)' }}
                                >
                                  <Sliders className="w-3 h-3" />
                                </button>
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
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── COLUMN 2: CHARACTER PORTRAIT GALLERY + READ-ONLY POINT TOTALS ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col justify-between">
            {/* Portrait Gallery (Exact CORPS Parity: Drag+Drop Files/URLs, Permanent URL Copy, Video, Reorder, Single/Multi-Grid) */}
            <div
              onDragStartCapture={() => {
                internalGalleryDragRef.current = true;
              }}
              onDragEndCapture={() => {
                internalGalleryDragRef.current = false;
              }}
              onDragOver={(e) => {
                if (internalGalleryDragRef.current) return;
                e.preventDefault();
                if (!photoDragOver) setPhotoDragOver(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setPhotoDragOver(false);
                }
              }}
              onDrop={(e) => void handlePhotoDrop(e)}
              className={`flex-1 flex flex-col min-h-[340px] transition-colors ${
                photoDragOver ? 'bg-[var(--accent-soft)]/30 ring-2 ring-inset ring-[var(--accent)]' : ''
              }`}
            >
              {/* Header Bar */}
              <div className="px-2.5 py-1.5 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Pictures ({validPhotos.length})</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => setShowMediaUploader((v) => !v)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border cursor-pointer ${
                        showMediaUploader
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--bg-canvas)] text-[var(--ink-main)] border-[var(--border-line)] hover:border-[var(--accent)]'
                      }`}
                    >
                      <Upload className="w-3 h-3" />
                      {showMediaUploader ? 'Hide Add' : 'Add Media'}
                    </button>
                  )}
                  {validPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPhotoFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
                      title={photoFitMode === 'cover' ? 'Filling frame — click to Fit full image' : 'Fitting full image — click to Fill frame'}
                      className="px-1.5 py-0.5 text-[10px] font-bold uppercase border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {photoFitMode === 'cover' ? 'Fill' : 'Fit'}
                    </button>
                  )}
                  {validPhotos.length > 0 && (
                    <div className="flex border border-[var(--border-line)]">
                      <button
                        type="button"
                        onClick={() => updateChar((p) => ({ ...p, photoViewMode: 'single' }), true)}
                        className={`px-1.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                          character.photoViewMode !== 'grid'
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                        }`}
                      >
                        Single
                      </button>
                      <button
                        type="button"
                        onClick={() => updateChar((p) => ({ ...p, photoViewMode: 'grid' }), true)}
                        className={`px-1.5 py-0.5 text-[10px] font-bold uppercase border-l border-[var(--border-line)] cursor-pointer ${
                          character.photoViewMode === 'grid'
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                        }`}
                      >
                        Grid
                      </button>
                    </div>
                  )}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*,video/mp4,video/webm"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length) void processPhotoFiles(files);
                      e.currentTarget.value = '';
                    }}
                  />
                </div>
              </div>

              {/* Portrait Canvas */}
              <div className="flex-1 min-h-0 p-2 bg-[var(--bg-canvas)] flex flex-col gap-2">
                {validPhotos.length === 0 ? (
                  <div
                    onClick={() => !locked && photoInputRef.current?.click()}
                    className={`flex-1 min-h-[260px] border-2 border-dashed flex flex-col items-center justify-center text-center p-4 transition-colors ${
                      photoDragOver
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                        : 'border-[var(--border-line)] bg-[var(--bg-well)]/40 hover:border-[var(--accent)]'
                    } ${!locked ? 'cursor-pointer' : ''}`}
                  >
                    <ImageIcon className="w-8 h-8 text-[var(--ink-muted)] opacity-50 mb-1.5" />
                    <p className="text-xs font-semibold text-[var(--ink-main)]">
                      {photoDragOver ? 'Drop images, GIFs, videos or links here' : 'Drop pictures, GIFs, videos, or links here'}
                    </p>
                    <p className="text-[10.5px] text-[var(--ink-muted)] mt-0.5">
                      Pasted &amp; dropped links are saved internally so dead URLs never break art.
                    </p>
                    {!locked && (
                      <div className="mt-2.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="px-2.5 py-1 text-[11px] font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                        >
                          Upload Files
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowMediaUploader(true)}
                          className="px-2.5 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          Paste URL
                        </button>
                      </div>
                    )}
                  </div>
                ) : character.photoViewMode === 'grid' ? (
                  <div className="relative flex-1 min-h-[300px]">
                    <div className="absolute inset-0 overflow-y-auto grid grid-cols-2 gap-1.5 content-start pr-0.5">
                      {validPhotos.map((ph, idx) => {
                        const isVid = isVideoMediaItem(ph);
                        return (
                          <div
                            key={ph.id}
                            className={`border bg-[var(--bg-surface)] flex flex-col ${
                              idx === activePhotoIdx ? 'border-[var(--accent)]' : 'border-[var(--border-line)]'
                            }`}
                          >
                            <div
                              onClick={() => {
                                updateChar((p) => ({ ...p, activePhotoIdx: idx }), true);
                                setLightboxIdx(idx);
                              }}
                              title="Click to open fullscreen gallery"
                              className="h-32 bg-[var(--bg-well)] flex items-center justify-center overflow-hidden cursor-zoom-in relative"
                            >
                              {isRenderableMediaUrl(ph.imageData) ? (
                                isVid ? (
                                  <video
                                    src={ph.imageData}
                                    autoPlay
                                    loop
                                    muted={videoMuted}
                                    playsInline
                                    className={`w-full h-full ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
                                  />
                                ) : (
                                  <img
                                    src={ph.imageData}
                                    alt={ph.caption || `Picture ${idx + 1}`}
                                    draggable={false}
                                    onDragStart={(e) => e.preventDefault()}
                                    className={`w-full h-full ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} select-none`}
                                  />
                                )
                              ) : isMediaPointer(ph.imageData) ? (
                                <span className="text-[11px] text-[var(--ink-muted)] animate-pulse">Loading media…</span>
                              ) : (
                                <span className="text-[11px] text-[var(--ink-muted)]">Media</span>
                              )}
                              {isVid && (
                                <span className="absolute top-1 left-1 px-1 py-0.5 bg-black/70 text-white text-[9px] font-bold flex items-center gap-0.5">
                                  <Film className="w-2.5 h-2.5" /> VID
                                </span>
                              )}
                            </div>
                            <div className="px-1.5 py-1 border-t border-[var(--border-line)] flex items-center justify-between gap-1">
                              <span className="text-[10px] text-[var(--ink-muted)] truncate">
                                {ph.caption || `#${idx + 1}`}
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {validPhotos.length > 1 && !locked && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() => movePhoto(idx, -1)}
                                      className="px-0.5 text-[10px] text-[var(--ink-muted)] hover:text-[var(--accent)] disabled:opacity-30 cursor-pointer"
                                      title="Move earlier"
                                    >
                                      ←
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === validPhotos.length - 1}
                                      onClick={() => movePhoto(idx, 1)}
                                      className="px-0.5 text-[10px] text-[var(--ink-muted)] hover:text-[var(--accent)] disabled:opacity-30 cursor-pointer"
                                      title="Move later"
                                    >
                                      →
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  title="Copy picture"
                                  onClick={() => {
                                    void handleCopyPhoto(ph);
                                    flashPhotoAction('Copied');
                                  }}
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
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 flex flex-col gap-1.5">
                    {/* Main Single Stage */}
                    <div className="relative flex-1 min-h-[280px] bg-[var(--bg-well)] border border-[var(--border-line)] overflow-hidden">
                      {activePhoto && isRenderableMediaUrl(activePhoto.imageData) ? (
                        isVideoMediaItem(activePhoto) ? (
                          <>
                            <video
                              src={activePhoto.imageData}
                              autoPlay
                              loop
                              muted={videoMuted}
                              playsInline
                              onClick={() => setLightboxIdx(activePhotoIdx)}
                              className={`absolute inset-0 w-full h-full ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} cursor-zoom-in`}
                            />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setVideoMuted((m) => !m);
                              }}
                              title={videoMuted ? 'Unmute video' : 'Mute video'}
                              className="absolute top-1.5 right-1.5 z-10 p-1 bg-black/70 text-white border border-white/20 cursor-pointer"
                            >
                              {videoMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                            </button>
                          </>
                        ) : (
                          <img
                            src={activePhoto.imageData}
                            alt={activePhoto.caption || character.name || 'Character portrait'}
                            draggable={false}
                            onClick={() => setLightboxIdx(activePhotoIdx)}
                            title="Click to open fullscreen gallery"
                            onDragStart={(e) => e.preventDefault()}
                            className={`absolute inset-0 w-full h-full ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} select-none cursor-zoom-in`}
                          />
                        )
                      ) : activePhoto && isMediaPointer(activePhoto.imageData) ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-xs text-[var(--ink-muted)] animate-pulse">Loading media…</span>
                        </div>
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-xs text-[var(--ink-muted)]">No preview</span>
                        </div>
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
                            className="absolute left-1 top-1/2 -translate-y-1/2 z-10 p-1 bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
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
                            className="absolute right-1 top-1/2 -translate-y-1/2 z-10 p-1 bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <span className="absolute bottom-1 right-1 z-10 px-1.5 py-0.5 bg-black/70 text-white font-mono text-[10px]">
                            {activePhotoIdx + 1} / {validPhotos.length}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Caption + Action Bar */}
                    {activePhoto && (
                      <div className="shrink-0 flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                        <input
                          type="text"
                          value={activePhoto.caption || ''}
                          readOnly={locked}
                          placeholder={`Caption (#${activePhotoIdx + 1})`}
                          onChange={(e) =>
                            updateChar((p) => ({
                              ...p,
                              photos: p.photos.map((ph, i) =>
                                i === activePhotoIdx ? { ...ph, caption: e.target.value } : ph
                              ),
                            }))
                          }
                          className="flex-1 min-w-[90px] px-1.5 py-0.5 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                        />
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            title="Fullscreen gallery"
                            onClick={() => setLightboxIdx(activePhotoIdx)}
                            className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Maximize2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Copy picture"
                            onClick={() => {
                              void handleCopyPhoto(activePhoto);
                              flashPhotoAction('Copied');
                            }}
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
                          {validPhotos.length > 1 && !locked && (
                            <>
                              <button
                                type="button"
                                disabled={activePhotoIdx === 0}
                                title="Move earlier"
                                onClick={() => movePhoto(activePhotoIdx, -1)}
                                className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-30 cursor-pointer font-mono text-[10px]"
                              >
                                ←
                              </button>
                              <button
                                type="button"
                                disabled={activePhotoIdx === validPhotos.length - 1}
                                title="Move later"
                                onClick={() => movePhoto(activePhotoIdx, 1)}
                                className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] disabled:opacity-30 cursor-pointer font-mono text-[10px]"
                              >
                                →
                              </button>
                            </>
                          )}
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

                    {/* Thumbnail Strip (matching CORPS gallery) */}
                    {validPhotos.length > 1 && (
                      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 shrink-0">
                        {validPhotos.map((ph, idx) => (
                          <button
                            key={ph.id}
                            type="button"
                            onClick={() => updateChar((p) => ({ ...p, activePhotoIdx: idx }), true)}
                            className={`w-10 h-10 shrink-0 border overflow-hidden bg-[var(--bg-well)] cursor-pointer relative ${
                              idx === activePhotoIdx
                                ? 'border-2 border-[var(--accent)]'
                                : 'border-[var(--border-line)] opacity-75 hover:opacity-100'
                            }`}
                            title={ph.caption || `Picture #${idx + 1}`}
                          >
                            {isRenderableMediaUrl(ph.imageData) ? (
                              isVideoMediaItem(ph) ? (
                                <video src={ph.imageData} muted playsInline className="w-full h-full object-cover" />
                              ) : (
                                <img
                                  src={ph.imageData}
                                  alt={ph.caption || `#${idx + 1}`}
                                  draggable={false}
                                  onDragStart={(e) => e.preventDefault()}
                                  className="w-full h-full object-cover"
                                />
                              )
                            ) : (
                              <span className="text-[9px] text-[var(--ink-muted)]">#{idx + 1}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible CORPS-Style Add Media Drawer (Caption + Upload + Permanent URL Copy) */}
                {showMediaUploader && !locked && (
                  <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-2 space-y-1.5 text-xs shrink-0">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={photoCaptionInput}
                        onChange={(e) => setPhotoCaptionInput(e.target.value)}
                        placeholder="Optional caption (e.g. Combat Rig)"
                        className="flex-1 min-w-0 px-1.5 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="px-2 py-1 text-[10.5px] font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer shrink-0"
                      >
                        + Upload
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={photoUrlDraft}
                        onChange={(e) => setPhotoUrlDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !photoUploadProgress) {
                            e.preventDefault();
                            void handleAddPhotoUrl();
                          }
                        }}
                        disabled={Boolean(photoUploadProgress)}
                        placeholder="https://… image/GIF/video URL (saved internally)"
                        className="flex-1 min-w-0 px-1.5 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)] disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={Boolean(photoUploadProgress)}
                        onClick={() => void handleAddPhotoUrl()}
                        className="px-2 py-1 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {photoUploadProgress ? 'Saving…' : 'Save URL'}
                      </button>
                    </div>
                    <p className="text-[10px] text-[var(--ink-muted)]">
                      Tip: Drag &amp; drop files or browser image links directly onto the portrait box.
                    </p>
                  </div>
                )}

                {(photoUploadProgress || photoError || photoActionDone) && (
                  <div className="text-[10.5px] shrink-0">
                    {photoUploadProgress && <div className="text-[var(--accent)] font-semibold">{photoUploadProgress}</div>}
                    {photoActionDone && <div className="text-[var(--ok)] font-semibold">{photoActionDone}</div>}
                    {photoError && <div className="text-[var(--danger)]">{photoError}</div>}
                  </div>
                )}

                {/* Confirm-Before-Delete Banner (Single & Multi-Grid) */}
                {pendingDeletePhotoIdx !== null && (
                  <div className="p-2 border border-[var(--danger)] bg-[var(--danger)]/10 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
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

            {/* Bottom: Point Totals Block (STRICTLY READ-ONLY — Overrides live in GM Settings modal) */}
            <div className="border-t-2 border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="px-2.5 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--ink-main)]">Point Totals</span>
                <button
                  type="button"
                  onClick={() => setGmSettingsOpen(true)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  title="Edit Starting AP/SP, Base Credits, and Campaign Rules in GM Settings"
                >
                  <Settings className="w-3 h-3" />
                  <span>GM Settings</span>
                </button>
              </div>
              <div className="divide-y divide-[var(--border-line)] text-xs select-none">
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Starting Attribute Points</span>
                  <span className="font-mono-num font-bold text-[var(--ink-main)]">{character.startingAp}</span>
                </div>
                <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Starting Skill Points</span>
                  <span className="font-mono-num font-bold text-[var(--ink-main)]">{character.startingSp}</span>
                </div>
                <div
                  className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[var(--bg-canvas)]"
                  title={`Attrs ${derived.apSpentAttrs} · Height ${derived.apSpentHeight} · Weight −${derived.apWeightBonus} · Traits ${derived.apSpentTraits} · Illiterate −${derived.apIlliterateRefund} · Traded ${character.apTradedForCr}`}
                >
                  <span className="italic text-[var(--ink-muted)]">Attribute Points Spent</span>
                  <span className="font-mono-num italic text-[var(--ink-main)]">{derived.apSpentTotal}</span>
                </div>
                <div
                  className="px-2.5 py-1 flex items-center justify-between gap-2 bg-[var(--bg-canvas)]"
                  title={`Skills ${derived.spSpentSkills} · Height ${derived.spSpentHeight} · Weight −${derived.spWeightBonus} · Traits ${derived.spSpentTraits} · Illiterate −${derived.spIlliterateRefund} · Traded ${character.spTradedForCr}`}
                >
                  <span className="italic text-[var(--ink-muted)]">Skill Points Spent</span>
                  <span className="font-mono-num italic text-[var(--ink-main)]">{derived.spSpentTotal}</span>
                </div>
                <div
                  className="px-2.5 py-1 flex items-center justify-between gap-2"
                  title={`Start ${character.startingAp}${derived.ageBonusAp !== 0 ? ` + Age ${derived.ageBonusAp}` : ''}${derived.agingRollApLoss > 0 ? ` − Aging ${derived.agingRollApLoss}` : ''} − Spent ${derived.apSpentTotal}`}
                >
                  <span className="font-bold text-[var(--ink-main)]">
                    Attribute Points Available
                    {(derived.ageBonusAp !== 0 || derived.agingRollApLoss > 0) && (
                      <span className="ml-1 text-[10px] font-mono-num font-normal text-[var(--accent)]">
                        (Age {derived.ageBonusAp - derived.agingRollApLoss >= 0 ? '+' : ''}
                        {derived.ageBonusAp - derived.agingRollApLoss})
                      </span>
                    )}
                  </span>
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
                <div
                  className="px-2.5 py-1 flex items-center justify-between gap-2"
                  title={`Start ${character.startingSp}${derived.ageBonusSp !== 0 ? ` + Age ${derived.ageBonusSp}` : ''}${derived.agingRollSpLoss > 0 ? ` − Aging ${derived.agingRollSpLoss}` : ''} − Spent ${derived.spSpentTotal}`}
                >
                  <span className="font-bold text-[var(--ink-main)]">
                    Skill Points Available
                    {(derived.ageBonusSp !== 0 || derived.agingRollSpLoss > 0) && (
                      <span className="ml-1 text-[10px] font-mono-num font-normal text-[var(--accent)]">
                        (Age {derived.ageBonusSp - derived.agingRollSpLoss >= 0 ? '+' : ''}
                        {derived.ageBonusSp - derived.agingRollSpLoss})
                      </span>
                    )}
                  </span>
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
                <div className="px-2.5 py-1.5 bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                  <span className="text-[var(--ink-muted)]">
                    {character.skillCostMode === 'house_half_umc'
                      ? 'House (½L²)'
                      : character.skillCostMode === 'timelords_2e'
                        ? 'TL 2E (effL²−Apt²)'
                        : 'ST 1988 (effL²−Apt²)'}{' '}
                    · {character.useOptionalDiff ? 'Opt Diff ON' : 'Opt Diff OFF'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('equipment')}
                    className="inline-flex items-center gap-1 font-mono-num text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                    title="Open Wallet & Equipment"
                  >
                    <Wallet className="w-3 h-3" />
                    <span>{derived.remainingCreditsCr.toLocaleString()} Cr</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ── COLUMN 3: SKILLS TABLE (ALIGNED, FOLDABLE, SORTABLE, DRAG-REORDER) + EQUIPMENT ── */}
          <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col xl:relative xl:min-h-[600px] xl:overflow-hidden">
            <div className="flex-1 min-h-0 flex flex-col justify-between xl:absolute xl:inset-0 xl:overflow-hidden">
              {/* Skills Section */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="shrink-0 px-2.5 py-1.5 border-b-2 border-[var(--border-strong)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[var(--ink-main)]">Skills</span>
                  <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                    ({(character.skills || []).filter((s) => !s.isSpecific).length})
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)]">
                    <ArrowUpDown className="w-3 h-3" />
                    <select
                      aria-label="Sort skills"
                      value={skillSort}
                      onChange={(e) =>
                        setSkillSort(e.target.value as 'custom' | 'name' | 'level' | 'cost' | 'attr')
                      }
                      className="px-1.5 py-0.5 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="custom">Custom Order</option>
                      <option value="name">Name A–Z</option>
                      <option value="level">Level ↓</option>
                      <option value="cost">Cost (SP) ↓</option>
                      <option value="attr">Attr A–Z</option>
                    </select>
                  </label>
                  {Object.values(childCountByParentId).some((c) => c > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        const anyExpanded = Object.entries(childCountByParentId).some(
                          ([pid, cnt]) => cnt > 0 && !collapsedSkillIds[pid]
                        );
                        if (anyExpanded) {
                          const allCollapsed: Record<string, boolean> = {};
                          for (const [pid, cnt] of Object.entries(childCountByParentId)) {
                            if (cnt > 0) allCollapsed[pid] = true;
                          }
                          setCollapsedSkillIds(allCollapsed);
                        } else {
                          setCollapsedSkillIds({});
                        }
                      }}
                      className="px-1.5 py-0.5 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                      title="Collapse or expand all specific skills"
                    >
                      {Object.entries(childCountByParentId).some(([pid, cnt]) => cnt > 0 && !collapsedSkillIds[pid])
                        ? 'Fold All'
                        : 'Unfold All'}
                    </button>
                  )}
                  {!locked && (
                    <>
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
                                name: 'Custom Skill (DEX)(+0)',
                                attr: 'DEX',
                                level: 10,
                                skillDiff: 0,
                                bank: 0,
                                isCatalog: false,
                              },
                            ],
                          }))
                        }
                        className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        + Blank
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Searchable SpaceTime & TimeLords Skill Catalog Drawer */}
              {skillCatalogOpen && !locked && (
                <div className="shrink-0 p-2.5 border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={skillCatalogSearch}
                      onChange={(e) => setSkillCatalogSearch(e.target.value)}
                      placeholder={`Filter ${filteredSkillCatalog.length} ${isTimeLords ? 'TimeLords 2E' : 'SpaceTime'} skills (name, abbr like PIST/SWRD/WOUN, attr, page)…`}
                      className="flex-1 min-w-[180px] px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <select
                      aria-label="Filter skill catalog category"
                      value={skillCatalogCatFilter}
                      onChange={(e) => setSkillCatalogCatFilter(e.target.value as 'all' | STSkillCategory)}
                      className="px-1.5 py-1 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="all">All Categories</option>
                      {skillCatalogCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter skill catalog ruleset"
                      value={skillCatalogSourceFilter}
                      onChange={(e) => setSkillCatalogSourceFilter(e.target.value as 'active' | 'all')}
                      className="px-1.5 py-1 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                    >
                      <option value="active">{isTimeLords ? 'TimeLords 2E Only' : 'SpaceTime 1988 Only'}</option>
                      <option value="all">All Books ({ST_SKILL_CATALOG.length})</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setSkillCatalogOpen(false)}
                      className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredSkillCatalog.map((entry) => {
                      const res = resolveSkillForSystem(entry, activeRuleset);
                      const attrTag = entry.noGovAttr ? 'No Attr' : res.attrs.join('/');
                      const diffTag = entry.noGovAttr ? '—' : res.diff >= 0 ? `+${res.diff}` : `${res.diff}`;
                      const blockedByIlliterate = Boolean(character.illiterate && entry.requiresReading);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          disabled={blockedByIlliterate}
                          title={
                            blockedByIlliterate
                              ? `${entry.name} requires literacy (blocked by Illiterate disadvantage, ST p. 37)`
                              : `${res.formattedName} · ${res.page}${res.note ? ` — ${res.note}` : ''}`
                          }
                          onClick={() => {
                            const maxApt =
                              entry.noAptitude || entry.noGovAttr || res.attrs.length === 0
                                ? 0
                                : Math.max(...res.attrs.map((a) => derived.aptitudes[a] || 0));
                            const startLvl = entry.noAptitude || entry.noGovAttr ? 4 : Math.max(maxApt + 4, 10);
                            const sk: STSkill = {
                              id: makeStId('sk'),
                              name: res.formattedName,
                              abbr: res.abbr || undefined,
                              attr: res.attrs[0] || 'INT',
                              attrs: entry.noGovAttr
                                ? []
                                : res.attrs.length > 1
                                  ? res.attrs
                                  : undefined,
                              level: startLvl,
                              skillDiff: res.diff,
                              bank: 0,
                              isCatalog: true,
                              requiresReading: Boolean(entry.requiresReading),
                              noAptitude: Boolean(entry.noAptitude),
                              noGovAttr: Boolean(entry.noGovAttr),
                              note: res.note ? `${res.page}: ${res.note}` : res.page,
                            };
                            updateChar((p) => ({ ...p, skills: [...p.skills, sk] }));
                            onNotify(
                              `Added ${entry.name}${res.abbr ? ` [${res.abbr}]` : ''} (${attrTag} ${diffTag}, ${res.page}).`
                            );
                          }}
                          className={`text-left px-2 py-1 text-[11px] border flex items-center justify-between gap-1.5 ${
                            blockedByIlliterate
                              ? 'border-[var(--border-line)] bg-[var(--bg-well)] opacity-50 cursor-not-allowed'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="truncate font-medium text-[var(--ink-main)]">
                                {entry.name}
                              </span>
                              {res.abbr && (
                                <span className="text-[9px] font-mono-num px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] shrink-0">
                                  {res.abbr}
                                </span>
                              )}
                              {!res.availableInSystem && (
                                <span className="text-[8.5px] font-mono-num px-1 border border-[var(--warn)]/50 bg-[var(--warn)]/10 text-[var(--warn)] shrink-0">
                                  {res.sourceSystem === 'timelords' ? 'TL ONLY' : 'ST ONLY'}
                                </span>
                              )}
                              {(entry.noAptitude || entry.noGovAttr) && (
                                <span
                                  className="text-[8.5px] font-mono-num px-1 border border-[var(--accent)]/50 bg-[var(--accent)]/10 text-[var(--accent)] shrink-0"
                                  title="No Aptitude — always bought from 0"
                                >
                                  NO APT
                                </span>
                              )}
                              {blockedByIlliterate && (
                                <span className="text-[9.5px] text-[var(--danger)] shrink-0">[Lit]</span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0 whitespace-nowrap">
                            {attrTag} {diffTag} · {res.page}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Aligned Skills Grid (Fills full available Column 3 height and scrolls internally when overflowing) */}
              <div className="overflow-auto flex-1 min-h-0 max-h-[68vh] xl:max-h-none">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10">
                    <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[10.5px] uppercase tracking-wide text-[var(--ink-muted)]">
                      <th className="w-6 px-1 py-1 text-center font-semibold" title="Drag parent skills to reorder">
                        ⋮⋮
                      </th>
                      <th className="text-left px-2 py-1 font-semibold">Name</th>
                      <th className="text-center px-1.5 py-1 font-semibold w-16 border-l border-[var(--border-line)]">Attr</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-12 border-l border-[var(--border-line)]">Lvl</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-10 border-l border-[var(--border-line)]">Apt</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-11 border-l border-[var(--border-line)]">Diff</th>
                      <th className="text-right px-1.5 py-1 font-semibold w-11 border-l border-[var(--border-line)]" title="In-play Skill Bank (always editable)">
                        Bank
                      </th>
                      <th className="text-right px-1.5 py-1 font-semibold w-12 border-l border-[var(--border-line)]" title="Calculated SP Cost">
                        Cost
                      </th>
                      <th className="w-20 px-1 py-1 text-right font-semibold border-l border-[var(--border-line)]">
                        Act
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-line)]">
                    {orderedSkills.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-3 py-5 text-center text-xs text-[var(--ink-muted)]">
                          No skills yet. Click &ldquo;+ Catalog&rdquo; to add SpaceTime / TimeLords skills.
                        </td>
                      </tr>
                    ) : (
                      orderedSkills.map(({ skill: sk, parent, childCount }) => {
                        const sb = derived.skillBreakdown[sk.id];
                        const isInitDriver = character.initSkillId === sk.id;
                        const isCatalogLocked = Boolean(sk.isCatalog && !sk.isSpecific);
                        const govAttrs = sb?.govAttrs || getSkillGovAttrs(sk);
                        const isNoGovAttr = Boolean(sk.noGovAttr || govAttrs.length === 0);
                        const isNoApt = Boolean(sk.noAptitude || isNoGovAttr);
                        const attrDisplay = isNoGovAttr ? 'NONE' : govAttrs.join('/');
                        const maxSpecLevel = parent ? Math.max(0, Math.min(parent.level, 40 - parent.level)) : 99;
                        const isCollapsed = Boolean(collapsedSkillIds[sk.id]);
                        const isLang = Boolean(sk.isFreeNative || isLanguageSkillName(sk.name));
                        const isDropTarget = !sk.isSpecific && dragOverSkillId === sk.id && dragSkillId !== sk.id;

                        return (
                          <tr
                            key={sk.id}
                            draggable={!locked && !sk.isSpecific}
                            onDragStart={(e) => {
                              if (locked || sk.isSpecific) return;
                              setDragSkillId(sk.id);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragOver={(e) => {
                              if (locked || sk.isSpecific || !dragSkillId) return;
                              e.preventDefault();
                              setDragOverSkillId(sk.id);
                            }}
                            onDragLeave={() => {
                              if (dragOverSkillId === sk.id) setDragOverSkillId(null);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (!locked && !sk.isSpecific && dragSkillId) {
                                reorderParentSkills(dragSkillId, sk.id);
                              }
                              setDragSkillId(null);
                              setDragOverSkillId(null);
                            }}
                            onDragEnd={() => {
                              setDragSkillId(null);
                              setDragOverSkillId(null);
                            }}
                            className={`hover:bg-[var(--bg-hover)]/70 transition-colors ${
                              sk.isSpecific ? 'bg-[var(--bg-canvas)]/70' : ''
                            } ${isDropTarget ? 'border-t-2 border-t-[var(--accent)]' : ''}`}
                          >
                            {/* Drag Handle */}
                            <td className="px-1 py-1 text-center align-middle text-[var(--ink-muted)]">
                              {!locked && !sk.isSpecific ? (
                                <GripVertical className="w-3.5 h-3.5 mx-auto cursor-grab active:cursor-grabbing opacity-65 hover:opacity-100" />
                              ) : (
                                <span className="text-[10px] opacity-40">{sk.isSpecific ? '↳' : '·'}</span>
                              )}
                            </td>

                            {/* Name Cell + Fold Chevron on RIGHT of skill name + Native Language toggle */}
                            <td className="p-0 align-middle">
                              <div className={`flex flex-col ${sk.isSpecific ? 'pl-3' : ''}`}>
                                <div className="flex items-center gap-1 pr-1 min-w-0">
                                  {sk.isSpecific && (
                                    <span className="pl-1 text-[10px] font-mono-num text-[var(--accent)] select-none shrink-0">
                                      ↳
                                    </span>
                                  )}
                                  {sk.isFreeNative && !locked ? (
                                    <select
                                      aria-label="Free native language"
                                      value={
                                        ST_NATIVE_LANGUAGES.find((l) =>
                                          sk.name.toLowerCase().startsWith(l.name.split(' ')[0].toLowerCase())
                                        )?.name || ST_NATIVE_LANGUAGES[0].name
                                      }
                                      onChange={(e) => {
                                        const lang = ST_NATIVE_LANGUAGES.find((l) => l.name === e.target.value);
                                        if (!lang) return;
                                        updateChar((p) => ({
                                          ...p,
                                          skills: p.skills.map((x) =>
                                            x.id === sk.id
                                              ? {
                                                  ...x,
                                                  name: lang.name,
                                                  attr: 'INT',
                                                  attrs: ['INT'],
                                                  skillDiff: 0,
                                                  isCatalog: true,
                                                  isFreeNative: true,
                                                }
                                              : x
                                          ),
                                        }));
                                      }}
                                      title={`Free Native Language (p. 37: 0 SP up to Lv 14) · SP Cost: ${sb?.spCost ?? 0} SP`}
                                      className="flex-1 min-w-0 px-1.5 py-1 bg-transparent text-[var(--ink-main)] font-semibold focus:outline-none cursor-pointer"
                                    >
                                      {ST_NATIVE_LANGUAGES.map((l) => (
                                        <option key={l.name} value={l.name}>
                                          {l.name} [Native]
                                        </option>
                                      ))}
                                    </select>
                                  ) : isCatalogLocked ? (
                                    <span
                                      className="flex-1 min-w-0 px-2 py-1 text-[var(--ink-main)] font-medium truncate block"
                                      title={`Official Catalog Skill · SP Cost: ${sb?.spCost ?? 0} SP${sk.isFreeNative ? ' (Free Native)' : ''}`}
                                    >
                                      {sk.name}
                                    </span>
                                  ) : (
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
                                      title={`${sk.isSpecific ? 'Specific Skill (Apt 0, cost = L²)' : 'Custom Skill'} · SP Cost: ${sb?.spCost ?? 0} SP`}
                                      className="flex-1 min-w-0 px-2 py-1 bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                                    />
                                  )}

                                  {/* Native Language Toggle Star (for language skills, p. 37) */}
                                  {!locked && !sk.isSpecific && isLang && (
                                    <button
                                      type="button"
                                      onClick={() => toggleNativeLanguageSkill(sk.id)}
                                      title={
                                        sk.isFreeNative
                                          ? 'Free Native Language (0 SP up to level 14) — click to unset'
                                          : 'Mark as Free Native Language (p. 37: 0 SP up to level 14)'
                                      }
                                      className={`shrink-0 p-0.5 cursor-pointer ${
                                        sk.isFreeNative
                                          ? 'text-[var(--warn)]'
                                          : 'text-[var(--ink-muted)] hover:text-[var(--warn)] opacity-50 hover:opacity-100'
                                      }`}
                                    >
                                      <Star
                                        className="w-3 h-3"
                                        fill={sk.isFreeNative ? 'currentColor' : 'none'}
                                      />
                                    </button>
                                  )}

                                  {/* Relation Discount / Coverage Badge (CR / REL) */}
                                  {!sk.isSpecific && sb && sb.relationType !== 'none' && (
                                    <span
                                      title={`${
                                        sb.relationType === 'closely_related' ? 'Closely Related' : 'Related'
                                      } base ${sb.startLevel} ← ${sb.grantedBySkillName || 'relation'} (ST pp. 29–32)`}
                                      className={`shrink-0 px-1 py-0.5 text-[9px] font-mono-num font-bold border select-none ${
                                        sb.relationType === 'closely_related'
                                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent)]/10'
                                          : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn)]/10'
                                      }`}
                                    >
                                      {sb.relationType === 'closely_related' ? `CR ${sb.startLevel}` : `REL ${sb.startLevel}`}
                                    </span>
                                  )}

                                  {/* Fold / Unfold Chevron placed strictly to the RIGHT of the skill name */}
                                  {!sk.isSpecific && childCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCollapsedSkillIds((prev) => ({
                                          ...prev,
                                          [sk.id]: !prev[sk.id],
                                        }))
                                      }
                                      title={
                                        isCollapsed
                                          ? `Expand ${childCount} specific skill${childCount > 1 ? 's' : ''}`
                                          : `Collapse ${childCount} specific skill${childCount > 1 ? 's' : ''}`
                                      }
                                      className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0.5 text-[10px] font-mono-num text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-well)] cursor-pointer"
                                    >
                                      {isCollapsed && <span>+{childCount}</span>}
                                      {isCollapsed ? (
                                        <ChevronRight className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                </div>
                                {(sb?.specificError || sb?.illiterateBlocked) && (
                                  <div className="px-2 pb-1 flex items-center gap-1 text-[9.5px] font-semibold text-[var(--danger)]">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>
                                      {sb?.specificError || 'Blocked by Illiterate disadvantage (requires reading)'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Attr Cell */}
                            <td className="p-0 border-l border-[var(--border-line)] text-center align-middle">
                              {isCatalogLocked || sk.isSpecific || isNoGovAttr ? (
                                <span
                                  className="px-1 py-1 text-[10.5px] font-mono-num text-[var(--ink-muted)] block select-none whitespace-nowrap"
                                  title={
                                    isNoGovAttr
                                      ? 'No Governing Attribute (TimeLords p. 11)'
                                      : `Governing attribute(s): ${attrDisplay}`
                                  }
                                >
                                  {sk.isSpecific ? 'SPEC' : attrDisplay}
                                </span>
                              ) : (
                                <select
                                  disabled={locked}
                                  value={sk.attr}
                                  onChange={(e) =>
                                    updateChar((p) => ({
                                      ...p,
                                      skills: p.skills.map((x) =>
                                        x.id === sk.id
                                          ? { ...x, attr: e.target.value as STAttrKey, attrs: undefined }
                                          : x
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-[10.5px] font-mono-num text-center bg-transparent text-[var(--ink-muted)] focus:outline-none cursor-pointer disabled:opacity-75"
                                >
                                  {ST_ATTR_KEYS.map((k) => (
                                    <option key={k} value={k}>
                                      {k}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </td>

                            {/* Level Cell */}
                            <td className="p-0 border-l border-[var(--border-line)] align-middle">
                              <CompactNumInput
                                min={0}
                                max={sk.isSpecific ? maxSpecLevel : 99}
                                showZero
                                value={sk.level}
                                disabled={locked}
                                ariaLabel={`Skill level for ${sk.name}`}
                                onChange={(raw) => {
                                  const nonNeg = Math.max(0, raw);
                                  const clamped = sk.isSpecific && parent ? Math.min(nonNeg, maxSpecLevel) : nonNeg;
                                  updateChar((p) => ({
                                    ...p,
                                    skills: p.skills.map((x) =>
                                      x.id === sk.id ? { ...x, level: clamped } : x
                                    ),
                                  }));
                                }}
                                className={`w-full px-1.5 py-1 text-right font-mono-num font-semibold bg-transparent focus:outline-none focus:bg-[var(--bg-well)] ${
                                  locked ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-main)]'
                                }`}
                              />
                            </td>

                            {/* Apt Cell (strictly read-only) */}
                            <td
                              className="px-1.5 py-1 text-right font-mono-num text-[var(--ink-muted)] border-l border-[var(--border-line)] bg-[var(--bg-canvas)] select-none align-middle"
                              title={
                                sk.isSpecific
                                  ? 'Specific Skill Aptitude = 0 (SpaceTime p. 29 / TimeLords p. 17)'
                                  : isNoApt
                                    ? 'No Aptitude — always bought from 0 (Wounding / Matrix Operation)'
                                    : `Highest Aptitude across ${attrDisplay}: ${sb?.apt ?? 0}`
                              }
                            >
                              {sb?.apt ?? 0}
                            </td>

                            {/* Diff Cell */}
                            <td
                              className="p-0 border-l border-[var(--border-line)] bg-[var(--bg-canvas)] align-middle"
                              title={
                                sk.isSpecific
                                  ? `Specific Skill: Cost = Level² (${sb?.spCost ?? 0} SP)`
                                  : isNoGovAttr
                                    ? `No Governing Attribute / No Difficulty (TL p. 11) · Cost = Level² (${sb?.spCost ?? 0} SP)`
                                    : `Skill Diff (${sk.skillDiff >= 0 ? `+${sk.skillDiff}` : sk.skillDiff}) + Attr Cost Mod (${sb?.attrCostMod ?? 0}) = ${sb?.totalDiff ?? 0} · SP Cost: ${sb?.spCost ?? 0}`
                              }
                            >
                              {!isCatalogLocked && !sk.isSpecific && !isNoGovAttr && !locked ? (
                                <CompactNumInput
                                  showZero
                                  ariaLabel={`Skill difficulty for ${sk.name}`}
                                  value={sk.skillDiff}
                                  onChange={(n) =>
                                    updateChar((p) => ({
                                      ...p,
                                      skills: p.skills.map((x) =>
                                        x.id === sk.id ? { ...x, skillDiff: n } : x
                                      ),
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                                />
                              ) : (
                                <div className="px-1.5 py-1 text-right font-mono-num select-none text-[var(--ink-main)]">
                                  {isNoGovAttr ? '—' : (sb?.totalDiff ?? 0)}
                                </div>
                              )}
                            </td>

                            {/* Skill Bank */}
                            <td className="p-0 border-l border-[var(--border-line)] align-middle">
                              <CompactNumInput
                                min={0}
                                value={sk.bank}
                                placeholder="0"
                                ariaLabel={`Skill bank for ${sk.name}`}
                                onChange={(n) =>
                                  updateChar(
                                    (p) => ({
                                      ...p,
                                      skills: p.skills.map((x) =>
                                        x.id === sk.id ? { ...x, bank: Math.max(0, n) } : x
                                      ),
                                    }),
                                    true
                                  )
                                }
                                className="w-full px-1.5 py-1 text-right font-mono-num bg-transparent text-[var(--ink-main)] focus:outline-none focus:bg-[var(--bg-well)]"
                              />
                            </td>

                            {/* SP Cost (strictly read-only, aligned right) */}
                            <td
                              className="px-1.5 py-1 text-right font-mono-num font-semibold text-[var(--ink-muted)] border-l border-[var(--border-line)] bg-[var(--bg-canvas)] select-none align-middle"
                              title={`Start ${sb?.startLevel ?? sb?.apt ?? 0}${
                                sb && sb.relationType !== 'none'
                                  ? ` (${sb.relationType === 'closely_related' ? 'CR' : 'REL'} ← ${sb.grantedBySkillName || 'relation'})`
                                  : ''
                              } · Eff Level ${sb?.effLevel ?? 0} · Cost ${sb?.spCost ?? 0} SP`}
                            >
                              {sb?.spCost ?? 0}
                            </td>

                            {/* Actions */}
                            <td className="px-1 border-l border-[var(--border-line)] whitespace-nowrap align-middle">
                              <div className="flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  title={
                                    sk.isSpecific && parent
                                      ? `Roll 1d20 vs ${sk.name} (Combined ${parent.level + sk.level})`
                                      : `Roll 1d20 vs ${sk.name} (${sk.level})`
                                  }
                                  onClick={() => {
                                    const baseSk = sk.isSpecific && parent ? parent.level + sk.level : sk.level;
                                    const afterSta = Math.max(0, baseSk - (character.staminaLoss || 0));
                                    executeRoll(
                                      sk.name,
                                      afterSta,
                                      derived.globalImpairments.SKILL - (character.drugImpairment || 0) + (derived.envSkillPenalty || 0) + (derived.survivalSkillPenalty || 0),
                                      'skill'
                                    );
                                  }}
                                  className="p-0.5 text-[var(--accent)] hover:opacity-80 cursor-pointer"
                                >
                                  <Dices className="w-3.5 h-3.5" />
                                </button>
                                {!sk.isSpecific && (
                                  <button
                                    type="button"
                                    title={isInitDriver ? 'Active Initiative Skill' : 'Set as Quick Init Skill'}
                                    onClick={() =>
                                      updateChar(
                                        (p) => ({
                                          ...p,
                                          initSkillId: p.initSkillId === sk.id ? null : sk.id,
                                        }),
                                        true
                                      )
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
                                {!locked && !sk.isSpecific && (
                                  <button
                                    type="button"
                                    title={`Add Specific Skill under ${sk.name} (p. 29: Apt 0, Cost = L², L ≤ Parent, Combined ≤ 40)`}
                                    onClick={() => {
                                      const baseName = sk.name.replace(/\s*\([^)]*\)/g, '').trim();
                                      const spec: STSkill = {
                                        id: makeStId('sksp'),
                                        name: `${baseName}: Specific`,
                                        attr: sk.attr,
                                        attrs: sk.attrs,
                                        level: Math.min(2, Math.max(0, Math.min(sk.level, 40 - sk.level))),
                                        skillDiff: 0,
                                        bank: 0,
                                        isSpecific: true,
                                        parentSkillId: sk.id,
                                        isCatalog: false,
                                      };
                                      setCollapsedSkillIds((prev) => ({ ...prev, [sk.id]: false }));
                                      updateChar((p) => ({ ...p, skills: [...p.skills, spec] }));
                                    }}
                                    className="px-1 text-[9.5px] font-mono-num font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                                  >
                                    +Sp
                                  </button>
                                )}
                                {!locked && (
                                  <button
                                    type="button"
                                    aria-label="Remove skill"
                                    onClick={() =>
                                      updateChar((p) => ({
                                        ...p,
                                        skills: p.skills.filter((x) => x.id !== sk.id && x.parentSkillId !== sk.id),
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

                {/* Collapsible Derived Skills (Closely Related & Related — 0 SP) */}
                {derived.derivedSkills.length > 0 && (
                  <div className="border-t border-[var(--border-line)]">
                    <button
                      type="button"
                      onClick={() => setDerivedSkillsOpen((v) => !v)}
                      className="w-full px-2.5 py-1.5 bg-[var(--bg-well)]/70 hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-main)]">
                        {derivedSkillsOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                        )}
                        Derived Skills (Closely Related &amp; Related — 0 SP)
                      </span>
                      <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                        {derived.derivedSkills.length} auto-granted · ST pp. 29–32
                      </span>
                    </button>
                    {derivedSkillsOpen && (
                      <div className="overflow-x-auto border-t border-[var(--border-line)]">
                        <table className="w-full text-[11px] border-collapse">
                          <thead>
                            <tr className="bg-[var(--bg-canvas)] text-[10px] uppercase tracking-wider text-[var(--ink-muted)] border-b border-[var(--border-line)]">
                              <th className="px-2 py-1 text-left font-semibold">Skill</th>
                              <th className="px-2 py-1 text-left font-semibold">Relation &amp; Source</th>
                              <th className="px-1.5 py-1 text-center font-semibold border-l border-[var(--border-line)]">Attr</th>
                              <th className="px-1.5 py-1 text-right font-semibold border-l border-[var(--border-line)]">Lvl</th>
                              <th className="px-1.5 py-1 text-right font-semibold border-l border-[var(--border-line)]">SP</th>
                              <th className="px-1.5 py-1 text-right font-semibold border-l border-[var(--border-line)]">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-line)]">
                            {derived.derivedSkills.map((ds) => {
                              const blockedByIlliterate = Boolean(character.illiterate && ds.requiresReading);
                              const livePenalty =
                                derived.globalImpairments.SKILL -
                                (character.drugImpairment || 0) +
                                (derived.envSkillPenalty || 0) +
                                (derived.survivalSkillPenalty || 0);
                              const isPenalized = ds.effectiveLevel !== ds.level;
                              return (
                                <tr
                                  key={ds.catalogId}
                                  className="hover:bg-[var(--bg-hover)]/60 transition-colors"
                                >
                                  <td className="px-2 py-1 font-medium text-[var(--ink-main)]">
                                    <span>{ds.name}</span>
                                    {ds.abbr && (
                                      <span className="ml-1 text-[10px] font-mono-num text-[var(--ink-muted)]">
                                        [{ds.abbr}]
                                      </span>
                                    )}
                                    {blockedByIlliterate && (
                                      <span
                                        title="Requires reading (blocked by Illiterate disadvantage)"
                                        className="ml-1.5 text-[9px] font-bold text-[var(--danger)]"
                                      >
                                        ILLIT
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-1 text-[10px] text-[var(--ink-muted)]">
                                    <span
                                      className={`inline-block mr-1.5 px-1 py-0.5 text-[9px] font-mono-num font-bold border ${
                                        ds.relationType === 'closely_related'
                                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent)]/10'
                                          : 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn)]/10'
                                      }`}
                                    >
                                      {ds.relationType === 'closely_related' ? 'CR' : 'REL'}
                                    </span>
                                    ← {ds.grantedBySkillName}
                                  </td>
                                  <td className="px-1.5 py-1 text-center font-mono-num text-[10px] text-[var(--ink-muted)] border-l border-[var(--border-line)]">
                                    {ds.govAttrs.join('/')}
                                  </td>
                                  <td
                                    className="px-1.5 py-1 text-right font-mono-num font-semibold border-l border-[var(--border-line)]"
                                    title={
                                      isPenalized
                                        ? `Base derived ${ds.level} · Live effective ${ds.effectiveLevel}`
                                        : `Derived level ${ds.level} (Apt ${ds.apt})`
                                    }
                                  >
                                    {isPenalized ? (
                                      <span>
                                        <span className="text-[var(--ink-muted)]">{ds.level}</span>{' '}
                                        <span className="text-[var(--danger)]">({ds.effectiveLevel})</span>
                                      </span>
                                    ) : (
                                      <span className="text-[var(--ink-main)]">{ds.level}</span>
                                    )}
                                  </td>
                                  <td className="px-1.5 py-1 text-right font-mono-num text-[var(--ok)] font-semibold border-l border-[var(--border-line)]">
                                    0
                                  </td>
                                  <td className="px-1.5 py-1 border-l border-[var(--border-line)] whitespace-nowrap">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        title={`Roll 1d20 vs derived ${ds.name} (${ds.level})`}
                                        onClick={() => {
                                          const afterSta = Math.max(0, ds.level - (character.staminaLoss || 0));
                                          executeRoll(
                                            `${ds.name} [Derived]`,
                                            afterSta,
                                            livePenalty,
                                            'skill'
                                          );
                                        }}
                                        className="p-0.5 text-[var(--accent)] hover:opacity-80 cursor-pointer"
                                      >
                                        <Dices className="w-3.5 h-3.5" />
                                      </button>
                                      {!locked && (
                                        <button
                                          type="button"
                                          disabled={blockedByIlliterate}
                                          title={
                                            blockedByIlliterate
                                              ? 'Blocked by Illiterate disadvantage (requires reading)'
                                              : `Add ${ds.name} to sheet at derived level ${ds.level} (0 SP)`
                                          }
                                          onClick={() => {
                                            const entry = ST_SKILL_CATALOG.find((e) => e.id === ds.catalogId);
                                            const res = entry ? resolveSkillForSystem(entry, activeRuleset) : null;
                                            const attrTag = ds.govAttrs.join('/');
                                            const diffTag = ds.skillDiff >= 0 ? `+${ds.skillDiff}` : `${ds.skillDiff}`;
                                            const formattedName =
                                              res?.formattedName ||
                                              `${ds.name}${ds.abbr ? ` [${ds.abbr}]` : ''} (${attrTag})(${diffTag})`;
                                            const newSk: STSkill = {
                                              id: makeStId('sk'),
                                              name: formattedName,
                                              abbr: ds.abbr || undefined,
                                              attr: ds.govAttrs[0] || 'INT',
                                              attrs: ds.govAttrs.length > 1 ? ds.govAttrs : undefined,
                                              level: ds.level,
                                              skillDiff: ds.skillDiff,
                                              bank: 0,
                                              isCatalog: Boolean(entry),
                                              requiresReading: Boolean(ds.requiresReading),
                                              note: res
                                                ? res.note
                                                  ? `${res.page}: ${res.note}`
                                                  : res.page
                                                : 'Derived via Skill Relations',
                                            };
                                            updateChar((p) => ({ ...p, skills: [...p.skills, newSk] }));
                                            onNotify(
                                              `Added ${ds.name}${ds.abbr ? ` [${ds.abbr}]` : ''} at derived Lv ${ds.level} (0 SP).`
                                            );
                                          }}
                                          className={`px-1.5 py-0.5 text-[9.5px] font-mono-num font-bold border ${
                                            blockedByIlliterate
                                              ? 'border-[var(--border-line)] text-[var(--ink-muted)] opacity-50 cursor-not-allowed'
                                              : 'border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white cursor-pointer'
                                          }`}
                                        >
                                          + Buy
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom: Detailed Main-Sheet Equipment, Weapons & Armor Cards (Live STR/Skill/Init Stats) */}
            <div className="shrink-0 border-t-2 border-[var(--border-strong)]">
              <div className="px-2.5 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--ink-main)]">
                  Equipment &amp; Live Combat Gear
                </span>
                <button
                  type="button"
                  onClick={() => setSubTab('equipment')}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Manage &amp; Wallet ({derived.carriedMassKg} kg) →
                </button>
              </div>
              <div className="max-h-64 xl:max-h-72 overflow-y-auto divide-y divide-[var(--border-line)] text-[11px]">
                {wireframeEquipRows.length === 0 ? (
                  <div className="px-2.5 py-3 text-[11px] text-[var(--ink-muted)] italic">
                    No gear equipped. Open Equipment &amp; Weapons to add or import from Forge.
                  </div>
                ) : (
                  <>
                    {/* Ranged Weapons */}
                    {character.rangedWeapons.length > 0 && (
                      <div className="p-2 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Ranged Weapons ({character.rangedWeapons.length})
                        </div>
                        {character.rangedWeapons.map((w) => {
                          const st = derived.rangedWeaponStats[w.id];
                          const cs = getSTCarryState(w);
                          return (
                            <div
                              key={w.id}
                              className={`border px-2 py-1.5 space-y-1 ${
                                cs === 'stowed'
                                  ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]/50 opacity-70'
                                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      executeRoll(
                                        `${w.name} Attack`,
                                        st ? st.effectiveAttackSkill : derived.effectiveAttrs.DEX,
                                        0,
                                        'weapon',
                                        w.tl
                                      )
                                    }
                                    title={`Click to roll 1d20 attack with ${w.name}`}
                                    className="font-bold text-[var(--ink-main)] hover:text-[var(--accent)] truncate inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Dices className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                    <span className="truncate">{w.name}</span>
                                  </button>
                                  {(() => {
                                    const tlPen = calcSpaceTimeTlPenalty(nativeTl, w.tl);
                                    if (!tlPen.isHigherTl) return null;
                                    return (
                                      <span
                                        className="text-[9px] font-mono-num font-bold px-1 border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
                                        title={`Item TL ${w.tl} exceeds Native TL ${nativeTl}: ${tlPen.rollPenalty} unfamiliar-tech penalty`}
                                      >
                                        TL {w.tl} ({tlPen.rollPenalty})
                                      </span>
                                    );
                                  })()}
                                  {w.caliber && (
                                    <span className="text-[10px] text-[var(--ink-muted)] truncate">
                                      ({w.caliber})
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleCycleWeaponStatus(w)}
                                    className={`text-[9px] font-bold uppercase px-1 border cursor-pointer shrink-0 ${
                                      (w.weaponStatus || 'ready') === 'ready'
                                        ? 'border-[var(--ok)]/40 text-[var(--ok)] bg-[var(--ok)]/10'
                                        : (w.weaponStatus || 'ready') === 'jammed'
                                          ? 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn)]/15'
                                          : 'border-[var(--danger)] text-[var(--danger)] bg-[var(--danger)]/15'
                                    }`}
                                    title="Click to cycle weapon status (Ready → Jammed → Damaged → Broken)"
                                  >
                                    {w.weaponStatus || 'ready'}
                                  </button>
                                  {w.weaponStatus === 'jammed' && (
                                    <button
                                      type="button"
                                      onClick={() => handleUnjamWeapon(w)}
                                      className="text-[9px] font-bold px-1 border border-[var(--warn)] bg-[var(--warn)] text-white cursor-pointer inline-flex items-center gap-0.5 shrink-0"
                                      title="Roll weapon skill to clear jam"
                                    >
                                      <Wrench className="w-2.5 h-2.5" /> Unjam
                                    </button>
                                  )}
                                </div>
                                <select
                                  aria-label={`Carry state for ${w.name}`}
                                  value={cs}
                                  onChange={(e) => {
                                    const nextCs = e.target.value as STCarryState;
                                    updateChar(
                                      (p) => ({
                                        ...p,
                                        rangedWeapons: p.rangedWeapons.map((x) =>
                                          x.id === w.id ? { ...x, carryState: nextCs, equipped: nextCs === 'equipped' } : x
                                        ),
                                      }),
                                      true
                                    );
                                  }}
                                  className="shrink-0 text-[9.5px] px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                                >
                                  <option value="equipped">Readied</option>
                                  <option value="carried">Carried</option>
                                  <option value="stowed">Stowed</option>
                                </select>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                                <span>
                                  DV:{' '}
                                  <strong className="text-[var(--accent)]">
                                    {st ? `${st.healthyDv}${w.dmgClass}` : `${w.dv}${w.dmgClass}`}
                                  </strong>
                                  {st && st.effectiveDv !== st.healthyDv && (
                                    <span className="text-[var(--danger)] ml-0.5" title="Currently impaired">
                                      (now {st.effectiveDv}{w.dmgClass})
                                    </span>
                                  )}
                                  {st?.isBow && (
                                    <span title={`Bow rated STR ${st.ratedStr}, pull STR ${st.healthyEffBowStr}${st.effBowStr !== st.healthyEffBowStr ? ` (now ${st.effBowStr})` : ''}`}>
                                      {' '}
                                      (STR {st.healthyEffBowStr}/{st.ratedStr})
                                    </span>
                                  )}
                                </span>
                                <span>
                                  RC: <strong className="text-[var(--ink-main)]">{w.aimRc}/{w.dmgRc}</strong>
                                </span>
                                <span
                                  title={
                                    st
                                      ? `${st.matchedSkillName}${st.specificSkillBonus > 0 ? ` (+${st.specificSkillBonus} ${st.specificSkillName})` : ''} Healthy ${st.healthySkillLevel} ${w.ia >= 0 ? '+' : ''}${w.ia} IA = ${st.healthyAttackSkill}${st.effectiveAttackSkill !== st.healthyAttackSkill ? ` · Currently ${st.effectiveAttackSkill} (global skill impairment)` : ''}`
                                      : undefined
                                  }
                                >
                                  IA:{' '}
                                  <strong className="text-[var(--ink-main)]">
                                    {w.ia >= 0 ? `+${w.ia}` : w.ia}
                                  </strong>
                                  {st && (
                                    <>
                                      {' '}
                                      → Skl <strong className="text-[var(--ink-main)]">{st.healthyAttackSkill}</strong>
                                      {st.specificSkillBonus > 0 && (
                                        <span className="text-[9px] text-[var(--accent)]"> (+{st.specificSkillBonus})</span>
                                      )}
                                      {st.effectiveAttackSkill !== st.healthyAttackSkill && (
                                        <span className="text-[var(--danger)]"> ({st.effectiveAttackSkill})</span>
                                      )}
                                    </>
                                  )}
                                </span>
                                <span
                                  title={
                                      st
                                        ? `Init = ${st.isArchaic ? 'floor((Skl+Spd)/2)' : `max(${character.skillCostMode === 'timelords_2e' ? 10 : 12}, floor((Skl+Spd)/2))`} ${w.init >= 0 ? '+' : ''}${w.init} wpn · Healthy ${st.healthyInit}${st.liveInit !== st.healthyInit ? ` · Currently ${st.liveInit} (impaired)` : ''}`
                                        : undefined
                                  }
                                >
                                  Init:{' '}
                                  <strong className="text-[var(--accent)]">
                                    {st ? st.healthyInit : w.init}
                                  </strong>
                                  {st && st.liveInit !== st.healthyInit && (
                                    <span className="text-[var(--danger)]"> ({st.liveInit})</span>
                                  )}
                                  <span className="opacity-75">
                                    ({w.init >= 0 ? `+${w.init}` : w.init})
                                  </span>
                                </span>
                                {st && !st.isArchaic && (
                                  <span title={`SpaceTime p. 48 Consecutive Shot Recoil penalty (Healthy ${st.healthyRecoilMod}${st.recoilMod !== st.healthyRecoilMod ? `, currently ${st.recoilMod}` : ''})`}>
                                    Recoil:{' '}
                                    <strong className="text-[var(--warn)]">{st.healthyRecoilMod}</strong>
                                    {st.recoilMod !== st.healthyRecoilMod && (
                                      <span className="text-[var(--danger)]"> ({st.recoilMod})</span>
                                    )}
                                  </span>
                                )}
                                <span>
                                  ROF/MS: <strong className="text-[var(--ink-main)]">{w.act}/{w.maxShots}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  Clip:{' '}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateChar(
                                        (p) => ({
                                          ...p,
                                          rangedWeapons: p.rangedWeapons.map((x) =>
                                            x.id === w.id ? { ...x, loaded: Math.max(0, x.loaded - 1) } : x
                                          ),
                                        }),
                                        true
                                      )
                                    }
                                    className="px-1 border border-[var(--border-line)] hover:border-[var(--accent)] cursor-pointer"
                                    title="Fire 1 shot"
                                  >
                                    −1
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateChar(
                                        (p) => ({
                                          ...p,
                                          rangedWeapons: p.rangedWeapons.map((x) =>
                                            x.id === w.id ? { ...x, loaded: Math.max(0, x.loaded - 3) } : x
                                          ),
                                        }),
                                        true
                                      )
                                    }
                                    className="px-1 border border-[var(--border-line)] hover:border-[var(--warn)] text-[var(--warn)] cursor-pointer"
                                    title="Fire 3-round burst"
                                  >
                                    −3
                                  </button>
                                  <strong className="text-[var(--ink-main)]">
                                    {w.loaded}/{w.shots}
                                  </strong>
                                  {w.loaded < w.shots && (
                                    <button
                                      type="button"
                                      onClick={() => handleReloadWeapon(w)}
                                      className="px-1 border border-[var(--ok)]/60 text-[var(--ok)] cursor-pointer"
                                      title="Reload full (uses 1 spare mag if > 0)"
                                    >
                                      R
                                    </button>
                                  )}
                                </span>
                                <span className="inline-flex items-center gap-0.5" title="Spare magazines carried (adds clipMassKg to carried weight)">
                                  Mags:
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateChar(
                                        (p) => ({
                                          ...p,
                                          rangedWeapons: p.rangedWeapons.map((x) =>
                                            x.id === w.id ? { ...x, spareMags: Math.max(0, (x.spareMags || 0) - 1) } : x
                                          ),
                                        }),
                                        true
                                      )
                                    }
                                    className="px-0.5 border border-[var(--border-line)] cursor-pointer"
                                  >
                                    −
                                  </button>
                                  <strong className="text-[var(--ink-main)] px-0.5">{w.spareMags || 0}</strong>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateChar(
                                        (p) => ({
                                          ...p,
                                          rangedWeapons: p.rangedWeapons.map((x) =>
                                            x.id === w.id ? { ...x, spareMags: (x.spareMags || 0) + 1 } : x
                                          ),
                                        }),
                                        true
                                      )
                                    }
                                    className="px-0.5 border border-[var(--border-line)] cursor-pointer"
                                  >
                                    +
                                  </button>
                                </span>
                                <select
                                  aria-label={`Active ammo for ${w.name}`}
                                  value={w.activeAmmo || 'standard'}
                                  onChange={(e) => {
                                    const nextAmmo = e.target.value as NonNullable<STRangedWeapon['activeAmmo']>;
                                    updateChar(
                                      (p) => ({
                                        ...p,
                                        rangedWeapons: p.rangedWeapons.map((x) =>
                                          x.id === w.id ? { ...x, activeAmmo: nextAmmo } : x
                                        ),
                                      }),
                                      true
                                    );
                                  }}
                                  className="text-[9.5px] px-1 py-0 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--accent)] cursor-pointer"
                                  title="Active loaded ammo type (syncs to Ranged Calc & Deal Damage)"
                                >
                                  <option value="standard">Std</option>
                                  <option value="ap">AP</option>
                                  <option value="hp">HP</option>
                                  <option value="sub">Sub</option>
                                  <option value="ex">Ex</option>
                                  <option value="duplex">Duplex</option>
                                  <option value="rubber">Rubber</option>
                                  <option value="inc">Incend</option>
                                </select>
                                <span>
                                  Hands:{' '}
                                  {!st?.isArchaic ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateChar(
                                          (p) => ({
                                            ...p,
                                            rangedWeapons: p.rangedWeapons.map((x) =>
                                              x.id === w.id
                                                ? { ...x, useTwoHanded: !(st ? st.isTwoHanded : false) }
                                                : x
                                            ),
                                          }),
                                          true
                                        )
                                      }
                                      title="Toggle 1H vs 2H grip for Recoil (STR × 1.5 when 2H; STR − 6 when 2H weapon fired 1H)"
                                      className="px-1 border border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                    >
                                      {st?.isTwoHanded ? '2H' : '1H'}
                                    </button>
                                  ) : (
                                    <strong className="text-[var(--ink-main)]">{w.hands}</strong>
                                  )}
                                </span>
                                <span>AV/BP: {w.av}/{w.bp}</span>
                                <span>{w.massKg}kg</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Melee Weapons / Shields */}
                    {character.hthWeapons.length > 0 && (
                      <div className="p-2 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Melee Weapons &amp; Shields ({character.hthWeapons.length})
                        </div>
                        {character.hthWeapons.map((w) => {
                          const st = derived.hthWeaponStats[w.id];
                          const cs = getSTCarryState(w);
                          const secClass = w.dmgClassSecondary || w.dmgClass;
                          const hUp = (w.hands || '1H').toUpperCase();
                          const canToggleGrip = hUp.includes('1/2') || hUp.includes('1H/2H') || hUp === '2H';
                          const activeTwoHanded =
                            hUp === '2H' ? w.useTwoHanded !== false : Boolean(w.useTwoHanded);
                          return (
                            <div
                              key={w.id}
                              className={`border px-2 py-1.5 space-y-1 ${
                                cs === 'stowed'
                                  ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]/50 opacity-70'
                                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      executeRoll(
                                        `${w.name} Melee`,
                                        st ? st.effectiveAttackSkill : derived.effectiveAttrs.DEX,
                                        0,
                                        'weapon',
                                        w.tl
                                      )
                                    }
                                    title={`Click to roll 1d20 melee attack with ${w.name}`}
                                    className="font-bold text-[var(--ink-main)] hover:text-[var(--accent)] truncate inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Dices className="w-3 h-3 text-[var(--accent)] shrink-0" />
                                    <span className="truncate">{w.name}</span>
                                  </button>
                                  {(() => {
                                    const tlPen = calcSpaceTimeTlPenalty(nativeTl, w.tl);
                                    if (!tlPen.isHigherTl) return null;
                                    return (
                                      <span
                                        className="text-[9px] font-mono-num font-bold px-1 border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
                                        title={`Item TL ${w.tl} exceeds Native TL ${nativeTl}: ${tlPen.rollPenalty} unfamiliar-tech penalty`}
                                      >
                                        TL {w.tl} ({tlPen.rollPenalty})
                                      </span>
                                    );
                                  })()}
                                  {w.modeLabels && (
                                    <span className="text-[9.5px] px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] shrink-0">
                                      {w.modeLabels}
                                    </span>
                                  )}
                                </div>
                                <select
                                  aria-label={`Carry state for ${w.name}`}
                                  value={cs}
                                  onChange={(e) => {
                                    const nextCs = e.target.value as STCarryState;
                                    updateChar(
                                      (p) => ({
                                        ...p,
                                        hthWeapons: p.hthWeapons.map((x) =>
                                          x.id === w.id ? { ...x, carryState: nextCs, equipped: nextCs === 'equipped' } : x
                                        ),
                                      }),
                                      true
                                    );
                                  }}
                                  className="shrink-0 text-[9.5px] px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                                >
                                  <option value="equipped">Readied</option>
                                  <option value="carried">Carried</option>
                                  <option value="stowed">Stowed</option>
                                </select>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                                <span
                                  title={
                                    st
                                      ? `Base DV ${w.dv} + STR mod (${st.healthyStrBonus >= 0 ? '+' : ''}${st.healthyStrBonus})${st.gripMod !== 0 ? ` + Grip (${st.gripMod >= 0 ? '+' : ''}${st.gripMod})` : ''} = ${st.healthyDv}${w.dmgClass}${st.effectiveDv !== st.healthyDv ? ` · Currently ${st.effectiveDv}${w.dmgClass} due to global STR impairment` : ''}`
                                      : undefined
                                  }
                                >
                                  DV: {w.dv}{w.dmgClass}
                                  {w.dvSecondary !== undefined ? `/${w.dvSecondary}${secClass}` : ''} →{' '}
                                  <strong className="text-[var(--accent)]">
                                    {st ? `${st.healthyDv}${w.dmgClass}` : `${w.dv}${w.dmgClass}`}
                                    {st?.healthyDvSecondary !== undefined
                                      ? ` / ${st.healthyDvSecondary}${secClass}`
                                      : ''}
                                  </strong>
                                  {st && st.effectiveDv !== st.healthyDv && (
                                    <span className="text-[var(--danger)] ml-0.5" title="Currently impaired">
                                      (now {st.effectiveDv}{w.dmgClass})
                                    </span>
                                  )}
                                </span>
                                <span
                                  title={
                                    st
                                      ? `${st.matchedSkillName}${st.specificSkillBonus > 0 ? ` (+${st.specificSkillBonus} ${st.specificSkillName})` : ''} Healthy ${st.healthySkillLevel} ${w.ia >= 0 ? '+' : ''}${w.ia} IA = ${st.healthyAttackSkill}${st.effectiveAttackSkill !== st.healthyAttackSkill ? ` · Currently ${st.effectiveAttackSkill} (global skill impairment)` : ''}`
                                      : undefined
                                  }
                                >
                                  IA:{' '}
                                  <strong className="text-[var(--ink-main)]">
                                    {w.ia >= 0 ? `+${w.ia}` : w.ia}
                                  </strong>
                                  {st && (
                                    <>
                                      {' '}
                                      → Skl <strong className="text-[var(--ink-main)]">{st.healthyAttackSkill}</strong>
                                      {st.specificSkillBonus > 0 && (
                                        <span className="text-[9px] text-[var(--accent)]"> (+{st.specificSkillBonus})</span>
                                      )}
                                      {st.effectiveAttackSkill !== st.healthyAttackSkill && (
                                        <span className="text-[var(--danger)]"> ({st.effectiveAttackSkill})</span>
                                      )}
                                    </>
                                  )}
                                </span>
                                <span
                                  title={
                                    st
                                      ? `Init = floor((Skl+Spd)/2) ${w.init >= 0 ? '+' : ''}${w.init} wpn · Healthy ${st.healthyInit}${st.liveInit !== st.healthyInit ? ` · Currently ${st.liveInit} (impaired)` : ''}`
                                      : undefined
                                  }
                                >
                                  Init:{' '}
                                  <strong className="text-[var(--accent)]">
                                    {st ? st.healthyInit : w.init}
                                    {st?.healthyInitSecondary !== undefined ? `/${st.healthyInitSecondary}` : ''}
                                  </strong>
                                  {st && st.liveInit !== st.healthyInit && (
                                    <span className="text-[var(--danger)]"> ({st.liveInit})</span>
                                  )}
                                  <span className="opacity-75">
                                    ({w.init >= 0 ? `+${w.init}` : w.init}
                                    {w.initSecondary !== undefined
                                      ? `/${w.initSecondary >= 0 ? `+${w.initSecondary}` : w.initSecondary}`
                                      : ''}
                                    )
                                  </span>
                                </span>
                                <span>Len: {w.lengthM}m</span>
                                <span>
                                  Hands:{' '}
                                  {canToggleGrip ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateChar(
                                          (p) => ({
                                            ...p,
                                            hthWeapons: p.hthWeapons.map((x) =>
                                              x.id === w.id ? { ...x, useTwoHanded: !activeTwoHanded } : x
                                            ),
                                          }),
                                          true
                                        )
                                      }
                                      title={
                                        hUp === '2H'
                                          ? 'Toggle 2H vs 1H grip (−6 DV when wielding a 2H weapon 1-handed)'
                                          : 'Toggle 1H vs 2H grip (+10 DV when wielding a 1/2H weapon 2-handed)'
                                      }
                                      className="px-1 border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                                    >
                                      {activeTwoHanded ? '2H' : '1H'}
                                    </button>
                                  ) : (
                                    <strong className="text-[var(--ink-main)]">{w.hands}</strong>
                                  )}
                                </span>
                                <span>AV/BP: {w.av}/{w.bp}</span>
                                <span>{w.massKg}kg</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Armor */}
                    {character.armors.length > 0 && (
                      <div className="p-2 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          Armor ({character.armors.length})
                        </div>
                        {character.armors.map((a) => {
                          const cs = getSTCarryState(a);
                          return (
                            <div
                              key={a.id}
                              className={`border px-2 py-1.5 space-y-0.5 ${
                                cs === 'stowed'
                                  ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]/50 opacity-70'
                                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-[var(--ink-main)] truncate">{a.name}</span>
                                  {(() => {
                                    const tlPen = calcSpaceTimeTlPenalty(nativeTl, a.tl);
                                    if (!tlPen.isHigherTl) return null;
                                    return (
                                      <span
                                        className="text-[9px] font-mono-num font-bold px-1 border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
                                        title={`Armor TL ${a.tl} exceeds Native TL ${nativeTl}: ${tlPen.rollPenalty} unfamiliar-tech penalty`}
                                      >
                                        TL {a.tl} ({tlPen.rollPenalty})
                                      </span>
                                    );
                                  })()}
                                </div>
                                <select
                                  aria-label={`Worn state for ${a.name}`}
                                  value={cs}
                                  onChange={(e) => {
                                    const nextCs = e.target.value as STCarryState;
                                    updateChar(
                                      (p) => ({
                                        ...p,
                                        armors: p.armors.map((x) =>
                                          x.id === a.id ? { ...x, carryState: nextCs, equipped: nextCs === 'equipped' } : x
                                        ),
                                      }),
                                      true
                                    );
                                  }}
                                  className="shrink-0 text-[9.5px] px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                                >
                                  <option value="equipped">Worn</option>
                                  <option value="carried">Carried</option>
                                  <option value="stowed">Stowed</option>
                                </select>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                                <span className="font-sans">
                                  Loc: <strong className="text-[var(--ink-main)]">{a.locations}</strong>
                                </span>
                                <span>
                                  AV: <strong className="text-[var(--accent)]">{a.avTotal}/{a.avBlunt}</strong>
                                </span>
                                <span>BP/loc: {a.bpPerLoc}</span>
                                <span>{a.massKg}kg</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* General Equipment */}
                    {character.equipment.length > 0 && (
                      <div className="p-2 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          General Gear ({character.equipment.length})
                        </div>
                        {character.equipment.map((g) => {
                          const cs = getSTCarryState(g);
                          return (
                            <div
                              key={g.id}
                              className={`border px-2 py-1.5 space-y-0.5 ${
                                cs === 'stowed'
                                  ? 'border-[var(--border-line)] bg-[var(--bg-canvas)]/50 opacity-70'
                                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="font-bold text-[var(--ink-main)] truncate">{g.name}</span>
                                  {(() => {
                                    const tlPen = calcSpaceTimeTlPenalty(nativeTl, g.tl);
                                    if (!tlPen.isHigherTl) return null;
                                    return (
                                      <span
                                        className="text-[9px] font-mono-num font-bold px-1 border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0"
                                        title={`Gear TL ${g.tl} exceeds Native TL ${nativeTl}: ${tlPen.rollPenalty} unfamiliar-tech penalty`}
                                      >
                                        TL {g.tl} ({tlPen.rollPenalty})
                                      </span>
                                    );
                                  })()}
                                </div>
                                <select
                                  aria-label={`Carry state for ${g.name}`}
                                  value={cs}
                                  onChange={(e) => {
                                    const nextCs = e.target.value as STCarryState;
                                    updateChar(
                                      (p) => ({
                                        ...p,
                                        equipment: p.equipment.map((x) =>
                                          x.id === g.id ? { ...x, carryState: nextCs, equipped: nextCs === 'equipped' } : x
                                        ),
                                      }),
                                      true
                                    );
                                  }}
                                  className="shrink-0 text-[9.5px] px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
                                >
                                  <option value="equipped">Readied</option>
                                  <option value="carried">Carried</option>
                                  <option value="stowed">Stowed</option>
                                </select>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                                {g.range && <span>Rng: <strong className="text-[var(--ink-main)]">{g.range}</strong></span>}
                                {g.life && <span>Life: <strong className="text-[var(--ink-main)]">{g.life}</strong></span>}
                                {g.capacity && <span>Cap: <strong className="text-[var(--ink-main)]">{g.capacity}</strong></span>}
                                <span>AV/BP: {g.av}/{g.bp}</span>
                                <span>{g.massKg}kg</span>
                                {g.size && <span>Bulk: {g.size}</span>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
            </div>
          </div>
        </div>

        {/* ── FULL-WIDTH BOTTOM SECTION: NOTES, PSYCH/PHOBIA WILLPOWER REMINDERS, IMPAIRMENTS & PSIONICS ── */}
        <div className="border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col">
          <div className="px-3 py-1.5 border-b-2 border-[var(--border-strong)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--ink-main)]">
              Notes, Willpower Reminders &amp; In-Play Trackers
            </span>
            <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
              Run {derived.runningSpeedMs} m/s · Free Carry {derived.freeCarryKg} kg · Max Lift {derived.maxLiftKg} kg
              {derived.cyberspaceLoad.jackedIn &&
                ` · Cyberspace LIVE (INT ${derived.cyberspaceLoad.effectiveCyberspaceInt}, Load ${derived.cyberspaceLoad.loadPct}%)`}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-line)]">
            {/* Wide Notes Editor */}
            <div className="xl:col-span-7 flex flex-col">
              <textarea
                value={character.notes}
                onChange={(e) => updateChar((p) => ({ ...p, notes: e.target.value }), true)}
                placeholder="Campaign notes, timeline history, contacts, enemies, injuries, gear details..."
                className="flex-1 min-h-[180px] w-full p-3 text-xs bg-transparent text-[var(--ink-main)] resize-y focus:outline-none leading-relaxed"
              />
            </div>

            {/* Right Sub-Column: Phobia / Psych Trait Willpower Reminders */}
            <div className="xl:col-span-5 p-3 bg-[var(--bg-canvas)]/50 space-y-2">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                <span className="text-xs font-bold text-[var(--ink-main)]">
                  Phobia / Psych Willpower Reminders (p. 22)
                </span>
                <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                  WIL {derived.effectiveAttrs.WIL} · 20 always fails
                </span>
              </div>
              {derived.psychWilReminders.length === 0 ? (
                <p className="text-[11px] text-[var(--ink-muted)] italic">
                  No active psychological disadvantages or phobias detected. Add a negative Psych trait (e.g., Impulsive -2, Overconfident -4, Stubborn -3) to track Willpower roll targets here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {derived.psychWilReminders.map((rem) => (
                    <div
                      key={rem.traitId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-[var(--warn)]/40 bg-[var(--bg-surface)] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-main)] truncate">
                          {rem.name}{' '}
                          <span className="font-mono-num text-[var(--warn)]">(UMC −{rem.penalty})</span>
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          Roll 1d20 ≤ <strong className="font-mono-num text-[var(--ink-main)]">{rem.targetRoll}</strong> (WIL {rem.wilValue} − UMC {rem.penalty} [{rem.penalty * 5}% = −{rem.umcDelta}]) · <strong>20 always fails</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => executeRoll(`WIL vs ${rem.name}`, rem.wilValue, -rem.penalty)}
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-bold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
                        title={`Roll 1d20 vs WIL ${rem.wilValue} with UMC −${rem.penalty} (−${rem.umcDelta} → target ≤ ${rem.targetRoll}, 20 always fails)`}
                      >
                        <Dices className="w-3 h-3" />
                        Roll ≤{rem.targetRoll}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Collapsible Timestamped Session Journal & Contacts/Allies Roster */}
          <div className="border-t-2 border-[var(--border-strong)]">
            <button
              type="button"
              onClick={() => setJournalContactsOpen((o) => !o)}
              className="w-full px-3 py-1.5 bg-[var(--bg-well)] flex items-center justify-between text-xs font-bold text-[var(--ink-main)] cursor-pointer hover:bg-[var(--bg-hover)]"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" />
                Session Journal ({(character.sessionLog || []).length}) &amp; Contacts / Allies ({(character.contacts || []).length})
              </span>
              {journalContactsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {journalContactsOpen && (
              <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-line)] border-t border-[var(--border-line)] text-xs">
                {/* Left: Timestamped Session Log */}
                <div className="xl:col-span-6 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" /> Timestamped Session Log
                    </span>
                    {(character.sessionLog || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() => updateChar((p) => ({ ...p, sessionLog: [] }), true)}
                        className="text-[10px] text-[var(--danger)] hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                    <input
                      type="text"
                      value={sessionTitleDraft}
                      onChange={(e) => setSessionTitleDraft(e.target.value)}
                      placeholder="Session / Scene title..."
                      className="sm:col-span-4 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                    <input
                      type="text"
                      value={sessionNoteDraft}
                      onChange={(e) => setSessionNoteDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAddSessionNote();
                      }}
                      placeholder="Log event, clue, XP earned, or timeline shift..."
                      className="sm:col-span-6 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                    <button
                      type="button"
                      onClick={handleAddSessionNote}
                      className="sm:col-span-2 px-2 py-1 bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[11px] cursor-pointer"
                    >
                      + Log
                    </button>
                  </div>
                  {(character.sessionLog || []).length === 0 ? (
                    <div className="text-[11px] text-[var(--ink-muted)] italic py-2">
                      No session entries yet.
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                      {(character.sessionLog || []).map((entry) => (
                        <div
                          key={entry.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-num text-[9.5px] text-[var(--accent)]">{entry.timestamp}</span>
                              <strong className="text-[var(--ink-main)]">{entry.title}</strong>
                            </div>
                            <p className="text-[var(--ink-muted)] mt-0.5 whitespace-pre-wrap">{entry.text}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateChar(
                                (p) => ({ ...p, sessionLog: (p.sessionLog || []).filter((x) => x.id !== entry.id) }),
                                true
                              )
                            }
                            className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Contacts, Allies & Patrons */}
                <div className="xl:col-span-6 p-3 space-y-2 bg-[var(--bg-canvas)]/40">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" /> Contacts, Allies &amp; Patrons
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                    <input
                      type="text"
                      value={contactNameDraft}
                      onChange={(e) => setContactNameDraft(e.target.value)}
                      placeholder="Name..."
                      className="sm:col-span-3 bg-[var(--bg-surface)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                    <input
                      type="text"
                      value={contactRoleDraft}
                      onChange={(e) => setContactRoleDraft(e.target.value)}
                      placeholder="Role / Org"
                      className="sm:col-span-3 bg-[var(--bg-surface)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                    <input
                      type="text"
                      value={contactEraDraft}
                      onChange={(e) => setContactEraDraft(e.target.value)}
                      placeholder="Era / TL"
                      className="sm:col-span-2 bg-[var(--bg-surface)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                    <select
                      value={contactRelDraft}
                      onChange={(e) => setContactRelDraft(e.target.value as STContactEntry['relation'])}
                      className="sm:col-span-2 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-1 text-[11px] text-[var(--ink-main)]"
                    >
                      <option value="ally">Ally</option>
                      <option value="contact">Contact</option>
                      <option value="patron">Patron</option>
                      <option value="neutral">Neutral</option>
                      <option value="rival">Rival</option>
                      <option value="enemy">Enemy</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddContact}
                      className="sm:col-span-2 px-2 py-1 bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[11px] cursor-pointer"
                    >
                      + Add
                    </button>
                    <input
                      type="text"
                      value={contactNotesDraft}
                      onChange={(e) => setContactNotesDraft(e.target.value)}
                      placeholder="Location, favor owed, or notes (optional)..."
                      className="col-span-2 sm:col-span-12 bg-[var(--bg-surface)] border border-[var(--border-line)] px-2 py-1 text-[11px] text-[var(--ink-main)]"
                    />
                  </div>
                  {(character.contacts || []).length === 0 ? (
                    <div className="text-[11px] text-[var(--ink-muted)] italic py-2">
                      No contacts or allies recorded yet.
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                      {(character.contacts || []).map((c) => (
                        <div
                          key={c.id}
                          className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="text-[var(--ink-main)]">{c.name}</strong>
                              <span className="text-[10px] text-[var(--ink-muted)]">({c.role})</span>
                              {c.eraTl && (
                                <span className="text-[9.5px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--ink-muted)]">
                                  {c.eraTl}
                                </span>
                              )}
                              <span
                                className={`text-[9px] font-bold uppercase px-1 border ${
                                  c.relation === 'ally' || c.relation === 'patron'
                                    ? 'border-[var(--ok)]/50 text-[var(--ok)] bg-[var(--ok)]/10'
                                    : c.relation === 'enemy' || c.relation === 'rival'
                                      ? 'border-[var(--danger)]/50 text-[var(--danger)] bg-[var(--danger)]/10'
                                      : 'border-[var(--accent)]/40 text-[var(--accent)] bg-[var(--accent-soft)]'
                                }`}
                              >
                                {c.relation}
                              </span>
                            </div>
                            {c.notes && <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">{c.notes}</div>}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateChar(
                                (p) => ({ ...p, contacts: (p.contacts || []).filter((x) => x.id !== c.id) }),
                                true
                              )
                            }
                            className="text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Collapsible SpaceTime p. 122 Impairments Matrix (ALWAYS interactive in-play!) */}
          <div className="border-t-2 border-[var(--border-strong)]">
            <button
              type="button"
              onClick={() => setImpairmentsOpen((o) => !o)}
              className="w-full px-3 py-1.5 bg-[var(--bg-well)] flex items-center justify-between text-xs font-bold text-[var(--ink-main)] cursor-pointer hover:bg-[var(--bg-hover)]"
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
                  <div className="px-2 py-1 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--ink-muted)]">
                    <button
                      type="button"
                      onClick={() => {
                        setSubTab('play');
                        setPlaySubMode('damage');
                      }}
                      className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                    >
                      Open Hit Calc, Lethal/Bruise &amp; Healing →
                    </button>
                    {Object.values(derived.impairmentTotals).some((v) => v !== 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          updateChar(
                            (p) => ({
                              ...p,
                              impairments: createEmptyImpairments(),
                              lethalImpairments: createEmptyImpairments(),
                              bruiseImpairments: createEmptyImpairments(),
                              brokenLocations: { head: false, rArm: false, lArm: false, torso: false, rLeg: false, lLeg: false, all: false },
                            }),
                            true
                          )
                        }
                        className="text-[var(--danger)] font-semibold hover:underline cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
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
                      {ST_IMPAIR_LOCS.map((loc) => {
                        const isUnusable = derived.unusableLocations[loc.key];
                        const isBroken = Boolean(character.brokenLocations?.[loc.key]);
                        return (
                          <tr key={loc.key} className={isUnusable ? 'bg-[var(--danger)]/10' : ''}>
                            <td className="px-1 py-0.5 font-bold text-[var(--ink-muted)] whitespace-nowrap">
                              {loc.label}
                              {isBroken && <span className="ml-0.5 text-[var(--warn)]" title="Broken Bone (4x first pt heal)">[B]</span>}
                              {isUnusable && <span className="ml-0.5 text-[var(--danger)]" title="Unusable (-20+)">[X]</span>}
                            </td>
                            {ST_IMPAIR_STATS.map((st) => {
                              const combined = derived.combinedImpairments[loc.key]?.[st] || 0;
                              const bruise = character.bruiseImpairments?.[loc.key]?.[st] || 0;
                              return (
                                <td key={st} className="p-0 border-l border-[var(--border-line)]">
                                  <CompactNumInput
                                    max={0}
                                    showZero
                                    value={combined}
                                    title={`Combined ${combined} (Lethal ${character.lethalImpairments?.[loc.key]?.[st] || 0} / Bruise ${bruise})`}
                                    onChange={(n) => {
                                      const nextCombined = Math.min(0, n);
                                      const nextBruiseVal = nextCombined >= bruise ? nextCombined : bruise;
                                      const nextLethalVal = Math.min(0, nextCombined - nextBruiseVal);
                                      updateChar(
                                        (p) => {
                                          const nextLethal = {
                                            ...p.lethalImpairments,
                                            [loc.key]: { ...p.lethalImpairments[loc.key], [st]: nextLethalVal },
                                          };
                                          const nextBruise = {
                                            ...p.bruiseImpairments,
                                            [loc.key]: { ...p.bruiseImpairments[loc.key], [st]: nextBruiseVal },
                                          };
                                          const nextImp = {
                                            ...p.impairments,
                                            [loc.key]: { ...p.impairments[loc.key], [st]: nextLethalVal + nextBruiseVal },
                                          };
                                          return {
                                            ...p,
                                            lethalImpairments: nextLethal,
                                            bruiseImpairments: nextBruise,
                                            impairments: nextImp,
                                          };
                                        },
                                        true
                                      );
                                    }}
                                    className={`w-full px-0.5 py-0.5 text-right bg-transparent focus:outline-none focus:bg-[var(--bg-well)] ${
                                      combined <= -20
                                        ? 'text-[var(--danger)] font-bold'
                                        : combined < 0
                                          ? 'text-[var(--warn)]'
                                          : 'text-[var(--ink-main)]'
                                    }`}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                      <tr className="bg-[var(--bg-well)] font-bold">
                        <td
                          className="px-1 py-0.5 text-[var(--ink-main)]"
                          title="Global (Head/Torso/All) UMC modifiers applied to whole-body attributes & skills; limb wounds are localized"
                        >
                          GLOBAL
                        </td>
                        {ST_IMPAIR_STATS.map((st) => (
                          <td
                            key={st}
                            className={`px-1 py-0.5 text-right border-l border-[var(--border-line)] ${
                              derived.globalImpairments[st] < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'
                            }`}
                            title={`Global (Head+Torso+All): ${derived.globalImpairments[st]} · All-region sum: ${derived.impairmentTotals[st]}`}
                          >
                            {derived.globalImpairments[st]}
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
                        <CompactNumInput
                          showZero
                          value={ps.level}
                          disabled={locked}
                          ariaLabel={`Psionic level for ${ps.name}`}
                          onChange={(n) =>
                            updateChar((p) => ({
                              ...p,
                              psionics: p.psionics.map((x) =>
                                x.id === ps.id ? { ...x, level: n } : x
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
        </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 2: CORPS-STYLE 2-COLUMN EQUIPMENT LOADOUT & COMPACT WALLET      */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className={subTab === 'equipment' ? 'space-y-3' : 'hidden'}>
        {/* Top Compact 4-Cell CORPS Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-xs">
          {/* Cell 1: Carried Mass & Encumbrance */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Carried Mass &amp; Lift
            </div>
            <div className="font-mono-num text-sm font-bold flex items-baseline gap-1.5 mt-0.5">
              <span className={derived.encumbranceSteps > 0 ? 'text-[var(--warn)]' : 'text-[var(--ink-main)]'}>
                {derived.carriedMassKg} kg
              </span>
              <span className="text-[10.5px] font-normal text-[var(--ink-muted)]">
                / {derived.freeCarryKg} kg free · Max {derived.maxLiftKg} kg
              </span>
            </div>
            <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5">
              {derived.encumbranceSteps > 0 ? (
                <span className="text-[var(--warn)] font-semibold">
                  Encumbered: −{derived.encumbranceSpeedPenalty} Spd / −{derived.encumbranceSteps} m/s Run
                </span>
              ) : (
                <span className="text-[var(--ok)]">Unencumbered (0 penalty)</span>
              )}
              {derived.permanentWeightEncumbranceKg > 0 && ` (+${derived.permanentWeightEncumbranceKg}kg wgt)`}
              {sharedHeldMassKg > 0 && ` (+${sharedHeldMassKg}kg shared)`}
            </div>
          </div>

          {/* Cell 2: Creation Budget & Total Funds */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 flex flex-col justify-between">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              Total Funds &amp; Gear Value
            </div>
            <div className="font-mono-num text-sm font-bold flex items-baseline gap-1.5 mt-0.5">
              <span className={derived.remainingCreditsCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'}>
                {derived.remainingCreditsCr.toLocaleString()} Cr
              </span>
              <span className="text-[10.5px] font-normal text-[var(--ink-muted)]">
                (Budget {derived.totalCreditsCr.toLocaleString()} Cr)
              </span>
            </div>
            <div className="text-[10px] font-mono-num text-[var(--ink-muted)] mt-0.5">
              Equipped/Owned Gear: {derived.totalEquipmentCostCr.toLocaleString()} Cr
            </div>
          </div>

          {/* Cell 3: Live Wallet Balances + Collapsible Ledger Toggle */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                <Wallet className="w-3 h-3 text-[var(--accent)]" /> Wallet Accounts
              </span>
              <button
                type="button"
                onClick={() => setWalletOpen((v) => !v)}
                className="px-1.5 py-0.5 text-[10px] font-bold uppercase border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer"
              >
                {walletOpen ? 'Hide Ledger' : `Ledger (${character.walletTxs?.length || 0})`}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mt-1 font-mono-num text-[10.5px]">
              {(['credit_card', 'debit_card', 'last'] as STWalletAccount[]).map((acc) => (
                <div key={acc} className="bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1.5 py-0.5">
                  <div className="text-[9px] text-[var(--ink-muted)] truncate">
                    {acc === 'credit_card' ? 'Credit' : acc === 'debit_card' ? 'Debit' : 'Last'}
                  </div>
                  <div className={`font-bold ${derived.walletBalances[acc] < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}>
                    {derived.walletBalances[acc].toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cell 4: Trade AP/SP & GM Base Credits */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Base Cr: <strong className="font-mono-num text-[var(--ink-main)]">{character.baseCreditsCr.toLocaleString()}</strong>
              </span>
              <button
                type="button"
                onClick={() => setGmSettingsOpen(true)}
                className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
              >
                GM Settings
              </button>
            </div>
            <div className="flex items-center gap-2 mt-1 text-[10.5px]">
              <label className="flex items-center gap-1 text-[var(--ink-muted)]" title="p. 22: 50 Cr per unspent AP traded in">
                <span>AP→Cr:</span>
                <CompactNumInput
                  min={0}
                  showZero
                  value={character.apTradedForCr}
                  disabled={locked}
                  onChange={(n) => updateChar((p) => ({ ...p, apTradedForCr: Math.max(0, n) }))}
                  className="w-11 px-1 py-0.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
              <label className="flex items-center gap-1 text-[var(--ink-muted)]" title="p. 22: 50 Cr per unspent SP traded in">
                <span>SP→Cr:</span>
                <CompactNumInput
                  min={0}
                  showZero
                  value={character.spTradedForCr}
                  disabled={locked}
                  onChange={(n) => updateChar((p) => ({ ...p, spTradedForCr: Math.max(0, n) }))}
                  className="w-11 px-1 py-0.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Shared Party Gear (Synced live from Party Stash) */}
        {activePartyCode && sharedPartyItems.length > 0 && (
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <Share2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="font-semibold text-[var(--ink-main)]">Shared Party Gear</span>
                <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                  {activePartyName || activePartyCode} · {sharedPartyItems.length} item{sharedPartyItems.length === 1 ? '' : 's'}
                  {sharedHeldMassKg > 0 ? ` · +${sharedHeldMassKg} kg held by you` : ''}
                </span>
              </div>
              <span className="text-[11px] text-[var(--ink-muted)]">
                Synced from Party Stash
              </span>
            </div>

            <div className="divide-y divide-[var(--border-line)]">
              {sharedPartyItems.map(({ stash, meta, stats }) => {
                const qty = Math.max(1, Math.round(Number(stash.qty) || 1));
                const totalMassKg = Math.round((Number(stash.unitMassKg) || 0) * qty * 100) / 100;
                const totalCostCr = Math.round((Number(stash.unitCostCr) || 0) * qty);
                const totalMonthlyCr = getStashItemTotalMonthlyCr(stash, meta, stats);
                const monthlyCycle = Math.max(1, Math.round(Number(meta.monthlyCycle) || 1));
                const monthlyShares = meta.monthlyShares || [];
                const myMonthlyShare = monthlyShares.find(
                  (s) =>
                    s.source !== 'party_credits' &&
                    s.amountCr > 0 &&
                    ((effectiveStCharId && s.charId === effectiveStCharId) ||
                      (currentUserUid && s.uid === currentUserUid))
                );
                const myMonthlyPaid = Boolean(
                  myMonthlyShare && (myMonthlyShare.paidCycle || 0) >= monthlyCycle
                );
                const myUnpaidMonthly =
                  myMonthlyShare && !myMonthlyPaid ? myMonthlyShare : null;
                const heldByMe = Boolean(effectiveStCharId && meta.holderCharId === effectiveStCharId);
                const heldByOther = Boolean(meta.holderCharId && !heldByMe);
                const linkedSplit = findLinkedSplitPurchase(stash, activePartySplitPurchases);
                const splitContribs = parseSplitContributions(linkedSplit);
                const paidTotal = splitContribs
                  .filter((c) => c.applied)
                  .reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
                const myContrib = splitContribs.find(
                  (c) =>
                    c.source !== 'party_credits' &&
                    c.amountCr > 0 &&
                    ((effectiveStCharId && c.charId === effectiveStCharId) ||
                      (currentUserUid && c.uid === currentUserUid))
                );
                const myUnpaidContrib = myContrib && !myContrib.applied ? myContrib : null;
                const rowBusy =
                  sharedGearBusyId === stash.id || (linkedSplit ? sharedGearBusyId === linkedSplit.id : false);

                return (
                  <div
                    key={stash.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-[var(--bg-well)]/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-[var(--ink-main)]">
                          {stash.name}
                          {qty > 1 ? ` ×${qty}` : ''}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--accent)]">
                          Shared
                        </span>
                        <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                          {heldByMe
                            ? `Held by you (+${totalMassKg} kg)`
                            : heldByOther
                              ? `Held by ${meta.holderCharName || 'Teammate'} (0 kg on you)`
                              : `In Party Stash (${totalMassKg} kg)`}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                        {[
                          stats.summary,
                          totalMassKg > 0 ? `${totalMassKg} kg` : '',
                          totalCostCr > 0 ? `${totalCostCr.toLocaleString()} Cr` : '',
                          totalMonthlyCr > 0 ? `${totalMonthlyCr.toLocaleString()} Cr/mo upkeep` : '',
                          myMonthlyPaid && myMonthlyShare
                            ? `Month #${monthlyCycle} upkeep paid (${myMonthlyShare.amountCr.toLocaleString()} Cr)`
                            : '',
                          linkedSplit
                            ? linkedSplit.status === 'settled'
                              ? 'Split paid in full'
                              : `Split paid ${paidTotal.toLocaleString()} / ${linkedSplit.totalCostCr.toLocaleString()} Cr`
                            : '',
                          myContrib?.applied ? `Your share paid (${myContrib.amountCr.toLocaleString()} Cr)` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>

                    {!locked && currentUserUid && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {linkedSplit && myUnpaidContrib && (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void handlePayMySharedItemShare(linkedSplit, myUnpaidContrib)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" />
                            <span>Pay My Share ({myUnpaidContrib.amountCr.toLocaleString()} Cr)</span>
                          </button>
                        )}
                        {myUnpaidMonthly && (
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() =>
                              void handlePayMyMonthlyUpkeepShare(stash, myUnpaidMonthly, monthlyCycle)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" />
                            <span>
                              Pay Month #{monthlyCycle} ({myUnpaidMonthly.amountCr.toLocaleString()} Cr)
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleToggleHoldSharedItem(stash, heldByMe)}
                          className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            heldByMe
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:border-[var(--danger)] hover:text-[var(--danger)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {heldByMe ? <Undo2 className="w-3 h-3" /> : <Hand className="w-3 h-3" />}
                          <span>{heldByMe ? 'Return to Stash' : heldByOther ? 'Take Hold' : 'Hold / Carry'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Wallet & Credit Ledger Drawer */}
        {walletOpen && (
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[var(--accent)]" />
                Wallet &amp; Credit Ledger (Laundering to Last cash = 50% fee, ST p. 22)
              </span>
              <button
                type="button"
                onClick={() => setWalletOpen(false)}
                className="text-[10.5px] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <div className="p-2.5 space-y-2">
              <div className="flex flex-wrap items-end gap-2 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">Action</span>
                  <select
                    value={walletKind}
                    onChange={(e) => setWalletKind(e.target.value as typeof walletKind)}
                    className="px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="income">Income / Loot</option>
                    <option value="spend">Spend / Expense</option>
                    <option value="launder">Launder → Last (50%)</option>
                    <option value="transfer">Transfer</option>
                  </select>
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">
                    {walletKind === 'transfer' || walletKind === 'launder' ? 'From' : 'Account'}
                  </span>
                  <select
                    value={walletKind === 'launder' && walletAccount === 'last' ? 'credit_card' : walletAccount}
                    onChange={(e) => setWalletAccount(e.target.value as STWalletAccount)}
                    className="px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="credit_card">Credit Card</option>
                    <option value="debit_card">Debit Card</option>
                    {walletKind !== 'launder' && <option value="last">Last (Cash)</option>}
                  </select>
                </label>
                {walletKind === 'transfer' && (
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">To</span>
                    <select
                      value={walletTargetAccount}
                      onChange={(e) => setWalletTargetAccount(e.target.value as STWalletAccount)}
                      className="px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    >
                      <option value="credit_card">Credit Card</option>
                      <option value="debit_card">Debit Card</option>
                      <option value="last">Last (50% fee)</option>
                    </select>
                  </label>
                )}
                <label className="flex flex-col gap-0.5 w-24">
                  <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">Amount (Cr)</span>
                  <CompactNumInput
                    min={1}
                    showZero
                    value={walletAmount}
                    onChange={(n) => setWalletAmount(Math.max(0, n))}
                    className="px-2 py-1 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </label>
                <label className="flex flex-col gap-0.5 flex-1 min-w-[140px]">
                  <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">Note</span>
                  <input
                    type="text"
                    value={walletNote}
                    onChange={(e) => setWalletNote(e.target.value)}
                    placeholder="Bounty, resupply, bribe..."
                    className="px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleRecordWalletTx}
                  className="px-3 py-1 font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                >
                  Record
                </button>
              </div>
              {(character.walletTxs || []).length > 0 && (
                <div className="max-h-32 overflow-y-auto border border-[var(--border-line)]">
                  <table className="w-full border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[var(--bg-well)]">
                      <tr className="border-b border-[var(--border-line)] text-[9.5px] uppercase text-[var(--ink-muted)]">
                        <th className="text-left px-2 py-1">Date</th>
                        <th className="text-left px-2 py-1">Type</th>
                        <th className="text-left px-2 py-1">Account</th>
                        <th className="text-left px-2 py-1">Note</th>
                        <th className="text-right px-2 py-1">Amount</th>
                        <th className="w-7" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-line)] font-mono-num">
                      {character.walletTxs.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-2 py-0.5 text-[var(--ink-muted)]">{tx.date}</td>
                          <td className="px-2 py-0.5 uppercase font-semibold">{tx.kind}</td>
                          <td className="px-2 py-0.5 font-sans">
                            {WALLET_ACCOUNT_LABELS[tx.account]}
                            {tx.targetAccount ? ` → ${WALLET_ACCOUNT_LABELS[tx.targetAccount]}` : ''}
                          </td>
                          <td className="px-2 py-0.5 font-sans text-[var(--ink-muted)] truncate max-w-[200px]">{tx.note}</td>
                          <td
                            className={`px-2 py-0.5 text-right font-semibold ${
                              tx.kind === 'income'
                                ? 'text-[var(--ok)]'
                                : tx.kind === 'launder'
                                  ? 'text-[var(--warn)]'
                                  : 'text-[var(--danger)]'
                            }`}
                          >
                            {tx.kind === 'income'
                              ? `+${tx.netCr.toLocaleString()}`
                              : tx.kind === 'launder'
                                ? `−${tx.amountCr.toLocaleString()} / +${tx.netCr.toLocaleString()}`
                                : `−${tx.amountCr.toLocaleString()}`}{' '}
                            Cr
                          </td>
                          <td className="px-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateChar(
                                  (p) => ({ ...p, walletTxs: (p.walletTxs || []).filter((x) => x.id !== tx.id) }),
                                  true
                                )
                              }
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* CORPS-Style 2-Column Equipment Workspace: Left Source Dock (5 cols) + Right Loadout/Locker Dropzones (7 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* LEFT COLUMN (5 cols): Source & Conversion Dock (Drag to Equip/Stow!) */}
          <div className="lg:col-span-5 border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col">
            <div className="px-2.5 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)]">
                Armory &amp; Supply Dock
              </span>
              <select
                value={buyPaymentMode}
                onChange={(e) => setBuyPaymentMode(e.target.value as 'creation' | STWalletAccount)}
                title="Payment source when adding/buying items"
                className="px-1.5 py-0.5 text-[10.5px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] cursor-pointer"
              >
                <option value="creation" disabled={locked}>
                  Pay: Creation {locked ? '(Locked)' : ''}
                </option>
                <option value="credit_card">Pay: Credit ({derived.walletBalances.credit_card.toLocaleString()})</option>
                <option value="debit_card">Pay: Debit ({derived.walletBalances.debit_card.toLocaleString()})</option>
                <option value="last">Pay: Last ({derived.walletBalances.last.toLocaleString()})</option>
              </select>
            </div>

            {/* Dock Source Tabs */}
            <div className="grid grid-cols-4 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-[10.5px]">
              {(
                [
                  ['forge', `Forge (${filteredForgeBuilds.length})`],
                  ['catalog', 'Core Gear'],
                  ['corps', `CORPS (${corpsCharacter.equipment.length})`],
                  ['custom', '+ Custom'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEquipDockTab(k)}
                  className={`py-1.5 px-1 font-bold uppercase tracking-wide border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                    equipDockTab === k
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {locked && buyPaymentMode === 'creation' && (
              <div className="px-2.5 py-1 bg-[var(--warn)]/10 border-b border-[var(--warn)]/40 text-[10.5px] text-[var(--warn)]">
                Locked for creation additions — switch <strong>Pay</strong> to Credit/Debit/Last to purchase in-play.
              </div>
            )}

            {/* Search Filter for Forge & Catalog */}
            {(equipDockTab === 'forge' || equipDockTab === 'catalog') && (
              <div className="p-2 border-b border-[var(--border-line)] bg-[var(--bg-canvas)]">
                <input
                  type="text"
                  value={equipDockSearch}
                  onChange={(e) => setEquipDockSearch(e.target.value)}
                  placeholder={equipDockTab === 'forge' ? 'Filter Forge items (drag to Equip/Stow)...' : 'Search SpaceTime core catalog...'}
                  className="w-full px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            {/* Dock Body (Scrollable) */}
            <div className="p-2 max-h-[600px] overflow-y-auto space-y-1.5 text-xs">
              {equipDockTab === 'forge' && (
                filteredForgeBuilds.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] p-2">
                    No saved Forge items found. Build weapons, armor, or shields in Item &amp; Vehicle Forge to auto-convert into SpaceTime/TimeLords stats.
                  </p>
                ) : (
                  filteredForgeBuilds.map((b) => (
                    <div
                      key={b.id}
                      draggable={canBuyNow}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'forge', buildId: b.id }));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] p-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">{b.name}</div>
                        <div className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">
                          TL{b.tl} · {b.category} · {b.summary.massKg}kg · {b.summary.costCr.toLocaleString()} Cr
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={!canBuyNow}
                          onClick={() => handleImportForgeBuild(b, 'equipped')}
                          className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                        >
                          + Equip
                        </button>
                        <button
                          type="button"
                          disabled={!canBuyNow}
                          onClick={() => handleImportForgeBuild(b, 'stowed')}
                          className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer disabled:opacity-40"
                        >
                          + Stow
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}

              {equipDockTab === 'catalog' && (() => {
                const q = equipDockSearch.trim().toLowerCase();
                const rangedMatch = ST_CORE_RANGED.filter((w) => !q || w.name.toLowerCase().includes(q) || w.skill.toLowerCase().includes(q));
                const hthMatch = ST_CORE_HTH.filter((w) => !q || w.name.toLowerCase().includes(q) || w.skill.toLowerCase().includes(q));
                const armorMatch = ST_CORE_ARMOR.filter((a) => !q || a.name.toLowerCase().includes(q) || a.locations.toLowerCase().includes(q));
                const gearMatch = ST_CORE_GEAR.filter((g) => !q || g.name.toLowerCase().includes(q));
                const enhMatch = ST_CORE_ENHANCEMENTS.filter((e) => !q || e.name.toLowerCase().includes(q));
                return (
                  <div className="space-y-2.5">
                    {rangedMatch.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">Ranged Weapons</div>
                        {rangedMatch.map((w) => (
                          <div key={w.name} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink-main)] truncate">{w.name}</div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                DV {w.dv}{w.dmgClass} · RC {w.aimRc}/{w.dmgRc} · {w.massKg}kg · {w.costCr} Cr
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {(['equipped', 'stowed'] as STCarryState[]).map((cs) => (
                                <button
                                  key={cs}
                                  type="button"
                                  disabled={!canBuyNow}
                                  onClick={() => {
                                    const buyTx = makeBuyTxIfNeeded(w.name, w.costCr);
                                    const paidViaWallet = Boolean(buyTx);
                                    updateChar((p) => ({
                                      ...p,
                                      rangedWeapons: [
                                        { ...w, id: makeStId('rng'), loaded: w.shots, carryState: cs, equipped: cs === 'equipped', paidViaWallet },
                                        ...p.rangedWeapons,
                                      ],
                                      walletTxs: buyTx ? [buyTx, ...(p.walletTxs || [])] : p.walletTxs,
                                    }), paidViaWallet);
                                    onNotify(buyTx ? `Bought ${w.name} (${w.costCr} Cr).` : `Added ${w.name}.`);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
                                    cs === 'equipped'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                      : 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                  }`}
                                >
                                  {cs === 'equipped' ? '+ Equip' : '+ Stow'}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {hthMatch.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--warn)]">HTH / Melee</div>
                        {hthMatch.map((w) => (
                          <div key={w.name} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink-main)] truncate">{w.name}</div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                DV {w.dv}{w.dmgClass} · {w.hands} · {w.massKg}kg · {w.costCr} Cr
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {(['equipped', 'stowed'] as STCarryState[]).map((cs) => (
                                <button
                                  key={cs}
                                  type="button"
                                  disabled={!canBuyNow}
                                  onClick={() => {
                                    const buyTx = makeBuyTxIfNeeded(w.name, w.costCr);
                                    const paidViaWallet = Boolean(buyTx);
                                    updateChar((p) => ({
                                      ...p,
                                      hthWeapons: [
                                        { ...w, id: makeStId('hth'), carryState: cs, equipped: cs === 'equipped', paidViaWallet },
                                        ...p.hthWeapons,
                                      ],
                                      walletTxs: buyTx ? [buyTx, ...(p.walletTxs || [])] : p.walletTxs,
                                    }), paidViaWallet);
                                    onNotify(buyTx ? `Bought ${w.name} (${w.costCr} Cr).` : `Added ${w.name}.`);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
                                    cs === 'equipped'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                      : 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                  }`}
                                >
                                  {cs === 'equipped' ? '+ Equip' : '+ Stow'}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {armorMatch.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ok)]">Armor</div>
                        {armorMatch.map((a) => (
                          <div key={a.name} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink-main)] truncate">{a.name}</div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                AV {a.avTotal}/{a.avBlunt} · {a.locations} · {a.massKg}kg · {a.costCr} Cr
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {(['equipped', 'stowed'] as STCarryState[]).map((cs) => (
                                <button
                                  key={cs}
                                  type="button"
                                  disabled={!canBuyNow}
                                  onClick={() => {
                                    const buyTx = makeBuyTxIfNeeded(a.name, a.costCr);
                                    const paidViaWallet = Boolean(buyTx);
                                    updateChar((p) => ({
                                      ...p,
                                      armors: [
                                        { ...a, id: makeStId('arm'), carryState: cs, equipped: cs === 'equipped', paidViaWallet },
                                        ...p.armors,
                                      ],
                                      walletTxs: buyTx ? [buyTx, ...(p.walletTxs || [])] : p.walletTxs,
                                    }), paidViaWallet);
                                    onNotify(buyTx ? `Bought ${a.name} (${a.costCr} Cr).` : `Added ${a.name}.`);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
                                    cs === 'equipped'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                      : 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                  }`}
                                >
                                  {cs === 'equipped' ? '+ Wear' : '+ Stow'}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {(gearMatch.length > 0 || enhMatch.length > 0) && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">Gear &amp; Enhancements</div>
                        {gearMatch.map((g) => (
                          <div key={g.name} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--ink-main)] truncate">{g.name}</div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">{g.massKg}kg · {g.costCr} Cr</div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {(['equipped', 'stowed'] as STCarryState[]).map((cs) => (
                                <button
                                  key={cs}
                                  type="button"
                                  disabled={!canBuyNow}
                                  onClick={() => {
                                    const buyTx = makeBuyTxIfNeeded(g.name, g.costCr);
                                    const paidViaWallet = Boolean(buyTx);
                                    updateChar((p) => ({
                                      ...p,
                                      equipment: [
                                        { ...g, id: makeStId('gear'), carryState: cs, equipped: cs === 'equipped', paidViaWallet },
                                        ...p.equipment,
                                      ],
                                      walletTxs: buyTx ? [buyTx, ...(p.walletTxs || [])] : p.walletTxs,
                                    }), paidViaWallet);
                                    onNotify(buyTx ? `Bought ${g.name} (${g.costCr} Cr).` : `Added ${g.name}.`);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-40 ${
                                    cs === 'equipped'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                      : 'border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                  }`}
                                >
                                  {cs === 'equipped' ? '+ Carry' : '+ Stow'}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                        {enhMatch.map((e) => (
                          <div key={e.name} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--accent)] truncate">[Enh] {e.name}</div>
                              <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">{e.type} · {e.costCr.toLocaleString()} Cr</div>
                            </div>
                            <button
                              type="button"
                              disabled={!canBuyNow}
                              onClick={() => {
                                const buyTx = makeBuyTxIfNeeded(e.name, e.costCr);
                                const paidViaWallet = Boolean(buyTx);
                                updateChar((p) => ({
                                  ...p,
                                  enhancements: [{ ...e, id: makeStId('enh'), paidViaWallet }, ...p.enhancements],
                                  walletTxs: buyTx ? [buyTx, ...(p.walletTxs || [])] : p.walletTxs,
                                }), paidViaWallet);
                                onNotify(buyTx ? `Bought ${e.name}.` : `Added ${e.name}.`);
                              }}
                              className="px-1.5 py-0.5 text-[10px] font-bold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer shrink-0 disabled:opacity-40"
                            >
                              + Install
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {equipDockTab === 'corps' && (
                corpsCharacter.equipment.length === 0 ? (
                  <p className="text-xs text-[var(--ink-muted)] p-2">
                    Active CORPS character ({corpsCharacter.name || 'Unnamed'}) has no equipment items to convert.
                  </p>
                ) : (
                  corpsCharacter.equipment.map((it) => (
                    <div
                      key={it.id}
                      draggable={canBuyNow}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'corps', itemId: it.id }));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent-sec)] p-2 flex items-center justify-between gap-2 cursor-grab"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[var(--ink-main)] truncate">{it.name}</div>
                        <div className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">
                          {it.summaryText || `${it.massKg}kg · ${it.costCr} Cr`}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canBuyNow}
                        onClick={() => handleImportCorpsItem(it, 'equipped')}
                        className="px-2 py-0.5 text-[10px] font-bold bg-[var(--accent-sec)] text-white cursor-pointer shrink-0 disabled:opacity-40"
                      >
                        → TL
                      </button>
                    </div>
                  ))
                )
              )}

              {equipDockTab === 'custom' && (
                <div className="space-y-2 p-1">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase text-[var(--ink-muted)]">Category</span>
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
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase text-[var(--ink-muted)]">Name</span>
                      <input
                        type="text"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Item name"
                        className="px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(customKind === 'ranged' || customKind === 'hth') && (
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[10px] uppercase text-[var(--ink-muted)]">TL DV</span>
                        <CompactNumInput showZero value={customDv} onChange={setCustomDv} className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)]" />
                      </label>
                    )}
                    {customKind === 'armor' && (
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[10px] uppercase text-[var(--ink-muted)]">TL AV</span>
                        <CompactNumInput showZero value={customAv} onChange={setCustomAv} className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)]" />
                      </label>
                    )}
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase text-[var(--ink-muted)]">Mass (kg)</span>
                      <CompactNumInput allowFloat step={0.1} min={0} showZero value={customMass} onChange={(n) => setCustomMass(Math.max(0, n))} className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)]" />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[10px] uppercase text-[var(--ink-muted)]">Cost (Cr)</span>
                      <CompactNumInput min={0} showZero value={customCost} onChange={(n) => setCustomCost(Math.max(0, n))} className="px-2 py-1 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)]" />
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={!canBuyNow}
                      onClick={() => handleAddCustomItem('equipped')}
                      className="flex-1 py-1.5 font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer disabled:opacity-40"
                    >
                      + Equip Custom
                    </button>
                    <button
                      type="button"
                      disabled={!canBuyNow}
                      onClick={() => handleAddCustomItem('stowed')}
                      className="px-3 py-1.5 font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] cursor-pointer disabled:opacity-40"
                    >
                      + Stow
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (7 cols): CORPS-Style Equipped/Carried Loadout + Stowed Locker Dropzones */}
          <div className="lg:col-span-7 space-y-3">
            {/* ZONE 1: EQUIPPED & CARRIED LOADOUT */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setEquipDropZone('equipped');
              }}
              onDragLeave={() => setEquipDropZone((z) => (z === 'equipped' ? null : z))}
              onDrop={(e) => handleEquipZoneDrop(e, 'equipped')}
              className={`border-2 bg-[var(--bg-surface)] transition-colors ${
                equipDropZone === 'equipped'
                  ? 'border-[var(--ok)] bg-[var(--ok)]/5'
                  : 'border-[var(--accent)]'
              }`}
            >
              {/* Header + Armor-by-Location 6-zone bar */}
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  Equipped &amp; Carried Loadout ({character.rangedWeapons.filter((x) => getSTCarryState(x) !== 'stowed').length + character.hthWeapons.filter((x) => getSTCarryState(x) !== 'stowed').length + character.armors.filter((x) => getSTCarryState(x) !== 'stowed').length + character.equipment.filter((x) => getSTCarryState(x) !== 'stowed').length + character.enhancements.length})
                </span>
                <label className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(character.armorVsSpeedRule)}
                    onChange={(e) => updateChar((p) => ({ ...p, armorVsSpeedRule: e.target.checked }), true)}
                  />
                  <span>Armor vs Speed (-4/10%)</span>
                </label>
              </div>

              {/* Loadout Presets Bar (Everyday / Combat Rig / EVA Suit / Custom) */}
              <div className="px-2.5 py-1.5 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Loadouts:
                </span>
                <input
                  type="text"
                  value={loadoutNameDraft}
                  onChange={(e) => setLoadoutNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveLoadoutPreset();
                  }}
                  placeholder="Preset name (e.g. Combat Rig, EVA)..."
                  className="w-44 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-main)]"
                />
                <button
                  type="button"
                  onClick={handleSaveLoadoutPreset}
                  className="px-2 py-0.5 bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[10px] cursor-pointer"
                >
                  Save Preset
                </button>
                {(character.loadoutPresets || []).map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center border border-[var(--border-line)] bg-[var(--bg-surface)]"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyLoadoutPreset(preset)}
                      className="px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                      title={`Apply loadout "${preset.name}"`}
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLoadoutPreset(preset.id)}
                      className="px-1 py-0.5 border-l border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      title={`Delete preset "${preset.name}"`}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              {/* Compact 6-Zone Armor Coverage Strip */}
              <div className="grid grid-cols-6 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] text-center text-[10px] font-mono-num">
                {(
                  [
                    ['head', 'HEAD'],
                    ['torso', 'TORSO'],
                    ['rArm', 'R.ARM'],
                    ['lArm', 'L.ARM'],
                    ['rLeg', 'R.LEG'],
                    ['lLeg', 'L.LEG'],
                  ] as [STArmorLocKey, string][]
                ).map(([locKey, lbl]) => {
                  const summary = derived.armorByLocation[locKey];
                  return (
                    <div
                      key={locKey}
                      className="px-1 py-1 border-r last:border-r-0 border-[var(--border-line)]"
                      title={summary.items.length > 0 ? summary.items.join(', ') : 'Unarmored'}
                    >
                      <div className="text-[8.5px] text-[var(--ink-muted)] font-bold">{lbl}</div>
                      <div className={summary.avTotal > 0 ? 'font-bold text-[var(--accent)]' : 'text-[var(--ink-muted)]'}>
                        {summary.avTotal}/{summary.avBlunt}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Equipped/Carried Item Cards */}
              <div className="p-2 space-y-1.5">
                {/* Ranged Weapons */}
                {character.rangedWeapons
                  .filter((w) => getSTCarryState(w) !== 'stowed')
                  .map((w) => {
                    const st = derived.rangedWeaponStats[w.id];
                    const cs = getSTCarryState(w);
                    return (
                      <div
                        key={w.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'owned', kind: 'ranged', id: w.id }));
                        }}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1 py-0.2 bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[9px] font-bold uppercase text-[var(--accent)]">
                              Ranged
                            </span>
                            <strong className="text-[var(--ink-main)] truncate">{w.name}</strong>
                            <span className="text-[10px] text-[var(--ink-muted)] font-mono-num">{w.caliber}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <div className="flex border border-[var(--border-line)] text-[9.5px] font-bold uppercase">
                              {(['equipped', 'carried', 'stowed'] as STCarryState[]).map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() => setSTItemCarryState('ranged', w.id, mode)}
                                  className={`px-1.5 py-0.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                                    cs === mode ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {mode === 'equipped' ? 'Eqp' : mode === 'carried' ? 'Car' : 'Stw'}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              title="Send to CORPS sheet"
                              onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(w, 'ranged'))}
                              className="px-1.5 py-0.5 text-[9.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                            >
                              → CORPS
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => updateChar((p) => ({ ...p, rangedWeapons: p.rangedWeapons.filter((x) => x.id !== w.id) }))}
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num border-t border-[var(--border-line)] pt-1">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span className="inline-flex items-center gap-0.5">
                              DV <strong className="text-[var(--danger)]">{st ? st.effectiveDv : w.dv}</strong>
                              <select
                                value={w.dmgClass}
                                title="Damage Class (I–V)"
                                onChange={(e) => {
                                  const cls = e.target.value as STDamageClass;
                                  updateChar((p) => ({
                                    ...p,
                                    rangedWeapons: p.rangedWeapons.map((x) =>
                                      x.id === w.id ? { ...x, dmgClass: cls } : x
                                    ),
                                  }), true);
                                }}
                                className="bg-[var(--bg-well)] border border-[var(--border-line)] text-[10px] font-bold text-[var(--danger)] px-0.5 py-0 cursor-pointer"
                              >
                                {(['I', 'II', 'III', 'IV', 'V'] as STDamageClass[]).map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            </span>
                            <span>RC <strong>{w.aimRc}/{w.dmgRc}</strong></span>
                            <span>
                              Skl <strong>{st ? st.effectiveAttackSkill : '—'}</strong>{' '}
                              <span className="text-[9.5px] font-sans text-[var(--ink-muted)]">({st?.matchedSkillName || w.skill})</span>
                            </span>
                            <span title={`Firearm min ${isTimeLords ? 10 : 12} before weapon init`}>
                              Init <strong className="text-[var(--accent)]">{st ? st.liveInit : w.init}</strong>
                            </span>
                            {st && !st.isArchaic && (
                              <span className="inline-flex items-center gap-1">
                                Rec <strong className="text-[var(--warn)]">{st.recoilMod}</strong>
                                <button
                                  type="button"
                                  title="Toggle 1H vs 2H grip (2H uses STR×1.5 for recoil per TL2e/3G3)"
                                  onClick={() =>
                                    updateChar((p) => ({
                                      ...p,
                                      rangedWeapons: p.rangedWeapons.map((x) =>
                                        x.id === w.id ? { ...x, useTwoHanded: !st.isTwoHanded } : x
                                      ),
                                    }), true)
                                  }
                                  className="px-1 border border-[var(--border-line)] text-[9.5px] hover:border-[var(--accent)] cursor-pointer"
                                >
                                  {st.isTwoHanded ? '2H' : '1H'}
                                </button>
                              </span>
                            )}
                            <span className="text-[var(--ink-muted)]">{w.act}({w.maxShots}) · {w.massKg}kg</span>
                          </div>

                          {/* Inline Ammo, Burst, Spare Mags, Active Ammo & Status Controls */}
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: p.rangedWeapons.map((x) => (x.id === w.id ? { ...x, loaded: Math.max(0, x.loaded - 1) } : x)),
                                }), true)
                              }
                              className="px-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                              title="Fire 1 shot"
                            >
                              −1
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: p.rangedWeapons.map((x) => (x.id === w.id ? { ...x, loaded: Math.max(0, x.loaded - 3) } : x)),
                                }), true)
                              }
                              className="px-1.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--warn)] hover:border-[var(--warn)] cursor-pointer"
                              title="Fire 3-round burst"
                            >
                              −3
                            </button>
                            <CompactNumInput
                              min={0}
                              max={Math.max(1, w.shots)}
                              showZero
                              value={w.loaded}
                              onChange={(n) =>
                                updateChar((p) => ({
                                  ...p,
                                  rangedWeapons: p.rangedWeapons.map((x) =>
                                    x.id === w.id ? { ...x, loaded: Math.max(0, Math.min(Math.max(1, w.shots), n)) } : x
                                  ),
                                }), true)
                              }
                              className="w-10 text-center bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                            />
                            <span className="text-[var(--ink-muted)]">/{w.shots}</span>
                            <button
                              type="button"
                              onClick={() => handleReloadWeapon(w)}
                              className="px-1.5 border border-[var(--ok)]/60 text-[var(--ok)] font-bold hover:border-[var(--ok)] cursor-pointer text-[10px]"
                              title="Reload full (consumes 1 spare mag if > 0)"
                            >
                              Reload
                            </button>
                            <span className="inline-flex items-center gap-0.5 pl-1 border-l border-[var(--border-line)] text-[10px]" title="Spare magazines carried (adds clipMassKg to carried mass)">
                              Mags:
                              <CompactNumInput
                                min={0}
                                max={99}
                                showZero
                                value={w.spareMags || 0}
                                onChange={(n) =>
                                  updateChar((p) => ({
                                    ...p,
                                    rangedWeapons: p.rangedWeapons.map((x) =>
                                      x.id === w.id ? { ...x, spareMags: Math.max(0, n) } : x
                                    ),
                                  }), true)
                                }
                                className="w-9 text-center bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10px]"
                              />
                            </span>
                            <select
                              aria-label={`Active ammo for ${w.name}`}
                              value={w.activeAmmo || 'standard'}
                              onChange={(e) => {
                                const nextAmmo = e.target.value as NonNullable<STRangedWeapon['activeAmmo']>;
                                updateChar(
                                  (p) => ({
                                    ...p,
                                    rangedWeapons: p.rangedWeapons.map((x) =>
                                      x.id === w.id ? { ...x, activeAmmo: nextAmmo } : x
                                    ),
                                  }),
                                  true
                                );
                              }}
                              className="text-[10px] px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--accent)] cursor-pointer"
                            >
                              <option value="standard">Std</option>
                              <option value="ap">AP</option>
                              <option value="hp">HP</option>
                              <option value="sub">Sub</option>
                              <option value="ex">Ex</option>
                              <option value="duplex">Duplex</option>
                              <option value="rubber">Rubber</option>
                              <option value="inc">Incend</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleCycleWeaponStatus(w)}
                              className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 border cursor-pointer ${
                                (w.weaponStatus || 'ready') === 'ready'
                                  ? 'border-[var(--ok)]/40 text-[var(--ok)] bg-[var(--ok)]/10'
                                  : (w.weaponStatus || 'ready') === 'jammed'
                                    ? 'border-[var(--warn)] text-[var(--warn)] bg-[var(--warn)]/15'
                                    : 'border-[var(--danger)] text-[var(--danger)] bg-[var(--danger)]/15'
                              }`}
                              title="Cycle weapon condition"
                            >
                              {w.weaponStatus || 'ready'}
                            </button>
                            {w.weaponStatus === 'jammed' && (
                              <button
                                type="button"
                                onClick={() => handleUnjamWeapon(w)}
                                className="text-[9.5px] font-bold px-1.5 py-0.5 bg-[var(--warn)] text-white cursor-pointer"
                              >
                                Unjam
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                {/* HTH / Melee Weapons */}
                {character.hthWeapons
                  .filter((w) => getSTCarryState(w) !== 'stowed')
                  .map((w) => {
                    const st = derived.hthWeaponStats[w.id];
                    const cs = getSTCarryState(w);
                    const hUp = (w.hands || '1H').toUpperCase();
                    const canToggleGrip = hUp.includes('1H/2H') || hUp.includes('1/2') || hUp === '2H';
                    const activeTwoHanded = hUp === '2H' ? w.useTwoHanded !== false : Boolean(w.useTwoHanded);
                    return (
                      <div
                        key={w.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'owned', kind: 'hth', id: w.id }));
                        }}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1 py-0.2 bg-[var(--warn)]/15 border border-[var(--warn)]/40 text-[9px] font-bold uppercase text-[var(--warn)]">
                              HTH
                            </span>
                            <strong className="text-[var(--ink-main)] truncate">{w.name}</strong>
                            {w.modeLabels && <span className="text-[10px] text-[var(--ink-muted)]">({w.modeLabels})</span>}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <div className="flex border border-[var(--border-line)] text-[9.5px] font-bold uppercase">
                              {(['equipped', 'carried', 'stowed'] as STCarryState[]).map((mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() => setSTItemCarryState('hth', w.id, mode)}
                                  className={`px-1.5 py-0.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                                    cs === mode ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                  }`}
                                >
                                  {mode === 'equipped' ? 'Eqp' : mode === 'carried' ? 'Car' : 'Stw'}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(w, 'hth'))}
                              className="px-1.5 py-0.5 text-[9.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                            >
                              → CORPS
                            </button>
                            {!locked && (
                              <button
                                type="button"
                                onClick={() => updateChar((p) => ({ ...p, hthWeapons: p.hthWeapons.filter((x) => x.id !== w.id) }))}
                                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono-num border-t border-[var(--border-line)] pt-1">
                          <span className="inline-flex items-center gap-0.5" title="STR ±2 UMC/pt & 2H +10 UMC (×1.5 DV) applied via UMC per TL2e p. 70 / 3G3 p. 67">
                            Live DV <strong className="text-[var(--danger)]">{st ? st.effectiveDv : w.dv}</strong>
                            <select
                              value={w.dmgClass}
                              title="Damage Class (I–V)"
                              onChange={(e) => {
                                const cls = e.target.value as STDamageClass;
                                updateChar((p) => ({
                                  ...p,
                                  hthWeapons: p.hthWeapons.map((x) =>
                                    x.id === w.id ? { ...x, dmgClass: cls } : x
                                  ),
                                }), true);
                              }}
                              className="bg-[var(--bg-well)] border border-[var(--border-line)] text-[10px] font-bold text-[var(--danger)] px-0.5 py-0 cursor-pointer"
                            >
                              {(['I', 'II', 'III', 'IV', 'V'] as STDamageClass[]).map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                            {st?.effectiveDvSecondary !== undefined && ` / ${st.effectiveDvSecondary}${w.dmgClassSecondary || w.dmgClass}`}
                            <span className="text-[9.5px] text-[var(--ink-muted)]"> (base {w.dv})</span>
                          </span>
                          <span>
                            Skl <strong>{st ? st.effectiveAttackSkill : '—'}</strong>{' '}
                            <span className="text-[9.5px] font-sans text-[var(--ink-muted)]">({st?.matchedSkillName || w.skill})</span>
                          </span>
                          <span>Init <strong className="text-[var(--accent)]">{st ? st.liveInit : w.init}</strong></span>
                          {canToggleGrip ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateChar((p) => ({
                                  ...p,
                                  hthWeapons: p.hthWeapons.map((x) => (x.id === w.id ? { ...x, useTwoHanded: !activeTwoHanded } : x)),
                                }), true)
                              }
                              title="Toggle 1H vs 2H grip (+10 UMC / ×1.5 DV for 1H/2H used 2H; -6 UMC for 2H used 1H)"
                              className="px-1.5 border border-[var(--accent)] text-[var(--accent)] text-[10px] cursor-pointer"
                            >
                              Grip: {activeTwoHanded ? '2H' : '1H'}
                            </button>
                          ) : (
                            <span className="text-[var(--ink-muted)]">{w.hands}</span>
                          )}
                          <span className="text-[var(--ink-muted)]">{w.lengthM}m · {w.massKg}kg</span>
                        </div>
                      </div>
                    );
                  })}

                {/* Armor */}
                {character.armors
                  .filter((a) => getSTCarryState(a) !== 'stowed')
                  .map((a) => {
                    const cs = getSTCarryState(a);
                    return (
                      <div
                        key={a.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'owned', kind: 'armor', id: a.id }));
                        }}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="px-1 py-0.2 bg-[var(--ok)]/15 border border-[var(--ok)]/40 text-[9px] font-bold uppercase text-[var(--ok)]">
                            Armor
                          </span>
                          <strong className="text-[var(--ink-main)]">{a.name}</strong>
                          <span className="font-mono-num text-[11px] font-bold text-[var(--accent)]">AV {a.avTotal}/{a.avBlunt}</span>
                          <span className="text-[10.5px] text-[var(--ink-muted)]">{a.locations} · BP {a.bpPerLoc} · {a.massKg}kg</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateChar((p) => ({
                                ...p,
                                armors: p.armors.map((x) => (x.id === a.id ? { ...x, isBallisticCloth: !x.isBallisticCloth } : x)),
                              }), true)
                            }
                            title="Ballistic Cloth (1/4 AV vs sharp thrust/puncture, p. 68)"
                            className={`text-[9.5px] px-1 border cursor-pointer ${
                              a.isBallisticCloth ? 'border-[var(--warn)] text-[var(--warn)] font-bold' : 'border-[var(--border-line)] text-[var(--ink-muted)] opacity-60'
                            }`}
                          >
                            BC
                          </button>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex border border-[var(--border-line)] text-[9.5px] font-bold uppercase">
                            {(['equipped', 'carried', 'stowed'] as STCarryState[]).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setSTItemCarryState('armor', a.id, mode)}
                                className={`px-1.5 py-0.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                                  cs === mode ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {mode === 'equipped' ? 'Worn' : mode === 'carried' ? 'Car' : 'Stw'}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(a, 'armor'))}
                            className="px-1.5 py-0.5 text-[9.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                          >
                            → CORPS
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              onClick={() => updateChar((p) => ({ ...p, armors: p.armors.filter((x) => x.id !== a.id) }))}
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {/* General Gear & Enhancements */}
                {character.equipment
                  .filter((g) => getSTCarryState(g) !== 'stowed')
                  .map((g) => {
                    const cs = getSTCarryState(g);
                    return (
                      <div
                        key={g.id}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'owned', kind: 'gear', id: g.id }));
                        }}
                        className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-1 py-0.2 bg-[var(--bg-well)] border border-[var(--border-line)] text-[9px] font-bold uppercase text-[var(--ink-muted)]">
                            Gear
                          </span>
                          <strong className="text-[var(--ink-main)] truncate">{g.name}</strong>
                          <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                            {g.massKg}kg · {g.costCr.toLocaleString()} Cr
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <div className="flex border border-[var(--border-line)] text-[9.5px] font-bold uppercase">
                            {(['equipped', 'carried', 'stowed'] as STCarryState[]).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setSTItemCarryState('gear', g.id, mode)}
                                className={`px-1.5 py-0.5 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                                  cs === mode ? 'bg-[var(--accent)] text-[var(--accent-fg)]' : 'bg-[var(--bg-surface)] text-[var(--ink-muted)]'
                                }`}
                              >
                                {mode === 'equipped' ? 'Eqp' : mode === 'carried' ? 'Car' : 'Stw'}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSendItemToCorps(convertSpaceTimeItemToCorps(g, 'gear'))}
                            className="px-1.5 py-0.5 text-[9.5px] font-semibold border border-[var(--accent-sec)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                          >
                            → CORPS
                          </button>
                          {!locked && (
                            <button
                              type="button"
                              onClick={() => updateChar((p) => ({ ...p, equipment: p.equipment.filter((x) => x.id !== g.id) }))}
                              className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {character.enhancements.map((e) => (
                  <div
                    key={e.id}
                    className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-1 py-0.2 bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[9px] font-bold uppercase text-[var(--accent)]">
                        Enh
                      </span>
                      <strong className="text-[var(--accent)] truncate">{e.name}</strong>
                      <span className="text-[10.5px] text-[var(--ink-muted)]">{e.type} · {e.costCr.toLocaleString()} Cr</span>
                    </div>
                    {!locked && (
                      <button
                        type="button"
                        onClick={() => updateChar((p) => ({ ...p, enhancements: p.enhancements.filter((x) => x.id !== e.id) }))}
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {character.rangedWeapons.every((x) => getSTCarryState(x) === 'stowed') &&
                  character.hthWeapons.every((x) => getSTCarryState(x) === 'stowed') &&
                  character.armors.every((x) => getSTCarryState(x) === 'stowed') &&
                  character.equipment.every((x) => getSTCarryState(x) === 'stowed') &&
                  character.enhancements.length === 0 && (
                    <div className="p-4 border border-dashed border-[var(--border-line)] text-center text-xs text-[var(--ink-muted)]">
                      Drag items here from the Supply Dock or Stowed Locker, or click <strong>+ Equip</strong>.
                    </div>
                  )}
              </div>
            </div>

            {/* ZONE 2: STOWED LOCKER & STORAGE */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setEquipDropZone('stowed');
              }}
              onDragLeave={() => setEquipDropZone((z) => (z === 'stowed' ? null : z))}
              onDrop={(e) => handleEquipZoneDrop(e, 'stowed')}
              className={`border bg-[var(--bg-surface)] transition-colors ${
                equipDropZone === 'stowed'
                  ? 'border-2 border-[var(--warn)] bg-[var(--warn)]/5'
                  : 'border-[var(--border-strong)]'
              }`}
            >
              <div className="px-3 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Stowed Locker &amp; Base Storage (0 carried mass)
                </span>
                <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                  {character.rangedWeapons.filter((x) => getSTCarryState(x) === 'stowed').length +
                    character.hthWeapons.filter((x) => getSTCarryState(x) === 'stowed').length +
                    character.armors.filter((x) => getSTCarryState(x) === 'stowed').length +
                    character.equipment.filter((x) => getSTCarryState(x) === 'stowed').length}{' '}
                  stowed
                </span>
              </div>
              <div className="p-2 space-y-1">
                {[
                  ...character.rangedWeapons.filter((w) => getSTCarryState(w) === 'stowed').map((w) => ({
                    kind: 'ranged' as const,
                    id: w.id,
                    name: w.name,
                    meta: `Ranged · DV ${w.dv}${w.dmgClass} · ${w.massKg}kg`,
                  })),
                  ...character.hthWeapons.filter((w) => getSTCarryState(w) === 'stowed').map((w) => ({
                    kind: 'hth' as const,
                    id: w.id,
                    name: w.name,
                    meta: `HTH · DV ${w.dv}${w.dmgClass} · ${w.massKg}kg`,
                  })),
                  ...character.armors.filter((a) => getSTCarryState(a) === 'stowed').map((a) => ({
                    kind: 'armor' as const,
                    id: a.id,
                    name: a.name,
                    meta: `Armor · AV ${a.avTotal}/${a.avBlunt} · ${a.massKg}kg`,
                  })),
                  ...character.equipment.filter((g) => getSTCarryState(g) === 'stowed').map((g) => ({
                    kind: 'gear' as const,
                    id: g.id,
                    name: g.name,
                    meta: `Gear · ${g.massKg}kg`,
                  })),
                ].map((item) => (
                  <div
                    key={`${item.kind}_${item.id}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-st-equip', JSON.stringify({ source: 'owned', kind: item.kind, id: item.id }));
                    }}
                    className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1 flex items-center justify-between gap-2 text-xs cursor-grab"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--ink-main)]">{item.name}</span>{' '}
                      <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">({item.meta})</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSTItemCarryState(item.kind, item.id, 'equipped')}
                        className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        Equip
                      </button>
                      <button
                        type="button"
                        onClick={() => setSTItemCarryState(item.kind, item.id, 'carried')}
                        className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer"
                      >
                        Carry
                      </button>
                    </div>
                  </div>
                ))}
                {character.rangedWeapons.every((x) => getSTCarryState(x) !== 'stowed') &&
                  character.hthWeapons.every((x) => getSTCarryState(x) !== 'stowed') &&
                  character.armors.every((x) => getSTCarryState(x) !== 'stowed') &&
                  character.equipment.every((x) => getSTCarryState(x) !== 'stowed') && (
                    <div className="p-2.5 text-center text-[11px] text-[var(--ink-muted)]">
                      No stowed gear. Drag any equipped item here or click <strong>Stw</strong> to drop its carried weight.
                    </div>
                  )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 3: CONSOLIDATED COMBAT, DAMAGE, MOVEMENT, UMC, XP & CYBERSPACE */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className={subTab === 'play' ? 'space-y-3' : 'hidden'}>
        {/* Single Compact Mode Switcher Bar */}
        <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-stretch border border-[var(--border-line)] bg-[var(--bg-well)]">
            {(
              [
                ['combat', 'Init & Ranged Calc'],
                [
                  'damage',
                  `Damage & Healing${
                    (character.activeConditions?.length || 0) > 0 ||
                    Object.values(derived.impairmentTotals).some((v) => v < 0)
                      ? ` (${character.activeConditions?.length || '!'})`
                      : ''
                  }`,
                ],
                ['movement', 'Movement & Env'],
                ['skills_umc', 'UMC & Skill Defaults'],
                ['xp', 'XP Banks'],
                ['cyberspace', `Cyberspace${character.cyberspace?.jackedIn ? ' (LIVE)' : ''}`],
              ] as [STPlaySubMode, string][]
            ).map(([mode, lbl]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPlaySubMode(mode)}
                className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider border-r last:border-r-0 border-[var(--border-line)] cursor-pointer transition-colors ${
                  playSubMode === mode
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {playSubMode === 'damage' && (
          <SpaceTimeDamageRecoveryPanel
            character={character}
            derived={derived}
            onUpdateInPlay={(updater) => updateChar(updater, true)}
            onNotify={onNotify}
            targetCharacters={damageTargetCharacters}
            onApplyHitToTargetCharacter={handleApplyHitToTargetCharacter}
            onSendPartyDamageRequest={onSendPartyDamageRequest}
            pendingHazardHit={pendingHazardHit}
            onConsumePendingHazardHit={() => setPendingHazardHit(null)}
          />
        )}

        {(playSubMode === 'combat' || playSubMode === 'movement' || playSubMode === 'skills_umc' || playSubMode === 'xp') && (
          <div className="space-y-3">
            <SpaceTimePlayHelpersPanel
              character={character}
              derived={derived}
              onUpdateInPlay={(updater) => updateChar(updater, true)}
              onNotify={onNotify}
              activeSection={playSubMode}
              hideSubNav
              onSendHazardToHitTracker={(hz) => {
                setPendingHazardHit(hz);
                setPlaySubMode('damage');
              }}
            />

            {playSubMode === 'combat' && rollLogs.length > 0 && (
              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-main)]">
                    Main Sheet Quick-Roll Log
                  </span>
                  <button
                    type="button"
                    onClick={() => setRollLogs([])}
                    className="text-[10.5px] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {rollLogs.map((rl) => (
                    <div
                      key={rl.id}
                      className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-semibold text-[var(--ink-main)]">
                        {rl.label} <span className="text-[10px] text-[var(--ink-muted)]">({rl.time})</span>
                      </span>
                      <span className={`font-mono-num font-semibold ${rl.success ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
                        {rl.roll} · {rl.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {playSubMode === 'cyberspace' && (
          <SpaceTimeCyberspacePanel
            character={character}
            derived={derived}
            onUpdateInPlay={(updater) => updateChar(updater, true)}
            onNotify={onNotify}
          />
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* SUB-TAB 4: ROSTER, TEMPLATES & BIDIRECTIONAL CORPS CONVERTER            */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      <div className={subTab === 'roster' ? 'grid grid-cols-1 lg:grid-cols-3 gap-4' : 'hidden'}>
          {/* Column 1: Saved SpaceTime Roster (Cloud + Local) */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
              <h3 className="text-sm font-bold text-[var(--ink-main)] flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-[var(--accent)]" />
                Saved SpaceTime Roster ({combinedRosterRecords.length})
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (onNewStTab) {
                    onNewStTab();
                  } else {
                    onChangeCharacter(createBlankSpaceTimeCharacter());
                  }
                  setSubTab('sheet');
                  onNotify('Created fresh SpaceTime character.');
                }}
                className="px-2 py-0.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
              >
                + New
              </button>
            </div>

            {combinedRosterRecords.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No saved SpaceTime/TimeLords characters yet. Click Save Local or Save to Cloud in the top bar.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[340px] overflow-y-auto">
                {combinedRosterRecords.map((rec) => (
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
                        <div className="font-bold text-[var(--ink-main)] truncate flex items-center gap-1.5">
                          <span className="truncate">{rec.name}</span>
                          {rec.inCloud ? (
                            <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.2 text-[9.5px] font-bold border border-[var(--ok)]/50 bg-[var(--ok)]/10 text-[var(--ok)]">
                              <Cloud className="w-2.5 h-2.5" /> Cloud
                            </span>
                          ) : (
                            <span className="shrink-0 px-1.5 py-0.2 text-[9.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                              Local
                            </span>
                          )}
                        </div>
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
                        <span className="text-[var(--danger)] font-semibold">
                          Delete {rec.inCloud ? 'from Cloud & Local' : 'permanently'}?
                        </span>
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
                            onClick={() => {
                              if (rec.inLocal) handleDeleteRecord(rec.id);
                              if (rec.inCloud && onDeleteCloudRecord) void onDeleteCloudRecord(rec.id);
                              setPendingDeleteRecordId(null);
                            }}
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

            {/* Saved Converted EABA Characters */}
            {savedEabaRecords.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-line)] space-y-1.5">
                <div className="text-xs font-bold text-[var(--ink-main)] flex items-center justify-between">
                  <span>Converted EABA Characters ({savedEabaRecords.length})</span>
                </div>
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  {savedEabaRecords.map((er) => (
                    <div
                      key={er.id}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-1.5 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-main)] truncate flex items-center gap-1.5">
                          <span className="truncate">{er.name}</span>
                          <span className="text-[9.5px] font-mono-num px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                            {er.storage === 'cloud' ? 'Cloud' : 'Local'}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)] truncate">
                          From {er.sourceSystem.toUpperCase()} ({er.sourceCharacterName})
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([er.payloadJson], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${er.name.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase()}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                            onNotify(`Exported "${er.name}" EABA JSON.`);
                          }}
                          className="p-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                          title="Download EABA JSON"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        {onDeleteEabaRecord && (
                          <button
                            type="button"
                            onClick={() => void onDeleteEabaRecord(er.id, er.storage)}
                            className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                            title="Delete saved EABA character"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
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
                STR {Math.max(1, Math.floor(derived.healthyAttrs.STR / 2))} · AGL{' '}
                {Math.max(1, Math.floor(derived.healthyAttrs.DEX / 2))} · AWR{' '}
                {Math.max(1, Math.floor((derived.healthyAttrs.INT + derived.healthyAttrs.PER) / 4))} · WIL{' '}
                {Math.max(1, Math.floor((derived.healthyAttrs.WIL + derived.healthyAttrs.BRV) / 4))} · HLT{' '}
                {Math.max(1, Math.floor((derived.healthyAttrs.CON + derived.healthyAttrs.STA) / 4))}
                {derived.healthyAttrs.POW > 0
                  ? ` · POW ${Math.max(1, Math.floor(derived.healthyAttrs.POW / 2))}`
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

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: CAMPAIGN / GM SETTINGS (Starting AP/SP, Credits, Rules, Mods)  */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {gmSettingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Campaign and GM Settings"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          {...backdropDismissProps(() => setGmSettingsOpen(false))}
        >
          <div
            className="w-full max-w-xl border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[var(--accent)]" />
                <span className="text-sm font-bold text-[var(--ink-main)]">
                  Campaign / GM Settings — SpaceTime (1988)
                </span>
              </div>
              <button
                type="button"
                aria-label="Close GM settings"
                onClick={() => setGmSettingsOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[80vh] overflow-y-auto">
              {locked && (
                <div className="border border-[var(--warn)] bg-[var(--warn)]/10 px-3 py-2 text-[11px] text-[var(--warn)] flex items-center justify-between gap-2">
                  <span>
                    Sheet is currently <strong>Locked (In-Play)</strong>. Unlock to modify Starting AP/SP, Base Credits, or creation rule overrides.
                  </span>
                  <button
                    type="button"
                    onClick={() => updateChar((p) => ({ ...p, locked: false }), true)}
                    className="px-2 py-0.5 font-semibold border border-[var(--warn)] bg-[var(--bg-surface)] text-[var(--warn)] hover:bg-[var(--warn)] hover:text-white cursor-pointer shrink-0"
                  >
                    Unlock Sheet
                  </button>
                </div>
              )}

              {/* Starting Budgets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[var(--ink-main)]">Starting Point &amp; Credit Budgets</h4>
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => {
                        updateChar((p) => ({
                          ...p,
                          startingAp: 300,
                          startingSp: 600,
                          baseCreditsCr: 1000,
                          skillCostMode: 'spacetime_raw',
                          useOptionalDiff: true,
                        }));
                        onNotify('Reset to standard SpaceTime (1988) defaults (300 AP / 600 SP / 1,000 Cr).');
                      }}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Reset Standard Defaults (300 / 600 / 1,000 Cr)
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Starting Attribute Points</span>
                    <CompactNumInput
                      min={0}
                      showZero
                      value={character.startingAp}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, startingAp: Math.max(0, n) }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Starting Skill Points</span>
                    <CompactNumInput
                      min={0}
                      showZero
                      value={character.startingSp}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, startingSp: Math.max(0, n) }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Base Starting Credits (Cr)</span>
                    <CompactNumInput
                      min={0}
                      showZero
                      value={character.baseCreditsCr}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, baseCreditsCr: Math.max(0, n) }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>
              </div>

              {/* Ruleset Variants */}
              <div className="space-y-2 border-t border-[var(--border-line)] pt-3">
                <h4 className="font-bold text-[var(--ink-main)]">Skill Cost &amp; Optional Rules</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Skill Cost Formula</span>
                    <select
                      disabled={locked}
                      value={character.skillCostMode}
                      onChange={(e) =>
                        updateChar((p) => ({
                          ...p,
                          skillCostMode: e.target.value as STSkillCostMode,
                        }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    >
                      <option value="spacetime_raw">SpaceTime 1988 (effLevel² − Apt²)</option>
                      <option value="timelords_2e">TimeLords 2E (effLevel² − Apt²)</option>
                      <option value="house_half_umc">House Rule (½ Level² legacy)</option>
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2 pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={character.useOptionalDiff}
                      onChange={(e) => updateChar((p) => ({ ...p, useOptionalDiff: e.target.checked }))}
                    />
                    <span className="text-[var(--ink-main)]">
                      Use Optional Diff &amp; Attribute Cost Modifiers (p. 30)
                    </span>
                  </label>
                </div>
              </div>

              {/* Trait / Augment Stat Threshold Modifiers */}
              <div className="space-y-2 border-t border-[var(--border-line)] pt-3">
                <h4 className="font-bold text-[var(--ink-main)]">
                  Trait / Cyberware Threshold Modifiers
                </h4>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Use only when a trait, species, or cybernetic augment explicitly modifies Initiative or static BP/BR thresholds.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Initiative Mod</span>
                    <CompactNumInput
                      showZero
                      value={character.initiativeMod}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, initiativeMod: n }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Body Points Mod (BP)</span>
                    <CompactNumInput
                      showZero
                      value={character.bpMod}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, bpMod: n }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">Bruise Points Mod (BR)</span>
                    <CompactNumInput
                      showZero
                      value={character.brMod}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, brMod: n }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>
              </div>

              {/* Optional Height / Weight GM Overrides */}
              <div className="space-y-2 border-t border-[var(--border-line)] pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-[var(--ink-main)]">Non-Human / GM Height &amp; Weight Overrides</h4>
                  {!locked && (character.customHeightCm != null || character.customWeightKg != null) && (
                    <button
                      type="button"
                      onClick={() => updateChar((p) => ({ ...p, customHeightCm: null, customWeightKg: null }))}
                      className="text-[11px] font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                    >
                      Clear Overrides (Use Table)
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Custom Height (cm) — blank uses table ({derived.heightCm} cm)
                    </span>
                    <NullableNumInput
                      min={1}
                      placeholder="Auto from table"
                      value={character.customHeightCm ?? null}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, customHeightCm: n }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      Custom Weight (kg) — blank uses table ({derived.weightKg} kg)
                    </span>
                    <NullableNumInput
                      min={1}
                      placeholder="Auto from table"
                      value={character.customWeightKg ?? null}
                      disabled={locked}
                      onChange={(n) =>
                        updateChar((p) => ({ ...p, customWeightKg: n }))
                      }
                      className="px-2 py-1.5 font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[var(--bg-well)] border-t border-[var(--border-line)] flex justify-end">
              <button
                type="button"
                onClick={() => setGmSettingsOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: DEBUG JSON INSPECTOR, SNAPSHOT COPY & PASTE-TO-LOAD            */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {debugModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Debug JSON Inspector"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          {...backdropDismissProps(() => setDebugModalOpen(false))}
        >
          <div
            className="w-full max-w-3xl border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl text-xs flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[var(--accent)]" />
                <span className="text-sm font-bold text-[var(--ink-main)]">
                  SpaceTime Debug JSON — Inspect, Copy Snapshot &amp; Paste-to-Load
                </span>
              </div>
              <button
                type="button"
                aria-label="Close Debug JSON modal"
                onClick={() => setDebugModalOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* Copy Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyDebugJson('raw')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {copiedBanner === 'debug_raw' ? (
                      <Check className="w-3.5 h-3.5 text-[var(--ok)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Copy Raw JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyDebugJson('snapshot')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    {copiedBanner === 'debug_snapshot' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Copy Full Debug Snapshot</span>
                  </button>
                </div>

                <div className="inline-flex border border-[var(--border-line)] bg-[var(--bg-canvas)]">
                  <button
                    type="button"
                    onClick={() => setDebugPreviewMode('snapshot')}
                    className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      debugPreviewMode === 'snapshot'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                    }`}
                  >
                    Full Debug Snapshot
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebugPreviewMode('raw')}
                    className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      debugPreviewMode === 'raw'
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                    }`}
                  >
                    Raw Character JSON
                  </button>
                </div>
              </div>

              {/* Read-Only Live Preview */}
              <div className="space-y-1">
                <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                  {debugPreviewMode === 'snapshot'
                    ? 'Live Debug Snapshot (character + debugCalculated derived math, armor by location, wallet balances):'
                    : 'Live Raw Character JSON (matches New_Operative_spacetime.json schema):'}
                </div>
                <pre className="p-2.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[10.5px] leading-relaxed text-[var(--ink-main)] max-h-56 overflow-auto select-all whitespace-pre-wrap break-all">
                  {debugPreviewMode === 'snapshot'
                    ? JSON.stringify(buildSpaceTimeDebugSnapshot(character), null, 2)
                    : JSON.stringify(character, null, 2)}
                </pre>
              </div>

              {/* Paste & Load JSON Section */}
              <div className="border-t border-[var(--border-line)] pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--ink-main)]">Paste &amp; Load Character JSON</span>
                  <span className="text-[10.5px] text-[var(--ink-muted)]">
                    Accepts Raw SpaceTime JSON, Full Debug Snapshot, legacy JSON (auto-migrates), or CORPS JSON
                  </span>
                </div>
                <textarea
                  value={debugPasteText}
                  onChange={(e) => {
                    setDebugPasteText(e.target.value);
                    if (debugError) setDebugError('');
                    if (debugSuccess) setDebugSuccess('');
                  }}
                  placeholder='Paste JSON here (e.g. { "system": "spacetime", "name": "...", "attrs": { ... }, "skills": [...] })'
                  className="w-full h-36 p-2.5 font-mono-num text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                {debugError && (
                  <div className="px-3 py-1.5 border border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)] font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{debugError}</span>
                  </div>
                )}
                {debugSuccess && (
                  <div className="px-3 py-1.5 border border-[var(--ok)] bg-[var(--ok)]/10 text-[var(--ok)] font-semibold flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{debugSuccess}</span>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2">
                  {debugPasteText && (
                    <button
                      type="button"
                      onClick={() => {
                        setDebugPasteText('');
                        setDebugError('');
                        setDebugSuccess('');
                      }}
                      className="px-3 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleValidateAndApplyDebugJson}
                    className="px-4 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                  >
                    Validate &amp; Load JSON
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Character System Converter Modal (SpaceTime/TimeLords -> EABA & SpaceTime <-> TimeLords) */}
      <SystemConverterModal
        open={converterModalOpen}
        onClose={() => setConverterModalOpen(false)}
        sourceSystem="spacetime"
        spaceTimeCharacter={character}
        isSignedIn={isSignedIn}
        onApplySpaceTimeMode={(nextChar, summaryMsg) => {
          updateChar(() => nextChar);
          onNotify(summaryMsg);
        }}
        onSaveEabaCharacter={async (eabaChar, saveToCloud) => {
          if (onSaveEabaCharacter) {
            await onSaveEabaCharacter(eabaChar, saveToCloud);
          }
        }}
        onNotify={onNotify}
      />

      {/* Formatted Discord Export Modal for SpaceTime / TimeLords */}
      {discordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="SpaceTime Discord Export"
          {...backdropDismissProps(() => setDiscordModalOpen(false))}
        >
          <div
            className="w-full max-w-2xl bg-[var(--bg-surface)] border-2 border-[var(--border-strong)] shadow-2xl p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-2">
              <div className="font-bold text-sm text-[var(--ink-main)]">
                Copy {character.skillCostMode === 'timelords_2e' ? 'TimeLords' : 'SpaceTime'} Sheet for Discord
              </div>
              <button
                type="button"
                onClick={() => setDiscordModalOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SPACETIME_DISCORD_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDiscordMode(m.id)}
                  title={m.desc}
                  className={`px-2.5 py-1 text-xs border cursor-pointer ${
                    discordMode === m.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-semibold'
                      : 'bg-[var(--bg-well)] text-[var(--ink-main)] border-[var(--border-line)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {(() => {
              const formatted = formatSpaceTimeDiscord(character, discordMode);
              const chunks = splitDiscordMessages(formatted);
              return (
                <>
                  <textarea
                    readOnly
                    value={formatted}
                    className="w-full h-64 p-2.5 font-mono-num text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {chunks.map((chunk, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(chunk);
                            onNotify(chunks.length > 1 ? `Copied Part ${i + 1}/${chunks.length} for Discord!` : 'Copied for Discord!');
                          }}
                          className="px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                        >
                          {chunks.length > 1 ? `Copy Part ${i + 1}/${chunks.length}` : 'Copy for Discord'}
                        </button>
                      ))}
                      {chunks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(formatted);
                            onNotify('Copied full sheet text!');
                          }}
                          className="px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-well)] cursor-pointer"
                        >
                          Copy All (Combined)
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDiscordModalOpen(false)}
                      className="px-3 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* SpaceTime Trait Attribute & Aspect Modifiers Modal */}
      {(() => {
        const activeTr = traitModModalId
          ? character.traits.find((x) => x.id === traitModModalId) || null
          : null;
        return (
          <TraitModifierModal
            open={Boolean(activeTr)}
            trait={activeTr}
            kindLabel={activeTr && activeTr.value < 0 ? 'Disadvantage' : 'Advantage'}
            system="spacetime"
            onSave={(mods, highlightColor) => {
              if (!activeTr) return;
              const stMods: STTraitStatModifier[] = mods.map((m) => ({
                id: m.id,
                target: m.target,
                delta: m.delta,
                customLabel: m.customLabel,
                allowForSkills: m.allowForSkills,
              }));
              updateChar((p) => ({
                ...p,
                traits: p.traits.map((x) =>
                  x.id === activeTr.id ? { ...x, modifiers: stMods, highlightColor } : x
                ),
              }));
            }}
            onClose={() => setTraitModModalId(null)}
          />
        );
      })()}

      {/* Fullscreen Discord-style Portrait Gallery Lightbox */}
      <PortraitLightboxModal
        open={lightboxIdx !== null}
        photos={validPhotos}
        initialIndex={lightboxIdx ?? 0}
        characterName={character.name || 'SpaceTime Operative'}
        onClose={() => setLightboxIdx(null)}
        onSelectAsActive={
          !locked
            ? (idx) => {
                updateChar((p) => ({ ...p, activePhotoIdx: idx }), true);
              }
            : undefined
        }
        onCopyPhoto={(ph) => {
          const match = validPhotos.find((x) => x.id === ph.id);
          if (match) void handleCopyPhoto(match);
        }}
        onDownloadPhoto={(ph, idx) => {
          const match = validPhotos.find((x) => x.id === ph.id);
          if (match) void handleDownloadPhoto(match, idx);
        }}
        onSharePhoto={(ph, idx) => {
          const match = validPhotos.find((x) => x.id === ph.id);
          if (match) void handleSharePhoto(match, idx);
        }}
      />

      {/* Clean Square Printable Character Dossier Modal */}
      {printDossierOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Printable Character Dossier"
          {...backdropDismissProps(() => setPrintDossierOpen(false))}
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="st-print-dossier-sheet w-full max-w-4xl max-h-[92vh] overflow-y-auto border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-strong)] pb-2">
              <div>
                <h2 className="text-lg font-bold tracking-tight uppercase">
                  {character.name || 'Unnamed Operative'} — {isTimeLords ? 'TimeLords 2E' : 'SpaceTime'} Dossier
                </h2>
                <div className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                  Origin: {character.origin} · Sex: {character.sex} · TL {character.techLevel ?? (isTimeLords ? 10 : 12)} · Age: {character.age} · Ht {derived.heightCm}cm / Wt {derived.weightKg}kg · BP {derived.bodyPoints} · BR {derived.bruisePoints} · Run {derived.runningSpeedMs} m/s
                </div>
              </div>
              <div className="st-no-print flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopySheet('plain')}
                  className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy Text
                </button>
                <button
                  type="button"
                  onClick={handlePrintDossier}
                  className="px-2.5 py-1 bg-[var(--accent)] text-[var(--accent-fg)] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Dossier
                </button>
                <button
                  type="button"
                  onClick={() => setPrintDossierOpen(false)}
                  className="p-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Attributes + Derived Vitals */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-7 border border-[var(--border-strong)] p-2">
                <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                  Primary Attributes &amp; Aptitudes
                </div>
                <div className="grid grid-cols-5 gap-1 font-mono-num text-[11px]">
                  {ST_ATTR_KEYS.map((k) => (
                    <div key={k} className="border border-[var(--border-line)] px-1.5 py-1">
                      <div className="text-[9.5px] font-bold text-[var(--ink-muted)]">{k}</div>
                      <div className="font-bold">
                        {derived.effectiveAttrs[k]}{' '}
                        <span className="text-[9.5px] font-normal text-[var(--ink-muted)]">(Apt {derived.aptitudes[k]})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="md:col-span-5 border border-[var(--border-strong)] p-2 space-y-1 font-mono-num text-[11px]">
                <div className="text-[10px] font-bold font-sans uppercase tracking-wider border-b border-[var(--border-line)] pb-1">
                  Combat &amp; Vitals Summary
                </div>
                <div>Punch: <strong>{derived.punchDv}{derived.punchClass}</strong> · Kick: <strong>{derived.kickDv}{derived.kickClass}</strong></div>
                <div>Init: <strong>{derived.quickInitValue}</strong> · Actions/Turn: <strong>{derived.activePhases.length}</strong></div>
                <div>Carry: <strong>{derived.carriedMassKg}kg</strong> (Free {derived.freeCarryKg}kg / Max {derived.maxLiftKg}kg)</div>
                <div>Stamina Loss: <strong>-{character.staminaLoss || 0}</strong> · Drug Impair: <strong>-{character.drugImpairment || 0}</strong></div>
                <div>
                  Armor (H/T/RA/LA/RL/LL):{' '}
                  <strong>
                    {(['head', 'torso', 'rArm', 'lArm', 'rLeg', 'lLeg'] as STArmorLocKey[])
                      .map((z) => `${derived.armorByLocation[z].avTotal}/${derived.armorByLocation[z].avBlunt}`)
                      .join(' · ')}
                  </strong>
                </div>
              </div>
            </div>

            {/* Skills & Weapons */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 border border-[var(--border-strong)] p-2">
                <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                  Skills ({character.skills.length})
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px]">
                  {character.skills.map((sk) => (
                    <div key={sk.id} className="flex justify-between border-b border-dotted border-[var(--border-line)]">
                      <span className="truncate">{sk.isSpecific ? `↳ ${sk.name}` : sk.name}</span>
                      <strong className="font-mono-num">{sk.level}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="md:col-span-6 border border-[var(--border-strong)] p-2 space-y-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                    Weapons ({character.rangedWeapons.length + character.hthWeapons.length})
                  </div>
                  <div className="space-y-1 text-[10.5px] font-mono-num">
                    {character.rangedWeapons.map((w) => (
                      <div key={w.id} className="flex justify-between gap-2 border-b border-dotted border-[var(--border-line)]">
                        <span className="font-sans font-semibold truncate">{w.name}</span>
                        <span>DV {w.dv}{w.dmgClass} · RC {w.aimRc}/{w.dmgRc} · {w.loaded}/{w.shots}</span>
                      </div>
                    ))}
                    {character.hthWeapons.map((w) => (
                      <div key={w.id} className="flex justify-between gap-2 border-b border-dotted border-[var(--border-line)]">
                        <span className="font-sans font-semibold truncate">{w.name}</span>
                        <span>DV {derived.hthWeaponStats[w.id]?.effectiveDv ?? w.dv}{w.dmgClass} · Init {w.init}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {character.traits.length > 0 && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                      Traits &amp; Advantages ({character.traits.length})
                    </div>
                    <div className="flex flex-wrap gap-1 text-[10px]">
                      {character.traits.map((t) => (
                        <span key={t.id} className="px-1.5 py-0.5 border border-[var(--border-line)]">
                          {t.name} ({t.value >= 0 ? `+${t.value}` : t.value})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Contacts & Notes */}
            {(character.notes || (character.contacts || []).length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {character.notes && (
                  <div className="md:col-span-7 border border-[var(--border-strong)] p-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                      Notes
                    </div>
                    <div className="whitespace-pre-wrap text-[10.5px]">{character.notes}</div>
                  </div>
                )}
                {(character.contacts || []).length > 0 && (
                  <div className="md:col-span-5 border border-[var(--border-strong)] p-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider border-b border-[var(--border-line)] pb-1 mb-1">
                      Contacts &amp; Allies
                    </div>
                    <div className="space-y-0.5 text-[10.5px]">
                      {(character.contacts || []).map((c) => (
                        <div key={c.id}>
                          <strong>{c.name}</strong> ({c.role}, {c.relation}){c.eraTl ? ` [${c.eraTl}]` : ''}
                          {c.notes ? ` — ${c.notes}` : ''}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
