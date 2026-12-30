import React, { useEffect, useMemo, useRef, useState } from 'react';
import { backdropDismissProps } from '../utils/modalBackdrop';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  getLocalMediaBlobs,
  isRenderableMediaUrl,
} from '../lib/localMediaStore';
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowUpDown,
  Backpack,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Crosshair,
  Dices,
  Download,
  Eye,
  EyeOff,
  Film,
  FolderPlus,
  GripVertical,
  Hand,
  Link2,
  Lock,
  Maximize2,
  Pencil,
  Plus,
  Printer,
  Share2,
  ShieldAlert,
  Sliders,
  Sparkles,
  Swords,
  Trash2,
  Undo2,
  Unlink2,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CorpsPrintDossierModal } from './CorpsPrintDossierModal';
import { SheetCheckpointsControl, useSheetUndoAndCheckpoints } from './SheetCheckpointsControl';
import {
  DUTY_PACKAGE_PRESETS,
  dutyPackageToAdvDisad,
  evaluateCharacterCulturalLimits,
  formatDutyPackageTraitNote,
  type CulturalLimitPack,
  type DutyPackage,
} from '../data/campaignRules';
import { SystemConverterModal } from './SystemConverterModal';
import type { EabaCharacter } from '../engine/eabaConverter';
import {
  AspPoolSource,
  BODY_LIMB_KEYS,
  BODY_LIMB_SHORT_LABELS,
  AttackFormulaConfig,
  BleedingWound,
  CHAR_ATTR_KEYS,
  CHARACTER_TEMPLATES,
  CHARGE_SOURCE_LABELS,
  CORPS_TRAITS_CATALOG,
  CharAdvDisad,
  CharAttrKey,
  CharCompanion,
  CharDerived,
  CharEquipmentItem,
  CharJournalEntry,
  CharLinkedVehicle,
  CharLoanEntry,
  CharPowerEntry,
  CharSkill,
  CharSubSkill,
  ChargeSource,
  CorpsCharacter,
  CorpsTraitPreset,
  DEFAULT_TRAIT_HIGHLIGHT_COLOR,
  EQUIP_SLOT_LABELS,
  EquipReadiness,
  EquipSlot,
  HIT_LOCATION_META,
  HitLocKey,
  HitLocationDamage,
  PresencePrivacy,
  SurvivalTrackerState,
  CorpsWeatherState,
  TRAIT_MOD_TARGET_META,
  TraitCostMod,
  TraitModTarget,
  applyCorpsHitToLocation,
  calcCharacter,
  calcContainerContentsMassKg,
  calcContainerContentsSize,
  calcItemAmmoMassKg,
  calcItemFundingSplit,
  calcItemTotalMassKg,
  calcLoanMonthlyPayment,
  calcPhysicalLimits,
  calcSurvivalDeprivation,
  computeItemTotalDv,
  evalAttackFormula,
  formatLimbCoverageLabel,
  formatTraitModChip,
  formatWeaponDvStat,
  getHitLocImpMod,
  getHitLocPerHitCap,
  getItemCoveredLimbs,
  isItemEffectivelyStowed,
  makeDefaultCharacter,
  normalizeManualHitLocEdit,
  parseClipToAmmoState,
  parseToughnessAndPainTraits,
  resolveArmorSoak,
  resolveItemReadiness,
  savedBuildToEquipment,
  scaleBodyForSizeChange,
  sizeMassMultiplier,
} from '../engine/characterMath';
import { signed } from '../engine/weaponMath';
import {
  DEFAULT_POWER_INPUT,
  PowerBuilderInput,
  PowerBuilderResult,
  calcCorpsPower,
  charEntryToPowerInput,
  findDuplicateCharPowers,
  formatPowerAttrLabel,
  formatPowerPlaySummary,
  normalizePowerAttrSource,
  normalizePowerInput,
  powerToCharEntry,
  resolveCharPowerEntry,
} from '../engine/powerMath';
import { useSessionState } from '../utils/useSessionState';
import { CORPS_CORE_ITEMS, coreItemToEquipment } from '../data/corpsCoreItems';
import {
  CustomSkillTree,
  FusedSecondaryEntry,
  FusedSkillCatalogEntry,
  SKILL_TREE_GENRE_LABELS,
  buildFusedSkillCatalog,
  filterFusedSkillCatalog,
  getTreeShortLabel,
} from '../data/corpsSkills';
import {
  CharShareCollection,
  CharShareScope,
  LivePresenceEntry,
  NpcEncounterGroup,
  PartyActionRequest,
  PartyActivityLogKind,
  PartyCarryRecord,
  PartyCollection,
  PartyCombatTrackerState,
  PartySplitPurchase,
  PartyStashItem,
  SavedBuild,
  SavedCharacterRecord,
  SavedSubscription,
  SharedCharacterSnapshot,
  SplitContribution,
  compressCharImage,
  deletePartyCarry,
  makeSafeId,
  readImagePreservingGif,
  resolveCloudCharacterThumbnail,
  sanitizeCharFolder,
  sanitizePresencePrivacy,
  updatePartySplitPurchase,
  updatePartyStashItem,
  upsertPartyCarry,
} from '../lib/storage';
import {
  PartyMonthlyShareEntry,
  findLinkedSplitPurchase,
  getSharedHeldMassKg,
  getSharedMonthlyIncomeUpkeepCr,
  getSharedPartyStashItems,
  getStashItemTotalMonthlyCr,
  parsePartySharedMeta,
  parseSplitContributions,
  withPartySharedMeta,
} from '../lib/partySharedGear';
import { importImageUrlAsStoredMedia } from '../lib/mediaImport';
import {
  CHAR_DISCORD_MODES,
  CharacterDiscordMode,
  formatCharacterDiscord,
  splitDiscordMessages,
} from '../utils/formatters';
import { useStickyPortraitFitMode } from '../utils/portraitFit';
import { PortraitLightboxModal } from './PortraitLightboxModal';
import { stripLeadingZeros } from './FormFields';
import { CoreItemsCatalogPanel } from './CoreItemsCatalogPanel';
import {
  FieldCalcInputs,
  FieldCalculatorsPanel,
  computeAllFieldCalcs,
  makeDefaultFieldCalcInputs,
} from './FieldCalculatorsPanel';
import { AmmoTrackerBar } from './AmmoTrackerBar';
import { BleedingTraumaPanel } from './BleedingTraumaPanel';
import { MultiPoolFundingBar } from './MultiPoolFundingBar';
import { ReferenceCompendiumPanel } from './ReferenceCompendiumPanel';
import { parseSharedCharacterPayload } from './LiveCharacterViewerModal';
import { getMemberCarryAdjustment, parseCarryItemsJson } from './PartyCollaborationPanels';
import {
  AgingRulesPopover,
  CharacterTabSession,
  CharacterTabStrip,
  SharedCharacterBanner,
  TraitCostModPopover,
} from './CharacterSheetPopovers';
import { ViewportPopover } from './ViewportPopover';
import {
  DiceRollPresetRequest,
  DiceRollRecord,
  DiceRollerModal,
} from './DiceRollerModal';
import { ItemSizeCalcModal } from './ItemSizeCalcModal';
import { PowerBuilderPanel } from './PowerBuilderPanel';
import { AttackFormulaModal } from './AttackFormulaModal';
import { TraitModifierModal } from './TraitModifierModal';
import { PartyCombatTrackerPanel } from './PartyCombatTrackerPanel';
import { CorpsQuickCheckBar, QuickCheckRequest } from './CorpsQuickCheckBar';
import {
  MobileCombatHudDrawer,
  computeLiveTurnMods,
  makeDefaultCombatTurnState,
  resolveWeaponCombatSkill,
} from './MobileCombatHudDrawer';
import { CorpsEquipmentExtras } from './CorpsEquipmentExtras';
import { SearchableSelect, SearchableSelectOption } from './SearchableSelect';

interface CharacterSheetViewProps {
  character: CorpsCharacter;
  setCharacter: React.Dispatch<React.SetStateAction<CorpsCharacter>>;
  charTabs: CharacterTabSession[];
  activeTab: CharacterTabSession;
  onSelectCharTab: (tabId: string) => void;
  onCloseCharTab: (tabId: string) => void;
  onNewCharTab: () => void;
  onReorderCharTabs?: (fromTabId: string, toTabId: string, position: 'before' | 'after') => void;
  onToggleTabLock: (tabId: string) => void;
  onOpenSharedCharTab: (
    sourceType: 'char_share' | 'party',
    code: string,
    snap: SharedCharacterSnapshot,
    presence: LivePresenceEntry[]
  ) => void;
  onSavePersonalCopyFromTab: (tabId: string) => void;
  allBuilds: SavedBuild[];
  savedCharacters: SavedCharacterRecord[];
  activeRecordId: string | null;
  activeRecordStorage: 'local' | 'cloud' | null;
  user: User | null;
  subscriptions: SavedSubscription[];
  myParties: PartyCollection[];
  myCharShares: CharShareCollection[];
  activePartyCode: string | null;
  activeCharShareCode: string | null;
  onSelectPartyCode: (code: string | null) => void;
  onSelectCharShareCode: (code: string | null) => void;
  onOpenArmoryShare: (code: string) => void;
  onSaveSubscription: (sub: {
    kind: 'armory' | 'character_share' | 'party';
    code: string;
    title: string;
    ownerName?: string;
  }) => Promise<void>;
  onRemoveSubscription: (subId: string) => Promise<void>;
  onPartyCreated: (party: PartyCollection) => void;
  onPartyDeleted: (partyCode: string) => void;
  onOpenShareCharacterModal: (opts?: { scope?: CharShareScope; folder?: string }) => void;
  onSignIn: () => Promise<void>;
  onNotify: (msg: string) => void;
  onSaveCharacter: (tabId: string, mode: 'local' | 'cloud', saveAsNew?: boolean) => Promise<void>;
  onSyncCharToCloud: (rec: SavedCharacterRecord) => Promise<void>;
  onLoadCharacter: (rec: SavedCharacterRecord) => void;
  onDeleteCharacter: (rec: SavedCharacterRecord) => Promise<void>;
  onReassignCharactersFolder?: (fromFolder: string, toFolder: string) => Promise<void>;
  onNewCharacter: (tpl: CorpsCharacter) => void;
  onOpenForge: () => void;
  onOpenPowersForge?: () => void;
  onSavePowerBuild?: (build: SavedBuild, target: 'local' | 'cloud', isUpdate: boolean) => Promise<void>;
  activePartyMembers?: SharedCharacterSnapshot[];
  activePartyCarries?: PartyCarryRecord[];
  activePartyStash?: PartyStashItem[];
  activePartySplitPurchases?: PartySplitPurchase[];
  activePartyName?: string;
  onApplyJournalEntry?: (entry: CharJournalEntry) => void;
  partyCombatState?: PartyCombatTrackerState | null;
  partyOwnerUid?: string | null;
  onAdvanceCombatClockSeconds?: (seconds: number, summary?: string) => void;
  onOpenDmWithUser?: (uid: string, displayName: string) => void;
  onOpenPartyChat?: () => void;
  onUndoActionRequest?: (req: PartyActionRequest) => Promise<void>;
  onSendPartyDamageRequest?: (payload: {
    partyCode: string;
    targetUid: string;
    targetCharId: string;
    targetCharName: string;
    sourceCharId: string;
    sourceCharName: string;
    weaponName: string;
    locKey: HitLocKey;
    locLabel: string;
    rawDv: number;
    damageMode: 'lethal' | 'non_lethal' | 'combination';
    ammoMode: 'normal' | 'ap' | 'hp';
    summaryLine: string;
  }) => Promise<void>;
  onApplyDamageToSavedCharacter?: (recordId: string, updated: CorpsCharacter) => Promise<void> | void;
  onOpenOwnCharacter?: (charId: string, fallbackChar?: CorpsCharacter) => void;
  onCopyBorrowedItemsPermanently?: (items: CharEquipmentItem[]) => Promise<void>;
  onShareRollToParty?: (summaryText: string, record: DiceRollRecord) => Promise<void>;
  onSendTokenToHexMap?: (token: {
    label: string;
    shortTag: string;
    color: string;
    imageData?: string;
    size?: number;
    moveM?: number;
    note?: string;
    kind: 'character' | 'npc' | 'item';
  }) => void;
  npcEncounters?: NpcEncounterGroup[];
  onSaveNpcEncounter?: (group: NpcEncounterGroup, mode: 'local' | 'cloud') => Promise<void>;
  onDeleteNpcEncounter?: (group: NpcEncounterGroup) => Promise<void>;
  customSkillTrees?: CustomSkillTree[];
  activeCulturalLimitPacks?: CulturalLimitPack[];
  availableDutyPackages?: DutyPackage[];
  onOpenBestiaryTab?: () => void;
  onLogActivity?: (kind: PartyActivityLogKind, summary: string, detail?: string) => void;
  onOpenCampaignTab?: () => void;
  linkedParties?: { code: string; name: string }[];
  onOpenPartyInSidebar?: (partyCode?: string) => void;
  savingBusy: boolean;
  saveStatus: string;
  saveStatusIsError?: boolean;
  onSaveEabaCharacter?: (eabaChar: EabaCharacter, saveToCloud: boolean) => Promise<void>;
  wideSidebarPinned?: boolean;
  dossierViewers?: {
    accounts: Array<{
      uid: string;
      displayName: string;
      avatarUrl?: string;
      state?: string;
      sourceType?: string;
    }>;
    guestCount: number;
    totalOtherViewers: number;
  } | null;
}

type CharSubTab =
  | 'sheet'
  | 'combat'
  | 'equipment'
  | 'powers'
  | 'journal'
  | 'calculators'
  | 'reference'
  | 'roster';

const CHAR_SUBTAB_STORAGE_KEY = 'corps_char_subtab_v1';
const VALID_CHAR_SUBTABS: CharSubTab[] = [
  'sheet',
  'combat',
  'equipment',
  'powers',
  'journal',
  'calculators',
  'reference',
  'roster',
];

/**
 * Unblocking numeric input:
 * - Never auto-inserts "0" when clearing all digits (shows muted placeholder="0" instead).
 * - Strips redundant leading zeros ("05" -> "5", "-05" -> "-5") so typing never yields "05" or "50".
 * - Allows typing standalone "-" or decimals cleanly without snapping mid-edit.
 */
const BufferedNumInput: React.FC<{
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  allowFloat?: boolean;
  fallback?: number;
  showZero?: boolean;
  placeholder?: string;
  title?: string;
  'aria-label'?: string;
  className?: string;
  locked?: boolean;
  lockedClassName?: string;
  lockedDisplay?: string;
}> = ({
  value,
  onChange,
  min,
  max,
  allowFloat = false,
  fallback = 0,
  showZero = false,
  placeholder,
  title,
  'aria-label': ariaLabel,
  className = '',
  locked = false,
  lockedClassName,
  lockedDisplay,
}) => {
  const formatVal = (n: number) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return '';
    if (num === 0 && !showZero) return '';
    return String(num);
  };

  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(() => formatVal(value));

  useEffect(() => {
    if (!focused) {
      setRaw(formatVal(value));
    }
  }, [value, focused, showZero]);

  if (locked) {
    const cleanClass =
      lockedClassName ??
      className
        .replace(/\bborder(-[a-z0-9[\]()_-]+)?\b/g, '')
        .replace(/\bbg-[a-z0-9[\]()/_-]+\b/g, '')
        .trim();
    return (
      <span title={title} className={`inline-block font-mono-num ${cleanClass}`}>
        {lockedDisplay !== undefined ? lockedDisplay : Number.isFinite(Number(value)) ? String(value) : '0'}
      </span>
    );
  }

  const clampVal = (n: number) => {
    let out = n;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return out;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = stripLeadingZeros(e.target.value);
    const pattern = allowFloat ? /^-?\d*\.?\d*$/ : /^-?\d*$/;
    if (!pattern.test(cleaned)) return;
    setRaw(cleaned);
    if (cleaned === '' || cleaned === '-' || cleaned === '.' || cleaned === '-.') return;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      onChange(clampVal(parsed));
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      const fb = clampVal(fallback);
      setRaw(formatVal(fb));
      onChange(fb);
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      const clamped = clampVal(parsed);
      setRaw(formatVal(clamped));
      onChange(clamped);
    } else {
      const fb = clampVal(fallback);
      setRaw(formatVal(fb));
      onChange(fb);
    }
  };

  return (
    <input
      type="text"
      inputMode={allowFloat ? 'decimal' : 'numeric'}
      value={raw}
      placeholder={placeholder ?? '0'}
      title={title}
      aria-label={ariaLabel}
      onFocus={(e) => {
        setFocused(true);
        const display = formatVal(value);
        setRaw(display);
        if (display) e.currentTarget.select();
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={`placeholder:text-[var(--ink-muted)] placeholder:opacity-50 ${className}`}
    />
  );
};

function isVideoMediaItem(ph?: { imageData?: string; mediaType?: 'image' | 'video' } | null): boolean {
  if (!ph || !ph.imageData) return false;
  if (ph.mediaType === 'video') return true;
  if (ph.imageData.startsWith('data:video/')) return true;
  return /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(ph.imageData.trim());
}

function inferEquipActiveSlot(item: CharEquipmentItem, excludeWeaponHand = false): EquipSlot {
  if (item.slot && item.slot !== 'stowed' && (!excludeWeaponHand || item.slot !== 'weapon_hand')) {
    return item.slot;
  }
  const soakVal = resolveArmorSoak(item);
  const btVal = item.bt ?? 0;
  const hasArmor = soakVal > 0 || btVal > 0 || Boolean(item.locArmor && Object.keys(item.locArmor).length > 0);
  if (hasArmor) {
    const n = item.name.toLowerCase();
    if (item.locArmor && Object.keys(item.locArmor).length > 2) return 'full_suit';
    if (/suit|battlesuit|sealed|exo|power\s*armor|hazmat/.test(n)) return 'full_suit';
    if (/helm|hood|visor|head|cap|hat/.test(n)) return 'head';
    if (/gauntlet|glove|hand/.test(n)) return 'hands';
    if (/sleeve|bracer|vambrace|arm|pauldron/.test(n)) return 'arms';
    if (/boot|shoe|foot|feet/.test(n)) return 'feet';
    if (/greave|pant|trouser|leg|shin|thigh/.test(n)) return 'legs';
    return 'torso';
  }
  if (!excludeWeaponHand) {
    const isWeapon = Boolean(
      item.dvSummary ||
        item.rm !== undefined ||
        item.rof ||
        item.meleeLength !== undefined ||
        item.ammo?.enabled
    );
    if (isWeapon) return 'weapon_hand';
  }
  return 'carried';
}

export const CharacterSheetView: React.FC<CharacterSheetViewProps> = ({
  character,
  setCharacter,
  charTabs,
  activeTab,
  onSelectCharTab,
  onCloseCharTab,
  onNewCharTab,
  onReorderCharTabs,
  onToggleTabLock,
  onOpenSharedCharTab,
  onSavePersonalCopyFromTab,
  allBuilds,
  savedCharacters,
  activeRecordId,
  activeRecordStorage,
  user,
  subscriptions,
  myParties,
  myCharShares,
  activePartyCode,
  activeCharShareCode,
  onSelectPartyCode,
  onSelectCharShareCode,
  onOpenArmoryShare,
  onSaveSubscription,
  onRemoveSubscription,
  onPartyCreated,
  onPartyDeleted,
  onOpenShareCharacterModal,
  onSignIn,
  onNotify,
  onSaveCharacter,
  onSyncCharToCloud,
  onLoadCharacter,
  onDeleteCharacter,
  onReassignCharactersFolder,
  onNewCharacter,
  onOpenForge,
  onOpenPowersForge,
  onSavePowerBuild,
  activePartyMembers,
  activePartyCarries,
  activePartyStash = [],
  activePartySplitPurchases = [],
  activePartyName = '',
  onApplyJournalEntry,
  partyCombatState = null,
  partyOwnerUid = null,
  onAdvanceCombatClockSeconds,
  onOpenDmWithUser,
  onOpenPartyChat,
  onUndoActionRequest,
  onSendPartyDamageRequest,
  onApplyDamageToSavedCharacter,
  onOpenOwnCharacter,
  onCopyBorrowedItemsPermanently,
  onShareRollToParty,
  onSendTokenToHexMap,
  customSkillTrees = [],
  activeCulturalLimitPacks = [],
  availableDutyPackages = [],
  onOpenBestiaryTab,
  onLogActivity,
  onOpenCampaignTab,
  linkedParties = [],
  onOpenPartyInSidebar,
  savingBusy,
  saveStatus,
  saveStatusIsError = false,
  onSaveEabaCharacter,
  wideSidebarPinned = false,
  dossierViewers = null,
}) => {
  const isSharedTab = activeTab.kind === 'shared';
  const isLocked = isSharedTab || activeTab.locked;
  const [subTab, setSubTabState] = useState<CharSubTab>(() => {
    try {
      const saved = localStorage.getItem(CHAR_SUBTAB_STORAGE_KEY) as CharSubTab | null;
      if (saved && VALID_CHAR_SUBTABS.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'sheet';
  });
  const setSubTab = (next: CharSubTab) => {
    setSubTabState(next);
    try {
      localStorage.setItem(CHAR_SUBTAB_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };
  const [quickEquipKey, setQuickEquipKey] = useState('');
  const [rosterFolderFilter, setRosterFolderFilter] = useState<string>('all');
  const [debugCopied, setDebugCopied] = useState(false);
  const [liveNotice, setLiveNotice] = useState('');
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);
  const activeSheetNotice = liveNotice || saveStatus || '';
  useEffect(() => {
    setDismissedNotice(null);
    if (!activeSheetNotice) return;
    const delayMs = !liveNotice && saveStatusIsError ? 6000 : 3800;
    const timer = window.setTimeout(() => {
      if (liveNotice) {
        setLiveNotice((cur) => (cur === activeSheetNotice ? '' : cur));
      } else {
        setDismissedNotice((cur) => (cur === null ? activeSheetNotice : cur));
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [activeSheetNotice, liveNotice, saveStatusIsError]);
  const [showMediaUploader, setShowMediaUploader] = useState(false);
  const [photoFitMode, setPhotoFitMode] = useStickyPortraitFitMode();
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [videoMuted, setVideoMuted] = useState(true);
  const [partyPickerOpen, setPartyPickerOpen] = useState(false);
  const partyPickerRef = useRef<HTMLDivElement | null>(null);
  const [dutyPickerOpen, setDutyPickerOpen] = useState(false);
  const [viewerPopoverOpen, setViewerPopoverOpen] = useState(false);
  const viewerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const internalGalleryDragRef = useRef(false);

  // CORPS Basic pp. 28–29 Loans & Debt Manager state
  const [loansPanelOpen, setLoansPanelOpen] = useState(false);
  const [showLoanRules, setShowLoanRules] = useState(false);
  const [converterModalOpen, setConverterModalOpen] = useState(false);
  const [newLoanName, setNewLoanName] = useState('');
  const [newLoanLender, setNewLoanLender] = useState('');
  const [newLoanType, setNewLoanType] = useState<CharLoanEntry['loanType']>('goods');
  const [newLoanPrincipal, setNewLoanPrincipal] = useState(10000);
  const [newLoanTermMonths, setNewLoanTermMonths] = useState(48);
  const [newLoanApr, setNewLoanApr] = useState(0);
  const [newLoanMonthly, setNewLoanMonthly] = useState(250);
  const [newLoanDeductIncome, setNewLoanDeductIncome] = useState(true);
  const [newLoanDepositBank, setNewLoanDepositBank] = useState(true);
  const [newLoanSpGained, setNewLoanSpGained] = useState(0);
  const [newLoanNote, setNewLoanNote] = useState('');

  // Formula calculator & Trait modifier modals + Skill collapse state
  const [formulaModalTarget, setFormulaModalTarget] = useState<
    | null
    | { kind: 'punch' }
    | { kind: 'kick' }
    | { kind: 'custom'; idx: number }
    | { kind: 'item'; itemId: string }
  >(null);
  const [traitModModalId, setTraitModModalId] = useState<string | null>(null);
  const [powerModModalId, setPowerModModalId] = useState<string | null>(null);
  const [collapsedPrimaries, setCollapsedPrimaries] = useState<Record<string, boolean>>({});
  const [collapsedSecondaries, setCollapsedSecondaries] = useState<Record<string, boolean>>({});

  // Memoize thumbnail extraction for Roster cards (never feed raw cloudmedia:// / idbmedia:// pointers to <img>)
  const [resolvedRosterThumbs, setResolvedRosterThumbs] = useState<Record<string, string>>({});
  const { rosterThumbByKey, pendingCloudThumbs, pendingIdbThumbs } = useMemo(() => {
    const map: Record<string, string> = {};
    const pendingCloud: Array<{ recKey: string; uid: string; charId: string; mediaId: string }> = [];
    const pendingIdb: Array<{ recKey: string; idbKey: string }> = [];
    for (const rec of savedCharacters) {
      const key = `${rec.storage}:${rec.id}`;
      try {
        const parsed = JSON.parse(rec.payloadJson || '{}') as Partial<CorpsCharacter>;
        const photos = Array.isArray(parsed.photos) ? parsed.photos : [];
        if (photos.length > 0) {
          const idx = Math.max(0, Math.min(Number(parsed.activePhotoIdx) || 0, photos.length - 1));
          const candidate =
            String(photos[idx]?.imageData || '').trim() ||
            String(
              photos.find((p) => typeof p?.imageData === 'string' && p.imageData.trim().length > 0)?.imageData || ''
            ).trim();
          if (candidate.startsWith(CLOUD_MEDIA_PREFIX)) {
            const ownerUidForRec = rec.ownerId || user?.uid || '';
            if (rec.storage === 'cloud' && ownerUidForRec) {
              const mediaId = candidate.slice(CLOUD_MEDIA_PREFIX.length);
              const recKey = `${key}:${mediaId}`;
              if (resolvedRosterThumbs[recKey]) {
                map[key] = resolvedRosterThumbs[recKey];
              } else if (mediaId) {
                pendingCloud.push({ recKey, uid: ownerUidForRec, charId: rec.id, mediaId });
              }
            }
          } else if (candidate.startsWith(IDB_MEDIA_PREFIX)) {
            const idbKey = candidate.slice(IDB_MEDIA_PREFIX.length);
            const recKey = `${key}:idb:${idbKey}`;
            if (resolvedRosterThumbs[recKey]) {
              map[key] = resolvedRosterThumbs[recKey];
            } else if (idbKey) {
              pendingIdb.push({ recKey, idbKey });
            }
          } else if (isRenderableMediaUrl(candidate)) {
            map[key] = candidate;
          }
        }
      } catch {
        // ignore invalid payload
      }
    }
    return { rosterThumbByKey: map, pendingCloudThumbs: pendingCloud, pendingIdbThumbs: pendingIdb };
  }, [savedCharacters, resolvedRosterThumbs, user?.uid]);

  useEffect(() => {
    setResolvedRosterThumbs({});
  }, [user?.uid]);

  useEffect(() => {
    if (subTab !== 'roster' || (pendingCloudThumbs.length === 0 && pendingIdbThumbs.length === 0)) return;
    let cancelled = false;
    for (const item of pendingCloudThumbs) {
      void resolveCloudCharacterThumbnail(item.uid, item.charId, item.mediaId).then((url) => {
        if (cancelled || !url) return;
        setResolvedRosterThumbs((prev) =>
          prev[item.recKey] === url ? prev : { ...prev, [item.recKey]: url }
        );
      });
    }
    if (pendingIdbThumbs.length > 0) {
      void getLocalMediaBlobs(pendingIdbThumbs.map((p) => p.idbKey)).then((blobs) => {
        if (cancelled) return;
        setResolvedRosterThumbs((prev) => {
          let next: Record<string, string> | null = null;
          for (const item of pendingIdbThumbs) {
            const url = blobs[item.idbKey];
            if (url && prev[item.recKey] !== url) {
              if (!next) next = { ...prev };
              next[item.recKey] = url;
            }
          }
          return next || prev;
        });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [subTab, pendingCloudThumbs, pendingIdbThumbs]);

  const [customCharFolders, setCustomCharFolders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('corps_custom_char_folders_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => sanitizeCharFolder(x))
            .filter((x) => x !== 'General');
        }
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [editingPowerId, setEditingPowerId] = useState<string | null>(null);
  const [powerLibSearch, setPowerLibSearch] = useState('');
  const [mainPowersCollapsed, setMainPowersCollapsed] = useState(false);
  const [expandedMainPowerIds, setExpandedMainPowerIds] = useState<Record<string, boolean>>({});
  const [mainPowerSortMenuOpen, setMainPowerSortMenuOpen] = useState(false);
  const [mainPowerSortBy, setMainPowerSortBy] = useState<'default' | 'name' | 'type' | 'attr' | 'sp'>('default');
  const [mainPowerFilterType, setMainPowerFilterType] = useState<string>('all');
  const [grimoireSearch, setGrimoireSearch] = useState('');
  const [grimoireVisibilityFilter, setGrimoireVisibilityFilter] = useState<'all' | 'main' | 'grimoire'>('all');
  const [grimoireTypeFilter, setGrimoireTypeFilter] = useState<string>('all');
  const [grimoireSortBy, setGrimoireSortBy] = useState<'default' | 'name' | 'type' | 'attr' | 'sp' | 'main_first'>('default');
  const [quickHitLoc, setQuickHitLoc] = useState<HitLocKey | null>(null);
  const [quickHitDv, setQuickHitDv] = useState(5);
  const [quickHitMode, setQuickHitMode] = useState<'lt' | 'nl' | 'comb'>('lt');
  const [quickHitAmmo, setQuickHitAmmo] = useState<'normal' | 'ap' | 'hp'>('normal');
  const [healRestOpen, setHealRestOpen] = useState(false);
  const [customRestAmount, setCustomRestAmount] = useState<string>('5');
  const [customRestUnit, setCustomRestUnit] = useState<'min' | 'hr' | 'day'>('day');
  const [printDossierOpen, setPrintDossierOpen] = useState(false);
  const [dealDmgOpen, setDealDmgOpen] = useState(false);
  const [dealTargetKey, setDealTargetKey] = useState<string>('custom');
  const [dealCustomName, setDealCustomName] = useState<string>('Target NPC');
  const [dealCustomSoak, setDealCustomSoak] = useState<number>(0);
  const [dealCustomBt, setDealCustomBt] = useState<number>(4);
  const [dealWeaponLabel, setDealWeaponLabel] = useState<string>('Custom Attack');
  const [dealLocKey, setDealLocKey] = useState<HitLocKey>('torso');
  const [dealDv, setDealDv] = useState<number>(5);
  const [dealMode, setDealMode] = useState<'lt' | 'nl' | 'comb'>('lt');
  const [dealAmmo, setDealAmmo] = useState<'normal' | 'ap' | 'hp'>('normal');
  const [dealRecentLog, setDealRecentLog] = useState<string[]>([]);
  const [survivalOpen, setSurvivalOpen] = useState(false);
  const [weatherOpen, setWeatherOpen] = useState(false);

  const libraryPowerBuilds = useMemo(
    () => allBuilds.filter((b) => b.category === 'power'),
    [allBuilds]
  );

  const nonPowerBuilds = useMemo(
    () => allBuilds.filter((b) => b.category !== 'power'),
    [allBuilds]
  );

  const filteredLibraryPowers = useMemo(() => {
    const q = powerLibSearch.trim().toLowerCase();
    if (!q) return libraryPowerBuilds;
    return libraryPowerBuilds.filter((b) =>
      `${b.name} ${b.folder} ${b.subTab} ${b.notes} ${b.summary.primaryStat} ${b.summary.dvSummary}`.toLowerCase().includes(q)
    );
  }, [libraryPowerBuilds, powerLibSearch]);

  const charPowerTypeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const p of character.powers || []) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [character.powers]);

  const getPowerRulesMode = (pwr: CharPowerEntry): 'core' | 'expansion' => {
    if (!pwr.payloadJson) return 'core';
    try {
      const parsed = JSON.parse(pwr.payloadJson) as { rulesMode?: string };
      return parsed?.rulesMode === 'expansion' ? 'expansion' : 'core';
    } catch {
      return 'core';
    }
  };

  const sortPowerEntries = (
    list: CharPowerEntry[],
    sortBy: 'default' | 'name' | 'type' | 'attr' | 'sp' | 'main_first'
  ): CharPowerEntry[] => {
    if (sortBy === 'default') return list;
    const copy = [...list];
    copy.sort((a, b) => {
      if (sortBy === 'main_first') {
        const am = a.showOnMainSheet !== false ? 0 : 1;
        const bm = b.showOnMainSheet !== false ? 0 : 1;
        if (am !== bm) return am - bm;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'type') {
        const cmp = (a.category || '').localeCompare(b.category || '');
        return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
      }
      if (sortBy === 'attr') {
        const aa = normalizePowerAttrSource(a.attrSource);
        const bb = normalizePowerAttrSource(b.attrSource);
        const cmp = aa.localeCompare(bb);
        return cmp !== 0 ? cmp : a.name.localeCompare(b.name);
      }
      if (sortBy === 'sp') {
        const diff = (b.spCost || 0) - (a.spCost || 0);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      return 0;
    });
    return copy;
  };

  const mainSheetPowersAll = useMemo(
    () => (character.powers || []).filter((p) => p.showOnMainSheet !== false),
    [character.powers]
  );

  const hiddenMainPowerCount = (character.powers || []).length - mainSheetPowersAll.length;

  const displayedMainSheetPowers = useMemo(() => {
    const filtered =
      mainPowerFilterType === 'all'
        ? mainSheetPowersAll
        : mainSheetPowersAll.filter((p) => p.category === mainPowerFilterType);
    return sortPowerEntries(filtered, mainPowerSortBy);
  }, [mainSheetPowersAll, mainPowerFilterType, mainPowerSortBy]);

  const displayedGrimoirePowers = useMemo(() => {
    const q = grimoireSearch.trim().toLowerCase();
    const filtered = (character.powers || []).filter((p) => {
      const onMain = p.showOnMainSheet !== false;
      if (grimoireVisibilityFilter === 'main' && !onMain) return false;
      if (grimoireVisibilityFilter === 'grimoire' && onMain) return false;
      if (grimoireTypeFilter !== 'all' && p.category !== grimoireTypeFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.baseEffect} ${p.limitationsText} ${p.notes || ''} ${p.attrSource || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortPowerEntries(filtered, grimoireSortBy);
  }, [character.powers, grimoireSearch, grimoireVisibilityFilter, grimoireTypeFilter, grimoireSortBy]);

  const editingPowerEntry = useMemo(
    () => (editingPowerId ? (character.powers || []).find((p) => p.id === editingPowerId) || null : null),
    [editingPowerId, character.powers]
  );

  const handleCreateInherentPower = () => {
    const freshInput = normalizePowerInput({
      ...DEFAULT_POWER_INPUT,
      name: 'New Power',
      powLevel: Math.max(1, derived.effectiveAttrs.POW || 5),
      statModifiers: [],
    });
    const calc = calcCorpsPower(freshInput);
    const entry = powerToCharEntry(freshInput, calc, undefined, undefined, {
      showOnMainSheet: true,
    });
    setCharacter((prev) => ({
      ...prev,
      powers: [...(prev.powers || []), entry],
    }));
    setGrimoireVisibilityFilter('all');
    setGrimoireTypeFilter('all');
    setGrimoireSearch('');
    setEditingPowerId(entry.id);
    setSubTab('powers');
    onNotify?.('Created new inherent power on sheet. All edits sync automatically.');
  };

  const handleLiveUpdateCharacterPower = (entry: CharPowerEntry) => {
    setCharacter((prev) => ({
      ...prev,
      powers: (prev.powers || []).map((p) => {
        if (p.id !== entry.id) return p;
        const cleanMods = Array.isArray(entry.statModifiers)
          ? entry.statModifiers
          : Array.isArray(p.statModifiers)
            ? p.statModifiers
            : [];
        return {
          ...entry,
          statModifiers: cleanMods,
          highlightColor: entry.highlightColor ?? p.highlightColor,
          modsActive: p.modsActive ?? entry.modsActive,
          showOnMainSheet: p.showOnMainSheet !== false,
          sourceBuildId: p.sourceBuildId ?? entry.sourceBuildId,
          sourceBuildName: p.sourceBuildName ?? entry.sourceBuildName,
        };
      }),
    }));
  };

  const handleTogglePowerShowOnMainSheet = (id: string) => {
    setCharacter((prev) => ({
      ...prev,
      powers: (prev.powers || []).map((p) =>
        p.id === id ? { ...p, showOnMainSheet: p.showOnMainSheet === false ? true : false } : p
      ),
    }));
  };

  const handleSavePowerVariantToLibrary = async (
    rawInput: PowerBuilderInput,
    result: PowerBuilderResult,
    mode: 'new' | 'update',
    storageTarget: 'local' | 'cloud'
  ) => {
    if (!onSavePowerBuild) return;
    const input = normalizePowerInput(rawInput);
    const target: 'local' | 'cloud' = storageTarget === 'cloud' && user ? 'cloud' : 'local';
    const cleanName = input.name.trim() || result.typeDef.shortLabel;
    const now = Date.now();
    const matchedExisting =
      mode === 'update'
        ? libraryPowerBuilds.find(
            (lb) =>
              (editingPowerEntry?.sourceBuildId && lb.id === editingPowerEntry.sourceBuildId) ||
              (lb.name.trim().toLowerCase() === cleanName.toLowerCase() && lb.subTab === input.powerType)
          )
        : undefined;
    const canOverwrite =
      Boolean(matchedExisting) &&
      (matchedExisting!.storage === 'local' || (user && matchedExisting!.ownerId === user.uid));
    const build: SavedBuild = {
      id: canOverwrite ? matchedExisting!.id : makeSafeId('pwr'),
      ownerId: target === 'cloud' && user ? user.uid : 'local',
      name: cleanName.slice(0, 100),
      category: 'power',
      subTab: input.powerType,
      folder: canOverwrite ? matchedExisting!.folder || 'Powers' : 'Powers',
      notes: (input.notes || '').trim().slice(0, 500),
      tl: 1,
      summary: {
        primaryStat: `${result.typeDef.shortLabel} · ${result.aptitudeOnly ? `${result.attrLabel} Apt` : result.attrLabel} ${result.effectivePow}`,
        secondaryStat: `${result.finalApCost > 0 ? `${result.finalApCost} AP / ` : ''}${result.finalSpCost} SP · Diff ${result.difficulty}`,
        massKg: 0,
        costCr: result.objectEnchantment.enabled ? result.objectEnchantment.creationCostCr : 0,
        rangeM: 0,
        blastM: 0,
        lengthM: 0,
        widthM: 0,
        speedMs: 0,
        sizeMod: 0,
        avSummary: `${result.visibleLabel} · ${result.rangeLabel}`.slice(0, 80),
        dvSummary: result.effectSummary.slice(0, 80),
        speedSummary: `${result.areaLabel} · ${result.durationLabel}`.slice(0, 80),
      },
      payload: input as unknown as Record<string, unknown>,
      imageData: '',
      storage: target,
      createdAtMs: canOverwrite ? matchedExisting!.createdAtMs : now,
      updatedAtMs: now,
    };
    const isUpdateSameStorage = Boolean(canOverwrite && matchedExisting!.storage === target);
    await onSavePowerBuild(build, target, isUpdateSameStorage);
    onNotify?.(
      canOverwrite
        ? `Updated "${cleanName}" in your ${target === 'cloud' ? 'Cloud' : 'Local'} Powers Forge Library.`
        : `Saved "${cleanName}" to your ${target === 'cloud' ? 'Cloud' : 'Local'} Powers Forge Library.`
    );
  };

  const handleExportCharPowerToLibrary = async (rawPwr: CharPowerEntry, storageTarget: 'local' | 'cloud') => {
    if (!onSavePowerBuild) return;
    const parsed =
      charEntryToPowerInput(rawPwr) ||
      normalizePowerInput({
        name: rawPwr.name,
        attrSource: normalizePowerAttrSource(rawPwr.attrSource),
        powLevel: Math.max(1, rawPwr.powerLevel || 5),
        baseDifficulty: rawPwr.difficulty || 4,
        notes: rawPwr.notes || '',
        statModifiers: Array.isArray(rawPwr.statModifiers) ? rawPwr.statModifiers : [],
        highlightColor: rawPwr.highlightColor,
      });
    const calc = calcCorpsPower(parsed);
    await handleSavePowerVariantToLibrary(parsed, calc, 'update', storageTarget);
  };

  const handleTogglePowerModsActive = (id: string) => {
    setCharacter((prev) => ({
      ...prev,
      powers: (prev.powers || []).map((p) =>
        p.id === id ? { ...p, modsActive: p.modsActive === false ? true : false } : p
      ),
    }));
  };

  const handleAddLibraryPowerCopy = (b: SavedBuild) => {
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
    const alreadyExists = (character.powers || []).some(
      (p) => p.sourceBuildId === b.id || (p.name.trim().toLowerCase() === entry.name.trim().toLowerCase() && p.category === entry.category)
    );
    setCharacter((prev) => {
      const list = prev.powers || [];
      const idx = list.findIndex(
        (p) =>
          p.sourceBuildId === b.id ||
          (p.name.trim().toLowerCase() === entry.name.trim().toLowerCase() && p.category === entry.category)
      );
      if (idx >= 0) {
        const existing = list[idx];
        const nextList = [...list];
        nextList[idx] = {
          ...existing,
          ...entry,
          id: existing.id,
          modsActive: existing.modsActive ?? entry.modsActive,
          showOnMainSheet: existing.showOnMainSheet !== false,
        };
        return { ...prev, powers: nextList };
      }
      return {
        ...prev,
        powers: [...list, entry],
      };
    });
    onNotify?.(
      alreadyExists
        ? `Updated "${entry.name}" on ${character.name || 'character'} from Powers Forge.`
        : `Imported "${entry.name}" from Powers Forge onto ${character.name || 'character'}.`
    );
  };

  const handleCleanCharDuplicatePowers = () => {
    const { kept, removedCount } = findDuplicateCharPowers(character.powers || []);
    if (removedCount <= 0) {
      onNotify?.('No duplicate powers found on this character.');
      return;
    }
    setCharacter((prev) => ({
      ...prev,
      powers: kept,
    }));
    onNotify?.(`Removed ${removedCount} duplicate power(s) from ${character.name || 'character'}.`);
  };

  const handleDeleteCharacterPower = (id: string) => {
    setCharacter((prev) => ({
      ...prev,
      powers: (prev.powers || []).filter((p) => p.id !== id),
    }));
    if (editingPowerId === id) setEditingPowerId(null);
    setExpandedMainPowerIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const persistCustomFolders = (next: string[]) => {
    const deduped = Array.from(
      new Set(next.map((f) => sanitizeCharFolder(f)).filter((f) => f !== 'General'))
    ).sort((a, b) => a.localeCompare(b));
    setCustomCharFolders(deduped);
    try {
      localStorage.setItem('corps_custom_char_folders_v1', JSON.stringify(deduped));
    } catch {
      // ignore
    }
  };

  const existingCharFolders = useMemo(() => {
    const set = new Set<string>(['General']);
    for (const f of customCharFolders) set.add(sanitizeCharFolder(f));
    if (character.folder?.trim()) set.add(sanitizeCharFolder(character.folder));
    for (const c of savedCharacters) {
      set.add(sanitizeCharFolder(c.folder));
    }
    return Array.from(set).sort((a, b) => (a === 'General' ? -1 : b === 'General' ? 1 : a.localeCompare(b)));
  }, [savedCharacters, character.folder, customCharFolders]);

  const handleCreateRosterFolder = () => {
    const clean = sanitizeCharFolder(newFolderDraft);
    if (!newFolderDraft.trim() || clean === 'General') {
      setNewFolderDraft('');
      return;
    }
    persistCustomFolders([...customCharFolders, clean]);
    setNewFolderDraft('');
    onNotify(`Created folder "${clean}".`);
  };

  const handleRenameRosterFolder = async (oldName: string, rawNewName: string) => {
    const cleanOld = sanitizeCharFolder(oldName);
    const cleanNew = sanitizeCharFolder(rawNewName);
    setRenamingFolder(null);
    setRenameFolderDraft('');
    if (!rawNewName.trim() || cleanOld === 'General' || cleanOld === cleanNew) return;
    persistCustomFolders([
      ...customCharFolders.filter((f) => f !== cleanOld),
      ...(cleanNew !== 'General' ? [cleanNew] : []),
    ]);
    if (onReassignCharactersFolder) {
      await onReassignCharactersFolder(cleanOld, cleanNew);
    }
    if (rosterFolderFilter === cleanOld) setRosterFolderFilter(cleanNew);
    onNotify(`Renamed folder "${cleanOld}" → "${cleanNew}".`);
  };

  const handleDeleteRosterFolder = async (folderName: string) => {
    const clean = sanitizeCharFolder(folderName);
    if (clean === 'General') return;
    persistCustomFolders(customCharFolders.filter((f) => f !== clean));
    if (onReassignCharactersFolder) {
      await onReassignCharactersFolder(clean, 'General');
    }
    if (rosterFolderFilter === clean) setRosterFolderFilter('all');
    onNotify(`Deleted folder "${clean}". Characters moved to General.`);
  };

  // Traits & Skills sorting + drag-and-drop reordering state
  const [traitSort, setTraitSort] = useState<{ col: 'name' | 'ap' | 'sp'; dir: 'asc' | 'desc' } | null>(null);
  const [dragTraitRowId, setDragTraitRowId] = useState<string | null>(null);
  const [dragOverTraitRowId, setDragOverTraitRowId] = useState<string | null>(null);

  const [skillSort, setSkillSort] = useState<{
    col: 'name' | 'attr' | 'level' | 'diff' | 'sp' | 'misc' | 'exp';
    dir: 'asc' | 'desc';
  } | null>(null);
  const [dragSkillItem, setDragSkillItem] = useState<
    | null
    | { level: 'primary'; id: string }
    | { level: 'secondary'; parentId: string; id: string }
    | { level: 'tertiary'; parentId: string; secId: string; id: string }
  >(null);
  const [dragOverSkillKey, setDragOverSkillKey] = useState<string | null>(null);

  const filteredRosterChars = useMemo(() => {
    if (rosterFolderFilter === 'all') return savedCharacters;
    return savedCharacters.filter((c) => sanitizeCharFolder(c.folder) === rosterFolderFilter);
  }, [savedCharacters, rosterFolderFilter]);

  // 2-step destructive confirmation states (3s auto-cancel)
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelKey, setConfirmDelKey] = useState<string | null>(null);

  // Discord export modal state
  const [discordOpen, setDiscordOpen] = useState(false);
  const [discordMode, setDiscordMode] = useState<CharacterDiscordMode>('full_pretty');
  const [discordCopiedKey, setDiscordCopiedKey] = useState<string | null>(null);

  // Dice & CORPS Test Roller modal state + 1-Click Auto-Penalty Quick Check Bar + Mobile Combat HUD
  const [diceModalOpen, setDiceModalOpen] = useState(false);
  const [dicePreset, setDicePreset] = useState<DiceRollPresetRequest | null>(null);
  const [quickCheckReq, setQuickCheckReq] = useState<QuickCheckRequest | null>(null);
  const [combatHudOpen, setCombatHudOpen] = useState(false);
  const [combatTurnState, setCombatTurnState] = useState(makeDefaultCombatTurnState);

  const activeSheetCombatant = useMemo(() => {
    const solo = character.soloCombat;
    if (solo?.active) {
      const hit = solo.combatants.find(
        (c) => c.charId === character.id || c.name === character.name
      );
      if (hit) return hit;
    }
    if (partyCombatState?.active) {
      const hit = partyCombatState.combatants.find(
        (c) =>
          c.charId === (activeRecordId || character.id) ||
          c.charId === character.id
      );
      if (hit) return hit;
    }
    return null;
  }, [character.soloCombat, character.id, character.name, partyCombatState, activeRecordId]);

  const openQuickRoll = (
    preset: Partial<DiceRollPresetRequest> & {
      label: string;
      mode: 'corps_test' | 'vs_target' | 'flat';
      statValue?: number;
      autoRoll?: boolean;
    }
  ) => {
    if (preset.mode === 'corps_test') {
      const skKey = preset.skillKey || '';
      const isPhysical =
        skKey === 'attr:STR' ||
        skKey === 'attr:AGL' ||
        skKey === 'attr:HLT' ||
        !skKey.startsWith('attr:');
      setQuickCheckReq({
        label: preset.label,
        baseLevel: preset.level ?? preset.statValue ?? 5,
        kind: skKey.startsWith('attr:') ? 'attribute' : 'skill',
        isPhysical,
      });
      return;
    }
    setDicePreset({
      label: preset.label,
      mode: preset.mode,
      skillKey: preset.skillKey,
      level: preset.level ?? preset.statValue,
      difficulty: preset.difficulty,
      target: preset.target,
      sides: preset.sides,
      count: preset.count,
      modifier: preset.modifier,
    });
    setDiceModalOpen(true);
  };

  // Skill catalog drawer state
  const [skillCatalogOpen, setSkillCatalogOpen] = useState(false);
  const [skillSearch, setSkillSearch] = useState('');
  const [skillGenreFilter, setSkillGenreFilter] = useState<string>('all');

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  useEffect(() => {
    if (!confirmDelKey) return;
    const t = window.setTimeout(() => setConfirmDelKey(null), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDelKey]);

  useEffect(() => {
    if (!discordOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDiscordOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [discordOpen]);

  const announce = (msg: string) => {
    setLiveNotice(msg);
    window.setTimeout(() => {
      setLiveNotice((cur) => (cur === msg ? '' : cur));
    }, 3500);
  };

  // Photo gallery state & dropzone
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoCaptionInput, setPhotoCaptionInput] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoUploadProgress, setPhotoUploadProgress] = useState('');
  const [photoDragOver, setPhotoDragOver] = useState(false);
  const [confirmDeletePhotoIdx, setConfirmDeletePhotoIdx] = useState<number | null>(null);
  const [photoActionDone, setPhotoActionDone] = useState<string | null>(null);
  const photoFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (confirmDeletePhotoIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDeletePhotoIdx(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDeletePhotoIdx]);

  // Traits catalog state, notes toggle & drag
  const [traitCatalogOpen, setTraitCatalogOpen] = useState(false);
  const [traitSearch, setTraitSearch] = useState('');
  const [traitKindFilter, setTraitKindFilter] = useState<'all' | 'advantage' | 'disadvantage'>('all');
  const [traitCatFilter, setTraitCatFilter] = useState<'all' | 'core' | 'expansion' | 'supplement'>('all');
  const [expandedTraitNotes, setExpandedTraitNotes] = useState<Record<string, boolean>>({});
  const [dragTrait, setDragTrait] = useState<CorpsTraitPreset | null>(null);
  const [traitDropOver, setTraitDropOver] = useState(false);

  // Drag-and-drop state & sub-tab for Equipment Dock
  const [equipSourceTab, setEquipSourceTab] = useState<'forge' | 'core' | 'custom'>('forge');
  const [dragBuild, setDragBuild] = useState<SavedBuild | null>(null);
  const [dragEquipId, setDragEquipId] = useState<string | null>(null);
  const [buildChargeSource, setBuildChargeSource] = useState<ChargeSource>('free');

  // Custom Owned Item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemSummary, setNewItemSummary] = useState('');
  const [newItemSlot, setNewItemSlot] = useState<EquipSlot>('carried');
  const [newItemMass, setNewItemMass] = useState<number>(1);
  const [newItemSize, setNewItemSize] = useState<number>(1);
  const [newItemCost, setNewItemCost] = useState<number>(50);
  const [newItemChargeTo, setNewItemChargeTo] = useState<ChargeSource>('free');
  const [newItemMonthlyCost, setNewItemMonthlyCost] = useState<number>(0);
  const [newItemChargeMonthly, setNewItemChargeMonthly] = useState<boolean>(false);
  const [newItemSoak, setNewItemSoak] = useState<number>(0);
  const [newItemBt, setNewItemBt] = useState<number>(0);
  const [newItemDv, setNewItemDv] = useState<string>('');
  const [newItemRm, setNewItemRm] = useState<string>('');
  const [newItemInit, setNewItemInit] = useState<number>(0);
  const [newItemRof, setNewItemRof] = useState<string>('');
  const [newItemClip, setNewItemClip] = useState<string>('');
  const [newItemWeaponAv, setNewItemWeaponAv] = useState<number>(0);
  const [newItemMeleeLen, setNewItemMeleeLen] = useState<string>('');
  const [newItemMeleeHands, setNewItemMeleeHands] = useState<string>('');
  const [newItemMeleeSkillMod, setNewItemMeleeSkillMod] = useState<string>('');
  const [newItemDmgType, setNewItemDmgType] = useState<string>('');
  const [newItemImage, setNewItemImage] = useState<string>('');
  const [newItemEquipped, setNewItemEquipped] = useState<boolean>(true);
  const [newItemSizeCalcOpen, setNewItemSizeCalcOpen] = useState<boolean>(false);
  const [itemImgError, setItemImgError] = useState<string>('');
  const itemFileRef = useRef<HTMLInputElement | null>(null);
  const [buildSearch, setBuildSearch] = useState('');

  // Campaign Journal new entry state
  const todayIso = () => new Date().toISOString().slice(0, 10);
  const [jDate, setJDate] = useState(todayIso);
  const [jTitle, setJTitle] = useState('');
  const [jNotes, setJNotes] = useState('');
  const [jApDelta, setJApDelta] = useState(0);
  const [jSpDelta, setJSpDelta] = useState(0);
  const [jAspDelta, setJAspDelta] = useState(0);
  const [jBankDelta, setJBankDelta] = useState(0);
  const [jIncomeDelta, setJIncomeDelta] = useState(0);
  const [jGoodsDelta, setJGoodsDelta] = useState(0);
  const [jTraitName, setJTraitName] = useState('');
  const [jTraitAp, setJTraitAp] = useState(0);
  const [jTraitSp, setJTraitSp] = useState(0);

  // Unified CORPS RAW Field Calculators state (persisted across tab switches for the session)
  const [calcInputs, setCalcInputs] = useSessionState<FieldCalcInputs>(
    'corps_field_calc_inputs',
    () => ({
      ...makeDefaultFieldCalcInputs(),
      envWinterTl: Math.max(1, Math.min(19, Math.round(Number(character.campaignTl) || 10))),
    })
  );

  // Sync character Campaign TL into Field Calculators default TL whenever character.campaignTl changes
  const prevCharCampaignTlRef = useRef<number>(
    Math.max(1, Math.min(19, Math.round(Number(character.campaignTl) || 10)))
  );
  useEffect(() => {
    const nextTl = Math.max(1, Math.min(19, Math.round(Number(character.campaignTl) || 10)));
    if (prevCharCampaignTlRef.current !== nextTl) {
      prevCharCampaignTlRef.current = nextTl;
      setCalcInputs((prev) => ({ ...prev, envWinterTl: nextTl }));
    }
  }, [character.campaignTl, setCalcInputs]);

  // Multi-player equipment pool filter & party carry live weight integration
  const [equipPoolFilter, setEquipPoolFilter] = useState<string>('mine');
  const [equipPoolSearch, setEquipPoolSearch] = useState('');
  const [carryPoolBusyKey, setCarryPoolBusyKey] = useState<string | null>(null);

  const activeCarryCharId = isSharedTab
    ? activeTab.shareSource?.charId || null
    : activeRecordId;

  const activeCarryInfo = useMemo(() => {
    if (!activeCarryCharId || !activePartyCarries || activePartyCarries.length === 0) return null;
    const adj = getMemberCarryAdjustment(activeCarryCharId, activePartyCarries);
    if (adj.carryingRecords.length === 0 && adj.carriedByRecords.length === 0) return null;
    return adj;
  }, [activeCarryCharId, activePartyCarries]);

  const bodyCarrierNames = useMemo(() => {
    if (!activeCarryInfo) return [] as string[];
    return Array.from(
      new Set(
        activeCarryInfo.carriedByRecords
          .filter((r) => r.carryBody)
          .map((r) => (r.carrierCharName || r.carrierName || 'Teammate').trim())
          .filter(Boolean)
      )
    );
  }, [activeCarryInfo]);

  const itemCarriersById = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!activeCarryInfo) return map;
    for (const rec of activeCarryInfo.carriedByRecords) {
      const carrier = (rec.carrierCharName || rec.carrierName || 'Teammate').trim() || 'Teammate';
      for (const itemId of rec.itemIds || []) {
        const list = map.get(itemId) || [];
        if (!list.includes(carrier)) list.push(carrier);
        map.set(itemId, list);
      }
    }
    return map;
  }, [activeCarryInfo]);

  const parsedPartyTeammates = useMemo(() => {
    if (!activePartyMembers || activePartyMembers.length === 0) return [];
    return activePartyMembers
      .filter((snap) => snap.id !== activeCarryCharId)
      .map((snap) => ({
        snap,
        ch: parseSharedCharacterPayload(snap),
      }));
  }, [activePartyMembers, activeCarryCharId]);

  useEffect(() => {
    if (equipPoolFilter === 'mine' || equipPoolFilter === 'all_party') return;
    if (!parsedPartyTeammates.some((t) => t.snap.id === equipPoolFilter)) {
      setEquipPoolFilter('mine');
    }
  }, [equipPoolFilter, parsedPartyTeammates]);

  const handleReleaseCarryFromSheet = async (carry: PartyCarryRecord, isReclaim: boolean) => {
    if (!activePartyCode) return;
    setCarryPoolBusyKey(carry.id);
    try {
      await deletePartyCarry(activePartyCode, carry.id);
      onNotify(
        isReclaim
          ? `Reclaimed your gear from ${carry.carrierCharName}.`
          : `Released carried load from ${carry.targetCharName}.`
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Failed to update party carry.');
    } finally {
      setCarryPoolBusyKey(null);
    }
  };

  const handleToggleCarryTeammateItem = async (
    targetSnap: SharedCharacterSnapshot,
    targetCh: CorpsCharacter,
    item: CharEquipmentItem
  ) => {
    if (!activePartyCode || !user?.uid || !activeRecordId || isSharedTab) {
      onNotify('Link and save your character to this party in Cloud to carry teammate items.');
      return;
    }
    if (targetSnap.allowCarry === false || (targetSnap.blockedCarrierUids || []).includes(user.uid)) {
      onNotify(`${targetSnap.name} has disabled carrying for your account.`);
      return;
    }
    const busyKey = `${targetSnap.id}:${item.id}`;
    setCarryPoolBusyKey(busyKey);
    try {
      const existing = (activePartyCarries || []).find(
        (c) => c.carrierCharId === activeRecordId && c.targetCharId === targetSnap.id
      );
      const curIds = new Set(existing?.itemIds || []);
      const removing = curIds.has(item.id);
      if (removing) {
        curIds.delete(item.id);
      } else {
        curIds.add(item.id);
      }
      const nextCarryBody = Boolean(existing?.carryBody);
      if (!nextCarryBody && curIds.size === 0) {
        if (existing) {
          await deletePartyCarry(activePartyCode, existing.id);
        }
        onNotify(`Returned "${item.name}" to ${targetSnap.name}.`);
        return;
      }
      const nextItems = targetCh.equipment.filter((eq) => curIds.has(eq.id));
      const itemsMassKg = nextItems.reduce((s, eq) => s + calcItemTotalMassKg(eq), 0);
      const bodyMassKg = nextCarryBody
        ? Math.max(0, Number(targetCh.weightKg) || 70)
        : 0;
      const totalCarriedMassKg = Math.round((itemsMassKg + bodyMassKg) * 100) / 100;

      await upsertPartyCarry(activePartyCode, {
        carrierUid: user.uid,
        carrierName: user.displayName || user.email?.split('@')[0] || 'Player',
        carrierCharId: activeRecordId,
        carrierCharName: character.name || 'Operative',
        targetUid: targetSnap.ownerId,
        targetCharId: targetSnap.id,
        targetCharName: targetSnap.name || targetCh.name || 'Teammate',
        carryBody: nextCarryBody,
        bodyMassKg,
        itemIds: Array.from(curIds),
        itemsJson: JSON.stringify(nextItems),
        totalCarriedMassKg,
      });
      onNotify(
        removing
          ? `Returned "${item.name}" to ${targetSnap.name}.`
          : `Now carrying "${item.name}" for ${targetSnap.name} (+${calcItemTotalMassKg(item).toFixed(2)} kg).`
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : 'Failed to update carried item.');
    } finally {
      setCarryPoolBusyKey(null);
    }
  };

  const [sharedGearBusyId, setSharedGearBusyId] = useState<string | null>(null);

  const sharedPartyItems = useMemo(
    () => getSharedPartyStashItems(activePartyStash || []),
    [activePartyStash]
  );

  const sharedHeldMassKg = useMemo(
    () => getSharedHeldMassKg(activePartyStash || [], activeCarryCharId),
    [activePartyStash, activeCarryCharId]
  );

  const sharedMonthlyUpkeepCr = useMemo(
    () => getSharedMonthlyIncomeUpkeepCr(activePartyStash || [], activeCarryCharId),
    [activePartyStash, activeCarryCharId]
  );

  const handleToggleHoldSharedItem = async (st: PartyStashItem, currentlyHeldByMe: boolean) => {
    if (!activePartyCode || !user?.uid || isSharedTab) return;
    if (!activeCarryCharId) {
      onNotify('Save this character to Cloud first so party holder sync can track who is carrying it.');
      return;
    }
    setSharedGearBusyId(st.id);
    try {
      const nextJson = withPartySharedMeta(st.itemJson, {
        sharedAcrossParty: true,
        holderCharId: currentlyHeldByMe ? undefined : activeCarryCharId,
        holderCharName: currentlyHeldByMe ? undefined : character.name || 'Operative',
        holderUid: currentlyHeldByMe ? undefined : user.uid,
        holderSystem: currentlyHeldByMe ? undefined : 'corps',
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
    contribsToPay: SplitContribution[]
  ) => {
    if (!activePartyCode || !user?.uid || isSharedTab) return;
    const unpaid = contribsToPay.filter((c) => !c.applied && c.amountCr > 0 && c.source !== 'party_credits');
    if (unpaid.length === 0) return;
    setSharedGearBusyId(sp.id);
    try {
      let bankTotal = 0;
      let goodsTotal = 0;
      let incomeTotal = 0;
      let loanTotal = 0;
      for (const c of unpaid) {
        const amt = Math.abs(Math.round(Number(c.amountCr) || 0));
        if (c.source === 'goods') goodsTotal += amt;
        else if (c.source === 'income') incomeTotal += amt;
        else if (c.source === 'loan') loanTotal += amt;
        else bankTotal += amt;
      }
      const totalPaid = bankTotal + goodsTotal + incomeTotal + loanTotal;
      const poolParts: string[] = [];
      if (goodsTotal > 0) poolParts.push(`${goodsTotal.toLocaleString()} Cr Goods`);
      if (bankTotal > 0) poolParts.push(`${bankTotal.toLocaleString()} Cr Bank`);
      if (incomeTotal > 0) poolParts.push(`${incomeTotal.toLocaleString()} Cr Income`);
      if (loanTotal > 0) poolParts.push(`${loanTotal.toLocaleString()} Cr Loan`);

      if (bankTotal > 0 || goodsTotal > 0 || incomeTotal > 0) {
        const entry: CharJournalEntry = {
          id: makeSafeId('jrn'),
          date: new Date().toISOString().slice(0, 10),
          title: `Shared Gear: ${sp.itemName}`,
          notes: `Paid ${poolParts.join(' + ')} in Party "${activePartyName || activePartyCode}".`,
          apDelta: 0,
          spDelta: 0,
          aspDelta: 0,
          bankDelta: -bankTotal,
          goodsDelta: -goodsTotal,
          incomeDelta: -incomeTotal,
        };
        if (onApplyJournalEntry) {
          onApplyJournalEntry(entry);
        } else {
          setCharacter((prev) => ({
            ...prev,
            journal: [entry, ...(prev.journal || [])],
          }));
        }
      }

      if (loanTotal > 0) {
        const monthly = calcLoanMonthlyPayment(loanTotal);
        setCharacter((prev) => ({
          ...prev,
          loans: [
            {
              id: makeSafeId('loan'),
              name: `Shared Gear: ${sp.itemName}`,
              lender: `Party Split (${activePartyName || activePartyCode})`,
              loanType: 'goods',
              principalCr: loanTotal,
              paidPrincipalCr: 0,
              monthlyPaymentCr: monthly,
              deductFromIncome: true,
              note: `Financed ${loanTotal.toLocaleString()} Cr share (${poolParts.join(' + ')})`,
            },
            ...(prev.loans || []),
          ],
        }));
      }

      const paidKeys = new Set(unpaid.map((c) => `${c.uid}:${c.charId}:${c.source}`));
      const contribs = parseSplitContributions(sp);
      const updatedContribs = contribs.map((c) =>
        paidKeys.has(`${c.uid}:${c.charId}:${c.source}`) ? { ...c, applied: true } : c
      );
      const allPaid =
        updatedContribs.length > 0 && updatedContribs.every((c) => c.applied || c.amountCr <= 0);
      await updatePartySplitPurchase(activePartyCode, sp.id, {
        contributions: updatedContribs,
        status: allPaid ? 'settled' : sp.status,
      });
      onNotify(`Paid your ${totalPaid.toLocaleString()} Cr share (${poolParts.join(' + ')}) for "${sp.itemName}".`);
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
    if (!activePartyCode || !user?.uid || isSharedTab) return;
    if (share.source === 'income' || share.source === 'party_credits') return;
    if ((share.paidCycle || 0) >= cycle) return;
    setSharedGearBusyId(st.id);
    try {
      const srcLabel = share.source === 'goods' ? 'Material Goods' : 'Bank';
      const entry: CharJournalEntry = {
        id: makeSafeId('jrn'),
        date: new Date().toISOString().slice(0, 10),
        title: `Monthly Upkeep: ${st.name} (Month #${cycle})`,
        notes: `Paid ${share.amountCr.toLocaleString()} Cr monthly maintenance from ${srcLabel} in Party "${activePartyName || activePartyCode}".`,
        apDelta: 0,
        spDelta: 0,
        aspDelta: 0,
        bankDelta: share.source === 'goods' ? 0 : -Math.abs(share.amountCr),
        goodsDelta: share.source === 'goods' ? -Math.abs(share.amountCr) : 0,
        incomeDelta: 0,
      };
      if (onApplyJournalEntry) {
        onApplyJournalEntry(entry);
      } else {
        setCharacter((prev) => ({
          ...prev,
          journal: [entry, ...(prev.journal || [])],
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

  const derived = useMemo(() => {
    const totalExtraMassKg = Math.round(((activeCarryInfo?.extraMassKg || 0) + sharedHeldMassKg) * 100) / 100;
    const excludedItemIds = activeCarryInfo?.excludedItemIds || [];
    return calcCharacter(
      character,
      totalExtraMassKg > 0 || excludedItemIds.length > 0 || sharedMonthlyUpkeepCr > 0
        ? {
            extraMassKg: totalExtraMassKg,
            excludedItemIds,
            extraMonthlyUpkeepCr: sharedMonthlyUpkeepCr,
          }
        : undefined
    );
  }, [character, activeCarryInfo, sharedHeldMassKg, sharedMonthlyUpkeepCr]);

  const liveCombatTurnMods = useMemo(
    () => computeLiveTurnMods(combatTurnState, derived),
    [combatTurnState, derived]
  );

  const culturalEval = useMemo(
    () => evaluateCharacterCulturalLimits(character, derived, activeCulturalLimitPacks),
    [character, derived, activeCulturalLimitPacks]
  );
  const [showCulturalLimitsDrawer, setShowCulturalLimitsDrawer] = useState(false);

  const mergedDutyPickerPackages = useMemo(() => {
    const seen = new Set<string>();
    const out: { pkg: DutyPackage; badge: string }[] = [];
    for (const p of availableDutyPackages) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push({ pkg: p, badge: p.partyId ? 'Party' : 'Saved' });
      }
    }
    for (const preset of DUTY_PACKAGE_PRESETS) {
      if (!seen.has(preset.id)) {
        seen.add(preset.id);
        out.push({ pkg: preset, badge: 'Preset' });
      }
    }
    return out;
  }, [availableDutyPackages]);

  const sheetSkillOptions = useMemo(() => {
    const out: Array<{ key: string; label: string; level: number }> = [];
    for (const sk of derived.skillsComputed) {
      out.push({
        key: `skill:${sk.id}`,
        label: `${sk.name || 'Unnamed Skill'} (${sk.attr} · Lvl ${sk.effectiveLevel})`,
        level: sk.effectiveLevel,
      });
      for (const sec of sk.secondaryComputed) {
        out.push({
          key: `sec:${sk.id}:${sec.id}`,
          label: `${sk.name} → ${sec.name} (Lvl ${sec.totalLevel})`,
          level: sec.totalLevel,
        });
        for (const ter of sec.tertiaryComputed) {
          out.push({
            key: `ter:${sk.id}:${sec.id}:${ter.id}`,
            label: `${sk.name} → ${sec.name} → ${ter.name} (Lvl ${ter.totalLevel})`,
            level: ter.totalLevel,
          });
        }
      }
    }
    return out;
  }, [derived.skillsComputed]);

  const resolvePowerRollTarget = (
    pwr: CharPowerEntry,
    fallbackAttrKey: CharAttrKey,
    fallbackLevel: number
  ): { skillKey: string; level: number; boundLabel?: string } => {
    const preferredKey = pwr.combatSkillKey || pwr.castingSkillKey;
    if (preferredKey) {
      const found = sheetSkillOptions.find((s) => s.key === preferredKey);
      if (found) {
        return {
          skillKey: found.key,
          level: found.level,
          boundLabel: found.label,
        };
      }
    }
    return {
      skillKey: `attr:${fallbackAttrKey}`,
      level: fallbackLevel,
    };
  };

  const physLimits = useMemo(() => calcPhysicalLimits(character, derived), [character, derived]);
  const calcResults = useMemo(
    () => computeAllFieldCalcs(calcInputs, character, derived),
    [calcInputs, character, derived]
  );

  const isActiveInCloud = Boolean(
    activeRecordId && savedCharacters.some((c) => c.id === activeRecordId && c.storage === 'cloud')
  );

  const upd = <K extends keyof CorpsCharacter>(key: K, val: CorpsCharacter[K]) =>
    setCharacter((prev) => ({ ...prev, [key]: val }));

  const compareTraitsByCol = (
    a: CharAdvDisad,
    b: CharAdvDisad,
    col: 'name' | 'ap' | 'sp',
    dir: 'asc' | 'desc'
  ) => {
    const mul = dir === 'asc' ? 1 : -1;
    if (col === 'name') return (a.name || '').localeCompare(b.name || '') * mul;
    if (col === 'ap') return ((Number(a.ap) || 0) - (Number(b.ap) || 0)) * mul;
    return ((Number(a.sp) || 0) - (Number(b.sp) || 0)) * mul;
  };

  const applyTraitSortPreservingPinned = (
    list: CharAdvDisad[],
    sort: { col: 'name' | 'ap' | 'sp'; dir: 'asc' | 'desc' } | null
  ): CharAdvDisad[] => {
    const pinned = list.filter((x) => x.pinned);
    const unlocked = list.filter((x) => !x.pinned);
    if (sort) {
      unlocked.sort((a, b) => compareTraitsByCol(a, b, sort.col, sort.dir));
    }
    return [...pinned, ...unlocked];
  };

  const sortTraitsBy = (col: 'name' | 'ap' | 'sp') => {
    const nextDir: 'asc' | 'desc' =
      traitSort && traitSort.col === col && traitSort.dir === 'asc' ? 'desc' : 'asc';
    const nextSort = { col, dir: nextDir };
    setTraitSort(nextSort);
    setCharacter((prev) => ({
      ...prev,
      advDisads: applyTraitSortPreservingPinned(prev.advDisads, nextSort),
    }));
  };

  const togglePinTrait = (id: string) => {
    setCharacter((prev) => {
      const target = prev.advDisads.find((x) => x.id === id);
      if (!target) return prev;
      const nextPinned = !target.pinned;
      const others = prev.advDisads.filter((x) => x.id !== id);
      const pinnedOthers = others.filter((x) => x.pinned);
      const unlockedOthers = others.filter((x) => !x.pinned);
      const updatedTarget: CharAdvDisad = { ...target, pinned: nextPinned || undefined };
      const nextList = nextPinned
        ? [...pinnedOthers, updatedTarget, ...unlockedOthers]
        : applyTraitSortPreservingPinned([...pinnedOthers, ...unlockedOthers, updatedTarget], traitSort);
      return { ...prev, advDisads: nextList };
    });
  };

  const reorderTraitRows = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setCharacter((prev) => {
      const fromItem = prev.advDisads.find((x) => x.id === fromId);
      const toItem = prev.advDisads.find((x) => x.id === toId);
      if (!fromItem || !toItem) return prev;
      const pinned = prev.advDisads.filter((x) => x.pinned);
      const unlocked = prev.advDisads.filter((x) => !x.pinned);
      if (fromItem.pinned) {
        // Reorder within pinned top zone (preserve active auto-sort for unlocked items below!)
        const fi = pinned.findIndex((x) => x.id === fromId);
        const ti = toItem.pinned ? pinned.findIndex((x) => x.id === toId) : pinned.length - 1;
        if (fi < 0 || ti < 0 || fi === ti) return prev;
        const [moved] = pinned.splice(fi, 1);
        pinned.splice(ti, 0, moved);
        return { ...prev, advDisads: [...pinned, ...unlocked] };
      }
      // Unlocked item reordered manually inside unlocked zone
      setTraitSort(null);
      const fi = unlocked.findIndex((x) => x.id === fromId);
      const ti = toItem.pinned ? 0 : unlocked.findIndex((x) => x.id === toId);
      if (fi < 0 || ti < 0 || fi === ti) return prev;
      const [moved] = unlocked.splice(fi, 1);
      unlocked.splice(ti, 0, moved);
      return { ...prev, advDisads: [...pinned, ...unlocked] };
    });
  };

  const buildSkillSpMaps = () => {
    const spMap = new Map<string, number>();
    const secSpMap = new Map<string, number>();
    const terSpMap = new Map<string, number>();
    for (const sk of derived.skillsComputed) {
      spMap.set(sk.id, sk.cost);
      for (const sec of sk.secondaryComputed) {
        secSpMap.set(`${sk.id}:${sec.id}`, sec.cost);
        for (const ter of sec.tertiaryComputed) {
          terSpMap.set(`${sk.id}:${sec.id}:${ter.id}`, ter.cost);
        }
      }
    }
    return { spMap, secSpMap, terSpMap };
  };

  const applySkillSortPreservingPinned = (
    list: CharSkill[],
    sort: { col: 'name' | 'attr' | 'level' | 'diff' | 'sp' | 'misc' | 'exp'; dir: 'asc' | 'desc' } | null
  ): CharSkill[] => {
    const pinned = list.filter((x) => x.pinned);
    const unlocked = list.filter((x) => !x.pinned);
    if (!sort) return [...pinned, ...unlocked];
    const { col, dir } = sort;
    const mul = dir === 'asc' ? 1 : -1;
    const { spMap, secSpMap, terSpMap } = buildSkillSpMaps();
    const sortedUnlocked = unlocked
      .map((sk) => ({
        ...sk,
        secondary: [...(sk.secondary || [])]
          .map((sec) => ({
            ...sec,
            tertiary: [...(sec.tertiary || [])].sort((a, b) => {
              if (col === 'name') return (a.name || '').localeCompare(b.name || '') * mul;
              if (col === 'level') return ((Number(a.level) || 0) - (Number(b.level) || 0)) * mul;
              if (col === 'diff') return ((Number(a.costShift) || 0) - (Number(b.costShift) || 0)) * mul;
              if (col === 'sp') {
                return (
                  ((terSpMap.get(`${sk.id}:${sec.id}:${a.id}`) ?? 0) -
                    (terSpMap.get(`${sk.id}:${sec.id}:${b.id}`) ?? 0)) *
                  mul
                );
              }
              if (col === 'misc') return ((Number(a.misc) || 0) - (Number(b.misc) || 0)) * mul;
              if (col === 'exp') return ((Number(a.exp) || 0) - (Number(b.exp) || 0)) * mul;
              return 0;
            }),
          }))
          .sort((a, b) => {
            if (col === 'name') return (a.name || '').localeCompare(b.name || '') * mul;
            if (col === 'level') return ((Number(a.level) || 0) - (Number(b.level) || 0)) * mul;
            if (col === 'diff') return ((Number(a.costShift) || 0) - (Number(b.costShift) || 0)) * mul;
            if (col === 'sp') {
              return ((secSpMap.get(`${sk.id}:${a.id}`) ?? 0) - (secSpMap.get(`${sk.id}:${b.id}`) ?? 0)) * mul;
            }
            if (col === 'misc') return ((Number(a.misc) || 0) - (Number(b.misc) || 0)) * mul;
            if (col === 'exp') return ((Number(a.exp) || 0) - (Number(b.exp) || 0)) * mul;
            return 0;
          }),
      }))
      .sort((a, b) => {
        if (col === 'name') return (a.name || '').localeCompare(b.name || '') * mul;
        if (col === 'attr') return (a.attr || '').localeCompare(b.attr || '') * mul;
        if (col === 'level') return ((Number(a.level) || 0) - (Number(b.level) || 0)) * mul;
        if (col === 'diff') return ((Number(a.costShift) || 0) - (Number(b.costShift) || 0)) * mul;
        if (col === 'sp') return ((spMap.get(a.id) ?? 0) - (spMap.get(b.id) ?? 0)) * mul;
        if (col === 'misc') return ((Number(a.misc) || 0) - (Number(b.misc) || 0)) * mul;
        return ((Number(a.exp) || 0) - (Number(b.exp) || 0)) * mul;
      });
    return [...pinned, ...sortedUnlocked];
  };

  const sortSkillsBy = (col: 'name' | 'attr' | 'level' | 'diff' | 'sp' | 'misc' | 'exp') => {
    const nextDir: 'asc' | 'desc' =
      skillSort && skillSort.col === col && skillSort.dir === 'asc' ? 'desc' : 'asc';
    const nextSort = { col, dir: nextDir };
    setSkillSort(nextSort);
    setCharacter((prev) => ({
      ...prev,
      skills: applySkillSortPreservingPinned(prev.skills, nextSort),
    }));
  };

  const togglePinSkill = (id: string) => {
    setCharacter((prev) => {
      const target = prev.skills.find((x) => x.id === id);
      if (!target) return prev;
      const nextPinned = !target.pinned;
      const others = prev.skills.filter((x) => x.id !== id);
      const pinnedOthers = others.filter((x) => x.pinned);
      const unlockedOthers = others.filter((x) => !x.pinned);
      const updatedTarget: CharSkill = { ...target, pinned: nextPinned || undefined };
      const nextList = nextPinned
        ? [...pinnedOthers, updatedTarget, ...unlockedOthers]
        : applySkillSortPreservingPinned([...pinnedOthers, ...unlockedOthers, updatedTarget], skillSort);
      return { ...prev, skills: nextList };
    });
  };

  const reorderPrimarySkill = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setCharacter((prev) => {
      const fromItem = prev.skills.find((x) => x.id === fromId);
      const toItem = prev.skills.find((x) => x.id === toId);
      if (!fromItem || !toItem) return prev;
      const pinned = prev.skills.filter((x) => x.pinned);
      const unlocked = prev.skills.filter((x) => !x.pinned);
      if (fromItem.pinned) {
        // Reorder within pinned top zone (keep active auto-sort for unlocked skills below!)
        const fi = pinned.findIndex((x) => x.id === fromId);
        const ti = toItem.pinned ? pinned.findIndex((x) => x.id === toId) : pinned.length - 1;
        if (fi < 0 || ti < 0 || fi === ti) return prev;
        const [moved] = pinned.splice(fi, 1);
        pinned.splice(ti, 0, moved);
        return { ...prev, skills: [...pinned, ...unlocked] };
      }
      // Unlocked skill reordered manually inside unlocked zone
      setSkillSort(null);
      const fi = unlocked.findIndex((x) => x.id === fromId);
      const ti = toItem.pinned ? 0 : unlocked.findIndex((x) => x.id === toId);
      if (fi < 0 || ti < 0 || fi === ti) return prev;
      const [moved] = unlocked.splice(fi, 1);
      unlocked.splice(ti, 0, moved);
      return { ...prev, skills: [...pinned, ...unlocked] };
    });
  };

  const reorderSecondarySkill = (parentId: string, fromId: string, toId: string) => {
    if (fromId === toId) return;
    setSkillSort(null);
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) => {
        if (sk.id !== parentId) return sk;
        const arr = [...(sk.secondary || [])];
        const fi = arr.findIndex((x) => x.id === fromId);
        const ti = arr.findIndex((x) => x.id === toId);
        if (fi < 0 || ti < 0) return sk;
        const [moved] = arr.splice(fi, 1);
        arr.splice(ti, 0, moved);
        return { ...sk, secondary: arr };
      }),
    }));
  };

  const reorderTertiarySkill = (parentId: string, secId: string, fromId: string, toId: string) => {
    if (fromId === toId) return;
    setSkillSort(null);
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) => {
        if (sk.id !== parentId) return sk;
        return {
          ...sk,
          secondary: (sk.secondary || []).map((sec) => {
            if (sec.id !== secId) return sec;
            const arr = [...(sec.tertiary || [])];
            const fi = arr.findIndex((x) => x.id === fromId);
            const ti = arr.findIndex((x) => x.id === toId);
            if (fi < 0 || ti < 0) return sec;
            const [moved] = arr.splice(fi, 1);
            arr.splice(ti, 0, moved);
            return { ...sec, tertiary: arr };
          }),
        };
      }),
    }));
  };

  const updAttr = (k: CharAttrKey, val: number) =>
    setCharacter((prev) => {
      const nextVal = Math.max(0, val);
      const nextAttrs = { ...prev.attrs, [k]: nextVal };
      if (k === 'STR' && !prev.weightDetachedFromStr && !prev.weightManualOverride) {
        const strTraitDelta = derived.effectiveAttrs.STR - prev.attrs.STR;
        const nextEffStr = Math.max(1, nextVal + strTraitDelta);
        const nextWeight = Math.round(nextEffStr * 15 * sizeMassMultiplier(derived.sizeLevel) * 100) / 100;
        return {
          ...prev,
          attrs: nextAttrs,
          weightKg: nextWeight,
        };
      }
      return {
        ...prev,
        attrs: nextAttrs,
      };
    });

  const updAttrCostMod = (k: CharAttrKey, nextMod: TraitCostMod) =>
    setCharacter((prev) => ({
      ...prev,
      attrCostMods: {
        ...(prev.attrCostMods || {}),
        [k]: nextMod,
      },
    }));

  const resolvedQuickEquipKey = useMemo(() => {
    if (quickEquipKey) {
      if (quickEquipKey.startsWith('build:')) {
        const id = quickEquipKey.slice(6);
        if (nonPowerBuilds.some((b) => b.id === id)) return quickEquipKey;
      } else if (quickEquipKey.startsWith('core:')) {
        const id = quickEquipKey.slice(5);
        if (CORPS_CORE_ITEMS.some((c) => c.id === id)) return quickEquipKey;
      }
    }
    if (nonPowerBuilds.length > 0) return `build:${nonPowerBuilds[0].id}`;
    if (CORPS_CORE_ITEMS.length > 0) return `core:${CORPS_CORE_ITEMS[0].id}`;
    return '';
  }, [quickEquipKey, nonPowerBuilds]);

  const handleQuickAddEquipment = (equipNow: boolean) => {
    if (isLocked || !resolvedQuickEquipKey) return;
    if (resolvedQuickEquipKey.startsWith('build:')) {
      const id = resolvedQuickEquipKey.slice(6);
      const b = nonPowerBuilds.find((x) => x.id === id);
      if (!b) return;
      const item = savedBuildToEquipment(b, equipNow, 'free');
      setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, item] }));
      announce(`${equipNow ? 'Equipped' : 'Added to Locker'}: ${b.name}`);
    } else if (resolvedQuickEquipKey.startsWith('core:')) {
      const id = resolvedQuickEquipKey.slice(5);
      const ci = CORPS_CORE_ITEMS.find((x) => x.id === id);
      if (!ci) return;
      const item = coreItemToEquipment(ci, equipNow, 'free', false);
      setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, item] }));
      announce(`${equipNow ? 'Equipped' : 'Added to Locker'}: ${ci.name}`);
    }
  };

  const updHitLoc = (loc: HitLocKey, field: 'nl' | 'lt' | 'imp' | 'modSoak' | 'modBt', val: number) =>
    setCharacter((prev) => {
      const cur = prev.hitLocs[loc] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      const normalized = normalizeManualHitLocEdit(cur, field, val, loc);
      if (field === 'lt' && normalized.lt <= 0) {
        normalized.ltHealProgress = 0;
        normalized.brokenBone = false;
      }
      return {
        ...prev,
        hitLocs: {
          ...prev.hitLocs,
          [loc]: normalized,
        },
      };
    });

  const toggleHitLocBroken = (loc: HitLocKey) => {
    const locMeta = HIT_LOCATION_META.find((m) => m.key === loc);
    const label = locMeta ? locMeta.label : loc;
    const curRow = derived.hitLocRows.find((r) => r.key === loc);
    const nextVal = !(curRow?.brokenBone ?? false);
    if (nextVal && (curRow?.lt ?? 0) <= 0) {
      announce(`${label}: cannot mark as Broken Bone with 0 Lethal damage.`);
      return;
    }
    setCharacter((prev) => {
      const cur = prev.hitLocs[loc] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      if (nextVal && (cur.lt || 0) <= 0) return prev;
      return {
        ...prev,
        hitLocs: {
          ...prev.hitLocs,
          [loc]: {
            ...cur,
            brokenBone: nextVal,
            ...(nextVal ? {} : { ltHealProgress: 0 }),
          },
        },
      };
    });
    announce(nextVal ? `${label}: marked as Broken Bone (4 HLT/LT to heal).` : `${label}: cleared Broken Bone tag.`);
  };

  const handleApplyQuickHit = (locKey: HitLocKey) => {
    const locRow = derived.hitLocRows.find((r) => r.key === locKey);
    const soak = locRow?.soak ?? 0;
    const bt = locRow?.bt ?? 0;
    const curLoc = character.hitLocs[locKey] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };

    // Detect Toughness / Frailness multiplier & Pain Tolerance NL ignore (Basic pp. 24-26, 48; Exp p. 3)
    const { toughnessMult: toughMult, painToleranceIgnore: painIgnore } = parseToughnessAndPainTraits(
      character.advDisads,
      derived.attrApt.WIL
    );

    const res = applyCorpsHitToLocation(curLoc, locKey, {
      rawDv: quickHitDv,
      isLethal: quickHitMode !== 'nl',
      damageMode: quickHitMode === 'lt' ? 'lethal' : quickHitMode === 'nl' ? 'non_lethal' : 'combination',
      ammoMode: quickHitAmmo,
      soak,
      bt,
      toughnessMult: toughMult,
      painToleranceIgnore: painIgnore,
    });
    setCharacter((prev) => {
      const locMetaLabel = (HIT_LOCATION_META.find((m) => m.key === locKey)?.label || locKey).toLowerCase();
      const existingBleeders = Array.isArray(prev.bleedingWounds) ? prev.bleedingWounds : [];
      const updatedBleeders = prev.disableAutoDamageEffects
        ? existingBleeders
        : existingBleeders.map((w) => {
            if (
              w.status === 'bandaged' &&
              (res.addedNl > 0 || res.addedLt > 0) &&
              w.location.toLowerCase().includes(locMetaLabel.split(' ')[0])
            ) {
              return { ...w, status: 'bleeding' as const };
            }
            return w;
          });
      return {
        ...prev,
        hitLocs: {
          ...prev.hitLocs,
          [locKey]: res.next,
        },
        bleedingWounds: updatedBleeders,
      };
    });
    const lbl = HIT_LOCATION_META.find((m) => m.key === locKey)?.label || locKey;
    announce(`${lbl}: ${res.summary}`);
    setQuickHitLoc(null);
  };

  const handleEndTurnShock = () => {
    setCharacter((prev) => {
      const nextLocs = { ...prev.hitLocs };
      (Object.keys(nextLocs) as HitLocKey[]).forEach((k) => {
        const cur = nextLocs[k];
        if (cur && (cur.turnShock || 0) > 0) {
          nextLocs[k] = { ...cur, turnShock: 0 };
        }
      });
      return { ...prev, hitLocs: nextLocs };
    });
    announce('End of turn: temporary blunt shock impairment cleared.');
  };

  const sheetUndoCheckpoints = useSheetUndoAndCheckpoints<CorpsCharacter>({
    sheetKey: `corps:${activeTab.recordId || activeTab.tabId}`,
    currentData: character,
    onRestoreData: (next) => setCharacter(() => next),
    summarize: (ch) => {
      const nl = (Object.keys(ch.hitLocs) as HitLocKey[]).reduce((s, k) => s + (ch.hitLocs[k]?.nl || 0), 0);
      const lt = (Object.keys(ch.hitLocs) as HitLocKey[]).reduce((s, k) => s + (ch.hitLocs[k]?.lt || 0), 0);
      return `NL ${nl} · LT ${lt} · Ex ${ch.exertionUsed || 0} · ${ch.skills.length} skills · ${ch.equipment.length} gear`;
    },
    onNotify: announce,
    disabled: isLocked,
  });

  const HLT_RECOVERY_PRESETS: { id: string; label: string; mod: number; dailyCostCr: number }[] = [
    { id: 'intensive_care', label: 'Intensive Care / Life Support (+6 · 10,000Cr/d)', mod: 6, dailyCostCr: 10000 },
    { id: 'hospital', label: 'Hospital, Total Rest (+4 · 1,000Cr/d)', mod: 4, dailyCostCr: 1000 },
    { id: 'outpatient', label: 'Outpatient Care, Rest (+2 · 100Cr/d)', mod: 2, dailyCostCr: 100 },
    { id: 'standard', label: 'Basic First Aid, Light Activity (+0)', mod: 0, dailyCostCr: 0 },
    { id: 'poor', label: 'Poor Care, Medium Activity (−2)', mod: -2, dailyCostCr: 0 },
    { id: 'ext_poor', label: 'Ext. Poor Care, Heavy Activity (−4)', mod: -4, dailyCostCr: 0 },
  ];

  const corpsRecClock = character.recoveryClock || {
    elapsedHours: 0,
    carryNlHours: 0,
    carryLtDays: 0,
    hltMod: 0,
    hltModPreset: 'standard',
  };
  const corpsHltMod = Math.round(Number(corpsRecClock.hltMod) || 0);
  const largestSingleLethalImp = (Object.keys(character.hitLocs) as HitLocKey[]).reduce((max, k) => {
    const loc = character.hitLocs[k];
    if (!loc || (loc.lt || 0) <= 0) return max;
    const locMod = getHitLocImpMod(k);
    const impVal =
      loc.maxLethalImp && loc.maxLethalImp > 0
        ? Math.min(10, Math.round(loc.maxLethalImp))
        : Math.max(1, Math.min(10, Math.round((loc.lt || 0) + locMod)));
    return Math.max(max, impVal);
  }, 0);
  // CORPS p. 51: Positive bonus to HLT cannot exceed the largest single lethal impairment.
  const corpsLtHltModCapped =
    corpsHltMod > 0 ? Math.min(corpsHltMod, largestSingleLethalImp) : corpsHltMod;
  const corpsLtBonusIsCapped = corpsHltMod > 0 && corpsHltMod > largestSingleLethalImp;
  const corpsBaseRecHlt = Math.round(derived.recoveryHlt);
  const corpsEffRecHltExRaw = corpsBaseRecHlt + corpsHltMod;
  const corpsEffRecHltEx = Math.max(1, corpsEffRecHltExRaw);
  const corpsEffRecHltNlRaw = corpsBaseRecHlt + corpsHltMod;
  const corpsEffRecHltNl = Math.max(1, corpsEffRecHltNlRaw);
  const corpsEffRecHltLtRaw = corpsBaseRecHlt + corpsLtHltModCapped;
  const corpsEffRecHltLt = Math.max(1, corpsEffRecHltLtRaw);
  const corpsTotalNlDmg = (Object.keys(character.hitLocs) as HitLocKey[]).reduce(
    (sum, k) => sum + Math.max(0, character.hitLocs[k]?.nl || 0),
    0
  );
  const corpsTotalLtDmg = (Object.keys(character.hitLocs) as HitLocKey[]).reduce(
    (sum, k) => sum + Math.max(0, character.hitLocs[k]?.lt || 0),
    0
  );

  const fmtRecNum = (v: number, maxDec = 2) => {
    const fixed = Number(v.toFixed(maxDec));
    return String(fixed);
  };
  const roundRecFloat = (v: number) => Math.round(Math.max(0, v) * 1e6) / 1e6;

  const corpsExProgress =
    corpsRecClock.exHealProgress ?? Math.max(0, (corpsRecClock.carryExHours || 0) * corpsEffRecHltEx);
  const corpsNlProgress =
    corpsRecClock.nlHealProgress ?? Math.max(0, (corpsRecClock.carryNlHours || 0) * (corpsEffRecHltNl / 24));
  const corpsLtProgress =
    corpsRecClock.ltHealProgress ?? Math.max(0, (corpsRecClock.carryLtDays || 0) * (corpsEffRecHltLt / 30));

  const formatRateMinutes = (min: number) => `${fmtRecNum(min, min >= 10 ? 1 : 2)}m`;
  const formatRateHours = (hrs: number) =>
    hrs < 1 ? formatRateMinutes(hrs * 60) : `${fmtRecNum(hrs, 2)}h`;
  const formatRateDays = (days: number) => `${fmtRecNum(days, 2)}d`;

  const formatCorpsElapsed = (hrs: number) => {
    const safeHrs = Math.max(0, hrs);
    if (safeHrs === 0) return '0h';
    if (safeHrs < 1) {
      return `${fmtRecNum(safeHrs * 60, 1)}m`;
    }
    const totalDays = safeHrs / 24;
    if (totalDays >= 1) {
      const wholeDays = Math.floor(safeHrs / 24 + 1e-6);
      const remHrs = safeHrs - wholeDays * 24;
      if (remHrs < 1e-3) return `${wholeDays}d`;
      if (Math.abs(remHrs - Math.round(remHrs)) < 1e-2 && Math.round(remHrs) > 0 && Math.round(remHrs) < 24) {
        return `${wholeDays}d ${Math.round(remHrs)}h`;
      }
      return `${fmtRecNum(totalDays, 2)}d`;
    }
    const wholeHrs = Math.floor(safeHrs + 1e-6);
    const remMins = (safeHrs - wholeHrs) * 60;
    if (remMins < 0.05) return `${wholeHrs}h`;
    return `${wholeHrs}h ${Math.round(remMins)}m`;
  };

  const customRestNum = Number(customRestAmount);
  const customRestValid = Number.isFinite(customRestNum) && customRestNum > 0;
  const customRestHours = customRestValid
    ? customRestUnit === 'min'
      ? customRestNum / 60
      : customRestUnit === 'day'
        ? customRestNum * 24
        : customRestNum
    : 0;

  const activeCarePreset = HLT_RECOVERY_PRESETS.find((p) => p.id === corpsRecClock.hltModPreset);
  const corpsDailyCareCostCr = activeCarePreset?.dailyCostCr ?? 0;
  const corpsAccruedCareCostCr = Math.max(0, Math.round(Number(corpsRecClock.careCostAccruedCr) || 0));

  const updateCorpsRecoveryMod = (mod: number, presetId?: string) => {
    setCharacter((prev) => {
      const cur = prev.recoveryClock || {
        elapsedHours: 0,
        carryNlHours: 0,
        carryLtDays: 0,
        hltMod: 0,
        hltModPreset: 'standard',
      };
      return {
        ...prev,
        recoveryClock: {
          ...cur,
          hltMod: Math.max(-10, Math.min(10, Math.round(mod))),
          hltModPreset: presetId ?? 'custom',
        },
      };
    });
  };

  const handleResetCorpsRecoveryClock = () => {
    setCharacter((prev) => {
      const cur = prev.recoveryClock || {
        elapsedHours: 0,
        carryNlHours: 0,
        carryLtDays: 0,
        hltMod: 0,
        hltModPreset: 'standard',
      };
      return {
        ...prev,
        recoveryClock: {
          ...cur,
          elapsedHours: 0,
          carryNlHours: 0,
          carryLtDays: 0,
          carryExHours: 0,
          exHealProgress: 0,
          nlHealProgress: 0,
          ltHealProgress: 0,
          careCostAccruedCr: 0,
        },
      };
    });
    announce('Recovery timer reset to 0h (all injuries and HLT recovery modifier kept).');
  };

  const handleBillCareCostToBank = () => {
    if (corpsAccruedCareCostCr <= 0) return;
    const cost = corpsAccruedCareCostCr;
    const presetLabel = activeCarePreset?.label || 'Medical Care';
    const entry: CharJournalEntry = {
      id: makeSafeId('jrn'),
      date: new Date().toISOString().slice(0, 10),
      title: `Medical Care (${presetLabel.split(' (')[0]})`,
      notes: `Recovery clock: ${formatCorpsElapsed(corpsRecClock.elapsedHours)}`,
      apDelta: 0,
      spDelta: 0,
      aspDelta: 0,
      bankDelta: -cost,
      incomeDelta: 0,
      goodsDelta: 0,
    };
    setCharacter((prev) => ({
      ...prev,
      journal: [entry, ...(prev.journal || [])],
      recoveryClock: {
        ...(prev.recoveryClock || {
          elapsedHours: 0,
          carryNlHours: 0,
          carryLtDays: 0,
          hltMod: 0,
          hltModPreset: 'standard',
        }),
        careCostAccruedCr: 0,
      },
    }));
    announce(`Billed ${cost.toLocaleString()} Cr for medical care to Bank & logged in Journal.`);
  };

  const handleApplyCorpsWorsening = (mode: '1pt' | '30days') => {
    if (corpsEffRecHltLtRaw >= 0) return;
    const lossRate = Math.abs(corpsEffRecHltLtRaw);
    const addPts = mode === '1pt' ? 1 : lossRate;
    const addDays = mode === '1pt' ? 30 / lossRate : 30;
    const addHours = addDays * 24;
    let worsenedPts = 0;
    let nextElapsedHrs = 0;

    setCharacter((prev) => {
      const nextLocs = { ...prev.hitLocs };
      const prevClock = prev.recoveryClock || {
        elapsedHours: 0,
        carryNlHours: 0,
        carryLtDays: 0,
        hltMod: 0,
        hltModPreset: 'standard',
      };
      nextElapsedHrs = roundRecFloat((prevClock.elapsedHours || 0) + addHours);
      // CORPS p. 52: Worsening applies in reverse order of healing (largest lethal injury first)
      let rem = addPts;
      while (rem > 0) {
        let bestKey: HitLocKey | null = null;
        let bestLt = 0;
        for (const k of Object.keys(nextLocs) as HitLocKey[]) {
          const lt = Math.max(0, nextLocs[k]?.lt || 0);
          if (lt > bestLt && lt < 10) {
            bestLt = lt;
            bestKey = k;
          }
        }
        if (!bestKey) break;
        const cur = nextLocs[bestKey];
        const nextLt = Math.min(10, (cur.lt || 0) + 1);
        const curNl = Math.max(0, cur.nl || 0);
        const locMod = getHitLocImpMod(bestKey);
        const nextLtImp = Math.min(10, Math.max(1, nextLt + locMod));
        const nextImp = Math.min(10, nextLtImp + curNl);
        nextLocs[bestKey] = {
          ...cur,
          lt: nextLt,
          imp: nextImp,
          exactImp: true,
          maxLt: Math.max(cur.maxLt ?? 0, nextLt),
          maxLethalImp: Math.max(cur.maxLethalImp ?? 0, nextLtImp),
          ltHealProgress: 0,
        };
        worsenedPts++;
        rem--;
      }
      return {
        ...prev,
        hitLocs: nextLocs,
        recoveryClock: {
          ...prevClock,
          elapsedHours: nextElapsedHrs,
          ltHealProgress: 0,
        },
      };
    });
    announce(
      worsenedPts > 0
        ? `CORPS p. 52 Worsening (+${formatRateDays(addDays)}, Eff LT HLT ${corpsEffRecHltLtRaw}): +${worsenedPts} LT applied to largest lethal injury.`
        : `CORPS p. 52 Worsening (+${formatRateDays(addDays)}): no active lethal injuries below max 10 to worsen.`
    );
  };

  const applyCorpsNlBudget = (nextLocs: Record<HitLocKey, HitLocationDamage>, budget: number): number => {
    let rem = budget;
    let healed = 0;
    while (rem > 0) {
      let bestKey: HitLocKey | null = null;
      let bestNl = 0;
      for (const k of Object.keys(nextLocs) as HitLocKey[]) {
        const nl = Math.max(0, nextLocs[k]?.nl || 0);
        if (nl > bestNl) {
          bestNl = nl;
          bestKey = k;
        }
      }
      if (!bestKey || bestNl <= 0) break;
      const cur = nextLocs[bestKey];
      const nextNl = Math.max(0, (cur.nl || 0) - 1);
      const curLt = Math.max(0, cur.lt || 0);
      nextLocs[bestKey] = {
        ...cur,
        nl: nextNl,
        imp: Math.min(10, nextNl + curLt),
      };
      rem--;
      healed++;
    }
    return healed;
  };

  const applyCorpsLtCycle = (
    prev: CorpsCharacter,
    nextLocs: Record<HitLocKey, HitLocationDamage>,
    budget: number
  ): { healedLtPts: number; bankedBrokenHlt: number } => {
    let healedLtPts = 0;
    let bankedBrokenHlt = 0;
    const bleedBrokenLocs = (prev.bleedingWounds || [])
      .filter((w) => w.brokenBone)
      .map((w) => w.location.toLowerCase());
    const isLocBroken = (k: HitLocKey, ltVal: number): boolean => {
      const rawBroken = nextLocs[k]?.brokenBone;
      if (rawBroken !== undefined) return Boolean(rawBroken);
      if (k !== 'head' && k !== 'wholeBody' && ltVal > 5) return true;
      const metaLbl = (HIT_LOCATION_META.find((m) => m.key === k)?.label || k).toLowerCase().split(' (')[0];
      return bleedBrokenLocs.some((bl) => bl.includes(metaLbl));
    };
    // First clear any stale brokenBone flag on locations that already have 0 LT
    for (const k of Object.keys(nextLocs) as HitLocKey[]) {
      const cur = nextLocs[k];
      if (cur && Math.max(0, cur.lt || 0) <= 0 && (cur.brokenBone || cur.ltHealProgress)) {
        nextLocs[k] = { ...cur, brokenBone: false, ltHealProgress: 0 };
      }
    }
    let ltBudget = budget;
    while (ltBudget > 0) {
      let bestKey: HitLocKey | null = null;
      let bestLt = 0;
      let bestCost = 1;
      for (const k of Object.keys(nextLocs) as HitLocKey[]) {
        const cur = nextLocs[k];
        const lt = Math.max(0, cur?.lt || 0);
        if (lt <= 0) continue;
        const broken = isLocBroken(k, lt);
        const progress = Math.max(0, Math.min(3, Math.round(Number(cur?.ltHealProgress) || 0)));
        const needed = broken ? Math.max(1, 4 - progress) : 1;
        if (needed <= ltBudget && lt > bestLt) {
          bestLt = lt;
          bestKey = k;
          bestCost = needed;
        }
      }
      if (bestKey && bestLt > 0) {
        const cur = nextLocs[bestKey];
        const nextLt = Math.max(0, (cur.lt || 0) - 1);
        const curNl = Math.max(0, cur.nl || 0);
        const nextMaxLt = nextLt === 0 ? 0 : Math.min(cur.maxLt ?? nextLt, nextLt);
        const locMod = getHitLocImpMod(bestKey);
        const curImp = Math.max(0, Math.min(10, Math.round(cur.imp ?? (cur.lt > 0 ? Math.max(1, cur.lt + locMod) : 0))));
        const nextLtImp = nextLt === 0 ? 0 : Math.max(1, Math.min(10, Math.min(curImp - 1 - curNl, nextLt + locMod)));
        const nextImp = Math.min(10, Math.max(0, nextLtImp + curNl));
        const nextMaxLethalImp = nextLt === 0 ? 0 : Math.min(cur.maxLethalImp ?? nextLtImp, nextLtImp);
        nextLocs[bestKey] = {
          ...cur,
          lt: nextLt,
          imp: nextImp,
          exactImp: true,
          maxLt: nextMaxLt,
          maxLethalImp: nextMaxLethalImp,
          ltHealProgress: 0,
          ...(nextLt === 0 ? { brokenBone: false } : {}),
        };
        ltBudget -= bestCost;
        healedLtPts++;
        continue;
      }
      let bankKey: HitLocKey | null = null;
      let bankLt = 0;
      for (const k of Object.keys(nextLocs) as HitLocKey[]) {
        const lt = Math.max(0, nextLocs[k]?.lt || 0);
        if (lt > bankLt && isLocBroken(k, lt)) {
          bankLt = lt;
          bankKey = k;
        }
      }
      if (!bankKey) break;
      const cur = nextLocs[bankKey];
      const prevProg = Math.max(0, Math.min(3, Math.round(Number(cur.ltHealProgress) || 0)));
      nextLocs[bankKey] = { ...cur, ltHealProgress: Math.min(3, prevProg + ltBudget) };
      bankedBrokenHlt += ltBudget;
      ltBudget = 0;
    }
    return { healedLtPts, bankedBrokenHlt };
  };

  const handleHealRest = (mode: '1ex' | '1hr' | '1nl' | '1day' | '1lt' | '30days' | { customHours: number }) => {
    const EPS = 1e-6;
    const effEx = corpsEffRecHltEx;
    const effNl = corpsEffRecHltNl;
    const effLt = corpsEffRecHltLt;
    const rawEffLt = corpsEffRecHltLtRaw;

    if ((mode === '1lt' || mode === '30days') && rawEffLt <= 0) {
      announce(
        `Effective Lethal Recovery HLT is ${rawEffLt} (≤ 0) — per CORPS p. 51/52, lethal wounds cannot heal naturally and worsen until bleeding/exertion/care conditions improve.`
      );
      return;
    }

    const addHours =
      typeof mode === 'object'
        ? Math.max(0, Number(mode.customHours) || 0)
        : mode === '1ex'
          ? 1 / effEx
          : mode === '1hr'
            ? 1
            : mode === '1nl'
              ? 24 / effNl
              : mode === '1day'
                ? 24
                : mode === '1lt'
                  ? 720 / effLt
                  : 720;

    if (addHours <= 0) return;

    let healedExPts = 0;
    let healedNlPts = 0;
    let healedLtPts = 0;
    let bankedBrokenHlt = 0;
    let blockedLtWorsen = false;
    let nextElapsedHrs = 0;
    let nextExProg = 0;
    let nextNlProg = 0;
    let nextLtProg = 0;

    setCharacter((prev) => {
      const nextLocs = { ...prev.hitLocs };
      (Object.keys(nextLocs) as HitLocKey[]).forEach((k) => {
        if (nextLocs[k] && (nextLocs[k].turnShock || 0) > 0) {
          nextLocs[k] = { ...nextLocs[k], turnShock: 0 };
        }
      });
      const prevClock = prev.recoveryClock || {
        elapsedHours: 0,
        carryNlHours: 0,
        carryLtDays: 0,
        hltMod: 0,
        hltModPreset: 'standard',
      };
      nextElapsedHrs = roundRecFloat((prevClock.elapsedHours || 0) + addHours);

      let exProg = prevClock.exHealProgress ?? Math.max(0, (prevClock.carryExHours || 0) * effEx);
      let nlProg = prevClock.nlHealProgress ?? Math.max(0, (prevClock.carryNlHours || 0) * (effNl / 24));
      let ltProg = prevClock.ltHealProgress ?? Math.max(0, (prevClock.carryLtDays || 0) * (effLt / 30));

      let nextEx = Math.max(0, prev.exertionUsed || 0);
      if (nextEx > 0) {
        exProg += addHours * effEx;
        const pts = Math.min(nextEx, Math.floor(exProg + EPS));
        if (pts > 0) {
          nextEx = Math.max(0, nextEx - pts);
          healedExPts = pts;
          exProg = nextEx > 0 ? Math.max(0, exProg - pts) : 0;
        }
      } else {
        exProg = 0;
      }

      const countNl = () =>
        (Object.keys(nextLocs) as HitLocKey[]).reduce((s, k) => s + Math.max(0, nextLocs[k]?.nl || 0), 0);
      const countLt = () =>
        (Object.keys(nextLocs) as HitLocKey[]).reduce((s, k) => s + Math.max(0, nextLocs[k]?.lt || 0), 0);

      if (countNl() > 0) {
        nlProg += addHours * (effNl / 24);
        const nlBudget = Math.floor(nlProg + EPS);
        if (nlBudget > 0) {
          const healed = applyCorpsNlBudget(nextLocs, nlBudget);
          healedNlPts = healed;
          nlProg = countNl() > 0 ? Math.max(0, nlProg - nlBudget) : 0;
        }
      } else {
        nlProg = 0;
      }

      if (countLt() > 0) {
        if (rawEffLt <= 0) {
          blockedLtWorsen = true;
        } else {
          ltProg += addHours * (effLt / 720);
          const ltBudget = Math.floor(ltProg + EPS);
          if (ltBudget > 0) {
            const r = applyCorpsLtCycle(prev, nextLocs, ltBudget);
            healedLtPts = r.healedLtPts;
            bankedBrokenHlt = r.bankedBrokenHlt;
            ltProg = countLt() > 0 ? Math.max(0, ltProg - ltBudget) : 0;
          }
        }
      } else {
        ltProg = 0;
      }

      nextExProg = roundRecFloat(exProg);
      nextNlProg = roundRecFloat(nlProg);
      nextLtProg = roundRecFloat(ltProg);

      // Ensure any location at 0 LT has brokenBone & ltHealProgress cleared upon rest
      for (const k of Object.keys(nextLocs) as HitLocKey[]) {
        const cur = nextLocs[k];
        if (cur && Math.max(0, cur.lt || 0) <= 0 && (cur.brokenBone || cur.ltHealProgress)) {
          nextLocs[k] = { ...cur, brokenBone: false, ltHealProgress: 0 };
        }
      }
      const nextBleedingWounds = (prev.bleedingWounds || []).map((w) => {
        if (!w.brokenBone) return w;
        const wLocLower = (w.location || '').toLowerCase();
        const matchingMeta = HIT_LOCATION_META.find((m) =>
          wLocLower.includes(m.label.toLowerCase().split(' (')[0])
        );
        if (matchingMeta && Math.max(0, nextLocs[matchingMeta.key]?.lt || 0) <= 0) {
          return { ...w, brokenBone: false };
        }
        return w;
      });

      const nextWholeLt = Math.max(0, nextLocs.wholeBody?.lt || 0);
      const nextSurvival = prev.survivalState
        ? { ...prev.survivalState, secondWindActive: nextWholeLt > 0 ? prev.survivalState.secondWindActive : false }
        : prev.survivalState;

      const addedCareCr = corpsDailyCareCostCr > 0 ? Math.round((addHours / 24) * corpsDailyCareCostCr) : 0;
      const nextCareCostAccruedCr = Math.max(0, Math.round(Number(prevClock.careCostAccruedCr) || 0) + addedCareCr);

      return {
        ...prev,
        exertionUsed: nextEx,
        hitLocs: nextLocs,
        bleedingWounds: nextBleedingWounds,
        survivalState: nextSurvival,
        recoveryClock: {
          ...prevClock,
          elapsedHours: nextElapsedHrs,
          carryExHours: 0,
          carryNlHours: 0,
          carryLtDays: 0,
          exHealProgress: nextExProg,
          nlHealProgress: nextNlProg,
          ltHealProgress: nextLtProg,
          careCostAccruedCr: nextCareCostAccruedCr,
        },
      };
    });

    const parts: string[] = [];
    if (healedExPts > 0) parts.push(`−${healedExPts} Ex`);
    if (healedNlPts > 0) parts.push(`−${healedNlPts} NL`);
    if (healedLtPts > 0) parts.push(`−${healedLtPts} LT`);
    if (bankedBrokenHlt > 0) parts.push(`+${bankedBrokenHlt}/4 broken-bone`);
    if (parts.length === 0) {
      const progBits: string[] = [];
      if (nextExProg > 0) progBits.push(`Ex ${Math.round(nextExProg * 100)}%`);
      if (nextNlProg > 0) progBits.push(`NL ${Math.round(nextNlProg * 100)}%`);
      if (nextLtProg > 0) progBits.push(`LT ${Math.round(nextLtProg * 100)}%`);
      parts.push(progBits.length ? `progress: ${progBits.join(', ')}` : 'no injuries to heal');
    }
    if (blockedLtWorsen) parts.push('LT healing blocked (Eff HLT ≤ 0)');

    const modTag = corpsHltMod !== 0 ? ` · HLT mod ${corpsHltMod > 0 ? `+${corpsHltMod}` : corpsHltMod}` : '';
    const capTag = corpsLtBonusIsCapped ? ` (LT capped at +${corpsLtHltModCapped})` : '';
    announce(
      `Rested +${formatCorpsElapsed(addHours)} (total ${formatCorpsElapsed(nextElapsedHrs)}${modTag}${capTag}): ${parts.join(' · ')}.`
    );
  };

  const corpsDamageTargets = useMemo(() => {
    const out: {
      key: string;
      name: string;
      kind: 'party' | 'saved';
      ownerId?: string;
      ownerName?: string;
      charId: string;
      recordId?: string;
      ch: CorpsCharacter;
    }[] = [];
    const seen = new Set<string>();
    for (const t of parsedPartyTeammates) {
      if (!t.ch || !('hitLocs' in t.ch) || !('stats' in t.ch)) continue;
      if (user?.uid && t.snap.ownerId === user.uid) continue;
      const k = `party:${t.snap.id}`;
      seen.add(t.snap.parentId || t.snap.id);
      out.push({
        key: k,
        name: t.ch.name || t.snap.name || 'Teammate',
        kind: 'party',
        ownerId: t.snap.ownerId,
        ownerName: t.snap.ownerName,
        charId: t.snap.parentId || t.snap.id,
        ch: t.ch,
      });
    }
    for (const rec of savedCharacters) {
      if (rec.id === activeRecordId || seen.has(rec.id)) continue;
      try {
        const parsed = JSON.parse(rec.payloadJson);
        if (!parsed || typeof parsed !== 'object' || !('hitLocs' in parsed) || !('stats' in parsed)) continue;
        out.push({
          key: `saved:${rec.id}`,
          name: parsed.name || rec.name || 'Saved Character',
          kind: 'saved',
          charId: rec.id,
          recordId: rec.id,
          ch: parsed as CorpsCharacter,
        });
      } catch {
        // skip invalid record
      }
    }
    return out;
  }, [parsedPartyTeammates, savedCharacters, activeRecordId, user?.uid]);

  const selectedDealTarget = useMemo(
    () => corpsDamageTargets.find((t) => t.key === dealTargetKey) || null,
    [corpsDamageTargets, dealTargetKey]
  );

  const dealPreview = useMemo(() => {
    const locMeta = HIT_LOCATION_META.find((m) => m.key === dealLocKey);
    const dmgMode = dealMode === 'lt' ? 'lethal' : dealMode === 'nl' ? 'non_lethal' : 'combination';
    if (selectedDealTarget) {
      const td = calcCharacter(selectedDealTarget.ch);
      const tRow = td.hitLocRows.find((r) => r.key === dealLocKey);
      const curLoc = selectedDealTarget.ch.hitLocs[dealLocKey] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      const { toughnessMult, painToleranceIgnore } = parseToughnessAndPainTraits(
        selectedDealTarget.ch.advDisads || [],
        td.attrApt.WIL
      );
      const res = applyCorpsHitToLocation(curLoc, dealLocKey, {
        rawDv: dealDv,
        isLethal: dealMode !== 'nl',
        damageMode: dmgMode,
        ammoMode: dealAmmo,
        soak: tRow?.soak ?? 0,
        bt: tRow?.bt ?? 0,
        toughnessMult,
        painToleranceIgnore,
      });
      return { res, soak: tRow?.soak ?? 0, bt: tRow?.bt ?? 0, locLabel: locMeta?.label || dealLocKey };
    }
    const res = applyCorpsHitToLocation(
      { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 },
      dealLocKey,
      {
        rawDv: dealDv,
        isLethal: dealMode !== 'nl',
        damageMode: dmgMode,
        ammoMode: dealAmmo,
        soak: dealCustomSoak,
        bt: dealCustomBt,
        toughnessMult: 1,
        painToleranceIgnore: 0,
      }
    );
    return { res, soak: dealCustomSoak, bt: dealCustomBt, locLabel: locMeta?.label || dealLocKey };
  }, [selectedDealTarget, dealLocKey, dealDv, dealMode, dealAmmo, dealCustomSoak, dealCustomBt]);

  const handleApplyCorpsDealDamage = async () => {
    const dmgMode = dealMode === 'lt' ? 'lethal' : dealMode === 'nl' ? 'non_lethal' : 'combination';
    const targetName = selectedDealTarget ? selectedDealTarget.name : dealCustomName.trim() || 'Target NPC';
    const summaryLine = `${character.name || 'Attacker'} → ${targetName} (${dealPreview.locLabel}, DV ${dealDv} ${dealMode.toUpperCase()}${dealAmmo !== 'normal' ? ` ${dealAmmo.toUpperCase()}` : ''}): ${dealPreview.res.summary}`;

    if (selectedDealTarget?.kind === 'party') {
      if (!activePartyCode || !onSendPartyDamageRequest || !selectedDealTarget.ownerId) {
        announce('Join a party and sign in to send damage requests to teammates.');
        return;
      }
      await onSendPartyDamageRequest({
        partyCode: activePartyCode,
        targetUid: selectedDealTarget.ownerId,
        targetCharId: selectedDealTarget.charId,
        targetCharName: selectedDealTarget.name,
        sourceCharId: activeRecordId || character.name || 'attacker',
        sourceCharName: character.name || 'Attacker',
        weaponName: dealWeaponLabel.trim() || 'Attack',
        locKey: dealLocKey,
        locLabel: dealPreview.locLabel,
        rawDv: dealDv,
        damageMode: dmgMode,
        ammoMode: dealAmmo,
        summaryLine,
      });
      setDealRecentLog((prev) => [`[SENT] ${summaryLine}`, ...prev].slice(0, 8));
      return;
    }

    if (selectedDealTarget?.kind === 'saved' && selectedDealTarget.recordId && onApplyDamageToSavedCharacter) {
      const updated: CorpsCharacter = {
        ...selectedDealTarget.ch,
        hitLocs: {
          ...selectedDealTarget.ch.hitLocs,
          [dealLocKey]: dealPreview.res.next,
        },
      };
      await onApplyDamageToSavedCharacter(selectedDealTarget.recordId, updated);
      setDealRecentLog((prev) => [`[APPLIED] ${summaryLine}`, ...prev].slice(0, 8));
      announce(`Applied damage to ${targetName}: ${dealPreview.res.summary}`);
      return;
    }

    setDealRecentLog((prev) => [`[LOGGED] ${summaryLine}`, ...prev].slice(0, 8));
    announce(`Logged hit vs ${targetName}: ${dealPreview.res.summary}`);
  };

  // CORPS Basic p. 84: Second Wind — resets Exertion to 0 at the cost of +1 Lethal & +1 Impairment (Whole Body); cannot repeat until healed
  const handleSecondWind = () => {
    setCharacter((prev) => {
      const curWb = prev.hitLocs.wholeBody || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      const nextLt = Math.min(10, Math.max(0, Math.round(curWb.lt || 0)) + 1);
      const nextNl = Math.min(Math.max(0, Math.round(curWb.nl || 0)), 10 - nextLt);
      const nextSurv: SurvivalTrackerState = {
        daysNoFood: prev.survivalState?.daysNoFood ?? 0,
        halfRations: prev.survivalState?.halfRations ?? false,
        restingFood: prev.survivalState?.restingFood ?? false,
        hoursNoWater: prev.survivalState?.hoursNoWater ?? 0,
        hotHumidWater: prev.survivalState?.hotHumidWater ?? false,
        daysSleepMissed: prev.survivalState?.daysSleepMissed,
        hoursSleepMissed: prev.survivalState?.hoursSleepMissed ?? 0,
        poorSleepConditions: prev.survivalState?.poorSleepConditions ?? false,
        secondWindActive: true,
      };
      return {
        ...prev,
        exertionUsed: 0,
        hitLocs: {
          ...prev.hitLocs,
          wholeBody: {
            ...curWb,
            lt: nextLt,
            nl: nextNl,
            imp: Math.min(10, nextLt + nextNl),
            maxLt: Math.max(curWb.maxLt || 0, 1),
          },
        },
        survivalState: nextSurv,
      };
    });
    announce('Second Wind (p. 84): Exertion reset to 0! Applied +1 Lethal / +1 Imp to Entire Body (cannot repeat until healed).');
    setHealRestOpen(false);
  };

  // Traits handlers
  const addAdvDisad = (preset?: CorpsTraitPreset) => {
    const item: CharAdvDisad = preset
      ? {
          id: makeSafeId('ad'),
          name: preset.name,
          ap: preset.defaultAp,
          sp: preset.defaultSp,
          note: '',
          ...(preset.defaultMods && preset.defaultMods.length > 0
            ? {
                modifiers: preset.defaultMods.map((m) => ({
                  id: makeSafeId('tm'),
                  target: m.target,
                  delta: m.value,
                  note: m.note || '',
                })),
              }
            : {}),
        }
      : { id: makeSafeId('ad'), name: '', ap: 0, sp: 0, note: '' };
    setCharacter((prev) => ({
      ...prev,
      advDisads: preset && traitSort
        ? applyTraitSortPreservingPinned([...prev.advDisads, item], traitSort)
        : [...prev.advDisads, item],
    }));
  };

  const addDutyPackageTrait = (pkg: DutyPackage) => {
    const item = dutyPackageToAdvDisad(pkg, makeSafeId('ad'));
    setCharacter((prev) => ({
      ...prev,
      advDisads: traitSort
        ? applyTraitSortPreservingPinned([...prev.advDisads, item], traitSort)
        : [...prev.advDisads, item],
    }));
    announce(`Added "${item.name}" to Advantages & Disadvantages.`);
    setDutyPickerOpen(false);
  };

  const updAdvDisad = (id: string, patch: Partial<CharAdvDisad>) =>
    upd(
      'advDisads',
      character.advDisads.map((a) => (a.id === id ? { ...a, ...patch } : a))
    );

  const delAdvDisad = (id: string) =>
    upd(
      'advDisads',
      character.advDisads.filter((a) => a.id !== id)
    );

  // Skills & Nested Secondary / Tertiary handlers
  const addSkill = () => {
    const sk: CharSkill = {
      id: makeSafeId('sk'),
      name: '',
      attr: 'AGL',
      level: 2,
      costShift: 0,
      misc: 0,
      exp: 0,
      secondary: [],
    };
    upd('skills', [...character.skills, sk]);
  };

  const updSkill = (id: string, patch: Partial<CharSkill>) =>
    upd(
      'skills',
      character.skills.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );

  const delSkill = (id: string) =>
    upd(
      'skills',
      character.skills.filter((s) => s.id !== id)
    );

  const addSecondarySkill = (primaryId: string) => {
    const sub: CharSubSkill = {
      id: makeSafeId('sec'),
      name: '',
      level: 1,
      costShift: 0,
      misc: 0,
      exp: 0,
      tertiary: [],
    };
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId ? { ...sk, secondary: [...(sk.secondary || []), sub] } : sk
      ),
    }));
  };

  const updSecondarySkill = (primaryId: string, secId: string, patch: Partial<CharSubSkill>) => {
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId
          ? {
              ...sk,
              secondary: (sk.secondary || []).map((sec) => (sec.id === secId ? { ...sec, ...patch } : sec)),
            }
          : sk
      ),
    }));
  };

  const delSecondarySkill = (primaryId: string, secId: string) => {
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId
          ? { ...sk, secondary: (sk.secondary || []).filter((sec) => sec.id !== secId) }
          : sk
      ),
    }));
  };

  const addTertiarySkill = (primaryId: string, secId: string) => {
    const ter: CharSubSkill = {
      id: makeSafeId('ter'),
      name: '',
      level: 1,
      costShift: 0,
      misc: 0,
      exp: 0,
    };
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId
          ? {
              ...sk,
              secondary: (sk.secondary || []).map((sec) =>
                sec.id === secId ? { ...sec, tertiary: [...(sec.tertiary || []), ter] } : sec
              ),
            }
          : sk
      ),
    }));
  };

  const updTertiarySkill = (primaryId: string, secId: string, terId: string, patch: Partial<CharSubSkill>) => {
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId
          ? {
              ...sk,
              secondary: (sk.secondary || []).map((sec) =>
                sec.id === secId
                  ? {
                      ...sec,
                      tertiary: (sec.tertiary || []).map((t) => (t.id === terId ? { ...t, ...patch } : t)),
                    }
                  : sec
              ),
            }
          : sk
      ),
    }));
  };

  const delTertiarySkill = (primaryId: string, secId: string, terId: string) => {
    setCharacter((prev) => ({
      ...prev,
      skills: prev.skills.map((sk) =>
        sk.id === primaryId
          ? {
              ...sk,
              secondary: (sk.secondary || []).map((sec) =>
                sec.id === secId
                  ? { ...sec, tertiary: (sec.tertiary || []).filter((t) => t.id !== terId) }
                  : sec
              ),
            }
          : sk
      ),
    }));
  };

  // Official CORPS Free Skills (p. 12): Native Language @ AWR, Native Culture @ ceil(AWR/2), & Bilingual 2nd Language @ AWR Apt+1
  const addFreeSkills = () => {
    const awr = Math.max(1, Math.round(Number(derived.effectiveAttrs.AWR) || Number(character.attrs.AWR) || 4));
    const cultureLvl = Math.ceil(awr / 2);
    const secondLangLvl = Math.max(2, (derived.attrApt.AWR || Math.ceil(awr / 2)) + 1);
    const hasBilingualTrait = (character.advDisads || []).some((ad) =>
      (ad.name || '').toLowerCase().includes('bilingual')
    );
    let addedNames: string[] = [];
    setCharacter((prev) => {
      const existing = new Set(prev.skills.map((s) => s.name.trim().toLowerCase()));
      const additions: CharSkill[] = [];
      if (!existing.has('native language')) {
        additions.push({
          id: makeSafeId('sk'),
          name: 'Native Language',
          attr: 'AWR',
          level: awr,
          costShift: 0,
          misc: 0,
          exp: 0,
          isFree: true,
          secondary: [],
        });
        addedNames.push(`Native Language (${awr})`);
      }
      if (!existing.has('native culture')) {
        additions.push({
          id: makeSafeId('sk'),
          name: 'Native Culture',
          attr: 'AWR',
          level: cultureLvl,
          costShift: 0,
          misc: 0,
          exp: 0,
          isFree: true,
          secondary: [],
        });
        addedNames.push(`Native Culture (${cultureLvl})`);
      }
      if (
        (hasBilingualTrait || (existing.has('native language') && existing.has('native culture'))) &&
        !existing.has('second language (bilingual)')
      ) {
        additions.push({
          id: makeSafeId('sk'),
          name: 'Second Language (Bilingual)',
          attr: 'AWR',
          level: secondLangLvl,
          costShift: 0,
          misc: 0,
          exp: 0,
          isFree: true,
          secondary: [],
        });
        addedNames.push(`Second Language (${secondLangLvl})`);
      }
      if (additions.length === 0) return prev;
      return { ...prev, skills: [...prev.skills, ...additions] };
    });
    if (addedNames.length > 0) {
      announce(`Added CORPS Free Skills at 0 SP: ${addedNames.join(', ')}.`);
    } else {
      announce('Native Language, Native Culture & Bilingual 2nd Language are already on the sheet.');
    }
  };

  const addCatalogPrimary = (entry: FusedSkillCatalogEntry) => {
    const sk: CharSkill = {
      id: makeSafeId('sk'),
      name: entry.name,
      attr: entry.attr,
      level: Math.max(2, derived.attrApt[entry.attr] + 1),
      costShift: entry.costShift,
      misc: 0,
      exp: 0,
      secondary: [],
    };
    setCharacter((prev) => ({
      ...prev,
      skills: applySkillSortPreservingPinned([...prev.skills, sk], skillSort),
    }));
    announce(`Added Primary skill "${entry.name}" (${entry.attr}).`);
  };

  const addCatalogStandalone = (parent: FusedSkillCatalogEntry, sub: FusedSecondaryEntry) => {
    const sk: CharSkill = {
      id: makeSafeId('sk'),
      name: sub.name,
      attr: parent.attr,
      level: Math.max(2, derived.attrApt[parent.attr] + 1),
      costShift: (sub.costShift ?? 0) - 1,
      misc: 0,
      exp: 0,
      secondary: [],
    };
    setCharacter((prev) => ({
      ...prev,
      skills: applySkillSortPreservingPinned([...prev.skills, sk], skillSort),
    }));
    announce(`Added standalone Primary skill "${sub.name}" at −1 Diff.`);
  };

  const addCatalogSecondary = (parent: FusedSkillCatalogEntry, sub: FusedSecondaryEntry) => {
    const newSec: CharSubSkill = {
      id: makeSafeId('sec'),
      name: sub.name,
      level: 1,
      costShift: sub.costShift ?? 0,
      misc: 0,
      exp: 0,
      tertiary: [],
    };
    setCharacter((prev) => {
      const idx = prev.skills.findIndex(
        (s) => s.name.trim().toLowerCase() === parent.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        return {
          ...prev,
          skills: prev.skills.map((sk, i) =>
            i === idx ? { ...sk, secondary: [...(sk.secondary || []), newSec] } : sk
          ),
        };
      }
      const createdPrimary: CharSkill = {
        id: makeSafeId('sk'),
        name: parent.name,
        attr: parent.attr,
        level: Math.max(2, derived.attrApt[parent.attr] + 1),
        costShift: parent.costShift,
        misc: 0,
        exp: 0,
        secondary: [newSec],
      };
      return { ...prev, skills: [...prev.skills, createdPrimary] };
    });
    announce(`Added Secondary skill "${sub.name}" under "${parent.name}".`);
  };

  const addCatalogTertiary = (
    parent: FusedSkillCatalogEntry,
    sub: FusedSecondaryEntry,
    ter: { name: string; costShift?: number }
  ) => {
    const newTer: CharSubSkill = {
      id: makeSafeId('ter'),
      name: ter.name,
      level: 1,
      costShift: ter.costShift ?? 0,
      misc: 0,
      exp: 0,
    };
    setCharacter((prev) => {
      const pIdx = prev.skills.findIndex(
        (s) => s.name.trim().toLowerCase() === parent.name.trim().toLowerCase()
      );
      if (pIdx >= 0) {
        const pSkill = prev.skills[pIdx];
        const secs = pSkill.secondary || [];
        const sIdx = secs.findIndex(
          (s) => s.name.trim().toLowerCase() === sub.name.trim().toLowerCase()
        );
        const nextSecs =
          sIdx >= 0
            ? secs.map((s, j) =>
                j === sIdx ? { ...s, tertiary: [...(s.tertiary || []), newTer] } : s
              )
            : [
                ...secs,
                {
                  id: makeSafeId('sec'),
                  name: sub.name,
                  level: 2,
                  costShift: sub.costShift ?? 0,
                  misc: 0,
                  exp: 0,
                  tertiary: [newTer],
                },
              ];
        return {
          ...prev,
          skills: prev.skills.map((sk, i) => (i === pIdx ? { ...sk, secondary: nextSecs } : sk)),
        };
      }
      const createdPrimary: CharSkill = {
        id: makeSafeId('sk'),
        name: parent.name,
        attr: parent.attr,
        level: Math.max(4, derived.attrApt[parent.attr] + 2),
        costShift: parent.costShift,
        misc: 0,
        exp: 0,
        secondary: [
          {
            id: makeSafeId('sec'),
            name: sub.name,
            level: 2,
            costShift: sub.costShift ?? 0,
            misc: 0,
            exp: 0,
            tertiary: [newTer],
          },
        ],
      };
      return { ...prev, skills: [...prev.skills, createdPrimary] };
    });
    announce(`Added Tertiary specialty "${ter.name}" under "${parent.name} → ${sub.name}".`);
  };

  // Equipment update helper + 3-state readiness (Drawn / Carried / Stowed)
  const updateEquipmentItem = (id: string, patch: Partial<CharEquipmentItem>) =>
    setCharacter((prev) => ({
      ...prev,
      equipment: prev.equipment.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));

  const setItemReadiness = (item: CharEquipmentItem, nextReadiness: EquipReadiness) => {
    if (isSharedTab) return;
    const carriedSlot =
      item.slot === 'stowed' || item.slot === 'weapon_hand'
        ? inferEquipActiveSlot(item, true)
        : item.slot;
    const patch: Partial<CharEquipmentItem> =
      nextReadiness === 'drawn'
        ? {
            readiness: 'drawn',
            equipped: true,
            slot: 'weapon_hand',
            containerId: undefined,
          }
        : nextReadiness === 'carried'
          ? {
              readiness: 'carried',
              equipped: true,
              slot: carriedSlot === 'weapon_hand' ? 'carried' : carriedSlot,
            }
          : {
              readiness: 'stowed',
              equipped: false,
              slot: 'stowed',
            };
    updateEquipmentItem(item.id, patch);
    const verb =
      nextReadiness === 'drawn'
        ? 'drew'
        : nextReadiness === 'carried'
          ? 'carried/equipped'
          : 'stowed';
    onLogActivity?.(
      'equip',
      `${character.name || 'Operative'} ${verb} ${item.name}`,
      item.isContainer && nextReadiness === 'stowed'
        ? 'Container stowed (contents inside are automatically stowed too).'
        : undefined
    );
  };

  // Trait & Power Modifier visual highlight helper across the sheet
  const getTraitModHighlight = (target: TraitModTarget) => {
    const entry = derived.traitMods?.[target];
    if (!entry || entry.total === 0) return null;
    const tip = entry.sources
      .map((s) => `${s.sourceKind === 'power' ? 'Power: ' : ''}${s.traitName}: ${s.delta > 0 ? `+${s.delta}` : s.delta}`)
      .join(' | ');
    return {
      entry,
      title: `Modifier (${entry.total > 0 ? `+${entry.total}` : entry.total}): ${tip}`,
      color: entry.color || DEFAULT_TRAIT_HIGHLIGHT_COLOR,
    };
  };

  // Bleeding & Hit Location damage application (CORPS pp. 47-49: +10 Imp cap, LT replaces NL 1-for-1, maxLt stacking, bandaged reopen)
  const applyHitLocDamage = (
    loc: HitLocKey,
    addNl: number,
    addLt: number,
    addImp: number,
    newBleeder?: BleedingWound,
    brokenNote?: string,
    turnImp?: number,
    addLethalImp?: number
  ) => {
    setCharacter((prev) => {
      const cur = prev.hitLocs[loc] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      const locCap = getHitLocPerHitCap(loc);
      const locMod = getHitLocImpMod(loc);
      const curLt = Math.max(0, Math.min(10, Math.round(cur.lt || 0)));
      const curNl = Math.max(0, Math.min(10 - curLt, Math.round(cur.nl || 0)));
      const curMaxLt = cur.maxLt ?? (curLt > 0 ? Math.min(10, curLt) : 0);
      const curImp =
        cur.exactImp && Number.isFinite(Number(cur.imp))
          ? Math.max(0, Math.min(10, Math.round(Number(cur.imp))))
          : curNl + curLt > 0
            ? Math.min(10, Math.max(1, curNl + curLt + locMod))
            : 0;
      const curLethalImp = Math.max(0, curImp - curNl);
      const curMaxLethalImp =
        cur.maxLethalImp ??
        (curLt > 0 ? Math.min(locCap, Math.max(1, curMaxLt + locMod)) : 0);

      let nextLt = curLt;
      let nextNl = curNl;
      let nextMaxLt = curMaxLt;
      let nextLethalImp = curLethalImp;
      let nextMaxLethalImp = curMaxLethalImp;
      let hitLtImp = 0;

      const hitLethalImpVal =
        addLethalImp !== undefined
          ? Math.min(locCap, Math.max(0, Math.round(addLethalImp)))
          : addLt > 0
            ? Math.min(locCap, Math.max(1, Math.round(addLt) + locMod))
            : 0;

      if (addLt > 0 || hitLethalImpVal > 0) {
        if (addLt > 0) {
          const hitLtActual = Math.min(10, Math.max(1, Math.round(addLt)));
          if (curMaxLt === 0) {
            nextLt = Math.min(10, curLt + hitLtActual);
            nextMaxLt = hitLtActual;
          } else if (hitLtActual <= curMaxLt) {
            nextLt = Math.min(10, curLt + 1);
          } else {
            const priorSmaller = Math.max(0, curLt - curMaxLt);
            nextLt = Math.min(10, hitLtActual + priorSmaller + 1);
            nextMaxLt = hitLtActual;
          }
        }
        if (hitLethalImpVal > 0) {
          hitLtImp = hitLethalImpVal;
          if (curMaxLethalImp === 0) {
            nextLethalImp = Math.min(10, curLethalImp + hitLtImp);
            nextMaxLethalImp = hitLtImp;
          } else if (hitLtImp <= curMaxLethalImp) {
            nextLethalImp = Math.min(10, curLethalImp + 1);
          } else {
            const priorSmallerImp = Math.max(0, curLethalImp - curMaxLethalImp);
            nextLethalImp = Math.min(10, hitLtImp + priorSmallerImp + 1);
            nextMaxLethalImp = hitLtImp;
          }
        }
        // At +10 Imp cap, Lethal replaces NL 1-for-1
        nextNl = Math.max(0, Math.min(nextNl, 10 - nextLt));
      }
      let nlInc = 0;
      if (addNl > 0) {
        nlInc = Math.max(1, Math.ceil(addNl / 10));
        nextNl = Math.min(Math.max(0, 10 - nextLt), nextNl + nlInc);
      }
      // Shock equals effective NL DV (after Soak, Toughness, BT/type split, and Pain Tolerance) BEFORE dividing by 10.
      const extraShock = addNl > 0 ? Math.min(10, Math.round(addNl)) : 0;
      const nextShock = Math.min(10, Math.max(0, Math.max(cur.turnShock || 0, extraShock)));
      void turnImp;
      const locMetaLabel = (HIT_LOCATION_META.find((m) => m.key === loc)?.label || loc).toLowerCase();
      const existingBleeders = Array.isArray(prev.bleedingWounds) ? prev.bleedingWounds : [];
      const updatedBleeders = existingBleeders.map((w) => {
        if (
          w.status === 'bandaged' &&
          (addNl > 0 || addLt > 0) &&
          w.location.toLowerCase().includes(locMetaLabel.split(' ')[0])
        ) {
          return { ...w, status: 'bleeding' as const };
        }
        return w;
      });
      return {
        ...prev,
        hitLocs: {
          ...prev.hitLocs,
          [loc]: {
            ...cur,
            nl: nextNl,
            lt: nextLt,
            imp: Math.min(10, nextLethalImp + nextNl),
            exactImp: true,
            maxLt: nextMaxLt,
            maxLethalImp: nextMaxLethalImp,
            turnShock: nextShock,
          },
        },
        bleedingWounds: newBleeder ? [...updatedBleeders, newBleeder] : updatedBleeders,
        injuries: brokenNote ? [...prev.injuries, brokenNote] : prev.injuries,
      };
    });
  };

  // Companions & Mounts handlers
  const addCompanion = (comp: CharCompanion) => {
    setCharacter((prev) => ({
      ...prev,
      companions: [...(prev.companions || []), comp],
    }));
    announce(`Added "${comp.name}" to Companions & Mounts.`);
  };

  const updCompanion = (id: string, patch: Partial<CharCompanion>) =>
    setCharacter((prev) => ({
      ...prev,
      companions: (prev.companions || []).map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));

  const delCompanion = (id: string) =>
    setCharacter((prev) => ({
      ...prev,
      companions: (prev.companions || []).filter((c) => c.id !== id),
    }));

  // Photo / GIF / Video gallery handlers (supports FileList from picker OR drag-and-drop; unlimited count)
  const processPhotoFiles = async (files: File[]) => {
    setPhotoError('');
    const mediaFiles = files.filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    if (!mediaFiles.length) {
      setPhotoError('Please choose image, GIF, or video files (PNG, JPG, WebP, GIF, MP4, WebM).');
      return;
    }
    const added: { id: string; imageData: string; caption: string; mediaType?: 'image' | 'video' }[] = [];
    const errors: string[] = [];
    try {
      for (let i = 0; i < mediaFiles.length; i++) {
        const f = mediaFiles[i];
        if (mediaFiles.length > 1) {
          setPhotoUploadProgress(`Processing ${i + 1} / ${mediaFiles.length}…`);
        } else {
          setPhotoUploadProgress('Processing media…');
        }
        try {
          if (f.type.startsWith('video/')) {
            if (f.size > 560_000) {
              errors.push(
                `"${f.name}" is over 550 KB (use an https:// .mp4 or .webm URL for larger videos).`
              );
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
                id: makeSafeId('ph'),
                imageData: dataUrl,
                caption: photoCaptionInput.trim() || f.name.replace(/\.[^.]+$/, ''),
                mediaType: 'video',
              });
            }
          } else {
            // Preserve animated GIFs directly (up to 220KB), compress static photos cleanly
            const mediaData = await readImagePreservingGif(f, 220_000, 560);
            added.push({
              id: makeSafeId('ph'),
              imageData: mediaData,
              caption: photoCaptionInput.trim() || f.name.replace(/\.[^.]+$/, ''),
              mediaType: 'image',
            });
          }
        } catch (fileErr) {
          errors.push(fileErr instanceof Error ? fileErr.message : `Failed to process "${f.name}".`);
        }
      }
      if (added.length > 0) {
        const wasEmpty = character.photos.length === 0;
        setCharacter((prev) => ({
          ...prev,
          photos: [...prev.photos, ...added],
          activePhotoIdx: prev.photos.length,
        }));
        setPhotoCaptionInput('');
        // Keep Add Media open until the user explicitly turns it off
        if (wasEmpty) setShowMediaUploader(true);
      }
      if (errors.length > 0) {
        setPhotoError(errors.length === 1 ? errors[0] : `${errors[0]} (+${errors.length - 1} more skipped)`);
      }
    } finally {
      setPhotoUploadProgress('');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) await processPhotoFiles(files);
    if (photoFileRef.current) photoFileRef.current.value = '';
  };

  const handlePhotoDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setPhotoDragOver(false);
    // Ignore internal drags originating from existing portrait images or other sheet cards
    if (internalGalleryDragRef.current) {
      internalGalleryDragRef.current = false;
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
        setCharacter((prev) => {
          if (prev.photos.some((p) => p.imageData === imported.dataUrl)) {
            return prev;
          }
          return {
            ...prev,
            photos: [
              ...prev.photos,
              {
                id: makeSafeId('ph'),
                imageData: imported.dataUrl,
                caption: cleanCaption,
                mediaType: imported.mediaType,
              },
            ],
            activePhotoIdx: prev.photos.length,
          };
        });
        if (imported.notice) setPhotoError(imported.notice);
      } catch (err) {
        setPhotoError(
          err instanceof Error
            ? err.message
            : 'Could not copy image from that link.',
        );
      } finally {
        setPhotoUploadProgress('');
      }
    }
  };

  const handleAddPhotoUrl = async () => {
    setPhotoError('');
    const u = photoUrlInput.trim();
    if (!u.startsWith('https://') && !u.startsWith('http://')) {
      setPhotoError('Please enter a valid http:// or https:// image, GIF, or video URL.');
      return;
    }
    setPhotoUploadProgress('Saving permanent copy from link…');
    try {
      const imported = await importImageUrlAsStoredMedia(u, {
        maxImageBytes: 380_000,
        maxGifBytes: 740_000,
        maxDim: 960,
        allowVideo: true,
      });
      const wasEmpty = character.photos.length === 0;
      const defaultCaption =
        imported.filename.replace(/\.[^.]+$/, '') ||
        (imported.mediaType === 'video' ? 'Character Video' : 'Character Photo');
      setCharacter((prev) => ({
        ...prev,
        photos: [
          ...prev.photos,
          {
            id: makeSafeId('ph'),
            imageData: imported.dataUrl,
            caption: photoCaptionInput.trim() || defaultCaption,
            mediaType: imported.mediaType,
          },
        ],
        activePhotoIdx: prev.photos.length,
      }));
      setPhotoUrlInput('');
      setPhotoCaptionInput('');
      if (imported.notice) setPhotoError(imported.notice);
      // Keep Add Media open until the user explicitly turns it off
      if (wasEmpty) setShowMediaUploader(true);
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Could not save a copy from that link. Try uploading the image file directly.',
      );
    } finally {
      setPhotoUploadProgress('');
    }
  };

  const removePhoto = (idx: number) => {
    setCharacter((prev) => {
      const next = prev.photos.filter((_, i) => i !== idx);
      return {
        ...prev,
        photos: next,
        activePhotoIdx: Math.max(0, Math.min(prev.activePhotoIdx, next.length - 1)),
      };
    });
  };

  const flashPhotoAction = (key: string) => {
    setPhotoActionDone(key);
    window.setTimeout(() => {
      setPhotoActionDone((cur) => (cur === key ? null : cur));
    }, 1800);
  };

  const buildPhotoFilename = (
    ph: { caption?: string; imageData?: string; mediaType?: 'image' | 'video' },
    idx: number,
    mime?: string
  ): string => {
    const clean = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
    const charPart = clean(character.name || 'character') || 'character';
    const capPart = clean(ph.caption || `media_${idx + 1}`) || `media_${idx + 1}`;
    let ext = isVideoMediaItem(ph) ? 'mp4' : 'png';
    const m = (mime || '').toLowerCase();
    if (m.includes('gif')) ext = 'gif';
    else if (m.includes('jpeg') || m.includes('jpg')) ext = 'jpg';
    else if (m.includes('webp')) ext = 'webp';
    else if (m.includes('png')) ext = 'png';
    else if (m.includes('webm')) ext = 'webm';
    else if (m.includes('quicktime') || m.includes('mov')) ext = 'mov';
    else if (m.includes('mp4')) ext = 'mp4';
    else if (ph.imageData) {
      const dataMatch = /^data:(?:image|video)\/([a-z0-9+.-]+);/i.exec(ph.imageData);
      if (dataMatch) {
        const sub = dataMatch[1].toLowerCase();
        ext = sub === 'jpeg' ? 'jpg' : sub === 'quicktime' ? 'mov' : sub.split('+')[0];
      } else {
        const urlMatch = /\.([a-z0-9]{2,5})(?:[?#]|$)/i.exec(ph.imageData);
        if (urlMatch) ext = urlMatch[1].toLowerCase();
      }
    }
    return `${charPart}_${capPart}.${ext}`;
  };

  const fetchPhotoBlob = async (src: string): Promise<Blob | null> => {
    try {
      const resp = await fetch(src, { mode: src.startsWith('http') ? 'cors' : undefined });
      if (!resp.ok) return null;
      return await resp.blob();
    } catch {
      return null;
    }
  };

  const imageBlobToPng = async (blob: Blob): Promise<Blob | null> => {
    if (blob.type === 'image/png') return blob;
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          canvas.toBlob((png) => {
            URL.revokeObjectURL(url);
            resolve(png);
          }, 'image/png');
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  };

  const handleDownloadPhoto = async (
    ph: { id: string; imageData: string; caption?: string; mediaType?: 'image' | 'video' },
    idx: number
  ) => {
    if (!isRenderableMediaUrl(ph.imageData)) return;
    const blob = await fetchPhotoBlob(ph.imageData);
    const filename = buildPhotoFilename(ph, idx, blob?.type);
    const a = document.createElement('a');
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    } else {
      a.href = ph.imageData;
      a.download = filename;
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    flashPhotoAction(`dl:${ph.id}`);
    announce(`Downloading ${filename}…`);
  };

  const handleCopyPhoto = async (
    ph: { id: string; imageData: string; caption?: string; mediaType?: 'image' | 'video' },
    idx: number
  ) => {
    if (!isRenderableMediaUrl(ph.imageData)) return;
    const isVid = isVideoMediaItem(ph);
    const isHttp = /^https?:\/\//i.test(ph.imageData);

    // Try native image clipboard copy for non-video images (converting to PNG for max browser compatibility)
    if (!isVid && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const blob = await fetchPhotoBlob(ph.imageData);
      if (blob && blob.type.startsWith('image/')) {
        const pngBlob = await imageBlobToPng(blob);
        if (pngBlob) {
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
            flashPhotoAction(`cp:${ph.id}`);
            announce(
              blob.type === 'image/gif'
                ? 'Copied image frame to clipboard (use Download for animated GIF).'
                : `Copied "${ph.caption || `Media ${idx + 1}`}" image to clipboard.`
            );
            return;
          } catch {
            // Fall through to text/URL copy below
          }
        }
      }
    }

    // Fallback: copy external URL (or data URL if local)
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(ph.imageData);
        flashPhotoAction(`cp:${ph.id}`);
        announce(
          isHttp
            ? `Copied media link for "${ph.caption || `Media ${idx + 1}`}" to clipboard.`
            : `Copied media data for "${ph.caption || `Media ${idx + 1}`}" to clipboard.`
        );
        return;
      } catch {
        // ignore
      }
    }
    announce('Clipboard unavailable here — use Download instead.');
  };

  const handleSharePhoto = async (
    ph: { id: string; imageData: string; caption?: string; mediaType?: 'image' | 'video' },
    idx: number
  ) => {
    if (!isRenderableMediaUrl(ph.imageData)) return;
    const title = `${character.name || 'Character'} — ${ph.caption || `Media ${idx + 1}`}`;
    const isHttp = /^https?:\/\//i.test(ph.imageData);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const blob = await fetchPhotoBlob(ph.imageData);
        if (blob) {
          const filename = buildPhotoFilename(ph, idx, blob.type);
          const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
            await navigator.share({ title, text: ph.caption || character.name || 'Character Media', files: [file] });
            flashPhotoAction(`sh:${ph.id}`);
            announce(`Shared "${ph.caption || `Media ${idx + 1}`}".`);
            return;
          }
        }
        if (isHttp) {
          await navigator.share({ title, text: ph.caption || character.name || 'Character Media', url: ph.imageData });
          flashPhotoAction(`sh:${ph.id}`);
          announce(`Shared "${ph.caption || `Media ${idx + 1}`}".`);
          return;
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        // Fall back to clipboard copy if share sheet is blocked or unsupported
      }
    }

    await handleCopyPhoto(ph, idx);
    flashPhotoAction(`sh:${ph.id}`);
  };

  const movePhoto = (idx: number, delta: -1 | 1) => {
    setCharacter((prev) => {
      const target = idx + delta;
      if (idx < 0 || idx >= prev.photos.length || target < 0 || target >= prev.photos.length) {
        return prev;
      }
      const next = [...prev.photos];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return {
        ...prev,
        photos: next,
        activePhotoIdx: target,
      };
    });
  };

  // Equipment attach / drag handlers
  const attachBuildToChar = (build: SavedBuild, equipNow: boolean) => {
    const item = savedBuildToEquipment(build, equipNow, buildChargeSource);
    setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, item] }));
  };

  const handleDropOnZone = (equipNow: boolean) => {
    if (dragBuild) {
      attachBuildToChar(dragBuild, equipNow);
      setDragBuild(null);
      return;
    }
    if (dragEquipId) {
      setCharacter((prev) => ({
        ...prev,
        equipment: prev.equipment.map((it) => {
          if (it.id !== dragEquipId) return it;
          if (!equipNow) {
            return { ...it, equipped: false, readiness: 'stowed', slot: 'stowed' };
          }
          const nextSlot = it.slot === 'stowed' ? inferEquipActiveSlot(it, true) : it.slot;
          return {
            ...it,
            equipped: true,
            readiness: nextSlot === 'weapon_hand' ? 'drawn' : 'carried',
            slot: nextSlot,
          };
        }),
      }));
      setDragEquipId(null);
    }
  };

  const handleCustomItemPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setItemImgError('');
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const compressed = await compressCharImage(f, 48000, 260);
      setNewItemImage(compressed);
    } catch (err) {
      setItemImgError(err instanceof Error ? err.message : 'Failed to compress item photo.');
    } finally {
      if (itemFileRef.current) itemFileRef.current.value = '';
    }
  };

  const addCustomItem = () => {
    if (!newItemName.trim()) return;
    const soakVal = Math.max(0, Number(newItemSoak) || 0);
    const btVal = Math.max(0, Number(newItemBt) || 0);
    const rmParsed = newItemRm.trim() !== '' && Number.isFinite(Number(newItemRm)) ? Number(newItemRm) : undefined;
    const mLenParsed =
      newItemMeleeLen.trim() !== '' && Number.isFinite(Number(newItemMeleeLen)) ? Number(newItemMeleeLen) : undefined;
    const mSkParsed =
      newItemMeleeSkillMod.trim() !== '' && Number.isFinite(Number(newItemMeleeSkillMod))
        ? Number(newItemMeleeSkillMod)
        : undefined;
    const monthlyVal = Math.max(0, Math.round(Number(newItemMonthlyCost) || 0));

    const item: CharEquipmentItem = {
      id: makeSafeId('itm'),
      name: newItemName.trim(),
      summaryText: newItemSummary.trim(),
      size: Number(newItemSize) || 0,
      massKg: Math.max(0, Number(newItemMass) || 0),
      costCr: Math.max(0, Number(newItemCost) || 0),
      chargeTo: newItemChargeTo,
      monthlyCostCr: monthlyVal,
      chargeMonthlyTo: monthlyVal > 0 && newItemChargeMonthly ? 'income' : 'none',
      equipped: newItemEquipped && newItemSlot !== 'stowed',
      slot: newItemEquipped ? newItemSlot : 'stowed',
      av: soakVal + btVal,
      soak: soakVal,
      bt: btVal,
      weaponAv: Math.max(0, Number(newItemWeaponAv) || 0),
      avPer10mm: 0,
      avPer1mm: 0,
      armorMm: 0,
      volMult: 0,
      dvSummary: newItemDv.trim(),
      rm: rmParsed,
      rmM: rmParsed !== undefined ? Math.pow(Math.max(1, rmParsed + 8), 2) : 0,
      rof: newItemRof.trim(),
      clip: newItemClip.trim(),
      initMod: Number(newItemInit) || 0,
      meleeLength: mLenParsed,
      meleeHands: newItemMeleeHands.trim() || undefined,
      meleeSkillMod: mSkParsed,
      damageType: newItemDmgType.trim() || undefined,
      ammo: parseClipToAmmoState(
        newItemClip.trim(),
        undefined,
        'Ball',
        undefined,
        Math.max(0, Number(newItemMass) || 0)
      ),
      imageData: newItemImage.trim(),
      notes: '',
    };
    setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, item] }));
    setNewItemName('');
    setNewItemSummary('');
    setNewItemSoak(0);
    setNewItemBt(0);
    setNewItemMonthlyCost(0);
    setNewItemChargeMonthly(false);
    setNewItemDv('');
    setNewItemRm('');
    setNewItemInit(0);
    setNewItemRof('');
    setNewItemClip('');
    setNewItemWeaponAv(0);
    setNewItemMeleeLen('');
    setNewItemMeleeHands('');
    setNewItemMeleeSkillMod('');
    setNewItemDmgType('');
    setNewItemImage('');
  };

  // Journal handlers
  const addJournalEntry = () => {
    if (!jTitle.trim() && !jNotes.trim() && jApDelta === 0 && jSpDelta === 0 && jAspDelta === 0 && jBankDelta === 0 && jIncomeDelta === 0 && jGoodsDelta === 0 && !jTraitName.trim()) {
      return;
    }
    const traitObj: CharAdvDisad | undefined = jTraitName.trim()
      ? { id: makeSafeId('ad'), name: jTraitName.trim(), ap: jTraitAp, sp: jTraitSp }
      : undefined;

    const entry: CharJournalEntry = {
      id: makeSafeId('jrn'),
      date: jDate || todayIso(),
      title: jTitle.trim() || 'Campaign Log',
      notes: jNotes.trim(),
      apDelta: jApDelta,
      spDelta: jSpDelta,
      aspDelta: jAspDelta,
      bankDelta: jBankDelta,
      incomeDelta: jIncomeDelta,
      goodsDelta: jGoodsDelta,
      ...(traitObj ? { traitAdded: traitObj } : {}),
    };

    setCharacter((prev) => ({
      ...prev,
      journal: [entry, ...(prev.journal || [])],
      advDisads: traitObj ? [...prev.advDisads, traitObj] : prev.advDisads,
    }));

    setJTitle('');
    setJNotes('');
    setJApDelta(0);
    setJSpDelta(0);
    setJAspDelta(0);
    setJBankDelta(0);
    setJIncomeDelta(0);
    setJGoodsDelta(0);
    setJTraitName('');
    setJTraitAp(0);
    setJTraitSp(0);
  };

  const removeJournalEntry = (id: string) => {
    setCharacter((prev) => ({
      ...prev,
      journal: (prev.journal || []).filter((e) => e.id !== id),
    }));
  };

  const equippedList = character.equipment.filter(
    (i) => !isItemEffectivelyStowed(i, character.equipment)
  );
  const ownedLockerList = character.equipment.filter((i) =>
    isItemEffectivelyStowed(i, character.equipment)
  );
  const filteredBuilds = nonPowerBuilds.filter(
    (b) =>
      b.name.toLowerCase().includes(buildSearch.trim().toLowerCase()) ||
      b.category.toLowerCase().includes(buildSearch.trim().toLowerCase())
  );

  const filteredTraits = CORPS_TRAITS_CATALOG.filter((t) => {
    const matchesKind = traitKindFilter === 'all' || t.kind === traitKindFilter || t.kind === 'variable';
    const matchesCat = traitCatFilter === 'all' || t.category === traitCatFilter;
    const q = traitSearch.trim().toLowerCase();
    const matchesText =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.summary.toLowerCase().includes(q) ||
      t.group.toLowerCase().includes(q);
    return matchesKind && matchesCat && matchesText;
  });

  const exportCharacterJson = () => {
    const blob = new Blob([JSON.stringify(character, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(character.name || 'corps_character').replace(/[^a-z0-9_-]+/gi, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyCharacterDebug = () => {
    const rawPayloadStr = JSON.stringify(character);
    const redactImages = (obj: unknown): unknown => {
      if (typeof obj === 'string') {
        if (obj.startsWith('data:image/')) {
          return `[base64 image: ${(obj.length / 1024).toFixed(1)} KB]`;
        }
        return obj;
      }
      if (Array.isArray(obj)) return obj.map(redactImages);
      if (obj && typeof obj === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          out[k] = redactImages(v);
        }
        return out;
      }
      return obj;
    };

    const resolvedPowers = (character.powers || []).map(resolveCharPowerEntry);
    const customStatEvaluations = (character.customStats || []).map((label, idx) => {
      const cfg = character.customStatFormulas?.[idx] || null;
      return {
        index: idx,
        label,
        formula: cfg,
        evaluated: cfg ? evalAttackFormula(cfg, derived.effectiveAttrs, 0, derived.punchDamage) : null,
      };
    });
    const equipmentEvaluations = (character.equipment || []).map((it) => ({
      id: it.id,
      name: it.name,
      slot: it.slot,
      readiness: resolveItemReadiness(it),
      effectivelyStowed: isItemEffectivelyStowed(it, character.equipment),
      totalMassKg: calcItemTotalMassKg(it),
      ammoMassKg: calcItemAmmoMassKg(it.ammo),
      fundingSplit: calcItemFundingSplit(it),
      computedDv: it.dvSummary || it.dvFormula ? computeItemTotalDv(it, derived) : null,
      coveredLimbs: getItemCoveredLimbs(it),
      containerContentsSize: it.isContainer ? calcContainerContentsSize(it.id, character.equipment) : 0,
      containerContentsMassKg: it.isContainer ? calcContainerContentsMassKg(it.id, character.equipment) : 0,
    }));

    const debugObj = {
      app: '3G3-CORPS-Character-Sheet',
      timestamp: new Date().toISOString(),
      sheetState: {
        locked: isLocked,
        isSharedTab,
        subTab,
        disableAutoDamageEffects: Boolean(character.disableAutoDamageEffects),
        weightDetachedFromStr: Boolean(character.weightDetachedFromStr),
        weightManualOverride: Boolean(character.weightManualOverride),
        campaignTl: character.campaignTl ?? 10,
      },
      storageState: {
        activeRecordId,
        activeRecordStorage,
        isActiveInCloud,
        userSignedIn: Boolean(user),
        emailVerified: user ? user.emailVerified : null,
        payloadJsonBytes: new Blob([rawPayloadStr]).size,
      },
      character: redactImages(character),
      derived,
      physicalLimits: physLimits,
      unarmedAndFear: {
        punchDisplay: derived.punchDamageDisplay,
        punchFormula: derived.punchFormulaText,
        kickDisplay: derived.kickDamageDisplay,
        kickFormula: derived.kickFormulaText,
        ownFearRating: derived.ownFearRating,
      },
      survivalAndExertion: {
        survivalState: character.survivalState || null,
        survivalSummary: derived.survivalSummary,
        survivalExertion: derived.survivalExertion,
        manualExertionUsed: character.exertionUsed,
        totalExertionUsed: derived.totalExertionUsed,
        exertionRemaining: derived.exertionRemaining,
        exertionMax: derived.exertionMax,
        currentHlt: derived.currentHlt,
        exertionPenalty: derived.exertionPenalty,
        sleepPenalty: derived.sleepPenalty,
      },
      wealthAndLoans: {
        inTheBankCr: derived.inTheBankCr,
        monthlyIncomeCr: derived.monthlyIncomeCr,
        materialGoodsCr: derived.materialGoodsCr,
        chargedToBankCr: derived.chargedToBankCr,
        chargedToGoodsCr: derived.chargedToGoodsCr,
        chargedToIncomeCr: derived.chargedToIncomeCr,
        chargedToLoanCr: derived.chargedToLoanCr,
        maxLoanedGoodsCr: derived.maxLoanedGoodsCr,
        loanCapacityRemainingCr: derived.loanCapacityRemainingCr,
        loanOverCap: derived.loanOverCap,
        cashLoansBankCr: derived.cashLoansBankCr,
        totalLoanPrincipalCr: derived.totalLoanPrincipalCr,
        totalLoanRemainingCr: derived.totalLoanRemainingCr,
        totalLoanMonthlyCr: derived.totalLoanMonthlyCr,
        totalMissedLoanPayments: derived.totalMissedLoanPayments,
        loanSpBonus: derived.loanSpBonus,
        totalMonthlyUpkeepCr: derived.totalMonthlyUpkeepCr,
        loans: character.loans || [],
      },
      customStatEvaluations,
      resolvedPowers,
      equipmentEvaluations,
      fieldCalculators: {
        inputs: calcInputs,
        outputs: calcResults,
      },
    };
    void navigator.clipboard.writeText(JSON.stringify(debugObj, null, 2)).then(() => {
      setDebugCopied(true);
      window.setTimeout(() => setDebugCopied(false), 1800);
    });
  };

  const fusedSkillCatalog = useMemo(
    () => buildFusedSkillCatalog(customSkillTrees),
    [customSkillTrees]
  );

  const filteredSkillCatalog = useMemo(
    () => filterFusedSkillCatalog(fusedSkillCatalog, skillGenreFilter, skillSearch),
    [fusedSkillCatalog, skillGenreFilter, skillSearch]
  );

  const discordFormatted = useMemo(
    () => (discordOpen ? formatCharacterDiscord(character, derived, discordMode) : ''),
    [discordOpen, character, derived, discordMode]
  );
  const discordParts = useMemo(
    () => (discordOpen ? splitDiscordMessages(discordFormatted, 1950) : []),
    [discordOpen, discordFormatted]
  );

  const copyDiscordText = (text: string, key: string, label: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setDiscordCopiedKey(key);
      announce(`Copied ${label} to clipboard.`);
      window.setTimeout(() => setDiscordCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    });
  };

  return (
    <div className="space-y-3 min-w-0 max-w-full">
      {/* Multi-Character Workspace Tab Strip (Own + Live Shared/Party Tabs; Double-click opens Dossier Sheet) */}
      <CharacterTabStrip
        tabs={charTabs}
        activeTabId={activeTab.tabId}
        onSelectTab={(tid) => {
          onSelectCharTab(tid);
        }}
        onDoubleClickTab={() => {
          setSubTab('sheet');
        }}
        onCloseTab={onCloseCharTab}
        onReorderTabs={onReorderCharTabs}
        onNewTab={() => {
          onNewCharTab();
          setSubTab('sheet');
        }}
      />

      {/* Character Toolbar */}
      <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-nowrap sm:flex-wrap items-stretch overflow-x-auto no-scrollbar max-w-full border border-[var(--border-line)]">
          {(
            [
              ['sheet', 'Dossier Sheet'],
              [
                'combat',
                character.soloCombat?.active
                  ? `Combat (Solo S${character.soloCombat.round})`
                  : partyCombatState?.active
                    ? `Combat (S${partyCombatState.round})`
                    : 'Combat',
              ],
              ['equipment', `Equipment (${character.equipment.length})`],
              ['powers', `Powers (${(character.powers || []).length})`],
              ['journal', `Journal (${(character.journal || []).length})`],
              ['calculators', 'Field Calcs'],
              ['reference', 'Reference'],
              ['roster', `Roster (${savedCharacters.length})`],
            ] as [CharSubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-2.5 sm:px-3 py-1.5 min-h-[34px] text-xs font-medium whitespace-nowrap shrink-0 touch-manipulation border-r last:border-r-0 border-[var(--border-line)] cursor-pointer transition-colors ${
                subTab === id
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              {label}
            </button>
          ))}
          {(onOpenPartyInSidebar || onOpenCampaignTab) && (
            <div ref={partyPickerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (linkedParties.length === 1 && onOpenPartyInSidebar) {
                    onOpenPartyInSidebar(linkedParties[0].code);
                    setPartyPickerOpen(false);
                  } else if (linkedParties.length > 1 && onOpenPartyInSidebar) {
                    setPartyPickerOpen((v) => !v);
                  } else if (onOpenPartyInSidebar) {
                    onOpenPartyInSidebar();
                  } else {
                    onOpenCampaignTab?.();
                  }
                }}
                title={
                  linkedParties.length === 1
                    ? `Open linked party "${linkedParties[0].name}" in side panel`
                    : linkedParties.length > 1
                      ? `Choose which of ${linkedParties.length} linked parties to open in side panel`
                      : 'Open Campaign / GM workspace in side panel'
                }
                className="px-2.5 py-1.5 min-h-[34px] text-xs font-medium border-l border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--accent-sec)] hover:bg-[var(--accent-sec-soft)] cursor-pointer inline-flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {linkedParties.length === 1
                    ? linkedParties[0].name.slice(0, 14)
                    : 'Campaign / GM'}
                </span>
                {linkedParties.length > 1 && <ChevronDown className="w-3 h-3" />}
              </button>
              <ViewportPopover
                open={partyPickerOpen && linkedParties.length > 1}
                anchorRef={partyPickerRef}
                onClose={() => setPartyPickerOpen(false)}
                preferredWidth={224}
                minWidth={180}
                align="right"
                preferVertical="below"
                minPreferredHeight={160}
                className="z-40 overflow-y-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl text-xs"
              >
                  <div className="px-2.5 py-1.5 bg-[var(--bg-well)] border-b border-[var(--border-line)] text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Character Parties ({linkedParties.length})
                  </div>
                  <div className="divide-y divide-[var(--border-line)]">
                    {linkedParties.map((lp) => (
                      <button
                        key={lp.code}
                        type="button"
                        onClick={() => {
                          setPartyPickerOpen(false);
                          onOpenPartyInSidebar?.(lp.code);
                        }}
                        className="w-full px-2.5 py-2 text-left hover:bg-[var(--bg-hover)] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-semibold text-[var(--ink-main)] truncate">{lp.name}</span>
                        <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                          {lp.code}
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setPartyPickerOpen(false);
                        onOpenPartyInSidebar?.();
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-[11px] text-[var(--accent)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Open All Parties / GM Tools →
                    </button>
                  </div>
              </ViewportPopover>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {dossierViewers && dossierViewers.totalOtherViewers > 0 && (
            <div className="relative">
              <button
                ref={viewerTriggerRef}
                type="button"
                onClick={() => setViewerPopoverOpen((v) => !v)}
                title={`${dossierViewers.totalOtherViewers} other ${
                  dossierViewers.totalOtherViewers === 1 ? 'person is' : 'people are'
                } viewing this sheet right now — click for details`}
                className="inline-flex items-center gap-1.5 px-2 py-1 min-h-[32px] text-xs font-semibold border border-emerald-500/60 bg-emerald-500/10 text-[var(--ink-main)] hover:border-emerald-500 cursor-pointer whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                {dossierViewers.accounts.length > 0 && (
                  <span className="hidden sm:inline-flex items-center -space-x-1.5">
                    {dossierViewers.accounts.slice(0, 3).map((acc) => {
                      const initials =
                        acc.displayName
                          .trim()
                          .split(/\s+/)
                          .map((w) => w[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase() || '?';
                      return (
                        <span
                          key={acc.uid}
                          className="w-4 h-4 rounded-full border border-[var(--bg-surface)] bg-[var(--accent)] text-[var(--accent-fg)] text-[8px] font-bold flex items-center justify-center overflow-hidden shrink-0"
                        >
                          {acc.avatarUrl ? (
                            <img
                              src={acc.avatarUrl}
                              alt={acc.displayName}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            initials
                          )}
                        </span>
                      );
                    })}
                    {dossierViewers.totalOtherViewers > 3 && (
                      <span className="w-4 h-4 rounded-full border border-[var(--bg-surface)] bg-[var(--bg-well)] text-[var(--ink-main)] text-[8px] font-mono-num font-bold flex items-center justify-center shrink-0">
                        +
                      </span>
                    )}
                  </span>
                )}
                <span className="font-mono-num text-[11px]">
                  {dossierViewers.totalOtherViewers}
                </span>
              </button>

              <ViewportPopover
                open={viewerPopoverOpen}
                anchorRef={viewerTriggerRef}
                onClose={() => setViewerPopoverOpen(false)}
                preferredWidth={288}
                minWidth={200}
                align="auto"
                preferVertical="below"
                minPreferredHeight={200}
                maxHeightCap={362}
                gap={6}
                className="z-40 flex flex-col border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-2xl text-xs"
              >
                  <div className="px-3 py-2 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Eye className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Viewing Sheet ({dossierViewers.totalOtherViewers})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewerPopoverOpen(false)}
                      aria-label="Close viewers list"
                      className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1 min-h-0 overflow-y-auto">
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                        Signed-In Accounts ({dossierViewers.accounts.length})
                      </div>
                      {dossierViewers.accounts.length === 0 ? (
                        <div className="text-[11px] text-[var(--ink-muted)] italic px-1">
                          No other signed-in accounts currently viewing.
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {dossierViewers.accounts.map((acc) => {
                            const initials =
                              acc.displayName
                                .trim()
                                .split(/\s+/)
                                .map((w) => w[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase() || '?';
                            const sourceLabel =
                              acc.sourceType === 'party'
                                ? 'Party'
                                : acc.sourceType === 'char_share'
                                  ? 'Live Share'
                                  : 'Viewer';
                            return (
                              <div
                                key={acc.uid}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <div className="w-6 h-6 rounded-full border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-center overflow-hidden shrink-0 text-[10px] font-bold">
                                    {acc.avatarUrl ? (
                                      <img
                                        src={acc.avatarUrl}
                                        alt={acc.displayName}
                                        className="w-full h-full object-cover"
                                        referrerPolicy="no-referrer"
                                      />
                                    ) : (
                                      initials
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-semibold truncate">{acc.displayName}</div>
                                    <div className="text-[10px] text-[var(--ink-muted)] truncate">
                                      {sourceLabel}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`text-[10px] font-mono-num px-1.5 py-0.5 border shrink-0 ${
                                    acc.state === 'editing'
                                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                                      : 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  }`}
                                >
                                  {acc.state === 'editing' ? 'Editing' : 'Viewing'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--border-line)] flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold">Guests Watching (No Account)</div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          Signed-in account holders excluded
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-bold px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)]">
                        {dossierViewers.guestCount}
                      </span>
                    </div>
                  </div>
              </ViewportPopover>
            </div>
          )}

          {!isSharedTab ? (
            <>
              <button
                type="button"
                onClick={() => setCombatHudOpen(true)}
                title="Open touch-friendly Combat HUD (weapons, 1-tap hit/trauma resolver, defenses & ASP)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] text-xs font-bold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
              >
                <Swords className="w-3.5 h-3.5" />
                <span>Combat HUD</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleTabLock(activeTab.tabId)}
                aria-pressed={activeTab.locked}
                title={
                  activeTab.locked
                    ? 'Unlock sheet to restore editable inputs and controls'
                    : 'Lock sheet into seamless borderless read-only mode'
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-xs font-semibold border cursor-pointer transition-colors ${
                  activeTab.locked
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {activeTab.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{activeTab.locked ? 'Unlock to Edit' : 'Lock Sheet'}</span>
              </button>
              <button
                type="button"
                disabled={savingBusy}
                onClick={() => onSaveCharacter(activeTab.tabId, 'local', false)}
                className="px-2.5 py-1 min-h-[32px] text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
              >
                Save Local
              </button>
              <button
                type="button"
                disabled={savingBusy || !user}
                onClick={() => onSaveCharacter(activeTab.tabId, 'cloud', false)}
                title={user ? 'Save character dossier to Cloud Firestore' : 'Sign in with Google first to save to Cloud'}
                className="px-2.5 py-1 min-h-[32px] text-xs font-semibold bg-[var(--accent-sec)] text-white cursor-pointer hover:opacity-90 disabled:opacity-40"
              >
                {isActiveInCloud ? 'Update Cloud' : 'Save Cloud'}
              </button>
              {activeRecordId && (
                <button
                  type="button"
                  disabled={savingBusy}
                  onClick={() =>
                    onSaveCharacter(activeTab.tabId, activeRecordStorage || (user ? 'cloud' : 'local'), true)
                  }
                  title="Save as a separate new dossier copy"
                  className="px-2.5 py-1 min-h-[32px] text-xs border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-50"
                >
                  Save Copy
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onOpenShareCharacterModal({
                    scope: isActiveInCloud ? 'single' : 'folder',
                    folder: sanitizeCharFolder(character.folder),
                  })
                }
                title="Share this operative, a character folder, or your roster live with other players"
                className="px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] cursor-pointer hover:bg-[var(--accent-sec)] hover:text-white"
              >
                Share{myCharShares.filter((s) => s.active).length > 0 ? ` (${myCharShares.filter((s) => s.active).length})` : ''}
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)]">
              <Lock className="w-3.5 h-3.5" />
              <span>Read-Only Live</span>
            </span>
          )}

          <SheetCheckpointsControl
            canUndo={sheetUndoCheckpoints.canUndo}
            canRedo={sheetUndoCheckpoints.canRedo}
            undoCount={sheetUndoCheckpoints.undoCount}
            redoCount={sheetUndoCheckpoints.redoCount}
            checkpoints={sheetUndoCheckpoints.checkpoints}
            onUndo={sheetUndoCheckpoints.handleUndo}
            onRedo={sheetUndoCheckpoints.handleRedo}
            onCreateCheckpoint={sheetUndoCheckpoints.createCheckpoint}
            onRestoreCheckpoint={sheetUndoCheckpoints.restoreCheckpoint}
            onDeleteCheckpoint={sheetUndoCheckpoints.deleteCheckpoint}
            disabled={isLocked}
          />

          <button
            type="button"
            onClick={() => setPrintDossierOpen(true)}
            title="Open high-contrast Printable / PDF CORPS character dossier"
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDicePreset(null);
              setDiceModalOpen(true);
            }}
            title="Open CORPS 1d10 Test & Polyhedral Dice Roller"
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] cursor-pointer hover:bg-[var(--accent-sec)] hover:text-white"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Roll Dice</span>
          </button>

          <button
            type="button"
            onClick={() => setConverterModalOpen(true)}
            title="Convert this CORPS character to EABA using Conversions 1 (p. 1.1) with repeated-level tie-breaker"
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] cursor-pointer hover:bg-[var(--accent-sec)] hover:text-white"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Convert → EABA</span>
          </button>

          <button
            type="button"
            onClick={() => setDiscordOpen(true)}
            title="Export formatted CORPS Character Sheet for Discord or plain text"
            className="px-2.5 py-1 min-h-[32px] text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-fg)]"
          >
            Copy Discord
          </button>
          <button
            type="button"
            onClick={copyCharacterDebug}
            title="Copy compact Character + Derived + Calculators JSON for debugging"
            className="px-2.5 py-1 min-h-[32px] text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
          >
            {debugCopied ? 'Copied Debug' : 'Debug'}
          </button>
          <button
            type="button"
            onClick={exportCharacterJson}
            className="px-2.5 py-1 min-h-[32px] text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
          >
            JSON
          </button>
          {!isSharedTab && !isLocked && (
            <button
              type="button"
              onClick={() => {
                if (!confirmReset) {
                  setConfirmReset(true);
                  return;
                }
                setConfirmReset(false);
                onNewCharacter(makeDefaultCharacter());
                announce('Character sheet reset to blank template.');
              }}
              className={`px-2.5 py-1 min-h-[32px] text-xs border cursor-pointer transition-colors ${
                confirmReset
                  ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]'
              }`}
            >
              {confirmReset ? 'Confirm Reset?' : 'Reset Blank'}
            </button>
          )}
        </div>
      </div>

      {/* Live Shared / Party Character Owner Info Banner */}
      {isSharedTab && activeTab.shareSource && (
        <SharedCharacterBanner
          shareSource={activeTab.shareSource}
          characterName={character.name}
          onSavePersonalCopy={() => {
            onSavePersonalCopyFromTab(activeTab.tabId);
            setSubTab('sheet');
          }}
        />
      )}

      {/* ── DELETE PHOTO CONFIRMATION MODAL ── */}
      {confirmDeletePhotoIdx !== null && character.photos[confirmDeletePhotoIdx] && (() => {
        const targetIdx = confirmDeletePhotoIdx;
        const targetPhoto = character.photos[targetIdx];
        const targetIsVideo = isVideoMediaItem(targetPhoto);
        const targetReady = isRenderableMediaUrl(targetPhoto.imageData);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Delete Character Media"
            {...backdropDismissProps(() => setConfirmDeletePhotoIdx(null))}
          >
            <div
              className="w-full max-w-sm border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3.5 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--danger)] flex items-center gap-1.5">
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>Delete Character Picture?</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setConfirmDeletePhotoIdx(null)}
                  aria-label="Cancel delete picture"
                  className="px-2 py-0.5 text-xs font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)]"
                >
                  ×
                </button>
              </div>
              <div className="p-3.5 space-y-3">
                <div className="border border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-center overflow-hidden max-h-48">
                  {!targetReady ? (
                    <div className="h-28 w-full flex items-center justify-center text-xs text-[var(--ink-muted)]">
                      Media preview unavailable
                    </div>
                  ) : targetIsVideo ? (
                    <video
                      src={targetPhoto.imageData}
                      muted
                      playsInline
                      className="max-h-48 w-full object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={targetPhoto.imageData}
                      alt={targetPhoto.caption || `Media ${targetIdx + 1}`}
                      className="max-h-48 w-full object-contain"
                    />
                  )}
                </div>
                <p className="text-xs text-[var(--ink-main)]">
                  Are you sure you want to permanently remove{' '}
                  <strong className="font-semibold">
                    {targetPhoto.caption || `Media ${targetIdx + 1}`}
                  </strong>{' '}
                  <span className="text-[var(--ink-muted)]">
                    (#{targetIdx + 1} of {character.photos.length})
                  </span>{' '}
                  from {character.name || 'this character'}?
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePhotoIdx(null)}
                    className="px-3 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const label = targetPhoto.caption || `Media ${targetIdx + 1}`;
                      removePhoto(targetIdx);
                      setConfirmDeletePhotoIdx(null);
                      announce(`Removed "${label}".`);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold border border-[var(--danger)] bg-[var(--danger)] text-white hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Picture</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── SYSTEM CONVERTER MODAL (CORPS -> EABA, Conversions 1 p. 1.1) ── */}
      <CorpsPrintDossierModal
        open={printDossierOpen}
        onClose={() => setPrintDossierOpen(false)}
        character={character}
        derived={derived}
        portraitCloudScope={
          user?.uid && activeRecordId
            ? { kind: 'user', uid: user.uid, charId: activeRecordId }
            : undefined
        }
      />

      <SystemConverterModal
        open={converterModalOpen}
        onClose={() => setConverterModalOpen(false)}
        sourceSystem="corps"
        corpsCharacter={character}
        isSignedIn={Boolean(user)}
        onSaveEabaCharacter={async (eabaChar, saveToCloud) => {
          if (onSaveEabaCharacter) {
            await onSaveEabaCharacter(eabaChar, saveToCloud);
          }
        }}
        onNotify={(msg) => announce(msg)}
      />

      {/* ── DISCORD EXPORT MODAL ── */}
      {discordOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Export Character Sheet to Discord"
          {...backdropDismissProps(() => setDiscordOpen(false))}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] flex flex-col border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 py-2.5 bg-[var(--bg-well)] border-b border-[var(--border-strong)] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Export CORPS Character Sheet</h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Auto-formatted for Discord with 44-char monospace tables &amp; safe ≤1,950-char splitting.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDiscordOpen(false)}
                aria-label="Close Discord export modal"
                className="px-2.5 py-1 text-xs font-bold border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)]"
              >
                Close ×
              </button>
            </div>

            <div className="p-3 border-b border-[var(--border-line)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap border border-[var(--border-line)]">
                  {CHAR_DISCORD_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDiscordMode(m.id)}
                      className={`px-2.5 py-1.5 text-xs border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        discordMode === m.id
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono-num font-semibold text-[var(--accent)]">
                  {discordFormatted.length.toLocaleString()} chars · {discordParts.length}{' '}
                  {discordParts.length === 1 ? 'message' : 'parts'}
                </span>
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">
                {CHAR_DISCORD_MODES.find((m) => m.id === discordMode)?.desc}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 bg-[var(--bg-canvas)] space-y-3">
              {discordParts.map((part, idx) => (
                <div key={idx} className="border border-[var(--border-line)] bg-[var(--bg-surface)]">
                  {discordParts.length > 1 && (
                    <div className="px-2.5 py-1 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex items-center justify-between text-[11px] font-mono-num">
                      <span className="font-bold">
                        Part {idx + 1} of {discordParts.length} ({part.length} chars)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyDiscordText(part, `part_${idx}`, `Part ${idx + 1}`)}
                        className="px-2 py-0.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                      >
                        {discordCopiedKey === `part_${idx}` ? 'Copied!' : `Copy Part ${idx + 1}`}
                      </button>
                    </div>
                  )}
                  <pre className="p-2.5 text-[11px] font-mono-num whitespace-pre-wrap break-words overflow-x-auto leading-relaxed">
                    {part}
                  </pre>
                </div>
              ))}
            </div>

            <div className="px-3.5 py-2.5 bg-[var(--bg-well)] border-t border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {discordParts.length > 1 &&
                  discordParts.map((part, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => copyDiscordText(part, `btn_${idx}`, `Part ${idx + 1}`)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                    >
                      {discordCopiedKey === `btn_${idx}` ? `Copied Part ${idx + 1}` : `Copy Part ${idx + 1}`}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => copyDiscordText(discordFormatted, 'all', 'Full Export')}
                  className={`px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    discordParts.length === 1
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                      : 'border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  {discordCopiedKey === 'all'
                    ? 'Copied!'
                    : discordParts.length === 1
                      ? 'Copy to Clipboard'
                      : 'Copy All (Combined)'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDiscordOpen(false)}
                className="px-3 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 1: CORPS CHARACTER SHEET ── */}
      {subTab === 'sheet' && (
        <div className="@container border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] p-2 @[640px]:p-4 space-y-3 min-w-0 max-w-full overflow-x-clip">
          {/* Header Bar */}
          <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-2 border-b-2 border-[var(--border-strong)] pb-3 min-w-0">
            {/* CORPS Badge */}
            <div className="@[760px]:col-span-3 @[1160px]:col-span-2 min-w-0 border border-[var(--border-strong)] bg-[var(--ink-main)] text-[var(--bg-surface)] px-3 py-2 flex flex-col justify-center">
              <div className="text-xl font-extrabold tracking-widest leading-none font-display">CORPS</div>
              <div className="text-[11px] uppercase tracking-wider opacity-75 mt-1">
                Character Sheet v1.0
              </div>
            </div>

            {/* Character Identity */}
            <div className="@[760px]:col-span-9 @[1160px]:col-span-5 min-w-0 grid grid-cols-1 @[420px]:grid-cols-2 @[620px]:grid-cols-3 gap-1.5 text-xs">
              <label className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}>
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">Name</span>
                {isLocked ? (
                  <div className="text-[var(--ink-main)] font-semibold text-xs truncate">
                    {character.name.trim() || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    placeholder="Operative name..."
                    value={character.name}
                    onChange={(e) => upd('name', e.target.value)}
                    className="w-full bg-transparent text-[var(--ink-main)] font-semibold text-xs focus:outline-none"
                  />
                )}
              </label>

              {(() => {
                const htMod = getTraitModHighlight('heightCm');
                return (
                  <label
                    className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}
                    style={htMod ? { borderColor: htMod.color } : undefined}
                    title={
                      htMod
                        ? `${htMod.title} — Normal CORPS height at Size ${signed(derived.sizeLevel)} is ${derived.normalHeightCm} cm`
                        : `Normal CORPS height at Size ${signed(derived.sizeLevel)} is ${derived.normalHeightCm} cm`
                    }
                  >
                    <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block truncate">
                      Height ({signed(derived.heightPctVsAvg)}% vs {derived.normalHeightCm}cm)
                    </span>
                    <div className="flex items-center gap-1">
                      <BufferedNumInput
                        value={character.heightCm}
                        min={0}
                        allowFloat
                        fallback={derived.normalHeightCm}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)] text-xs font-semibold"
                        onChange={(v) => upd('heightCm', v)}
                        className="w-full bg-transparent font-mono-num text-[var(--ink-main)] text-xs focus:outline-none"
                      />
                      <span className="text-[11px] text-[var(--ink-muted)] shrink-0">cm</span>
                      {htMod && (
                        <span
                          className="text-[10px] font-mono-num font-bold shrink-0"
                          style={{ color: htMod.color }}
                        >
                          →{derived.effectiveHeightCm}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })()}

              <div className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] truncate"
                    title={
                      derived.resolvedAgingConfig.countAgeForPoints
                        ? `Age bonus: ${signed(derived.ageBonusAp)} AP / ${signed(derived.ageBonusSp)} SP${
                            derived.agingRollApLoss > 0 || derived.agingRollSpLoss > 0
                              ? ` · Aging rolls applied: −${derived.agingRollApLoss} AP / −${derived.agingRollSpLoss} SP`
                              : ''
                          }`
                        : 'Age points disabled'
                    }
                  >
                    {derived.resolvedAgingConfig.countAgeForPoints
                      ? `Age (Mech · ${signed(derived.ageBonusAp - derived.agingRollApLoss)}/${signed(derived.ageBonusSp - derived.agingRollSpLoss)})`
                      : derived.agingRollApLoss > 0 || derived.agingRollSpLoss > 0
                        ? `Age (Aging −${derived.agingRollApLoss}/−${derived.agingRollSpLoss})`
                        : 'Age (Pts OFF)'}
                  </span>
                  {(() => {
                    const ads = character.advDisads || [];
                    const hasLongevity = ads.some((a) => (a.name || '').toLowerCase().includes('longevity'));
                    const isImmortal = ads.some((a) => (a.name || '').toLowerCase().includes('immortality'));
                    const shortEntry = ads.find((a) => (a.name || '').toLowerCase().includes('short lifespan'));
                    const shortLvls = shortEntry ? Math.max(1, Math.round(Math.abs(shortEntry.ap || 5) / 5)) : 0;
                    return (
                      <AgingRulesPopover
                        actualAge={character.age}
                        mechanicalAge={derived.mechanicalAge}
                        apparentAge={derived.apparentAge}
                        ageBonusAp={derived.ageBonusAp}
                        ageBonusSp={derived.ageBonusSp}
                        config={derived.resolvedAgingConfig}
                        onChange={(nextCfg) => upd('agingConfig', nextCfg)}
                        locked={isLocked}
                        hlt={derived.effectiveAttrs.HLT}
                        hasLongevity={hasLongevity}
                        shortLifespanLvls={shortLvls}
                        isImmortal={isImmortal}
                        agingRolls={character.agingRolls || []}
                        onUpdateAgingRolls={(nextRolls) => upd('agingRolls', nextRolls)}
                      />
                    );
                  })()}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  <BufferedNumInput
                    value={character.age}
                    min={0}
                    fallback={20}
                    locked={isLocked}
                    lockedClassName="font-mono-num text-[var(--ink-main)] text-xs font-semibold"
                    onChange={(v) => upd('age', v)}
                    className="w-14 bg-transparent font-mono-num text-[var(--ink-main)] text-xs focus:outline-none"
                  />
                  <span className="text-[11px] text-[var(--ink-muted)] shrink-0">yrs</span>
                  {derived.apparentAge !== character.age && (
                    <span
                      className="text-[10px] font-mono-num font-semibold text-[var(--accent)]"
                      title={`Mechanical Age ${character.age} (${signed(derived.ageBonusAp)} AP / ${signed(derived.ageBonusSp)} SP) → Physical / Apparent Age ${derived.apparentAge}`}
                    >
                      · Physical {derived.apparentAge}
                    </span>
                  )}
                </div>
              </div>

              <label className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}>
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">Occupation</span>
                {isLocked ? (
                  <div className="text-[var(--ink-main)] text-xs truncate">
                    {character.occupation.trim() || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    placeholder="Role / profession..."
                    value={character.occupation}
                    onChange={(e) => upd('occupation', e.target.value)}
                    className="w-full bg-transparent text-[var(--ink-main)] text-xs focus:outline-none"
                  />
                )}
              </label>

              <label
                className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}
                title={
                  derived.ambidexterityOffset > 0
                    ? `Ambidexterity active (−${derived.ambidexterityOffset} off-hand Diff / STR penalty, CORPS p. 24)`
                    : 'Optional Handedness (CORPS pp. 42, 60, 65: Off-hand weapon +2 Diff, unarmed/block +1 Diff; offset by 5 AP Physical Ad: Ambidexterity)'
                }
              >
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] flex items-center justify-between gap-1">
                  <span>Handedness</span>
                  {derived.ambidexterityOffset > 0 && (
                    <span className="text-[9.5px] font-mono-num text-[var(--accent)] normal-case">
                      Ambi +{derived.ambidexterityOffset}
                    </span>
                  )}
                </span>
                {isLocked ? (
                  <div className="text-[var(--ink-main)] text-xs truncate">
                    {character.handedness === 'right'
                      ? 'Right-Handed'
                      : character.handedness === 'left'
                        ? 'Left-Handed'
                        : '—'}
                  </div>
                ) : (
                  <select
                    value={character.handedness || ''}
                    onChange={(e) => upd('handedness', e.target.value as 'right' | 'left' | '')}
                    className="w-full bg-transparent text-[var(--ink-main)] text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="">Unspecified (Optional)</option>
                    <option value="right">Right-Handed</option>
                    <option value="left">Left-Handed</option>
                  </select>
                )}
              </label>

              {(() => {
                const wtMod = getTraitModHighlight('weightKg');
                const detached = Boolean(character.weightDetachedFromStr);
                const manualOverride = Boolean(character.weightManualOverride);
                return (
                  <div
                    className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}
                    style={wtMod ? { borderColor: wtMod.color } : undefined}
                    title={
                      wtMod
                        ? `${wtMod.title} — Normal CORPS weight for STR ${derived.effectiveAttrs.STR} at Size ${signed(derived.sizeLevel)} is ${derived.normalWeightKg} kg`
                        : detached
                          ? `Weight is detached from STR (custom mass). Normal STR ${derived.effectiveAttrs.STR} reference at Size ${signed(derived.sizeLevel)} would be ${derived.normalWeightKg} kg.`
                          : manualOverride
                            ? `Manual weight override (${character.weightKg} kg). Normal STR ${derived.effectiveAttrs.STR} weight is ${derived.normalWeightKg} kg. Click "Sync" to resume auto-scaling with STR.`
                            : `Auto-scales with STR (${derived.effectiveAttrs.STR} × 15 kg × Size ${derived.sizeEffects.massMult} = ${derived.normalWeightKg} kg)`
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] truncate">
                        {detached
                          ? 'Weight (Custom)'
                          : `Weight (${signed(derived.weightPctVsAvg)}% vs ${derived.normalWeightKg}kg)`}
                      </span>
                      {!isLocked && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {!detached && manualOverride && (
                            <button
                              type="button"
                              onClick={() =>
                                setCharacter((prev) => ({
                                  ...prev,
                                  weightKg: derived.normalWeightKg,
                                  weightManualOverride: false,
                                }))
                              }
                              title={`Reset weight to normal STR weight (${derived.normalWeightKg} kg) and re-enable STR auto-scaling`}
                              className="px-1 py-0 text-[9.5px] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold cursor-pointer"
                            >
                              Sync
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setCharacter((prev) => {
                                const nextDetached = !Boolean(prev.weightDetachedFromStr);
                                if (!nextDetached) {
                                  const normalKg =
                                    Math.round(
                                      Math.max(1, derived.effectiveAttrs.STR) *
                                        15 *
                                        sizeMassMultiplier(derived.sizeLevel) *
                                        100
                                    ) / 100;
                                  return {
                                    ...prev,
                                    weightDetachedFromStr: false,
                                    weightManualOverride: false,
                                    weightKg: normalKg,
                                  };
                                }
                                return { ...prev, weightDetachedFromStr: true };
                              })
                            }
                            title={
                              detached
                                ? 'Detached from STR — click to link normal weight back to STR'
                                : 'Linked to STR — click to detach weight from STR'
                            }
                            className={`inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] border cursor-pointer shrink-0 ${
                              detached
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                            }`}
                          >
                            {detached ? <Unlink2 className="w-2.5 h-2.5" /> : <Link2 className="w-2.5 h-2.5" />}
                            {detached ? 'Free' : 'STR'}
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <BufferedNumInput
                        value={character.weightKg}
                        min={0}
                        allowFloat
                        fallback={derived.normalWeightKg}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)] text-xs font-semibold"
                        onChange={(v) => {
                          if (Math.abs(v - character.weightKg) < 0.0001) return;
                          setCharacter((prev) => ({
                            ...prev,
                            weightKg: v,
                            weightManualOverride: true,
                          }));
                        }}
                        className="w-full bg-transparent font-mono-num text-[var(--ink-main)] text-xs focus:outline-none"
                      />
                      <span className="text-[11px] text-[var(--ink-muted)] shrink-0">kg</span>
                      {wtMod && (
                        <span
                          className="text-[10px] font-mono-num font-bold shrink-0"
                          style={{ color: wtMod.color }}
                        >
                          →{derived.effectiveWeightKg}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const szMod = getTraitModHighlight('sizeLevel');
                const baseSize = Number.isFinite(Number(character.sizeLevel)) ? Math.round(Number(character.sizeLevel)) : 0;
                return (
                  <label
                    className={`min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}
                    style={szMod ? { borderColor: szMod.color } : undefined}
                    title={
                      szMod
                        ? `${szMod.title} — ${derived.sizeEffects.summary}`
                        : `CORPS p. 26 Size Level (5 AP/lvl). ${derived.sizeEffects.summary}`
                    }
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)]">
                        Size Lvl
                      </span>
                      {!isLocked && (
                        <span className="text-[9.5px] font-mono-num text-[var(--ink-muted)]" title="Add Size trait in Ads & Disads (5 AP per level)">
                          ×{derived.sizeEffects.massMult} mass
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BufferedNumInput
                        value={baseSize}
                        fallback={0}
                        locked={isLocked}
                        lockedDisplay={derived.sizeLevel === 0 ? '0 (Normal)' : signed(derived.sizeLevel)}
                        lockedClassName="font-mono-num text-[var(--ink-main)] text-xs font-semibold"
                        onChange={(v) => {
                          const nextSize = Math.round(v);
                          setCharacter((prev) => {
                            const prevSize = Number.isFinite(Number(prev.sizeLevel))
                              ? Math.round(Number(prev.sizeLevel))
                              : 0;
                            if (nextSize === prevSize) return prev;
                            const scaled = scaleBodyForSizeChange(
                              prev.weightKg,
                              prev.heightCm,
                              prevSize,
                              nextSize
                            );
                            return {
                              ...prev,
                              sizeLevel: nextSize,
                              weightKg: scaled.weightKg,
                              heightCm: scaled.heightCm,
                            };
                          });
                        }}
                        className="w-12 bg-transparent font-mono-num text-[var(--ink-main)] text-xs focus:outline-none"
                      />
                      {!isLocked && derived.sizeLevel !== baseSize && (
                        <span
                          className="text-[10px] font-mono-num font-bold shrink-0"
                          style={{ color: szMod ? szMod.color : 'var(--accent)' }}
                          title="Effective Size Level including traits/powers"
                        >
                          →{signed(derived.sizeLevel)}
                        </span>
                      )}
                      {derived.sizeLevel !== 0 && (
                        <span
                          className="text-[10px] font-mono-num truncate font-semibold"
                          style={{ color: szMod ? szMod.color : 'var(--accent)' }}
                        >
                          Hit {signed(derived.sizeToHitMod)} · Rch {signed(derived.sizeReachMod)} · Mv {signed(derived.sizeMoveMod)}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })()}

              <label className={`col-span-1 @[420px]:col-span-2 @[620px]:col-span-3 min-w-0 px-2 py-1 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-well)]'}`}>
                <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] block">Background</span>
                {isLocked ? (
                  <div className="text-[var(--ink-main)] text-xs">
                    {character.background.trim() || '—'}
                  </div>
                ) : (
                  <input
                    type="text"
                    placeholder="Origin / history..."
                    value={character.background}
                    onChange={(e) => upd('background', e.target.value)}
                    className="w-full bg-transparent text-[var(--ink-main)] text-xs focus:outline-none"
                  />
                )}
              </label>
            </div>

            {/* Points Total Breakdown Box */}
            <div className="@[760px]:col-span-12 @[1160px]:col-span-5 grid grid-cols-1 @[480px]:grid-cols-3 gap-1.5 text-xs min-w-0">
              {(() => {
                const apMod = getTraitModHighlight('apBudget');
                return (
                  <div
                    className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-2 py-1"
                    style={apMod ? { borderColor: apMod.color } : undefined}
                    title={apMod?.title}
                  >
                    <div className="flex items-center justify-between text-[11px] uppercase text-[var(--ink-muted)]">
                      <span>AP (Base / Left)</span>
                      <span
                        className={`font-mono-num font-bold text-xs ${derived.remainingAp < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent)]'}`}
                        style={apMod && derived.remainingAp >= 0 ? { color: apMod.color } : undefined}
                      >
                        {derived.remainingAp}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">Base:</span>
                      <BufferedNumInput
                        value={character.baseAp}
                        fallback={150}
                        locked={isLocked}
                        lockedClassName="font-mono-num font-bold text-[var(--ink-main)]"
                        onChange={(v) => upd('baseAp', v)}
                        className="w-14 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num font-bold text-[var(--ink-main)]"
                      />
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--ink-muted)] mt-0.5 leading-tight">
                      Age {signed(derived.ageBonusAp)}
                      {derived.agingRollApLoss > 0 ? ` · Aging −${derived.agingRollApLoss}` : ''} · Jnl {signed(derived.journalApDelta)} · Used {derived.attrApSpent + derived.advApSum + derived.powerApSum + derived.aspApSpent}
                      {derived.aspApSpent > 0 ? ` (ASP ${derived.aspApSpent})` : ''}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const spMod = getTraitModHighlight('spBudget');
                return (
                  <div
                    className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-2 py-1"
                    style={spMod ? { borderColor: spMod.color } : undefined}
                    title={spMod?.title}
                  >
                    <div className="flex items-center justify-between text-[11px] uppercase text-[var(--ink-muted)]">
                      <span>SP (Base / Left)</span>
                      <span
                        className={`font-mono-num font-bold text-xs ${derived.remainingSp < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent-sec)]'}`}
                        style={spMod && derived.remainingSp >= 0 ? { color: spMod.color } : undefined}
                      >
                        {derived.remainingSp}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">Base:</span>
                      <BufferedNumInput
                        value={character.baseSp}
                        fallback={100}
                        locked={isLocked}
                        lockedClassName="font-mono-num font-bold text-[var(--ink-main)]"
                        onChange={(v) => upd('baseSp', v)}
                        className="w-14 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num font-bold text-[var(--ink-main)]"
                      />
                    </div>
                    <div className="text-[11px] font-mono-num text-[var(--ink-muted)] mt-0.5 leading-tight">
                      Age {signed(derived.ageBonusSp)}
                      {derived.agingRollSpLoss > 0 ? ` · Aging −${derived.agingRollSpLoss}` : ''} · Jnl {signed(derived.journalSpDelta)} · Used {derived.skillCostSum + derived.skillMiscSum + derived.advSpSum + derived.powerSpSum + derived.aspSpSpent}
                      {derived.aspSpSpent > 0 ? ` (ASP ${derived.aspSpSpent})` : ''}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const aspMod = getTraitModHighlight('asp');
                const setSplitAsp = (patch: { aspFromAp?: number; aspFromSp?: number; aspFree?: number }) => {
                  setCharacter((prev) => {
                    const hasSplit =
                      prev.aspFromAp !== undefined || prev.aspFromSp !== undefined || prev.aspFree !== undefined;
                    const legacyVal = Math.max(0, Number(prev.asp) || 0);
                    const legacySrc = prev.aspSource === 'ap' || prev.aspSource === 'sp' ? prev.aspSource : 'none';
                    const curAp = hasSplit ? Math.max(0, Number(prev.aspFromAp) || 0) : legacySrc === 'ap' ? legacyVal : 0;
                    const curSp = hasSplit ? Math.max(0, Number(prev.aspFromSp) || 0) : legacySrc === 'sp' ? legacyVal : 0;
                    const curFree = hasSplit ? Math.max(0, Number(prev.aspFree) || 0) : legacySrc === 'none' ? legacyVal : 0;
                    const nextAp = Math.max(0, patch.aspFromAp ?? curAp);
                    const nextSp = Math.max(0, patch.aspFromSp ?? curSp);
                    const nextFree = Math.max(0, patch.aspFree ?? curFree);
                    return {
                      ...prev,
                      aspFromAp: nextAp,
                      aspFromSp: nextSp,
                      aspFree: nextFree,
                      asp: nextAp + nextSp + nextFree,
                    };
                  });
                };
                return (
                  <div
                    className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-2 py-1"
                    style={aspMod ? { borderColor: aspMod.color } : undefined}
                    title={aspMod?.title}
                  >
                    <div className="flex items-center justify-between text-[11px] uppercase text-[var(--ink-muted)]">
                      <span>ASP&apos;s</span>
                      <span
                        className="font-mono-num font-bold text-xs text-[var(--ink-main)]"
                        style={aspMod ? { color: aspMod.color } : undefined}
                      >
                        {derived.aspTotal}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1 mt-0.5">
                      <label className="flex flex-col" title="ASP bought from Attribute Points (deducts from AP)">
                        <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">AP</span>
                        <BufferedNumInput
                          value={derived.aspFromAp}
                          min={0}
                          fallback={0}
                          locked={isLocked}
                          lockedClassName="font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                          onChange={(v) => setSplitAsp({ aspFromAp: Math.max(0, v) })}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                        />
                      </label>
                      <label className="flex flex-col" title="ASP bought from Skill Points (deducts from SP)">
                        <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">SP</span>
                        <BufferedNumInput
                          value={derived.aspFromSp}
                          min={0}
                          fallback={0}
                          locked={isLocked}
                          lockedClassName="font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                          onChange={(v) => setSplitAsp({ aspFromSp: Math.max(0, v) })}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                        />
                      </label>
                      <label className="flex flex-col" title="Free / bonus ASP (deducts from neither pool)">
                        <span className="text-[9.5px] uppercase text-[var(--ink-muted)]">Free</span>
                        <BufferedNumInput
                          value={derived.aspFree}
                          min={0}
                          fallback={0}
                          locked={isLocked}
                          lockedClassName="font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                          onChange={(v) => setSplitAsp({ aspFree: Math.max(0, v) })}
                          className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                        />
                      </label>
                    </div>
                    <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)] mt-0.5 leading-tight">
                      Jnl {signed(derived.journalAspDelta)} · −AP {derived.aspApSpent} · −SP {derived.aspSpSpent}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Folder, Campaign TL & Live Presence Privacy Strip */}
            {!isSharedTab && (
              <div className="@[760px]:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--border-line)] text-xs min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isLocked ? (
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
                      <span>
                        <strong className="uppercase">Folder:</strong>{' '}
                        <span className="text-[var(--ink-main)] font-medium">{sanitizeCharFolder(character.folder)}</span>
                      </span>
                      <span>
                        <strong className="uppercase">Campaign TL:</strong>{' '}
                        <span className="text-[var(--ink-main)] font-mono-num font-bold">TL {Math.max(1, Math.min(19, Math.round(Number(character.campaignTl) || 10)))}</span>
                      </span>
                      <span>
                        <strong className="uppercase">Live Presence:</strong>{' '}
                        <span className="text-[var(--ink-main)] font-medium">
                          {sanitizePresencePrivacy(character.presencePrivacy) === 'public'
                            ? 'Public'
                            : sanitizePresencePrivacy(character.presencePrivacy) === 'viewing_only'
                              ? 'Viewing Only'
                              : 'Hidden'}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <>
                      <label
                        className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 max-w-full min-w-0"
                        title="Choose character folder (manage folders in the Roster tab)"
                      >
                        <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] shrink-0">Folder</span>
                        <select
                          value={sanitizeCharFolder(character.folder)}
                          onChange={(e) => upd('folder', sanitizeCharFolder(e.target.value))}
                          className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)] min-w-0 max-w-full sm:min-w-[110px]"
                        >
                          {existingCharFolders.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label
                        className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 max-w-full min-w-0"
                        title="Campaign Tech Level attached to this character — sets default TL across Forge builders and Field Calculators"
                      >
                        <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] shrink-0">Campaign TL</span>
                        <BufferedNumInput
                          value={Math.max(1, Math.min(19, Math.round(Number(character.campaignTl) || 10)))}
                          min={1}
                          max={19}
                          fallback={10}
                          onChange={(v) => upd('campaignTl', Math.max(1, Math.min(19, Math.round(v) || 10)))}
                          className="w-12 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-center font-mono-num font-bold text-[11px] text-[var(--ink-main)]"
                        />
                      </label>

                      <label
                        className="flex items-center gap-1.5 border border-[var(--border-line)] bg-[var(--bg-well)] px-2 py-1 max-w-full min-w-0"
                        title="Controls what live presence status teammates and share viewers see when this character is open"
                      >
                        <span className="text-[11px] font-semibold uppercase text-[var(--ink-muted)] shrink-0">Live Presence</span>
                        <select
                          value={sanitizePresencePrivacy(character.presencePrivacy)}
                          onChange={(e) => upd('presencePrivacy', e.target.value as PresencePrivacy)}
                          className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1.5 py-0.5 text-[11px] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)] min-w-0 max-w-full"
                        >
                          <option value="public">Public (Viewing + Editing)</option>
                          <option value="viewing_only">Viewing Only (Hide Editing)</option>
                          <option value="hidden">Private / Hidden (Broadcast Nothing)</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>

                {!isLocked && (
                  <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                    <span>
                      {isActiveInCloud
                        ? 'Cloud saves automatically mirror to active Character Shares & Parties.'
                        : 'Save to Cloud to share live or join a Party.'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Main Dossier Grid: Normal 3-column desktop sheet, or balanced 2×2 layout ONLY when wide sidebar is pinned */}
          <div
            className={
              wideSidebarPinned
                ? 'grid grid-cols-1 @[560px]:grid-cols-[clamp(260px,38%,390px)_minmax(0,1fr)] gap-3 items-start'
                : 'grid grid-cols-1 lg:grid-cols-[minmax(250px,360px)_minmax(0,1.35fr)_minmax(0,1fr)] gap-3 items-start'
            }
          >
            {/* COLUMN 1: Compact Attributes + Carrying Capacity + Ads & Disads + Finances */}
            <div className="min-w-0 space-y-3">
              {/* Attributes */}
              <div className="border border-[var(--border-strong)] w-full">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1 grid grid-cols-12 text-[11px] font-bold">
                  <span className="col-span-4 italic">Attributes</span>
                  <span className="col-span-3 text-center">Lv</span>
                  <span className="col-span-2 text-center" title="ROUND(Attr / 4)">Apt</span>
                  <span className="col-span-3 text-right">Pts / Roll</span>
                </div>
                {CHAR_ATTR_KEYS.map((k) => {
                  const attrMod = getTraitModHighlight(k);
                  const effVal = derived.effectiveAttrs[k];
                  const subAtts = derived.attrAttachments[k] || [];
                  const pwrAptBoost = derived.powerAptSkillBoost[k] || 0;
                  return (
                    <React.Fragment key={k}>
                      <div
                        title={[
                          attrMod?.title,
                          pwrAptBoost !== 0
                            ? `Power Aptitude boost: ${pwrAptBoost > 0 ? `+${pwrAptBoost}` : pwrAptBoost} to all ${k}-based skills`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || undefined}
                        className="grid grid-cols-12 items-center px-2 py-1 text-xs border-b last:border-b-0 border-[var(--border-line)]"
                        style={attrMod ? { boxShadow: `inset 3px 0 0 ${attrMod.color}` } : undefined}
                      >
                        <div className="col-span-4 flex items-center gap-1 min-w-0">
                          <span
                            className="font-bold text-[var(--ink-main)]"
                            style={attrMod ? { color: attrMod.color } : undefined}
                          >
                            {k}
                          </span>
                          <TraitCostModPopover
                            value={character.attrCostMods?.[k]}
                            onChange={(nextMod) => updAttrCostMod(k, nextMod)}
                            labelContext={k}
                            locked={isLocked}
                          />
                        </div>
                        <div className="col-span-3 flex items-center justify-center gap-0.5 sm:gap-1 min-w-0">
                          <BufferedNumInput
                            value={character.attrs[k]}
                            min={0}
                            fallback={1}
                            locked={isLocked}
                            lockedClassName="font-mono-num font-bold text-[var(--ink-main)]"
                            onChange={(v) => updAttr(k, v)}
                            className="w-10 sm:w-12 text-center font-mono-num bg-[var(--bg-canvas)] border border-[var(--border-line)] py-0.5 text-[var(--ink-main)]"
                          />
                          {attrMod && (
                            <span
                              className="font-mono-num font-bold text-[10.5px] sm:text-[11px] shrink-0"
                              style={{ color: attrMod.color }}
                            >
                              →{effVal}
                            </span>
                          )}
                        </div>
                        <span
                          className="col-span-2 text-center font-mono-num text-[var(--ink-muted)] font-semibold"
                          style={attrMod ? { color: attrMod.color } : undefined}
                        >
                          {derived.attrApt[k]}
                        </span>
                        <div className="col-span-3 flex items-center justify-end gap-1">
                          <span className="font-mono-num font-semibold bg-[var(--bg-well)] px-1.5 py-0.5">
                            {derived.attrCost[k]}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              openQuickRoll({
                                mode: 'corps_test',
                                skillKey: `attr:${k}`,
                                label: `${k} Attribute Test`,
                                statValue: effVal,
                                autoRoll: true,
                              })
                            }
                            title={`Roll CORPS 1d10 test for ${k} (${effVal})`}
                            aria-label={`Roll ${k} test`}
                            className="p-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                          >
                            <Dices className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      {subAtts.map((att) => (
                        <div
                          key={`${k}-att-${att.id}`}
                          title={`${att.sourceKind === 'power' ? 'Power' : 'Trait'}: ${att.sourceName} (${att.delta > 0 ? `+${att.delta}` : att.delta} ${k} · ${att.label}) → Effective ${att.effectiveValue} (Apt ${att.effectiveApt})${att.allowForSkills ? ' · Selectable in Skills Attr dropdown' : ''}`}
                          className="grid grid-cols-12 items-center pl-4 pr-2 py-0.5 text-[11px] bg-[var(--bg-canvas)]/70 border-b last:border-b-0 border-[var(--border-line)]"
                          style={{ boxShadow: `inset 3px 0 0 ${att.color}` }}
                        >
                          <div className="col-span-4 flex items-center gap-1 min-w-0">
                            <span className="text-[var(--ink-muted)] shrink-0">↳</span>
                            <span className="truncate font-semibold" style={{ color: att.color }}>
                              {att.label}
                            </span>
                          </div>
                          <div className="col-span-3 text-center font-mono-num font-bold" style={{ color: att.color }}>
                            {att.effectiveValue}{' '}
                            <span className="text-[9.5px] font-normal text-[var(--ink-muted)]">
                              ({att.delta > 0 ? `+${att.delta}` : att.delta})
                            </span>
                          </div>
                          <span className="col-span-2 text-center font-mono-num text-[var(--ink-muted)]">
                            {att.effectiveApt}
                          </span>
                          <div className="col-span-3 flex items-center justify-end gap-1">
                            <span className="text-[9.5px] text-[var(--ink-muted)] truncate max-w-[56px]">
                              {att.sourceKind === 'power' ? 'Pwr' : 'Trait'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openQuickRoll({
                                  mode: 'corps_test',
                                  skillKey: `att:${att.id}`,
                                  label: `${k}: ${att.label}`,
                                  statValue: att.effectiveValue,
                                  autoRoll: true,
                                })
                              }
                              title={`Roll ${k}: ${att.label} (${att.effectiveValue})`}
                              aria-label={`Roll ${k} ${att.label}`}
                              className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                            >
                              <Dices className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </React.Fragment>
                  );
                })}
              </div>

              {/* Carrying Capacity */}
              <div className="border border-[var(--border-strong)]">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1 flex items-center justify-between text-[11px]">
                  <span className="font-bold italic">Carrying Capacity</span>
                  <span className="font-mono-num font-semibold text-[var(--accent)]">
                    {derived.carriedMassKg} kg
                  </span>
                </div>
                {(derived.overweightEncumbranceKg > 0 || character.ignoreOverweightEncumbrance) && (
                  <div className="px-2 py-1 bg-[var(--warn-soft)]/50 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span
                      className="text-[var(--ink-main)] font-mono-num"
                      title="CORPS p. 15: Weight > 20% above normal body mass counts as permanent encumbrance unless ignored."
                    >
                      Overweight Enc: <strong>+{derived.overweightEncumbranceKg} kg</strong>
                    </span>
                    {!isLocked && (
                      <label className="inline-flex items-center gap-1 cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink-main)]">
                        <input
                          type="checkbox"
                          checked={Boolean(character.ignoreOverweightEncumbrance)}
                          onChange={(e) => upd('ignoreOverweightEncumbrance', e.target.checked)}
                          className="accent-[var(--accent)]"
                        />
                        <span>Ignore</span>
                      </label>
                    )}
                  </div>
                )}
                <div className="divide-y divide-[var(--border-line)] text-[11.5px]">
                  {derived.carryRows.map((row) => (
                    <div
                      key={row.label}
                      className={`grid grid-cols-12 px-2 py-0.5 items-center ${
                        row.active
                          ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                          : 'text-[var(--ink-main)]'
                      }`}
                    >
                      <span className="col-span-6 italic truncate">{row.label}</span>
                      <span className="col-span-4 text-right font-mono-num">{row.maxKg} kg</span>
                      <span className="col-span-2 text-right font-mono-num">
                        {row.penalty === 0 ? '-0' : row.penalty}
                      </span>
                    </div>
                  ))}
                </div>
                {/* Strict CORPS 2nd Edition Physical Measures (pp. 5, 41, 83, 92–93) */}
                <div className="border-t border-[var(--border-strong)] bg-[var(--bg-well)]/70 px-2 py-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    <span>Physical Measures (STR {derived.effectiveAttrs.STR} · Apt {physLimits.strApt})</span>
                    <span className="font-mono-num">MaxCap {physLimits.maxCapKg.toLocaleString()} kg</span>
                  </div>
                  <div className="space-y-0.5 text-[10.5px] font-mono-num">
                    <div className="flex justify-between gap-1.5" title="Normal Full Carry (+2 enc.) = STR² | Unencumbered (+0) = round(STR² × 0.25)">
                      <span className="text-[var(--ink-muted)] font-sans">Carry (+2 / +0)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.fullLoadKg.toLocaleString()} / {physLimits.unencumberedKg.toLocaleString()} kg
                      </strong>
                    </div>
                    <div className="flex justify-between gap-1.5" title="CORPS p. 92: Hold / Pull / Deadlift — 2-Arm = 5×STR², 1-Arm = maxCap ÷ 2">
                      <span className="text-[var(--ink-muted)] font-sans">Hold/Pull/Deadlift (2H/1H)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.holdPullDeadlift2ArmKg.toLocaleString()} / {physLimits.holdPullDeadlift1ArmKg.toLocaleString()} kg
                      </strong>
                    </div>
                    <div className="flex justify-between gap-1.5" title="CORPS p. 92: Arm Push / Press — 2-Arm = maxCap ÷ 2, 1-Arm = maxCap ÷ 4">
                      <span className="text-[var(--ink-muted)] font-sans">Arm Push/Press (2H/1H)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.armPushPress2ArmKg.toLocaleString()} / {physLimits.armPushPress1ArmKg.toLocaleString()} kg
                      </strong>
                    </div>
                    <div className="flex justify-between gap-1.5" title="CORPS p. 92: Braced Leg Push — 2-Leg = maxCap × 4, 1-Leg = maxCap × 2">
                      <span className="text-[var(--ink-muted)] font-sans">Leg Push, Braced (2L/1L)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.legPush2LegKg.toLocaleString()} / {physLimits.legPush1LegKg.toLocaleString()} kg
                      </strong>
                    </div>
                    <div
                      className="flex justify-between gap-1.5"
                      title={`CORPS p. 92: Stand Horiz = 2 × fractional STR Apt (Eff Jump STR ${physLimits.jumpStr} ÷ 4 = ${physLimits.jumpStrApt}, ×2 = ${physLimits.standingHorizJumpM} m); Stand Vert = H ÷ 4 (4m horiz per 1m up). Includes Legs/Jumping trait${physLimits.jumpLegBonus !== 0 ? ` (${physLimits.jumpLegBonus > 0 ? '+' : ''}${physLimits.jumpLegBonus})` : ''}, underweight${physLimits.underweightJumpBonus > 0 ? ` (+${physLimits.underweightJumpBonus})` : ''}, encumbrance/overweight, exertion, and leg/body injuries.`}
                    >
                      <span className="text-[var(--ink-muted)] font-sans">Jump, Stand (H / V)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.standingHorizJumpM} / {physLimits.standingVertJumpM} m
                      </strong>
                    </div>
                    <div
                      className="flex justify-between gap-1.5"
                      title={`CORPS p. 92: Run Horiz = Stand Horiz (${physLimits.standingHorizJumpM} m) + MaxMove÷2 (${physLimits.maxRunMs}÷2 m); Run Vert = Run Horiz ÷ 4. Jumping down adds +1m horiz per 1m dropped (up to Move).`}
                    >
                      <span className="text-[var(--ink-muted)] font-sans">Jump, Run (H / V)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.runningHorizJumpM} / {physLimits.runningVertJumpM} m
                      </strong>
                    </div>
                    <div className="flex justify-between gap-1.5" title="CORPS p. 92: min(100, STR² ÷ (2 × mass_kg))">
                      <span className="text-[var(--ink-muted)] font-sans">Throw (1kg / 5kg)</span>
                      <strong className="text-[var(--ink-main)]">
                        {physLimits.maxThrow1KgM} / {physLimits.maxThrow5KgM} m
                      </strong>
                    </div>
                    <div
                      className="pt-0.5 border-t border-[var(--border-line)] text-[10px] leading-snug"
                      title={`CORPS pp. 41, 93: Swimming 1 m/s = Diff 3 vs ${physLimits.swimSkillSource}. Exertion Pool = sum(1..HLT ${derived.exertionBaseHlt}${
                        derived.exertionBaseHlt !== derived.effectiveAttrs.HLT ? ` [Base ${derived.effectiveAttrs.HLT} + Exertion Aspect]` : ''
                      }) = ${physLimits.exertionPool}.`}
                    >
                      <div className="flex justify-between gap-1.5">
                        <span className="text-[var(--ink-muted)] font-sans">Swim (1 m/s = Diff 3)</span>
                        <strong className={physLimits.swimAutoSuccess ? 'text-[var(--ok)]' : 'text-[var(--ink-main)]'}>
                          {physLimits.swimStatusLabel}
                        </strong>
                      </div>
                      <div className="flex justify-between gap-1 text-[9.5px] text-[var(--ink-muted)]">
                        <span className="truncate font-sans">{physLimits.swimSkillSource}</span>
                        <span className="shrink-0">
                          Exert Pool {physLimits.exertionPool}
                          {derived.exertionBaseHlt !== derived.effectiveAttrs.HLT ? ` (HLT ${derived.exertionBaseHlt})` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Advantages & Disad (+ Dropzone + Pre-Select Catalog) */}
              <div
                onDragOver={(e) => {
                  if (!isLocked && dragTrait) {
                    e.preventDefault();
                    setTraitDropOver(true);
                  }
                }}
                onDragLeave={() => setTraitDropOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setTraitDropOver(false);
                  if (!isLocked && dragTrait) {
                    addAdvDisad(dragTrait);
                    setDragTrait(null);
                  }
                }}
                className={`border transition-colors ${
                  traitDropOver
                    ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)]'
                }`}
              >
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="font-bold italic">Advantages &amp; Disad.</span>
                  {!isLocked && (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDutyPickerOpen((o) => !o);
                          setTraitCatalogOpen(false);
                        }}
                        title="Add a Party, Saved, or CORPS p. 20 Duty Package as a normal trait with benefits & detriments in Notes"
                        className={`px-1.5 py-0.5 border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-0.5 ${
                          dutyPickerOpen
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <Briefcase className="w-2.5 h-2.5" />
                        <span>Duty Pkgs</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTraitCatalogOpen((o) => !o);
                          setDutyPickerOpen(false);
                        }}
                        className={`px-1.5 py-0.5 border text-[11px] font-semibold cursor-pointer ${
                          traitCatalogOpen
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {traitCatalogOpen ? 'Hide Catalog' : 'Catalog'}
                      </button>
                      <button
                        type="button"
                        onClick={() => addAdvDisad()}
                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--accent)] cursor-pointer hover:border-[var(--accent)]"
                      >
                        + Row
                      </button>
                    </div>
                  )}
                </div>

                {/* Collapsible Duty Packages Picker (Party + Saved + CORPS p. 20 Presets) */}
                {!isLocked && dutyPickerOpen && (
                  <div className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[var(--ink-main)]">
                        Add Duty Package as Trait (CORPS p. 20)
                      </span>
                      {onOpenCampaignTab && (
                        <button
                          type="button"
                          onClick={onOpenCampaignTab}
                          className="text-[10.5px] text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Manage in Campaign →
                        </button>
                      )}
                    </div>
                    <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                      {mergedDutyPickerPackages.map(({ pkg, badge }) => (
                        <div
                          key={`${badge}:${pkg.id}`}
                          className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="font-bold text-[var(--ink-main)]">{pkg.name}</span>
                              <span className="px-1 py-0 text-[9.5px] uppercase font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                {badge}
                              </span>
                              <span className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                                {pkg.apCost} AP / {pkg.spCost} SP
                              </span>
                            </div>
                            <div className="text-[10px] text-[var(--ink-muted)] line-clamp-2 mt-0.5">
                              {formatDutyPackageTraitNote(pkg)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => addDutyPackageTrait(pkg)}
                            className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 shrink-0"
                          >
                            + Add
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Collapsible Pre-Select & Drag-and-Drop CORPS Trait Catalog (Core + Expansion) */}
                {!isLocked && traitCatalogOpen && (
                  <div className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 space-y-1.5">
                    <div className="flex gap-1 text-[11px]">
                      <input
                        type="text"
                        placeholder="Search Core, Expansion & Supplement traits..."
                        value={traitSearch}
                        onChange={(e) => setTraitSearch(e.target.value)}
                        className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      <select
                        value={traitCatFilter}
                        onChange={(e) =>
                          setTraitCatFilter(e.target.value as 'all' | 'core' | 'expansion' | 'supplement')
                        }
                        className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                      >
                        <option value="all">All Books ({CORPS_TRAITS_CATALOG.length})</option>
                        <option value="core">CORPS Core Book</option>
                        <option value="expansion">CORPS Rules Expansion</option>
                        <option value="supplement">Supplements (TL / DT / Apoc)</option>
                      </select>
                      <select
                        value={traitKindFilter}
                        onChange={(e) => setTraitKindFilter(e.target.value as 'all' | 'advantage' | 'disadvantage')}
                        className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                      >
                        <option value="all">All Kinds</option>
                        <option value="advantage">Ads (+Cost)</option>
                        <option value="disadvantage">Disads (−Bonus)</option>
                      </select>
                    </div>
                    <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-line)] border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      {filteredTraits.map((tr) => (
                        <div
                          key={tr.id}
                          draggable
                          onDragStart={() => setDragTrait(tr)}
                          onDragEnd={() => setDragTrait(null)}
                          className="px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] cursor-grab active:cursor-grabbing hover:bg-[var(--bg-well)]"
                          title={tr.summary}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="font-semibold text-[var(--ink-main)] truncate">{tr.name}</span>
                              {tr.category === 'expansion' && (
                                <span className="text-[11px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--accent-sec)] shrink-0">
                                  EXP
                                </span>
                              )}
                              {tr.category === 'supplement' && (
                                <span className="text-[11px] font-mono-num px-1 bg-[var(--bg-well)] border border-[var(--border-line)] text-[var(--accent)] shrink-0">
                                  SUP
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] truncate">{tr.summary}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => addAdvDisad(tr)}
                            className="px-1.5 py-0.5 text-[11px] font-mono-num font-bold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] shrink-0 cursor-pointer hover:border-[var(--accent)]"
                          >
                            + {tr.defaultAp !== 0 ? `${tr.defaultAp}AP` : `${tr.defaultSp}SP`}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="w-full overflow-x-auto">
                  <div className="min-w-[330px]">
                <div className="grid grid-cols-12 px-2 py-0.5 text-[11px] text-[var(--ink-muted)] border-b border-[var(--border-line)] select-none">
                  <button
                    type="button"
                    onClick={() => sortTraitsBy('name')}
                    className={`${isLocked ? 'col-span-8' : 'col-span-5'} text-left hover:text-[var(--accent)] cursor-pointer flex items-center gap-0.5`}
                    title="Sort traits alphabetically"
                  >
                    <span>Trait</span>
                    {traitSort?.col === 'name' && (
                      <span className="text-[9px] text-[var(--accent)]">{traitSort.dir === 'asc' ? '▲' : '▼'}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => sortTraitsBy('ap')}
                    className="col-span-2 text-right hover:text-[var(--accent)] cursor-pointer flex items-center justify-end gap-0.5"
                    title="Sort traits by AP"
                  >
                    <span>AP</span>
                    {traitSort?.col === 'ap' && (
                      <span className="text-[9px] text-[var(--accent)]">{traitSort.dir === 'asc' ? '▲' : '▼'}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => sortTraitsBy('sp')}
                    className="col-span-2 text-right hover:text-[var(--accent)] cursor-pointer flex items-center justify-end gap-0.5"
                    title="Sort traits by SP"
                  >
                    <span>SP</span>
                    {traitSort?.col === 'sp' && (
                      <span className="text-[9px] text-[var(--accent)]">{traitSort.dir === 'asc' ? '▲' : '▼'}</span>
                    )}
                  </button>
                  {!isLocked && <span className="col-span-3 text-right">Note/Del</span>}
                </div>
                {character.advDisads.length === 0 ? (
                  <div className="px-2 py-2.5 text-[11px] text-[var(--ink-muted)] italic">
                    {isLocked
                      ? 'None recorded.'
                      : 'Click "Catalog" to drag/pick Core + Expansion traits, or "+ Row". Positive costs pts; negative grants pts.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-line)]">
                    {character.advDisads.map((a, aIdx) => {
                      const hasNote = Boolean(a.note && a.note.trim());
                      const noteOpen = Boolean(expandedTraitNotes[a.id]);
                      const mods = Array.isArray(a.modifiers) ? a.modifiers : [];
                      const tColor = a.highlightColor || DEFAULT_TRAIT_HIGHLIGHT_COLOR;
                      const isDropTarget = dragOverTraitRowId === a.id && dragTraitRowId && dragTraitRowId !== a.id;
                      const nextTrait = character.advDisads[aIdx + 1];
                      const isLastPinned = Boolean(a.pinned && nextTrait && !nextTrait.pinned);
                      return (
                        <div
                          key={a.id}
                          draggable={!isLocked}
                          onDragStart={(e) => {
                            if (isLocked) return;
                            e.stopPropagation();
                            setDragTraitRowId(a.id);
                          }}
                          onDragOver={(e) => {
                            if (isLocked || !dragTraitRowId || dragTraitRowId === a.id) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragOverTraitRowId(a.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverTraitRowId === a.id) setDragOverTraitRowId(null);
                          }}
                          onDrop={(e) => {
                            if (isLocked || !dragTraitRowId) return;
                            e.preventDefault();
                            e.stopPropagation();
                            reorderTraitRows(dragTraitRowId, a.id);
                            setDragTraitRowId(null);
                            setDragOverTraitRowId(null);
                          }}
                          onDragEnd={() => {
                            setDragTraitRowId(null);
                            setDragOverTraitRowId(null);
                          }}
                          className={`px-1.5 py-1 space-y-1 text-[11px] ${
                            a.pinned ? 'bg-[var(--accent-soft)]/25' : ''
                          } ${isLastPinned ? 'border-b-2 border-b-[var(--accent)]/60' : ''} ${
                            isDropTarget ? 'border-t-2 border-t-[var(--accent)] bg-[var(--accent-soft)]/40' : ''
                          }`}
                        >
                          <div className="grid grid-cols-12 gap-1 items-center">
                            {isLocked ? (
                              <div className="col-span-8 min-w-0 font-medium text-[var(--ink-main)] flex items-center gap-1">
                                {a.pinned && (
                                  <Lock
                                    className="w-2.5 h-2.5 text-[var(--accent)] shrink-0"
                                    aria-label="Locked to top"
                                  />
                                )}
                                {mods.length > 0 && (
                                  <span
                                    className="inline-block w-2 h-2 shrink-0"
                                    style={{ backgroundColor: tColor }}
                                    title={`${mods.length} stat modifier(s) active`}
                                  />
                                )}
                                <span className="truncate">{a.name || '—'}</span>
                              </div>
                            ) : (
                              <div className="col-span-5 flex items-center gap-0.5 min-w-0">
                                <GripVertical className="w-3 h-3 text-[var(--ink-muted)] shrink-0 cursor-grab" />
                                <button
                                  type="button"
                                  onClick={() => togglePinTrait(a.id)}
                                  title={
                                    a.pinned
                                      ? 'Unlock from top (return to auto-sorted traits below)'
                                      : 'Lock to top (keep custom order when auto-sorting)'
                                  }
                                  aria-label={a.pinned ? 'Unlock trait from top' : 'Lock trait to top'}
                                  className={`p-0.5 shrink-0 cursor-pointer transition-colors ${
                                    a.pinned
                                      ? 'text-[var(--accent)]'
                                      : 'text-[var(--ink-muted)]/60 hover:text-[var(--accent)]'
                                  }`}
                                >
                                  {a.pinned ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                                </button>
                                <input
                                  type="text"
                                  placeholder="Trait..."
                                  value={a.name}
                                  onChange={(e) => updAdvDisad(a.id, { name: e.target.value })}
                                  className="w-full bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1.5 py-0.5 text-[var(--ink-main)] min-w-0"
                                />
                              </div>
                            )}
                            <BufferedNumInput
                              value={a.ap}
                              fallback={0}
                              locked={isLocked}
                              lockedClassName="col-span-2 text-right font-mono-num text-[var(--ink-main)]"
                              onChange={(v) => updAdvDisad(a.id, { ap: v })}
                              className="col-span-2 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 py-0.5 text-right font-mono-num min-w-0"
                            />
                            <BufferedNumInput
                              value={a.sp}
                              fallback={0}
                              locked={isLocked}
                              lockedClassName="col-span-2 text-right font-mono-num text-[var(--ink-main)]"
                              onChange={(v) => updAdvDisad(a.id, { sp: v })}
                              className="col-span-2 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 py-0.5 text-right font-mono-num min-w-0"
                            />
                            {!isLocked && (
                              <div className="col-span-3 flex items-center justify-end gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => setTraitModModalId(a.id)}
                                  title={
                                    mods.length > 0
                                      ? `${mods.length} stat modifier(s) attached — click to edit`
                                      : 'Attach stat modifiers & highlight color'
                                  }
                                  className="inline-flex items-center gap-0.5 px-1 py-0.5 text-[10px] font-semibold border cursor-pointer"
                                  style={
                                    mods.length > 0
                                      ? { borderColor: tColor, color: tColor }
                                      : {
                                          borderColor: 'var(--border-line)',
                                          color: 'var(--ink-muted)',
                                          backgroundColor: 'var(--bg-well)',
                                        }
                                  }
                                >
                                  <Sliders className="w-2.5 h-2.5" />
                                  {mods.length > 0 ? mods.length : ''}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTraitNotes((prev) => ({ ...prev, [a.id]: !prev[a.id] }))
                                  }
                                  title={hasNote ? `Note: ${a.note}` : 'Add / view trait explanation note'}
                                  className={`px-1 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                                    noteOpen || hasNote
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                  }`}
                                >
                                  {hasNote ? 'N*' : 'N'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => delAdvDisad(a.id)}
                                  aria-label="Remove trait"
                                  className="px-0.5 text-center text-[var(--danger)] cursor-pointer font-bold"
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </div>
                          {mods.length > 0 && (
                            <div className="flex flex-wrap gap-1 pl-1">
                              {mods.map((m, mi) => (
                                <span
                                  key={m.id || mi}
                                  className="px-1 py-0 text-[9.5px] font-mono-num font-bold border"
                                  style={{ borderColor: tColor, color: tColor }}
                                >
                                  {formatTraitModChip(m, { attrs: derived.effectiveAttrs })}
                                </span>
                              ))}
                            </div>
                          )}
                          {isLocked && hasNote && (
                            <div className="text-[10.5px] text-[var(--ink-muted)] whitespace-pre-wrap pl-1">
                              {a.note}
                            </div>
                          )}
                          {!isLocked && noteOpen && (
                            <textarea
                              rows={2}
                              placeholder="Explain triggers, contacts, enemies, phobias, or rules..."
                              value={a.note || ''}
                              onChange={(e) => updAdvDisad(a.id, { note: e.target.value })}
                              className="w-full p-1.5 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] resize-y focus:outline-none"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="bg-[var(--bg-well)] border-t border-[var(--border-line)] px-2 py-1 grid grid-cols-12 text-[11px] font-bold">
                  <span className={isLocked ? 'col-span-8' : 'col-span-5'}>Net Cost (+/−)</span>
                  <span className="col-span-2 text-right font-mono-num">{derived.advApSum}</span>
                  <span className="col-span-2 text-right font-mono-num">{derived.advSpSum}</span>
                  {!isLocked && <span className="col-span-3" />}
                </div>
                  </div>
                </div>
              </div>

              {/* CORPS Paranormal Powers Summary Card */}
              <div className="border border-[var(--border-strong)] text-xs">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1.5 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMainPowersCollapsed((v) => !v)}
                      title={mainPowersCollapsed ? 'Show Powers section on Main Sheet' : 'Collapse entire Powers section on Main Sheet (powers remain in Powers tab)'}
                      className="inline-flex items-center gap-1 font-bold italic text-[var(--ink-main)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      {mainPowersCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      )}
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>
                        Powers ({mainSheetPowersAll.length}
                        {hiddenMainPowerCount > 0 ? `/${(character.powers || []).length}` : ''})
                      </span>
                    </button>
                    {hiddenMainPowerCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setGrimoireVisibilityFilter('grimoire');
                          setSubTab('powers');
                        }}
                        title="View powers hidden from Main Sheet inside the Powers tab grimoire"
                        className="text-[10px] text-[var(--ink-muted)] hover:text-[var(--accent)] underline cursor-pointer truncate"
                      >
                        {hiddenMainPowerCount} in Powers tab
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!mainPowersCollapsed && mainSheetPowersAll.length > 0 && (
                      <>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setMainPowerSortMenuOpen((v) => !v)}
                            title="Sort and filter Main Sheet powers"
                            className={`px-1.5 py-0.5 text-[10px] border inline-flex items-center gap-0.5 cursor-pointer ${
                              mainPowerSortBy !== 'default' || mainPowerFilterType !== 'all'
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <ArrowUpDown className="w-3 h-3" />
                          </button>
                          {mainPowerSortMenuOpen && (
                            <div className="absolute right-0 top-full mt-1 z-30 w-52 bg-[var(--bg-surface)] border border-[var(--border-strong)] p-2 space-y-2 text-[11px] shadow-md">
                              <div className="flex items-center justify-between border-b border-[var(--border-line)] pb-1">
                                <span className="font-bold text-[var(--ink-main)]">Sort &amp; Filter</span>
                                <button
                                  type="button"
                                  onClick={() => setMainPowerSortMenuOpen(false)}
                                  className="text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <label className="block space-y-0.5">
                                <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">Sort by</span>
                                <select
                                  value={mainPowerSortBy}
                                  onChange={(e) => setMainPowerSortBy(e.target.value as 'default' | 'name' | 'type' | 'attr' | 'sp')}
                                  className="w-full px-1.5 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                                >
                                  <option value="default">Default Order</option>
                                  <option value="name">Name (A–Z)</option>
                                  <option value="type">Effect Type</option>
                                  <option value="attr">Attribute (POW / HLT)</option>
                                  <option value="sp">SP Cost (High–Low)</option>
                                </select>
                              </label>
                              <label className="block space-y-0.5">
                                <span className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">Effect Filter</span>
                                <select
                                  value={mainPowerFilterType}
                                  onChange={(e) => setMainPowerFilterType(e.target.value)}
                                  className="w-full px-1.5 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                                >
                                  <option value="all">All Effects</option>
                                  {charPowerTypeOptions.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {(mainPowerSortBy !== 'default' || mainPowerFilterType !== 'all') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMainPowerSortBy('default');
                                    setMainPowerFilterType('all');
                                  }}
                                  className="w-full py-0.5 text-[10px] border border-[var(--border-line)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)] cursor-pointer"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const allExpanded =
                              displayedMainSheetPowers.length > 0 &&
                              displayedMainSheetPowers.every((p) => expandedMainPowerIds[p.id]);
                            if (allExpanded) {
                              setExpandedMainPowerIds({});
                            } else {
                              const next: Record<string, boolean> = {};
                              for (const p of displayedMainSheetPowers) next[p.id] = true;
                              setExpandedMainPowerIds(next);
                            }
                          }}
                          title={
                            displayedMainSheetPowers.length > 0 &&
                            displayedMainSheetPowers.every((p) => expandedMainPowerIds[p.id])
                              ? 'Collapse all powers'
                              : 'Expand all powers'
                          }
                          className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {displayedMainSheetPowers.length > 0 &&
                          displayedMainSheetPowers.every((p) => expandedMainPowerIds[p.id]) ? (
                            <ChevronsDownUp className="w-3 h-3" />
                          ) : (
                            <ChevronsUpDown className="w-3 h-3" />
                          )}
                        </button>
                      </>
                    )}
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPowerId(null);
                          setSubTab('powers');
                        }}
                        className="px-2 py-0.5 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                      >
                        Manage
                      </button>
                    )}
                  </div>
                </div>
                {mainPowersCollapsed ? null : (character.powers || []).length === 0 ? (
                  <div className="p-2 text-[11px] text-[var(--ink-muted)] italic">
                    No paranormal powers yet. Open the Powers tab to create one or import from the Powers Forge.
                  </div>
                ) : mainSheetPowersAll.length === 0 ? (
                  <div className="p-2 text-[11px] text-[var(--ink-muted)] italic flex items-center justify-between gap-2">
                    <span>All {(character.powers || []).length} power(s) are set to Grimoire Only.</span>
                    <button
                      type="button"
                      onClick={() => setSubTab('powers')}
                      className="text-[var(--accent)] font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      Open Powers Tab
                    </button>
                  </div>
                ) : displayedMainSheetPowers.length === 0 ? (
                  <div className="p-2 text-[11px] text-[var(--ink-muted)] italic flex items-center justify-between gap-2">
                    <span>No Main Sheet powers match the active filter ({mainPowerFilterType}).</span>
                    <button
                      type="button"
                      onClick={() => setMainPowerFilterType('all')}
                      className="text-[var(--accent)] font-semibold hover:underline cursor-pointer shrink-0"
                    >
                      Clear Filter
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="max-h-[340px] overflow-y-auto divide-y divide-[var(--border-line)]">
                      {displayedMainSheetPowers.map((rawPwr) => {
                        const pwr = resolveCharPowerEntry(rawPwr);
                        const isExpanded = Boolean(expandedMainPowerIds[pwr.id]);
                        const isAptOnly = Boolean(pwr.limitationsText && /Aptitude Only/i.test(pwr.limitationsText));
                        const normAttr = normalizePowerAttrSource(pwr.attrSource);
                        const baseAttrTag = formatPowerAttrLabel(normAttr);
                        const attrTag = isAptOnly ? `${baseAttrTag} Apt` : baseAttrTag;
                        const rollAttrKey: CharAttrKey =
                          pwr.rollAttr || (normAttr !== 'item_pow' ? normAttr : 'POW');
                        const rollTarget = resolvePowerRollTarget(pwr, rollAttrKey, pwr.powerLevel);
                        const pwrMods = Array.isArray(pwr.statModifiers) ? pwr.statModifiers : [];
                        const pwrModsActive = pwr.modsActive !== false;
                        const playSummary = formatPowerPlaySummary(pwr);
                        const isExpandedRules = getPowerRulesMode(pwr) === 'expansion';
                        return (
                          <div key={pwr.id} className="px-2 py-1 hover:bg-[var(--bg-well)]/50">
                            {/* Compact collapsed row */}
                            <div className="flex items-center justify-between gap-1.5 min-h-[30px]">
                              <div className="min-w-0 flex-1 flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedMainPowerIds((prev) => ({
                                      ...prev,
                                      [pwr.id]: !prev[pwr.id],
                                    }))
                                  }
                                  className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer shrink-0"
                                  title={isExpanded ? 'Collapse power details' : 'Expand power details'}
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3 h-3" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openQuickRoll({
                                      mode: 'corps_test',
                                      label: `Power: ${pwr.name} (${rollTarget.boundLabel || `${attrTag} ${pwr.powerLevel}`})`,
                                      level: rollTarget.level,
                                      difficulty: pwr.difficulty || 4,
                                      skillKey: rollTarget.skillKey,
                                    })
                                  }
                                  title={`Roll ${pwr.name} (${rollTarget.boundLabel || `${attrTag} ${pwr.powerLevel}`}, Diff ${pwr.difficulty || 4}${pwr.rollHint ? ` · ${pwr.rollHint}` : ''})`}
                                  className="p-0.5 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                                >
                                  <Dices className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedMainPowerIds((prev) => ({
                                      ...prev,
                                      [pwr.id]: !prev[pwr.id],
                                    }))
                                  }
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div className="flex items-baseline gap-1.5 min-w-0">
                                    <span className="font-semibold text-[var(--ink-main)] truncate">{pwr.name}</span>
                                    <span className="text-[10px] text-[var(--ink-muted)] truncate hidden @[420px]:inline">
                                      {playSummary}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-[var(--ink-muted)] truncate @[420px]:hidden">
                                    {playSummary}
                                  </div>
                                </button>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 font-mono-num text-[10px]">
                                {pwrMods.length > 0 && !isLocked && (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePowerModsActive(pwr.id)}
                                    title={pwrModsActive ? 'Attached stat modifiers active (click to toggle off)' : 'Attached stat modifiers inactive (click to toggle on)'}
                                    className={`px-1 py-0 text-[9px] font-bold border cursor-pointer ${
                                      pwrModsActive
                                        ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]/40'
                                        : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-surface)]'
                                    }`}
                                  >
                                    {pwrModsActive ? 'ON' : 'OFF'}
                                  </button>
                                )}
                                <span className="text-[var(--accent)] font-bold">
                                  {pwr.apCost > 0 ? `${pwr.apCost}AP/` : ''}{pwr.spCost}SP
                                </span>
                              </div>
                            </div>

                            {/* Expanded full detail view */}
                            {isExpanded && (
                              <div className="mt-1.5 pt-1.5 pl-5 border-t border-[var(--border-line)] space-y-1.5 text-[10.5px]">
                                <div className="text-[var(--ink-muted)] font-mono-num leading-snug">
                                  <span className="font-semibold text-[var(--ink-main)] font-sans">{pwr.category}</span>
                                  {' · '}
                                  {attrTag} {pwr.powerLevel}
                                  {' · '}
                                  Diff {pwr.difficulty || 4}
                                  {pwr.visibleLabel ? ` · ${pwr.visibleLabel}` : ''}
                                  {pwr.religiousMagicDiff ? ` · Rel. Diff ${pwr.religiousMagicDiff}` : ''}
                                  {isExpandedRules ? ' · Expanded' : ''}
                                  {pwr.sourceBuildId ? ' · Imported Copy' : ''}
                                </div>
                                <div className="text-[var(--ink-main)] leading-snug">
                                  {playSummary}
                                </div>
                                {pwr.categoryBreakdown && (
                                  <div className="text-[9.5px] text-[var(--ink-muted)] font-mono-num leading-snug">
                                    {pwr.categoryBreakdown}
                                  </div>
                                )}
                                {pwr.limitationsText && pwr.limitationsText !== 'None' && (
                                  <div className="text-[10px] text-[var(--ink-muted)] leading-snug">
                                    <span className="font-semibold text-[var(--ink-main)]">Limits:</span> {pwr.limitationsText}
                                  </div>
                                )}
                                {pwrMods.length > 0 && (
                                  <div className={`flex flex-wrap gap-1 ${pwrModsActive ? '' : 'opacity-50 line-through'}`}>
                                    {pwrMods.map((m) => (
                                      <span
                                        key={m.id}
                                        className="text-[9.5px] px-1 py-0 border border-[var(--accent)]/40 bg-[var(--accent-soft)]/40 text-[var(--ink-main)] font-mono-num"
                                      >
                                        {formatTraitModChip(m, { attrs: derived.effectiveAttrs, powerEffectivePow: pwr.powerLevel })}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {Array.isArray(pwr.conditionalStates) && pwr.conditionalStates.length > 1 && (
                                  <div className="space-y-0.5 pt-0.5">
                                    {pwr.conditionalStates.map((st, sIdx) => (
                                      <div
                                        key={`${pwr.id}-cs-${sIdx}`}
                                        className="flex items-center justify-between gap-1 text-[10px] px-1.5 py-0.5 bg-[var(--bg-well)]/70 border border-[var(--border-line)]"
                                      >
                                        <span className="truncate text-[var(--ink-muted)]" title={st.contextDiffs || undefined}>
                                          <strong className="text-[var(--ink-main)]">{st.label}:</strong> {st.effectSummary}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openQuickRoll({
                                              mode: 'corps_test',
                                              label: `${pwr.name} — ${st.label}`,
                                              level: rollTarget.boundLabel ? rollTarget.level : st.effectivePow,
                                              difficulty: pwr.difficulty || 4,
                                              skillKey: rollTarget.skillKey,
                                            })
                                          }
                                          className="text-[9.5px] font-mono-num text-[var(--accent)] font-bold hover:underline cursor-pointer shrink-0"
                                          title={`Roll ${pwr.name} under ${st.label}`}
                                        >
                                          Roll ({rollTarget.boundLabel ? rollTarget.level : st.effectivePow})
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {pwr.notes && (
                                  <div className="text-[10px] text-[var(--ink-muted)] italic">
                                    {pwr.notes}
                                  </div>
                                )}
                                {!isLocked && (
                                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => setPowerModModalId(pwr.id)}
                                      className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                                        pwrMods.length > 0
                                          ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)]/50 font-semibold'
                                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      Attach Characteristics{pwrMods.length > 0 ? ` (${pwrMods.length})` : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPowerId(pwr.id);
                                        setSubTab('powers');
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Pencil className="w-2.5 h-2.5" /> Edit in Powers Tab
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePowerShowOnMainSheet(pwr.id)}
                                      title="Hide from Main Sheet (keeps power in Powers tab grimoire)"
                                      className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <EyeOff className="w-2.5 h-2.5" /> Grimoire Only
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCharacterPower(pwr.id)}
                                      className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--danger)] hover:border-[var(--danger)] ml-auto cursor-pointer"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="bg-[var(--bg-well)] border-t border-[var(--border-line)] px-2 py-1 flex items-center justify-between text-[11px] font-bold">
                      <span>Total Powers Cost</span>
                      <span className="font-mono-num">
                        {derived.powerApSum} AP · {derived.powerSpSum} SP
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Wealth (CORPS p.28 + Funding Deductions) */}
              <div className="border border-[var(--border-strong)] text-xs">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1.5 grid grid-cols-2 gap-2 font-bold">
                  <label className="flex items-center justify-between gap-1">
                    <span className="italic">Years Work</span>
                    <BufferedNumInput
                      value={character.yearsOfWork}
                      min={0}
                      fallback={0}
                      locked={isLocked}
                      lockedClassName="font-mono-num font-bold text-[var(--ink-main)]"
                      onChange={(v) => upd('yearsOfWork', v)}
                      className="w-12 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-1">
                    <span className="italic">Skill Lvl</span>
                    <BufferedNumInput
                      value={character.skillLevelWealth}
                      min={0}
                      fallback={0}
                      locked={isLocked}
                      lockedClassName="font-mono-num font-bold text-[var(--ink-main)]"
                      onChange={(v) => upd('skillLevelWealth', v)}
                      className="w-12 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                    />
                  </label>
                </div>
                <div className="p-2 space-y-1.5 text-[11px]">
                  {(() => {
                    const bankMod = getTraitModHighlight('bankCr');
                    const incMod = getTraitModHighlight('incomeCr');
                    const goodsMod = getTraitModHighlight('goodsCr');
                    return (
                      <>
                        <div className="flex justify-between items-center" title={bankMod?.title}>
                          <span className="font-semibold">In the Bank</span>
                          <span
                            className={`font-mono-num font-bold ${derived.inTheBankCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                            style={bankMod && derived.inTheBankCr >= 0 ? { color: bankMod.color } : undefined}
                          >
                            {derived.inTheBankCr.toLocaleString()}Cr
                          </span>
                        </div>
                        <div className="flex justify-between items-center" title={incMod?.title}>
                          <span className="font-semibold">Monthly Income</span>
                          <span
                            className={`font-mono-num font-bold ${derived.monthlyIncomeCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                            style={incMod && derived.monthlyIncomeCr >= 0 ? { color: incMod.color } : undefined}
                          >
                            {derived.monthlyIncomeCr.toLocaleString()}Cr
                          </span>
                        </div>
                        <div className="flex justify-between items-center" title={goodsMod?.title}>
                          <span className="font-semibold">Material Goods (2× Bank)</span>
                          <span
                            className={`font-mono-num font-bold ${derived.materialGoodsCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                            style={goodsMod && derived.materialGoodsCr >= 0 ? { color: goodsMod.color } : undefined}
                          >
                            {derived.materialGoodsCr.toLocaleString()}Cr
                          </span>
                        </div>
                      </>
                    );
                  })()}
                  <div className="flex justify-between items-center text-[11px] font-mono-num">
                    <span className="text-[var(--ink-muted)]">Loaned Goods (10× Cap)</span>
                    <span
                      className={
                        derived.loanOverCap
                          ? 'text-[var(--danger)] font-bold'
                          : derived.chargedToLoanCr > 0
                            ? 'text-[var(--accent-sec)] font-semibold'
                            : 'text-[var(--ink-muted)]'
                      }
                      title="CORPS Basic p. 28: Up to 10× owned Material Goods may be bought on loan"
                    >
                      {derived.chargedToLoanCr.toLocaleString()} / {derived.maxLoanedGoodsCr.toLocaleString()}Cr
                    </span>
                  </div>
                  {(derived.totalLoanRemainingCr > 0 || derived.totalLoanMonthlyCr > 0) && (
                    <div className="flex justify-between items-center text-[11px] font-mono-num">
                      <span className="text-[var(--ink-muted)]">Active Debt / Monthly</span>
                      <span className="text-[var(--danger)] font-semibold">
                        {derived.totalLoanRemainingCr.toLocaleString()}Cr
                        {derived.totalLoanMonthlyCr > 0 ? ` (−${derived.totalLoanMonthlyCr.toLocaleString()}/mo)` : ''}
                      </span>
                    </div>
                  )}
                  <div className="border-t border-[var(--border-line)] pt-1.5 grid grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-1">
                      <span className="text-[var(--ink-muted)]">Extra Sav.</span>
                      <BufferedNumInput
                        value={character.extraSavingsCr}
                        fallback={0}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)]"
                        onChange={(v) => upd('extraSavingsCr', v)}
                        className="w-16 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-1">
                      <span className="text-[var(--ink-muted)]">Misc Spent</span>
                      <BufferedNumInput
                        value={character.spentCr}
                        fallback={0}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)]"
                        onChange={(v) => upd('spentCr', v)}
                        className="w-16 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-1" title="Social Class multiplier: scales BOTH Bank and Monthly Income (CORPS Exp p.7)">
                      <span className="text-[var(--ink-muted)]">Social (×)</span>
                      <BufferedNumInput
                        value={character.moneyMultiplier}
                        min={0}
                        allowFloat
                        fallback={1}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)]"
                        onChange={(v) => upd('moneyMultiplier', v)}
                        className="w-14 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-1" title="Expansion Wealth multiplier (Affluent ×10..Very Rich ×10000): scales Bank ONLY (Exp p.8)">
                      <span className="text-[var(--ink-muted)]">Bank (×)</span>
                      <BufferedNumInput
                        value={character.bankMultiplier ?? 1}
                        min={0}
                        allowFloat
                        fallback={1}
                        locked={isLocked}
                        lockedClassName="font-mono-num text-[var(--ink-main)]"
                        onChange={(v) => upd('bankMultiplier', v)}
                        className="w-14 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1 text-right font-mono-num"
                      />
                    </label>
                  </div>
                  <div className="pt-1 border-t border-[var(--border-line)] flex items-center justify-between gap-1 text-[10px]">
                    <label
                      className={`inline-flex items-center gap-1.5 ${isLocked ? '' : 'cursor-pointer'} text-[var(--ink-muted)]`}
                      title="CORPS Basic p. 28 optional rule: +5 Cr/mo per year over 20 (capped at +50 Cr/mo). Off by default per strict Basic formula."
                    >
                      <input
                        type="checkbox"
                        disabled={isLocked}
                        checked={Boolean(character.useWealthSeniority)}
                        onChange={(e) => upd('useWealthSeniority', e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>Optional Seniority (+5 Cr/yr, max +50)</span>
                    </label>
                  </div>
                  {(derived.chargedToBankCr > 0 ||
                    derived.chargedToIncomeCr > 0 ||
                    derived.chargedToGoodsCr > 0 ||
                    derived.chargedToLoanCr > 0 ||
                    derived.totalMonthlyUpkeepCr > 0 ||
                    derived.totalLoanMonthlyCr > 0) && (
                    <div className="border-t border-[var(--border-line)] pt-1 text-[11px] font-mono-num text-[var(--ink-muted)] space-y-0.5">
                      {(derived.chargedToBankCr > 0 ||
                        derived.chargedToIncomeCr > 0 ||
                        derived.chargedToGoodsCr > 0 ||
                        derived.chargedToLoanCr > 0) && (
                        <div>
                          Charged — Bank: {derived.chargedToBankCr.toLocaleString()}Cr · Goods:{' '}
                          {derived.chargedToGoodsCr.toLocaleString()}Cr
                          {derived.chargedToIncomeCr > 0 ? ` · Inc: ${derived.chargedToIncomeCr.toLocaleString()}Cr` : ''}
                          {derived.chargedToLoanCr > 0 ? ` · Loan: ${derived.chargedToLoanCr.toLocaleString()}Cr` : ''}
                        </div>
                      )}
                      {derived.totalMonthlyUpkeepCr > 0 && (
                        <div className="text-[var(--accent-sec)] font-semibold">
                          Equip Upkeep: −{derived.totalMonthlyUpkeepCr.toLocaleString()}Cr/mo
                        </div>
                      )}
                      {derived.totalLoanMonthlyCr > 0 && (
                        <div className="text-[var(--danger)] font-semibold">
                          Loan Payments: −{derived.totalLoanMonthlyCr.toLocaleString()}Cr/mo
                          {derived.totalMissedLoanPayments > 0 ? ` · ${derived.totalMissedLoanPayments} missed!` : ''}
                        </div>
                      )}
                    </div>
                  )}

                  {/* CORPS Basic pp. 28–29 Loans & Debt Manager */}
                  <div className="border-t border-[var(--border-line)] pt-1.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => setLoansPanelOpen((o) => !o)}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {loansPanelOpen ? '▾ Hide Loans & Debt' : `▸ Loans & Debt (${(character.loans || []).length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoansPanelOpen(true);
                          setShowLoanRules((r) => !r);
                        }}
                        className="text-[10px] text-[var(--ink-muted)] hover:text-[var(--accent)] underline cursor-pointer"
                      >
                        {showLoanRules ? 'Hide Rules' : 'CORPS Loan Rules'}
                      </button>
                    </div>

                    {derived.loanOverCap && (
                      <div className="px-2 py-1 border border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)] text-[10.5px] font-semibold">
                        Loaned goods exceed CORPS 10× cap by +
                        {(derived.chargedToLoanCr - derived.maxLoanedGoodsCr).toLocaleString()}Cr! (GM approval needed)
                      </div>
                    )}

                    {loansPanelOpen && (
                      <div className="space-y-2 border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 text-[10.5px]">
                        {showLoanRules && (
                          <div className="p-2 border border-[var(--border-line)] bg-[var(--bg-well)] text-[10px] text-[var(--ink-muted)] space-y-1 leading-snug">
                            <div className="font-bold text-[var(--ink-main)]">
                              CORPS Basic pp. 28–29 — Loans, Credit &amp; Starting Debt
                            </div>
                            <p>
                              • <strong>10× Loaned Goods Cap (p. 28):</strong> Owned Material Goods (2× Starting Bank)
                              may be multiplied by <strong>10</strong> for items bought on loan (vehicles, housing,
                              major gear). Example: 3,000 Cr Bank → 6,000 Cr owned → up to 60,000 Cr loaned goods.
                            </p>
                            <p>
                              • <strong>Monthly Payments &amp; Lifestyle (p. 28–29):</strong> Standard financing
                              benchmark is <strong>2.5%/mo</strong> (250 Cr/mo per 10,000 Cr car loan + insurance; paid
                              off = ×0.25 insurance only). Total monthly lifestyle + loan payments should stay within
                              after-tax take-home pay (~70% of gross in modern US).
                            </p>
                            <p>
                              • <strong>Starting in Debt &amp; Missed Payments (p. 28):</strong> With GM permission,
                              you may sell off employment years at <strong>2 SP/yr</strong> or start in debt. The GM
                              sets loan length, payments, and consequences (repo, collections, credit freeze) for
                              missed payments.
                            </p>
                          </div>
                        )}

                        {/* Equipment items & linked vehicles financed via Loan or Multi-Pool Split */}
                        {(() => {
                          const financedAssets = [
                            ...character.equipment.map((it) => ({
                              id: it.id,
                              name: it.name,
                              sp: calcItemFundingSplit(it),
                              monthlyCostCr: it.monthlyCostCr,
                            })),
                            ...(character.linkedVehicles || []).map((v) => ({
                              id: `veh_${v.id}`,
                              name: `${v.name} (Vehicle)`,
                              sp: calcItemFundingSplit(v),
                              monthlyCostCr: v.monthlyCostCr,
                            })),
                          ].filter((x) => x.sp.loanCr > 0);
                          if (financedAssets.length === 0) return null;
                          return (
                            <div className="space-y-0.5">
                              <div className="text-[10px] font-bold uppercase text-[var(--ink-muted)]">
                                Financed Equipment &amp; Vehicles
                              </div>
                              {financedAssets.map((asset) => (
                                <div
                                  key={asset.id}
                                  className="flex items-center justify-between gap-1 px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                                >
                                  <span className="truncate font-sans font-medium text-[var(--ink-main)]">
                                    {asset.name}
                                  </span>
                                  <span className="shrink-0 text-[var(--accent-sec)]">
                                    {asset.sp.loanCr.toLocaleString()}Cr
                                    {asset.monthlyCostCr ? ` (${asset.monthlyCostCr}/mo)` : ''}
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}

                        {/* Active Loans List */}
                        {(character.loans || []).length > 0 ? (
                          <div className="space-y-1.5">
                            {(character.loans || []).map((loan) => {
                              const remaining = Math.max(0, loan.principalCr - loan.paidPrincipalCr);
                              const paidOff = remaining <= 0;
                              const missed = loan.missedPayments || 0;
                              const typeLbl =
                                loan.loanType === 'goods'
                                  ? 'Goods (10×)'
                                  : loan.loanType === 'cash'
                                    ? 'Cash → Bank'
                                    : 'Starting Debt';
                              return (
                                <div
                                  key={loan.id}
                                  className={`border p-1.5 space-y-1 ${
                                    paidOff
                                      ? 'border-[var(--ok)]/50 bg-[var(--bg-well)] opacity-80'
                                      : missed >= 2
                                        ? 'border-[var(--danger)] bg-[var(--danger)]/5'
                                        : 'border-[var(--border-line)] bg-[var(--bg-surface)]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <div className="min-w-0 flex items-center gap-1 flex-wrap">
                                      <span className="font-bold text-[var(--ink-main)] truncate">
                                        {loan.name || 'Loan'}
                                      </span>
                                      <span className="px-1 py-0 text-[9.5px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                        {typeLbl}
                                      </span>
                                      {paidOff && (
                                        <span className="px-1 py-0 text-[9.5px] font-bold text-[var(--ok)]">
                                          PAID OFF
                                        </span>
                                      )}
                                      {missed > 0 && !paidOff && (
                                        <span className="px-1 py-0 text-[9.5px] font-bold text-[var(--danger)]">
                                          {missed} Missed
                                        </span>
                                      )}
                                    </div>
                                    {!isLocked && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCharacter((prev) => ({
                                            ...prev,
                                            loans: (prev.loans || []).filter((x) => x.id !== loan.id),
                                          }))
                                        }
                                        title="Remove loan entry"
                                        className="px-1 text-[var(--danger)] font-bold cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    )}
                                  </div>
                                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)] flex flex-wrap justify-between gap-1">
                                    <span>
                                      Rem: <strong className="text-[var(--ink-main)]">{remaining.toLocaleString()}Cr</strong> /{' '}
                                      {loan.principalCr.toLocaleString()}Cr
                                    </span>
                                    <span>
                                      {loan.monthlyPaymentCr.toLocaleString()}Cr/mo
                                      {loan.termMonths ? ` · ${loan.termMonths}m` : ''}
                                      {loan.interestApr ? ` @ ${loan.interestApr}%` : ''}
                                    </span>
                                  </div>
                                  {(loan.lender || loan.spGained || loan.note) && (
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      {loan.lender ? `Lender: ${loan.lender}` : ''}
                                      {loan.spGained ? `${loan.lender ? ' · ' : ''}+${loan.spGained} SP` : ''}
                                      {loan.note ? `${loan.lender || loan.spGained ? ' · ' : ''}${loan.note}` : ''}
                                    </div>
                                  )}
                                  {!isLocked && (
                                    <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-[var(--border-line)]">
                                      <button
                                        type="button"
                                        disabled={paidOff || loan.monthlyPaymentCr <= 0}
                                        onClick={() =>
                                          setCharacter((prev) => ({
                                            ...prev,
                                            loans: (prev.loans || []).map((x) =>
                                              x.id === loan.id
                                                ? {
                                                    ...x,
                                                    paidPrincipalCr: Math.min(
                                                      x.principalCr,
                                                      x.paidPrincipalCr + x.monthlyPaymentCr
                                                    ),
                                                  }
                                                : x
                                            ),
                                          }))
                                        }
                                        title="Record 1 monthly payment toward principal"
                                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ok)] font-semibold cursor-pointer hover:border-[var(--ok)] disabled:opacity-40"
                                      >
                                        Pay 1 Mo
                                      </button>
                                      <button
                                        type="button"
                                        disabled={paidOff}
                                        onClick={() =>
                                          setCharacter((prev) => ({
                                            ...prev,
                                            loans: (prev.loans || []).map((x) =>
                                              x.id === loan.id ? { ...x, paidPrincipalCr: x.principalCr } : x
                                            ),
                                          }))
                                        }
                                        title="Mark loan fully paid off"
                                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] font-semibold cursor-pointer hover:border-[var(--accent)] disabled:opacity-40"
                                      >
                                        Pay Off
                                      </button>
                                      <button
                                        type="button"
                                        disabled={paidOff}
                                        onClick={() =>
                                          setCharacter((prev) => ({
                                            ...prev,
                                            loans: (prev.loans || []).map((x) =>
                                              x.id === loan.id
                                                ? { ...x, missedPayments: (x.missedPayments || 0) + 1 }
                                                : x
                                            ),
                                          }))
                                        }
                                        title="Record a missed payment (GM consequences per CORPS p. 28)"
                                        className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--danger)] cursor-pointer hover:border-[var(--danger)] disabled:opacity-40"
                                      >
                                        +Missed
                                      </button>
                                      {missed > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setCharacter((prev) => ({
                                              ...prev,
                                              loans: (prev.loans || []).map((x) =>
                                                x.id === loan.id
                                                  ? { ...x, missedPayments: Math.max(0, (x.missedPayments || 0) - 1) }
                                                  : x
                                              ),
                                            }))
                                          }
                                          className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] cursor-pointer"
                                        >
                                          −Miss
                                        </button>
                                      )}
                                      <label className="ml-auto inline-flex items-center gap-1 cursor-pointer text-[10px]">
                                        <input
                                          type="checkbox"
                                          checked={loan.deductFromIncome !== false}
                                          onChange={(e) =>
                                            setCharacter((prev) => ({
                                              ...prev,
                                              loans: (prev.loans || []).map((x) =>
                                                x.id === loan.id ? { ...x, deductFromIncome: e.target.checked } : x
                                              ),
                                            }))
                                          }
                                          className="accent-[var(--accent)]"
                                        />
                                        <span>Deduct /mo</span>
                                      </label>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-[10px] text-[var(--ink-muted)] italic">
                            No active loans recorded. You can finance goods up to{' '}
                            {derived.maxLoanedGoodsCr.toLocaleString()}Cr (10× owned goods) or record cash loans /
                            starting debt below.
                          </div>
                        )}

                        {/* Add New Loan Form */}
                        {!isLocked && (
                          <div className="border-t border-[var(--border-line)] pt-1.5 space-y-1.5">
                            <div className="font-bold text-[10px] uppercase text-[var(--ink-muted)]">
                              + Take / Record Loan
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={newLoanName}
                                onChange={(e) => setNewLoanName(e.target.value)}
                                placeholder="Loan purpose (Car, House, Cash...)"
                                className="col-span-2 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                              />
                              <select
                                value={newLoanType}
                                onChange={(e) => setNewLoanType(e.target.value as CharLoanEntry['loanType'])}
                                className="px-1 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
                              >
                                <option value="goods">Loaned Goods (10× Cap)</option>
                                <option value="cash">Cash Loan (→ Bank)</option>
                                <option value="starting_debt">Starting Debt (+SP)</option>
                              </select>
                              <input
                                type="text"
                                value={newLoanLender}
                                onChange={(e) => setNewLoanLender(e.target.value)}
                                placeholder="Lender (Bank, Dealer...)"
                                className="px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
                              />
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[9.5px] text-[var(--ink-muted)]">Principal (Cr)</span>
                                <BufferedNumInput
                                  value={newLoanPrincipal}
                                  min={0}
                                  fallback={0}
                                  onChange={(v) => {
                                    setNewLoanPrincipal(v);
                                    setNewLoanMonthly(calcLoanMonthlyPayment(v, newLoanTermMonths, newLoanApr));
                                  }}
                                  className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[9.5px] text-[var(--ink-muted)]">Monthly (Cr/mo)</span>
                                <BufferedNumInput
                                  value={newLoanMonthly}
                                  min={0}
                                  fallback={0}
                                  onChange={setNewLoanMonthly}
                                  className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[9.5px] text-[var(--ink-muted)]">Term (mo, 0=2.5%)</span>
                                <BufferedNumInput
                                  value={newLoanTermMonths}
                                  min={0}
                                  fallback={0}
                                  onChange={(v) => {
                                    setNewLoanTermMonths(v);
                                    setNewLoanMonthly(calcLoanMonthlyPayment(newLoanPrincipal, v, newLoanApr));
                                  }}
                                  className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                                />
                              </label>
                              <label className="flex flex-col gap-0.5">
                                <span className="text-[9.5px] text-[var(--ink-muted)]">APR % (optional)</span>
                                <BufferedNumInput
                                  value={newLoanApr}
                                  min={0}
                                  allowFloat
                                  fallback={0}
                                  onChange={(v) => {
                                    setNewLoanApr(v);
                                    setNewLoanMonthly(calcLoanMonthlyPayment(newLoanPrincipal, newLoanTermMonths, v));
                                  }}
                                  className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                                />
                              </label>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={newLoanDeductIncome}
                                  onChange={(e) => setNewLoanDeductIncome(e.target.checked)}
                                  className="accent-[var(--accent)]"
                                />
                                <span>Deduct /mo from Income</span>
                              </label>
                              {newLoanType === 'cash' && (
                                <label className="inline-flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={newLoanDepositBank}
                                    onChange={(e) => setNewLoanDepositBank(e.target.checked)}
                                    className="accent-[var(--accent)]"
                                  />
                                  <span>Deposit to Bank</span>
                                </label>
                              )}
                              {newLoanType === 'starting_debt' && (
                                <label className="inline-flex items-center gap-1">
                                  <span className="text-[var(--ink-muted)]">SP Gained:</span>
                                  <BufferedNumInput
                                    value={newLoanSpGained}
                                    min={0}
                                    fallback={0}
                                    onChange={setNewLoanSpGained}
                                    className="w-10 px-1 py-0 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-center"
                                  />
                                </label>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={newLoanNote}
                                onChange={(e) => setNewLoanNote(e.target.value)}
                                placeholder="Terms / collateral / GM note..."
                                className="flex-1 min-w-0 px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (newLoanPrincipal <= 0) return;
                                  const entry: CharLoanEntry = {
                                    id: makeSafeId('loan'),
                                    name:
                                      newLoanName.trim() ||
                                      (newLoanType === 'cash'
                                        ? 'Cash Loan'
                                        : newLoanType === 'starting_debt'
                                          ? 'Starting Debt'
                                          : 'Financed Goods'),
                                    lender: newLoanLender.trim() || 'Bank',
                                    loanType: newLoanType,
                                    principalCr: Math.round(newLoanPrincipal),
                                    paidPrincipalCr: 0,
                                    monthlyPaymentCr: Math.round(newLoanMonthly),
                                    interestApr: newLoanApr > 0 ? newLoanApr : undefined,
                                    termMonths: newLoanTermMonths > 0 ? Math.round(newLoanTermMonths) : undefined,
                                    missedPayments: 0,
                                    deductFromIncome: newLoanDeductIncome,
                                    depositToBank: newLoanType === 'cash' ? newLoanDepositBank : false,
                                    spGained: newLoanType === 'starting_debt' ? Math.round(newLoanSpGained) : 0,
                                    note: newLoanNote.trim() || undefined,
                                  };
                                  setCharacter((prev) => ({
                                    ...prev,
                                    loans: [entry, ...(prev.loans || [])],
                                  }));
                                  setNewLoanName('');
                                  setNewLoanNote('');
                                }}
                                className="px-2.5 py-1 text-[10.5px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer shrink-0"
                              >
                                + Add Loan
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* COLUMN 3: Right column in normal 3-col sheet; sits directly beside Attributes (Row 1, Col 2) when wide sidebar is pinned */}
            <div
              className={
                wideSidebarPinned
                  ? '@container min-w-0 space-y-3'
                  : '@container lg:order-3 min-w-0 space-y-3'
              }
            >
              {/* Appearance Multi-Photo Gallery (Taller + Drag-Drop Files) */}
              <div
                onDragStartCapture={() => {
                  internalGalleryDragRef.current = true;
                }}
                onDragEndCapture={() => {
                  internalGalleryDragRef.current = false;
                }}
                onDragOver={(e) => {
                  if (isLocked || internalGalleryDragRef.current) return;
                  e.preventDefault();
                  setPhotoDragOver(true);
                }}
                onDragLeave={() => setPhotoDragOver(false)}
                onDrop={isLocked ? undefined : handlePhotoDrop}
                className={`border p-2 transition-colors min-w-0 overflow-hidden ${
                  photoDragOver
                    ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 mb-2 border-b border-[var(--border-line)] min-w-0">
                  <span className="text-xs font-bold italic text-[var(--ink-main)] shrink-0">
                    Appearance ({character.photos.length})
                  </span>
                  <div className="flex flex-wrap items-center gap-1 min-w-0">
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => setShowMediaUploader((v) => !v)}
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] border cursor-pointer ${
                          showMediaUploader
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                        title="Toggle media upload & URL controls"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Media</span>
                      </button>
                    )}
                    {character.photos.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPhotoFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
                          title={photoFitMode === 'cover' ? 'Fill frame (auto-crop) — click for Fit entire image' : 'Fit entire image — click to Fill frame'}
                          className={`px-1.5 py-0.5 text-[11px] border cursor-pointer ${
                            photoFitMode === 'cover'
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                              : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                          }`}
                        >
                          {photoFitMode === 'cover' ? 'Fill' : 'Fit'}
                        </button>
                        <div className="flex border border-[var(--border-line)] text-[11px]">
                          <button
                            type="button"
                            onClick={() => upd('photoViewMode', 'single')}
                            className={`px-1.5 py-0.5 cursor-pointer ${
                              character.photoViewMode === 'single'
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                            }`}
                          >
                            Single
                          </button>
                          <button
                            type="button"
                            onClick={() => upd('photoViewMode', 'grid')}
                            className={`px-1.5 py-0.5 cursor-pointer border-l border-[var(--border-line)] ${
                              character.photoViewMode === 'grid'
                                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                : 'bg-[var(--bg-well)] text-[var(--ink-muted)]'
                            }`}
                          >
                            Multi-Grid
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="relative">
                {character.photos.length === 0 ? (
                  <div className={`${isLocked ? 'h-40' : 'h-72 sm:h-80'} border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] flex flex-col items-center justify-center p-4 text-center`}>
                    <div className="text-xs font-semibold text-[var(--ink-main)]">
                      {photoDragOver ? 'Drop Photo, GIF, or Video Here!' : 'No Character Media'}
                    </div>
                    {!isLocked && (
                      <>
                        <p className="text-[11px] text-[var(--ink-muted)] mt-1">
                          Drag &amp; drop images, animated GIFs, or short videos (MP4/WebM), or click below to upload.
                        </p>
                        <button
                          type="button"
                          onClick={() => photoFileRef.current?.click()}
                          className="mt-3 px-3 py-1.5 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                        >
                          Upload Image / GIF / Video
                        </button>
                      </>
                    )}
                  </div>
                ) : character.photoViewMode === 'single' ? (
                  <div>
                    {(() => {
                      const idx = Math.max(0, Math.min(character.activePhotoIdx, character.photos.length - 1));
                      const active = character.photos[idx];
                      const activeIsVideo = isVideoMediaItem(active);
                      const canRender = isRenderableMediaUrl(active.imageData);
                      return (
                        <div className="relative border border-[var(--border-line)] bg-[var(--bg-canvas)]">
                          {!canRender ? (
                            <div className="w-full h-80 sm:h-96 flex items-center justify-center text-xs text-[var(--ink-muted)] bg-[var(--bg-well)] animate-pulse">
                              Loading media…
                            </div>
                          ) : activeIsVideo ? (
                            <div className="relative bg-black">
                              <video
                                key={active.id}
                                src={active.imageData}
                                controls
                                playsInline
                                loop
                                muted={videoMuted}
                                draggable={false}
                                onDragStart={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className="w-full h-80 sm:h-96 object-contain bg-black select-none"
                              />
                              <button
                                type="button"
                                onClick={() => setVideoMuted((m) => !m)}
                                title={videoMuted ? 'Unmute video' : 'Mute video'}
                                className="absolute top-2 right-2 px-2 py-1 text-[11px] font-semibold bg-black/75 text-white border border-white/25 inline-flex items-center gap-1 cursor-pointer hover:bg-black"
                              >
                                {videoMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                                <span>{videoMuted ? 'Muted' : 'Sound On'}</span>
                              </button>
                            </div>
                          ) : (
                            <img
                              src={active.imageData}
                              alt={active.caption || 'Character portrait'}
                              draggable={false}
                              onClick={() => setLightboxIdx(idx)}
                              title="Click to view fullscreen gallery"
                              onDragStart={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                              }}
                              className={`w-full h-80 sm:h-96 ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} select-none cursor-zoom-in`}
                            />
                          )}
                          {character.photos.length > 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  upd('activePhotoIdx', (idx - 1 + character.photos.length) % character.photos.length)
                                }
                                className="absolute left-1 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-bold bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] cursor-pointer"
                              >
                                ‹
                              </button>
                              <button
                                type="button"
                                onClick={() => upd('activePhotoIdx', (idx + 1) % character.photos.length)}
                                className="absolute right-1 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-bold bg-[var(--bg-surface)]/90 border border-[var(--border-strong)] cursor-pointer"
                              >
                                ›
                              </button>
                            </>
                          )}
                          <div className="px-2 py-1 border-t border-[var(--border-line)] bg-[var(--bg-well)] flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                            <span className="truncate font-medium inline-flex items-center gap-1 min-w-0">
                              {activeIsVideo && <Film className="w-3 h-3 text-[var(--accent)] shrink-0" />}
                              <span className="truncate">{active.caption || `Media ${idx + 1}`}</span>
                              <span className="shrink-0 text-[var(--ink-muted)]">
                                ({idx + 1}/{character.photos.length})
                              </span>
                            </span>
                            <div className="flex flex-wrap items-center gap-1 min-w-0">
                              {canRender && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setLightboxIdx(idx)}
                                    title="Open fullscreen gallery"
                                    aria-label="Open fullscreen gallery"
                                    className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    <Maximize2 className="w-3 h-3" />
                                    <span className="hidden @[280px]:inline text-[10px]">Full</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPhoto(active, idx)}
                                    title="Copy picture to clipboard"
                                    aria-label="Copy picture to clipboard"
                                    className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    {photoActionDone === `cp:${active.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                    <span className="hidden @[280px]:inline text-[10px]">Copy</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadPhoto(active, idx)}
                                    title="Download picture"
                                    aria-label="Download picture"
                                    className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    {photoActionDone === `dl:${active.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span className="hidden @[280px]:inline text-[10px]">Save</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSharePhoto(active, idx)}
                                    title="Share picture"
                                    aria-label="Share picture"
                                    className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                                  >
                                    {photoActionDone === `sh:${active.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Share2 className="w-3 h-3" />
                                    )}
                                    <span className="hidden @[280px]:inline text-[10px]">Share</span>
                                  </button>
                                </>
                              )}
                              {!isLocked && (
                                <>
                                  {character.photos.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => movePhoto(idx, -1)}
                                        disabled={idx === 0}
                                        title="Move earlier in gallery"
                                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10px] font-bold disabled:opacity-35 cursor-pointer disabled:cursor-default hover:border-[var(--accent)]"
                                      >
                                        ←
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => movePhoto(idx, 1)}
                                        disabled={idx === character.photos.length - 1}
                                        title="Move later in gallery"
                                        className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10px] font-bold disabled:opacity-35 cursor-pointer disabled:cursor-default hover:border-[var(--accent)]"
                                      >
                                        →
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePhotoIdx(idx)}
                                    title="Delete picture"
                                    className="px-1.5 py-0.5 text-[var(--danger)] font-semibold cursor-pointer hover:underline"
                                  >
                                    Remove
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                    {character.photos.length > 1 && (
                      <div className="mt-1.5 flex gap-1 overflow-x-auto pb-1">
                        {character.photos.map((ph, i) => {
                          const isVid = isVideoMediaItem(ph);
                          const ready = isRenderableMediaUrl(ph.imageData);
                          return (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() => upd('activePhotoIdx', i)}
                              title={ph.caption || `Media ${i + 1}`}
                              className={`w-11 h-11 shrink-0 border cursor-pointer overflow-hidden relative bg-[var(--bg-well)] ${
                                i === character.activePhotoIdx
                                  ? 'border-2 border-[var(--accent)]'
                                  : 'border-[var(--border-line)] opacity-70 hover:opacity-100'
                              }`}
                            >
                              {!ready ? (
                                <div className="w-full h-full flex items-center justify-center text-[9px] text-[var(--ink-muted)] animate-pulse">
                                  …
                                </div>
                              ) : isVid ? (
                                <div className="w-full h-full flex items-center justify-center bg-neutral-900 text-white">
                                  <Film className="w-4 h-4" />
                                </div>
                              ) : (
                                <img
                                  src={ph.imageData}
                                  alt={ph.caption}
                                  loading="lazy"
                                  decoding="async"
                                  draggable={false}
                                  onDragStart={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                  }}
                                  className="w-full h-full object-contain bg-[var(--bg-well)] select-none"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="max-h-[460px] overflow-y-auto pr-1">
                    <div
                      className={`grid gap-1.5 ${
                        character.photos.length > 6 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {character.photos.map((ph, i) => {
                        const isVid = isVideoMediaItem(ph);
                        const ready = isRenderableMediaUrl(ph.imageData);
                        const isActive = i === character.activePhotoIdx;
                        return (
                          <div
                            key={ph.id}
                            onClick={() => {
                              upd('activePhotoIdx', i);
                              setLightboxIdx(i);
                            }}
                            title="Click to view fullscreen gallery"
                            className={`relative bg-[var(--bg-well)] cursor-zoom-in transition-colors ${
                              isActive
                                ? 'border-2 border-[var(--accent)]'
                                : 'border border-[var(--border-line)] hover:border-[var(--accent)]/60'
                            }`}
                          >
                            {!ready ? (
                              <div className="w-full h-36 sm:h-40 flex items-center justify-center text-[11px] text-[var(--ink-muted)] animate-pulse">
                                Loading…
                              </div>
                            ) : isVid ? (
                              <video
                                src={ph.imageData}
                                controls
                                playsInline
                                preload="metadata"
                                muted={videoMuted}
                                draggable={false}
                                onDragStart={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className="w-full h-36 sm:h-40 object-contain bg-black select-none"
                              />
                            ) : (
                              <img
                                src={ph.imageData}
                                alt={ph.caption}
                                loading="lazy"
                                decoding="async"
                                draggable={false}
                                onDragStart={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                }}
                                className={`w-full h-36 sm:h-40 ${photoFitMode === 'cover' ? 'object-cover' : 'object-contain'} select-none`}
                              />
                            )}
                            <span className="absolute top-0.5 left-0.5 px-1 text-[10px] font-mono-num bg-[var(--bg-surface)]/85 border border-[var(--border-line)] text-[var(--ink-muted)]">
                              {i + 1}
                            </span>
                            {!isLocked && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeletePhotoIdx(i);
                                }}
                                title="Delete picture"
                                aria-label={`Delete ${ph.caption || `Media ${i + 1}`}`}
                                className="absolute top-0.5 right-0.5 px-1 text-[11px] font-bold bg-[var(--bg-surface)]/90 border border-[var(--border-line)] text-[var(--danger)] cursor-pointer hover:border-[var(--danger)]"
                              >
                                ×
                              </button>
                            )}
                            <div className="px-1 py-0.5 bg-[var(--bg-well)] border-t border-[var(--border-line)] flex items-center justify-between gap-1 text-[10.5px]">
                              <span className="truncate text-[var(--ink-main)] min-w-0">
                                {ph.caption || `Media ${i + 1}`}
                              </span>
                              {ready && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxIdx(i);
                                    }}
                                    title="Open fullscreen gallery"
                                    aria-label={`Fullscreen ${ph.caption || `Media ${i + 1}`}`}
                                    className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    <Maximize2 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyPhoto(ph, i);
                                    }}
                                    title="Copy picture"
                                    aria-label={`Copy ${ph.caption || `Media ${i + 1}`}`}
                                    className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    {photoActionDone === `cp:${ph.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDownloadPhoto(ph, i);
                                    }}
                                    title="Download picture"
                                    aria-label={`Download ${ph.caption || `Media ${i + 1}`}`}
                                    className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    {photoActionDone === `dl:${ph.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSharePhoto(ph, i);
                                    }}
                                    title="Share picture"
                                    aria-label={`Share ${ph.caption || `Media ${i + 1}`}`}
                                    className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                  >
                                    {photoActionDone === `sh:${ph.id}` ? (
                                      <Check className="w-3 h-3 text-[var(--ok)]" />
                                    ) : (
                                      <Share2 className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {bodyCarrierNames.length > 0 && (
                  <div
                    className="group absolute top-2.5 left-2.5 z-20"
                    title={`This character is being carried by ${bodyCarrierNames.join(', ')}.`}
                  >
                    <div
                      role="img"
                      aria-label={`This character is being carried by ${bodyCarrierNames.join(', ')}.`}
                      className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center bg-[var(--bg-surface)]/80 backdrop-blur-xs border-2 border-[var(--accent)] text-[var(--accent)] shadow-lg cursor-help transition-transform group-hover:scale-105"
                    >
                      <Hand className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2]" />
                    </div>
                    <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute top-full left-0 mt-1.5 z-30 w-max max-w-[230px] px-2.5 py-1.5 bg-[var(--ink-main)] text-[var(--bg-surface)] text-[11px] font-medium leading-snug shadow-lg border border-[var(--border-strong)]">
                      This character is being carried by {bodyCarrierNames.join(', ')}.
                    </div>
                  </div>
                )}
                </div>

                {photoUploadProgress && (
                  <div className="mt-1.5 text-[11px] text-[var(--accent)] font-semibold">
                    {photoUploadProgress}
                  </div>
                )}
                {photoError && !(showMediaUploader || character.photos.length === 0) && (
                  <div className="mt-1.5 text-[11px] text-[var(--danger)]">{photoError}</div>
                )}

                {/* Collapsible Add Photo / GIF / Video Controls */}
                {!isLocked && (
                  <>
                    <input
                      ref={photoFileRef}
                      type="file"
                      accept="image/*,video/mp4,video/webm,video/ogg,video/quicktime"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {(showMediaUploader || character.photos.length === 0) && (
                      <div className="mt-2 pt-2 border-t border-[var(--border-line)] space-y-1 text-[11px]">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            placeholder="Caption (optional)"
                            value={photoCaptionInput}
                            onChange={(e) => setPhotoCaptionInput(e.target.value)}
                            className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => photoFileRef.current?.click()}
                            disabled={Boolean(photoUploadProgress)}
                            className="px-2 py-1 border border-[var(--border-strong)] bg-[var(--bg-well)] font-semibold cursor-pointer hover:border-[var(--accent)] shrink-0 disabled:opacity-50"
                          >
                            + Upload
                          </button>
                        </div>
                        <div className="flex gap-1">
                          <input
                            type="url"
                            placeholder="Paste Image, GIF, or Video URL (saved as permanent copy)…"
                            value={photoUrlInput}
                            onChange={(e) => setPhotoUrlInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !photoUploadProgress) {
                                e.preventDefault();
                                void handleAddPhotoUrl();
                              }
                            }}
                            disabled={Boolean(photoUploadProgress)}
                            className="flex-1 min-w-0 px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px] disabled:opacity-60"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddPhotoUrl()}
                            disabled={Boolean(photoUploadProgress)}
                            className="px-2 py-1 border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer hover:border-[var(--accent)] shrink-0 disabled:opacity-50"
                          >
                            {photoUploadProgress ? 'Saving…' : 'Save URL'}
                          </button>
                        </div>
                        {photoError && <div className="text-[11px] text-[var(--danger)]">{photoError}</div>}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Wide Equipment & Armed Loadout (with Quick-Add Dropdown, Equip/Draw/Stow & live Ammo Tracker) */}
              <div className="border border-[var(--border-strong)] text-xs">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2.5 py-1.5 flex items-center justify-between">
                  <span className="font-bold italic">Equipment &amp; Armed Loadout</span>
                  {!isSharedTab && (
                    <button
                      type="button"
                      onClick={() => setSubTab('equipment')}
                      className="text-[11px] font-semibold text-[var(--accent)] cursor-pointer hover:underline"
                    >
                      Manage ({character.equipment.length}) →
                    </button>
                  )}
                </div>

                {/* Quick-Add Equipment Bar (Searchable Categorized Picker for Forge Builds + CORPS Core Book Items) */}
                {!isLocked && (
                  <div className="px-2 py-1.5 border-b border-[var(--border-line)] bg-[var(--bg-canvas)] space-y-1.5 min-w-0">
                    {(() => {
                      const equipOpts: SearchableSelectOption[] = [
                        ...nonPowerBuilds.map((b) => ({
                          value: `build:${b.id}`,
                          label: b.name,
                          group: `Saved Forge Builds (${nonPowerBuilds.length})`,
                          badge: `${b.category.toUpperCase()} · TL ${b.tl}`,
                          sublabel: [
                            b.summary?.primaryStat || '',
                            b.summary?.massKg !== undefined ? `${b.summary.massKg}kg` : '',
                            b.summary?.costCr !== undefined ? `${b.summary.costCr.toLocaleString()}Cr` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || undefined,
                          keywords: `${b.category} ${b.folder || ''} ${b.summary?.secondaryStat || ''}`,
                        })),
                        ...CORPS_CORE_ITEMS.map((ci) => ({
                          value: `core:${ci.id}`,
                          label: ci.name,
                          group: `CORPS Core Book — ${ci.category}`,
                          badge: `${ci.massKg}kg · ${ci.costCr.toLocaleString()}Cr`,
                          sublabel: [
                            ci.tl ? `TL ${ci.tl}` : '',
                            ci.dv ? `DV ${ci.dv}` : '',
                            ci.rm !== undefined ? `RM ${ci.rm}` : '',
                            ci.soak || ci.bt ? `AV ${ci.soak ?? 0}/${ci.bt ?? 0}` : '',
                            ci.notes || '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || undefined,
                          keywords: `${ci.category} ${ci.slot || ''}`,
                        })),
                      ];
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <SearchableSelect
                            value={resolvedQuickEquipKey}
                            options={equipOpts}
                            placeholder="Pick Forge build or CORPS Core item…"
                            searchPlaceholder="Search weapons, armor, gear, Forge builds…"
                            emptyText="No matching items found"
                            menuMinWidth={320}
                            className="flex-1 min-w-[160px]"
                            ariaLabel="Quick add Forge build or Core Book item"
                            onChange={(val) => setQuickEquipKey(val)}
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={!resolvedQuickEquipKey}
                              onClick={() => handleQuickAddEquipment(true)}
                              className="px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90 disabled:opacity-40"
                            >
                              + Equip
                            </button>
                            <button
                              type="button"
                              disabled={!resolvedQuickEquipKey}
                              onClick={() => handleQuickAddEquipment(false)}
                              className="px-2 py-1 text-[11px] font-semibold border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)] disabled:opacity-40"
                            >
                              + Own
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                <div className="grid grid-cols-12 px-2 py-1 text-[11px] text-[var(--ink-muted)] border-b border-[var(--border-line)]">
                  <span className="col-span-6 sm:col-span-7">Item / Weapon Stats</span>
                  <span className="col-span-2 text-center">Sz</span>
                  <span className="col-span-4 sm:col-span-3 text-right">Mass</span>
                </div>
                {character.equipment.length === 0 ? (
                  <div className="px-2.5 py-4 text-[11px] text-[var(--ink-muted)] text-center">
                    {isLocked
                      ? 'No equipment listed.'
                      : 'No gear equipped. Pick an item above or open the Equipment tab.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-line)] max-h-[560px] overflow-y-auto">
                    {character.equipment.map((it) => {
                      const soakVal = resolveArmorSoak(it);
                      const btVal = it.bt ?? 0;
                      const resolvedItDv =
                        it.dvSummary || it.dvFormula
                          ? computeItemTotalDv(it, derived).totalText || formatWeaponDvStat(it.dvSummary) || it.dvSummary
                          : '';
                      const bits: string[] = [];
                      if (it.isShield && it.shieldBlockBonus) bits.push(`+${it.shieldBlockBonus} Block/Parry`);
                      if (resolvedItDv) bits.push(resolvedItDv);
                      if (it.rm !== undefined) bits.push(`RM ${it.rm}`);
                      if (it.initSummary) bits.push(`Init ${it.initSummary}`);
                      else if (it.initMod !== 0) bits.push(`Init ${signed(it.initMod)}`);
                      if (it.rof) bits.push(`ROF ${it.rof}`);
                      if (it.clip && !it.ammo?.enabled) bits.push(it.clip);
                      if (it.meleeLength !== undefined) bits.push(`L${it.meleeLength}`);
                      if (it.meleeHands) bits.push(it.meleeHands);
                      if (soakVal > 0 || btVal > 0) bits.push(`AV ${soakVal}/${btVal}${it.hardened ? 'H' : ''}`);
                      else if (it.weaponAv && it.weaponAv > 0) bits.push(`AV ${it.weaponAv}`);
                      if (it.monthlyCostCr && it.monthlyCostCr > 0 && it.chargeMonthlyTo === 'income') {
                        bits.push(`${it.monthlyCostCr.toLocaleString()}Cr/mo`);
                      }
                      const spareMagMass = Math.round(calcItemAmmoMassKg(it.ammo) * 100) / 100;
                      const readiness = resolveItemReadiness(it);
                      const effStowed = isItemEffectivelyStowed(it, character.equipment);
                      const parentContainer = it.containerId
                        ? character.equipment.find((c) => c.id === it.containerId)
                        : null;
                      const containerContentsKg = it.isContainer
                        ? Math.round(calcContainerContentsMassKg(it.id, character.equipment) * 100) / 100
                        : 0;
                      const containerContentsSize = it.isContainer
                        ? calcContainerContentsSize(it.id, character.equipment)
                        : 0;
                      const containerVolOverloaded = Boolean(
                        it.isContainer && it.containerCapacitySize && containerContentsSize > it.containerCapacitySize
                      );
                      const readinessLabel = effStowed
                        ? parentContainer && readiness !== 'stowed'
                          ? `Stowed via ${parentContainer.name}`
                          : 'Stowed'
                        : readiness === 'drawn'
                          ? 'Drawn'
                          : 'Carried';
                      return (
                        <div
                          key={it.id}
                          className={`px-2 py-1.5 ${effStowed ? 'opacity-60' : ''}`}
                        >
                          <div className="grid grid-cols-12 items-start gap-1">
                            <div className="col-span-6 sm:col-span-7 min-w-0">
                              <div className="flex items-center gap-1 min-w-0 flex-wrap">
                                {it.isContainer && (
                                  <Backpack className="w-3 h-3 text-[var(--accent-sec)] shrink-0" />
                                )}
                                <span
                                  className="font-semibold text-[var(--ink-main)] truncate"
                                  title={`${it.name} (${EQUIP_SLOT_LABELS[it.slot]})`}
                                >
                                  {it.name}
                                </span>
                                {(() => {
                                  const carriers = itemCarriersById.get(it.id);
                                  if (!carriers || carriers.length === 0) return null;
                                  const tip = `This item is being carried by ${carriers.join(', ')}.`;
                                  return (
                                    <span
                                      title={tip}
                                      aria-label={tip}
                                      className="group relative inline-flex items-center justify-center p-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shrink-0 cursor-help"
                                    >
                                      <Hand className="w-3 h-3" />
                                      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-40 whitespace-nowrap px-2 py-1 text-[10.5px] font-medium bg-[var(--ink-main)] text-[var(--bg-surface)] border border-[var(--border-strong)] shadow-lg">
                                        {tip}
                                      </span>
                                    </span>
                                  );
                                })()}
                                {(() => {
                                  const resolvedTl =
                                    it.tl ??
                                    it.sourceBuildSnapshot?.tl ??
                                    (it.sourceBuildId ? allBuilds.find((b) => b.id === it.sourceBuildId)?.tl : undefined) ??
                                    (it.sourceCategory?.startsWith('core:')
                                      ? CORPS_CORE_ITEMS.find((ci) => ci.name === it.name)?.tl
                                      : undefined);
                                  if (resolvedTl === undefined || resolvedTl === '') return null;
                                  return (
                                    <span className="text-[9.5px] font-mono-num px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] shrink-0">
                                      TL {resolvedTl}
                                    </span>
                                  );
                                })()}
                                <span
                                  className={`text-[9.5px] font-mono-num px-1 border shrink-0 ${
                                    it.dropped
                                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold'
                                      : it.stowedInVehicleId
                                        ? 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                        : effStowed
                                          ? 'border-[var(--border-line)] text-[var(--ink-muted)]'
                                          : readiness === 'drawn'
                                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-bold'
                                            : 'border-[var(--accent-sec)]/50 text-[var(--accent-sec)]'
                                  }`}
                                >
                                  {it.dropped
                                    ? 'DROPPED'
                                    : it.stowedInVehicleId
                                      ? 'IN VEHICLE'
                                      : readinessLabel}
                                </span>
                                {(it.dvSummary || it.dvFormula) && !effStowed && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const matched = resolveWeaponCombatSkill(character, derived, it);
                                      setQuickCheckReq({
                                        label: `${it.name} Attack`,
                                        baseLevel: matched.level,
                                        kind: 'weapon',
                                        isPhysical: true,
                                        isUntrainedAptitude: matched.isUntrainedAptitude,
                                        isMeleeWeapon: matched.isMelee,
                                        damageClass: matched.damageClass,
                                        weaponItem: it,
                                        weaponDv: resolvedItDv || formatWeaponDvStat(it.dvSummary) || it.dvSummary,
                                      });
                                    }}
                                    title="1-Click CORPS Attack Check (auto-pulls wounds, encumbrance, combat mods & optional -1 Ammo)"
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0 text-[9.5px] font-bold border border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] cursor-pointer shrink-0"
                                  >
                                    <Crosshair className="w-2.5 h-2.5" />
                                    <span>Attack</span>
                                  </button>
                                )}
                              </div>
                              {parentContainer && (
                                <div className="text-[10px] text-[var(--ink-muted)]">
                                  ↳ Inside {parentContainer.name}
                                </div>
                              )}
                              {it.isContainer && (
                                <div className={`text-[10px] font-mono-num ${containerVolOverloaded ? 'text-[var(--danger)] font-semibold' : 'text-[var(--accent-sec)]'}`}>
                                  Container · {containerContentsKg}kg{it.containerCapacityKg ? `/${it.containerCapacityKg}kg` : ''}
                                  {' · '}Vol {containerContentsSize}{it.containerCapacitySize ? `/${it.containerCapacitySize}` : ''} Sz
                                  {containerVolOverloaded ? ' — OVERLOADED' : ''}
                                </div>
                              )}
                              {bits.length > 0 && (
                                <div className="text-[11px] font-mono-num text-[var(--accent)] leading-snug break-words">
                                  {bits.join(' · ')}
                                </div>
                              )}
                              {it.notes?.trim() && (
                                <div className="text-[10px] italic text-[var(--ink-muted)] leading-snug break-words">
                                  {it.notes.trim()}
                                </div>
                              )}
                            </div>
                            <span className="col-span-2 text-center font-mono-num text-[11px]">{it.size}</span>
                            <div className="col-span-4 sm:col-span-3 text-right font-mono-num text-[11px] space-y-0.5 min-w-0">
                              <div>
                                {it.massKg}kg
                                {spareMagMass > 0 && (
                                  <span className="block text-[10px] text-[var(--ink-muted)]">+{spareMagMass}kg</span>
                                )}
                              </div>
                              {!isSharedTab && (
                                <div className="inline-flex flex-wrap justify-end items-center border border-[var(--border-line)] font-sans max-w-full">
                                  {(
                                    [
                                      ['drawn', 'Draw', 'Drawn / In Hand (Ready)'],
                                      ['carried', 'Carry', 'Carried on person (counts toward carried weight)'],
                                      ['stowed', 'Stow', 'Stowed away (excluded from carried weight)'],
                                    ] as [EquipReadiness, string, string][]
                                  ).map(([mode, lbl, tip]) => (
                                    <button
                                      key={mode}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setItemReadiness(it, mode);
                                      }}
                                      title={tip}
                                      className={`px-1 py-0 text-[9.5px] font-semibold cursor-pointer border-r last:border-r-0 border-[var(--border-line)] ${
                                        readiness === mode
                                          ? mode === 'drawn'
                                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                            : mode === 'carried'
                                              ? 'bg-[var(--accent-sec)] text-white'
                                              : 'bg-[var(--bg-well)] text-[var(--ink-main)]'
                                          : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                                      }`}
                                    >
                                      {lbl}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          {!effStowed && it.ammo?.enabled && (
                            isLocked ? (
                              <div className="mt-1 text-[10px] font-mono-num text-[var(--ink-muted)]">
                                Ammo: {it.ammo.loaded}/{it.ammo.capacity} · {(it.ammo.extraMags || []).length} spare mag
                                {(it.ammo.extraMags || []).length === 1 ? '' : 's'}
                                {it.ammo.looseRounds > 0 ? ` · ${it.ammo.looseRounds} loose` : ''}
                              </div>
                            ) : (
                              <AmmoTrackerBar
                                item={it}
                                compact
                                onUpdateAmmo={(ammo) => updateEquipmentItem(it.id, { ammo })}
                              />
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="bg-[var(--bg-well)] border-t border-[var(--border-strong)] px-2.5 py-1.5 flex justify-between font-bold text-xs">
                  <span className="italic">Total Carried Weight</span>
                  <span className="font-mono-num">{derived.carriedMassKg} kg</span>
                </div>
              </div>

              {/* Companions & Mounts Card (attach creatures anytime from standalone Bestiary tab) */}
              {((character.companions || []).length > 0 || (!isLocked && onOpenBestiaryTab)) && (
                <div className="border border-[var(--border-strong)] text-xs">
                  <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <span className="font-bold italic">Companions &amp; Mounts ({(character.companions || []).length})</span>
                    {!isLocked && onOpenBestiaryTab && (
                      <button
                        type="button"
                        onClick={onOpenBestiaryTab}
                        className="text-[11px] font-semibold text-[var(--accent)] cursor-pointer hover:underline"
                      >
                        + Bestiary →
                      </button>
                    )}
                  </div>
                  {(character.companions || []).length === 0 ? (
                    <div className="px-2.5 py-2 text-[11px] text-[var(--ink-muted)]">
                      No companions attached yet. Open the standalone Bestiary tab anytime to attach creatures or mounts to this sheet.
                    </div>
                  ) : (
                  <div className="divide-y divide-[var(--border-line)]">
                    {(character.companions || []).map((c) => {
                      const carryCap = Math.max(1, c.str * c.str);
                      const overloaded = c.carriedKg > carryCap;
                      return (
                        <div key={c.id} className="p-2 space-y-1.5 text-[11px]">
                          <div className="flex items-center justify-between gap-1.5">
                            {isLocked ? (
                              <span className="font-bold text-xs text-[var(--ink-main)] min-w-0 flex-1 truncate">
                                {c.name}
                              </span>
                            ) : (
                              <input
                                type="text"
                                value={c.name}
                                aria-label="Companion name"
                                onChange={(e) => updCompanion(c.id, { name: e.target.value })}
                                className="font-bold text-xs text-[var(--ink-main)] bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none min-w-0 flex-1"
                              />
                            )}
                            <span className="text-[var(--ink-muted)] shrink-0">{c.species}</span>
                            {!isLocked && (
                              <button
                                type="button"
                                onClick={() => delCompanion(c.id)}
                                aria-label={`Remove companion ${c.name}`}
                                className="px-1 text-[var(--danger)] font-bold cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <div className="font-mono-num text-[var(--ink-muted)] leading-snug">
                            STR {c.str} · AGL {c.agl} · AWR {c.awr} · WIL {c.wil} · HLT {c.hlt} · AV {c.av} · Move {c.movement}
                          </div>
                          {c.attacks && (
                            <div className="text-[var(--accent)] font-mono-num">{c.attacks}</div>
                          )}
                          <div className="grid grid-cols-3 gap-1.5">
                            <label className={`flex items-center justify-between gap-1 px-1.5 py-0.5 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-canvas)]'}`}>
                              <span className="text-[var(--ink-muted)]">NL</span>
                              <BufferedNumInput
                                value={c.nlDamage}
                                min={0}
                                fallback={0}
                                locked={isLocked}
                                lockedClassName="font-mono-num font-semibold"
                                onChange={(v) => updCompanion(c.id, { nlDamage: v })}
                                className="w-10 text-right bg-transparent font-mono-num focus:outline-none"
                              />
                            </label>
                            <label className={`flex items-center justify-between gap-1 px-1.5 py-0.5 ${isLocked ? '' : 'border border-[var(--border-line)] bg-[var(--bg-canvas)]'}`}>
                              <span className="text-[var(--ink-muted)]">LT</span>
                              <BufferedNumInput
                                value={c.ltDamage}
                                min={0}
                                fallback={0}
                                locked={isLocked}
                                lockedClassName="font-mono-num font-semibold"
                                onChange={(v) => updCompanion(c.id, { ltDamage: v })}
                                className="w-10 text-right bg-transparent font-mono-num focus:outline-none"
                              />
                            </label>
                            <label
                              className={`flex items-center justify-between gap-1 px-1.5 py-0.5 ${
                                overloaded
                                  ? 'border border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                                  : isLocked
                                    ? ''
                                    : 'border border-[var(--border-line)] bg-[var(--bg-canvas)]'
                              }`}
                              title={`Full encumbrance capacity = STR² = ${carryCap} kg`}
                            >
                              <span className="text-[var(--ink-muted)]">kg</span>
                              <BufferedNumInput
                                value={c.carriedKg}
                                min={0}
                                fallback={0}
                                locked={isLocked}
                                lockedClassName="font-mono-num font-semibold"
                                onChange={(v) => updCompanion(c.id, { carriedKg: v })}
                                className="w-12 text-right bg-transparent font-mono-num focus:outline-none"
                              />
                            </label>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-mono-num text-[var(--ink-muted)]">
                              Cap {carryCap}kg (2× {carryCap * 2}kg)
                            </span>
                            <div className="flex items-center gap-1.5">
                              <BufferedNumInput
                                value={c.monthlyUpkeepCr}
                                min={0}
                                fallback={0}
                                locked={isLocked}
                                lockedClassName="font-mono-num text-[var(--ink-main)]"
                                aria-label="Companion monthly upkeep credits"
                                onChange={(v) => updCompanion(c.id, { monthlyUpkeepCr: v })}
                                className="w-14 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                              />
                              <span className="text-[var(--ink-muted)]">Cr/mo</span>
                              {!isLocked ? (
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={c.chargeMonthlyTo === 'income'}
                                    onChange={(e) =>
                                      updCompanion(c.id, { chargeMonthlyTo: e.target.checked ? 'income' : 'none' })
                                    }
                                    className="accent-[var(--accent)]"
                                  />
                                  <span>Deduct</span>
                                </label>
                              ) : c.chargeMonthlyTo === 'income' ? (
                                <span className="text-[var(--accent-sec)] font-semibold">(Deducted)</span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  )}
                </div>
              )}
            </div>

            {/* COLUMN 2: Center column in normal 3-col sheet; splits into Row 2 Col 1 (Stats+Locations+Trauma) & Row 2 Col 2 (wider Skills) when wide sidebar is pinned */}
            <div
              className={
                wideSidebarPinned
                  ? 'contents'
                  : '@container lg:order-2 min-w-0 space-y-3'
              }
            >
              <div className="@container min-w-0 space-y-3">
              {/* Stats + Hit Locations */}
              <div className="grid grid-cols-1 @[560px]:grid-cols-12 gap-2 min-w-0 max-w-full">
                {/* Stats (Unlimited Custom Attacks / Stats) */}
                <div className="@[560px]:col-span-5 min-w-0 max-w-full border border-[var(--border-strong)] text-xs overflow-hidden">
                  <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1 flex items-center justify-between font-bold italic">
                    <span>Stats</span>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => upd('customStats', [...character.customStats, ''])}
                        className="px-1.5 py-0.5 text-[11px] not-italic border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent)] cursor-pointer hover:border-[var(--accent)]"
                      >
                        + Stat
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[var(--border-line)]">
                    {(() => {
                      const dodgeMod = getTraitModHighlight('dodge');
                      const blockMod = getTraitModHighlight('block');
                      const punchMod = getTraitModHighlight('punchDv');
                      const kickMod = getTraitModHighlight('kickDv');
                      const moveMod = getTraitModHighlight('movement');
                      return (
                        <>
                          <div className="px-2 py-1 flex justify-between">
                            <span>Base Defense</span>
                            <span className="font-mono-num font-bold">{derived.baseDefense}</span>
                          </div>
                          <label
                            className="px-2 py-0.5 flex items-center justify-between gap-1"
                            title={
                              dodgeMod
                                ? `${dodgeMod.title} — CORPS p. 56: Basic Dodge adds +AGL Aptitude even at Dodge skill 0`
                                : 'CORPS p. 56: Basic Dodge adds +AGL Aptitude even at Dodge skill 0'
                            }
                          >
                            <span className="italic">Plus Dodge</span>
                            <div className="flex items-center gap-1">
                              {!isLocked ? (
                                <BufferedNumInput
                                  value={character.dodgeLvl}
                                  min={0}
                                  fallback={0}
                                  onChange={(v) => upd('dodgeLvl', v)}
                                  className="w-10 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                />
                              ) : character.dodgeLvl > 0 ? (
                                <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                  (Lv {character.dodgeLvl})
                                </span>
                              ) : null}
                              <span
                                className="font-mono-num font-bold min-w-[20px] text-right"
                                style={dodgeMod ? { color: dodgeMod.color } : undefined}
                              >
                                {derived.plusDodge}
                              </span>
                            </div>
                          </label>
                          <label
                            className="px-2 py-0.5 flex items-center justify-between gap-1"
                            title={blockMod?.title}
                          >
                            <span className="italic">Plus Block</span>
                            <div className="flex items-center gap-1">
                              {!isLocked ? (
                                <BufferedNumInput
                                  value={character.blockLvl}
                                  min={0}
                                  fallback={0}
                                  onChange={(v) => upd('blockLvl', v)}
                                  className="w-10 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                />
                              ) : character.blockLvl > 0 ? (
                                <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                  (Lv {character.blockLvl})
                                </span>
                              ) : null}
                              {derived.shieldBlockBonus > 0 && (
                                <span
                                  className="text-[9.5px] font-mono-num px-1 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)] font-semibold"
                                  title={`Includes +${derived.shieldBlockBonus} Block/Parry from drawn shield`}
                                >
                                  +{derived.shieldBlockBonus} Shd
                                </span>
                              )}
                              <span
                                className="font-mono-num font-bold min-w-[28px] text-right"
                                style={blockMod ? { color: blockMod.color } : undefined}
                              >
                                {derived.plusBlock}
                              </span>
                            </div>
                          </label>
                          <div className="px-2 py-1 flex justify-between" title="CORPS p. 57: −2 consecutive action penalty on second defense when combining Dodge + Block">
                            <span className="italic">Plus Both (−2)</span>
                            <span className="font-mono-num font-bold">{derived.plusBoth}</span>
                          </div>
                          <div
                            className="px-2 py-1 flex items-center justify-between bg-[var(--bg-well)] gap-1"
                            title={(() => {
                              const baseLabel = character.punchFormula
                                ? `Custom Punch Formula: ${derived.punchFormulaText} (Default: STR ÷ 4 · click calculator → Reset to Default)`
                                : `Punch Formula: ${derived.punchFormulaText}`;
                              return punchMod ? `${punchMod.title} · ${baseLabel}` : baseLabel;
                            })()}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="truncate">
                                {character.punchDisplayName?.trim() || character.punchFormula?.label?.trim() || 'Punch Dmg'}
                              </span>
                              {!isLocked && (
                                <button
                                  type="button"
                                  onClick={() => setFormulaModalTarget({ kind: 'punch' })}
                                  title="Customize Punch damage formula & display name"
                                  className={`p-0.5 border cursor-pointer shrink-0 ${
                                    character.punchFormula || character.punchDisplayName
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                  }`}
                                >
                                  <Calculator className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {!isLocked ? (
                                <BufferedNumInput
                                  value={character.martialPunchBonus}
                                  fallback={0}
                                  title="Extra skill bonus for punch"
                                  onChange={(v) => upd('martialPunchBonus', v)}
                                  className="w-8 text-center bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                />
                              ) : character.martialPunchBonus !== 0 ? (
                                <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                  ({signed(character.martialPunchBonus)})
                                </span>
                              ) : null}
                              <span
                                className="font-mono-num font-bold italic"
                                style={punchMod ? { color: punchMod.color } : undefined}
                              >
                                {derived.punchDamageDisplay}
                              </span>
                            </div>
                          </div>
                          <div
                            className="px-2 py-1 flex items-center justify-between bg-[var(--bg-well)] gap-1"
                            title={(() => {
                              const baseLabel = character.kickFormula
                                ? `Custom Kick Formula: ${derived.kickFormulaText} (Default: STR ÷ 3 · click calculator → Reset to Default)`
                                : `Kick Formula: ${derived.kickFormulaText}`;
                              return kickMod ? `${kickMod.title} · ${baseLabel}` : baseLabel;
                            })()}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="truncate">
                                {character.kickDisplayName?.trim() || character.kickFormula?.label?.trim() || 'Kick Dmg'}
                              </span>
                              {!isLocked && (
                                <button
                                  type="button"
                                  onClick={() => setFormulaModalTarget({ kind: 'kick' })}
                                  title="Customize Kick damage formula & display name"
                                  className={`p-0.5 border cursor-pointer shrink-0 ${
                                    character.kickFormula || character.kickDisplayName
                                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                  }`}
                                >
                                  <Calculator className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {!isLocked ? (
                                <BufferedNumInput
                                  value={character.martialKickBonus}
                                  fallback={0}
                                  title="Extra skill bonus for kick"
                                  onChange={(v) => upd('martialKickBonus', v)}
                                  className="w-8 text-center bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                />
                              ) : character.martialKickBonus !== 0 ? (
                                <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                  ({signed(character.martialKickBonus)})
                                </span>
                              ) : null}
                              <span
                                className="font-mono-num font-bold italic"
                                style={kickMod ? { color: kickMod.color } : undefined}
                              >
                                {derived.kickDamageDisplay}
                              </span>
                            </div>
                          </div>
                          {/* Movement Row (scaled with Size + custom bonus + trait/power Movement Speed + leg/full-body injury penalties) */}
                          <div
                            className="px-2 py-1 space-y-0.5 text-[11px]"
                            title={[
                              moveMod ? moveMod.title : null,
                              `Base 9 m/s`,
                              derived.sizeMoveMod !== 0 ? `${signed(derived.sizeMoveMod)} Size` : null,
                              physLimits.customMoveBonus !== 0 ? `${signed(physLimits.customMoveBonus)} Custom` : null,
                              physLimits.traitMoveBonus !== 0 ? `${signed(physLimits.traitMoveBonus)} Trait/Power` : null,
                              derived.exertionPenalty > 0 ? `−${derived.exertionPenalty} Exertion` : null,
                              physLimits.encSpeedDrop > 0 ? `−${physLimits.encSpeedDrop} Enc` : null,
                              physLimits.lamePenalty > 0 ? `−${physLimits.lamePenalty} Lame` : null,
                              physLimits.legInjuryMovePenalty > 0
                                ? `−${physLimits.legInjuryMovePenalty} Legs (avg of L ${physLimits.lLegImp} / R ${physLimits.rLegImp})`
                                : null,
                              physLimits.wholeBodyMovePenalty > 0 ? `−${physLimits.wholeBodyMovePenalty} Full Body` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 min-w-0">
                              <span className="font-semibold">Movement</span>
                              <div className="flex items-center gap-1 shrink-0">
                                {!isLocked && (
                                  <BufferedNumInput
                                    value={character.moveBonus ?? 0}
                                    fallback={0}
                                    title="Custom flat movement speed bonus/penalty (m/s)"
                                    onChange={(v) => upd('moveBonus', v)}
                                    className="w-9 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[10.5px]"
                                  />
                                )}
                                <span
                                  className={`font-mono-num font-bold whitespace-nowrap ${
                                    physLimits.injuryMovePenalty > 0 ? 'text-[var(--danger)]' : ''
                                  }`}
                                  style={!physLimits.injuryMovePenalty && moveMod ? { color: moveMod.color } : undefined}
                                >
                                  {physLimits.maxRunMs} m/s
                                </span>
                              </div>
                            </div>
                            <div className="text-[10px] font-mono-num text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                              <span>Walk {physLimits.walkMs} · Jog {physLimits.jogMs} m/s</span>
                              <span className="whitespace-nowrap">{physLimits.maxRunKph} km/h</span>
                            </div>
                            {physLimits.injuryMovePenalty > 0 && (
                              <div className="text-[9.5px] font-mono-num text-[var(--danger)] leading-tight">
                                Injury −{physLimits.injuryMovePenalty} m/s
                                {physLimits.legInjuryMovePenalty > 0 ? ` (Legs −${physLimits.legInjuryMovePenalty})` : ''}
                                {physLimits.wholeBodyMovePenalty > 0 ? ` (Full Body −${physLimits.wholeBodyMovePenalty})` : ''}
                              </div>
                            )}
                          </div>
                          {/* Own Fear Rating (Expansion pp. 28–29) */}
                          <div
                            className="px-2 py-0.5 flex items-center justify-between gap-1 text-[11px]"
                            title="CORPS Rules Expansion pp. 28–29: Size 0 human base Fear Rating is 7 (7 − Size Hit Mod), raised by drawn weapon DV & setting sensitivity (Desensitized/Normal/Sensitive). Applies when acting aggressively or intimidating."
                          >
                            <span className="text-[var(--ink-muted)]">Fear Rating</span>
                            <span className="font-mono-num font-bold text-[var(--ink-main)]">
                              FR {derived.ownFearRating}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                    {derived.sizeLevel !== 0 && (
                      <>
                        <div
                          className="px-2 py-1 flex justify-between text-[11px] bg-[var(--accent-soft)]/50"
                          title={`CORPS p. 26 Size Level: ${derived.sizeEffects.summary}`}
                        >
                          <span className="font-semibold text-[var(--accent)]">Size Lvl</span>
                          <span className="font-mono-num font-bold text-[var(--accent)]">
                            {signed(derived.sizeLevel)} (×{derived.sizeEffects.massMult})
                          </span>
                        </div>
                        <div
                          className="px-2 py-0.5 flex justify-between text-[11px]"
                          title="CORPS p. 26: Attacker modifier to hit this character (−floor(Size/2) for larger, +|Size| for smaller)"
                        >
                          <span className="text-[var(--ink-muted)]">Hit / Move Mod</span>
                          <span className="font-mono-num font-semibold">
                            {signed(derived.sizeToHitMod)} / {signed(derived.sizeMoveMod)}
                          </span>
                        </div>
                        <div
                          className="px-2 py-0.5 flex justify-between text-[11px]"
                          title="CORPS p. 26: Melee Reach modifier (+1 per Size level; +1 hex per +4 Size)"
                        >
                          <span className="text-[var(--ink-muted)]">Reach Mod</span>
                          <span className="font-mono-num font-semibold">
                            {signed(derived.sizeReachMod)} lvl
                            {derived.sizeReachHexBonus > 0 ? `, +${derived.sizeReachHexBonus} hex` : ''}
                          </span>
                        </div>
                      </>
                    )}
                    {/* Auto-populated Drawn Weapons Total DV (customizable formula + cosmetic rename) & Drawn Shields */}
                    {(() => {
                      const drawnCombatGear = character.equipment.filter((it) => {
                        if (isItemEffectivelyStowed(it, character.equipment) || it.containerId) return false;
                        if (resolveItemReadiness(it) !== 'drawn') return false;
                        return Boolean(it.dvSummary?.trim() || it.dvFormula || it.isShield);
                      });
                      if (drawnCombatGear.length === 0) return null;
                      return (
                        <div className="bg-[var(--bg-well)]/60 divide-y divide-[var(--border-line)]">
                          {drawnCombatGear.map((it) => {
                            const itemDv = computeItemTotalDv(it, derived);
                            const displayName =
                              it.attackDisplayName?.trim() ||
                              it.dvFormula?.label?.trim() ||
                              it.name;
                            const shieldTag =
                              it.isShield && it.shieldBlockBonus
                                ? `+${it.shieldBlockBonus} Blk${it.weaponAv ? ` · AV ${it.weaponAv}` : ''}`
                                : '';
                            return (
                              <div
                                key={it.id}
                                className="px-2 py-0.5 flex items-center justify-between gap-1 text-[11px]"
                                title={[
                                  it.name,
                                  itemDv.formulaText,
                                  it.rm !== undefined ? `RM ${it.rm}` : '',
                                  it.initSummary
                                    ? `Init ${it.initSummary}`
                                    : it.initMod !== 0
                                      ? `Init ${signed(it.initMod)}`
                                      : '',
                                  shieldTag,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              >
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="truncate font-medium text-[var(--ink-main)]">
                                    {displayName}
                                  </span>
                                  {!isLocked && (
                                    <button
                                      type="button"
                                      onClick={() => setFormulaModalTarget({ kind: 'item', itemId: it.id })}
                                      title="Customize item Total DV formula & display name"
                                      className={`p-0.5 border cursor-pointer shrink-0 ${
                                        itemDv.isCustomFormula || it.attackDisplayName
                                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                          : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                      }`}
                                    >
                                      <Calculator className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                                <span className="font-mono-num font-bold text-[var(--accent)] shrink-0">
                                  {[itemDv.totalText, shieldTag].filter(Boolean).join(' · ')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                    {character.customStats.map((val, idx) => {
                      const customFormula = character.customStatFormulas?.[idx];
                      const evaluated = customFormula
                        ? evalAttackFormula(customFormula, derived.effectiveAttrs, 0, derived.punchDamage)
                        : null;
                      if (isLocked && !val.trim() && !customFormula) return null;
                      const displayLabel = customFormula?.label?.trim() || val || 'Custom';
                      return (
                        <div key={idx} className="px-2 py-0.5 flex items-center gap-1">
                          <span className="text-[var(--ink-muted)] font-mono-num">#</span>
                          {isLocked ? (
                            <div className="flex-1 flex items-center justify-between gap-1 min-w-0 text-[11px]">
                              <span
                                className="text-[var(--ink-main)] min-w-0 break-words"
                                title={val && customFormula?.label && customFormula.label !== val ? `Base stat: ${val}` : undefined}
                              >
                                {displayLabel}
                              </span>
                              {evaluated && (
                                <span
                                  className="font-mono-num font-bold text-[var(--accent)] shrink-0"
                                  title={evaluated.formulaText}
                                >
                                  {evaluated.displayText}
                                </span>
                              )}
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                placeholder="Custom stat / attack..."
                                value={val}
                                onChange={(e) => {
                                  const next = [...character.customStats];
                                  next[idx] = e.target.value;
                                  upd('customStats', next);
                                }}
                                className="w-full bg-transparent text-[11px] focus:outline-none min-w-0"
                              />
                              {evaluated && (
                                <span
                                  className="font-mono-num font-bold text-[10.5px] text-[var(--accent)] shrink-0"
                                  title={evaluated.formulaText}
                                >
                                  {evaluated.displayText}
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setFormulaModalTarget({ kind: 'custom', idx })}
                                title={
                                  evaluated
                                    ? `Edit formula (${evaluated.formulaText})`
                                    : 'Attach formula calculator to this stat/attack'
                                }
                                className={`p-0.5 border cursor-pointer shrink-0 ${
                                  customFormula
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                    : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                }`}
                              >
                                <Calculator className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setCharacter((prev) => {
                                    const nextStats = prev.customStats.filter((_, j) => j !== idx);
                                    const prevArr = Array.isArray(prev.customStatFormulas)
                                      ? prev.customStatFormulas
                                      : prev.customStats.map(() => null);
                                    const nextFormulas = prevArr.filter((_, j) => j !== idx);
                                    return {
                                      ...prev,
                                      customStats: nextStats,
                                      customStatFormulas: nextFormulas,
                                    };
                                  });
                                }}
                                title="Remove row"
                                className="text-[var(--danger)] font-bold cursor-pointer px-0.5 text-[11px]"
                              >
                                ×
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                    {derived.attachedCustomStats.length > 0 &&
                      derived.attachedCustomStats.map((cs) => (
                        <div
                          key={cs.id}
                          className="px-2 py-1 flex items-center justify-between gap-1.5 text-[11px] bg-[var(--bg-well)]/35"
                        >
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: cs.color }}
                            />
                            <span className="font-medium text-[var(--ink-main)] truncate">
                              {cs.label}
                            </span>
                            <span className="text-[9.5px] text-[var(--ink-muted)] truncate">
                              {cs.sourceName}
                            </span>
                          </div>
                          <span
                            className="font-mono-num font-bold shrink-0"
                            style={{ color: cs.color }}
                            title={cs.formulaLabel || undefined}
                          >
                            {cs.kind === 'attack'
                              ? `DV ${cs.value} (${cs.damageType || 'NL'})`
                              : `${cs.value >= 0 ? `+${cs.value}` : cs.value}${cs.unit ? ` ${cs.unit}` : ''}`}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Hit Locations (CORPS 2nd Ed pp. 47-48: NL / LT / Auto-Imp / Spillover / +Hit / Heal) */}
                <div className="@[560px]:col-span-7 min-w-0 max-w-full border border-[var(--border-strong)] text-[11px] overflow-hidden">
                  <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-1.5 py-1 flex flex-wrap items-center justify-between gap-1">
                    <span className="font-bold italic text-[var(--ink-main)]">
                      Locations &amp; Impairment
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => upd('disableAutoDamageEffects', !character.disableAutoDamageEffects)}
                          title={
                            character.disableAutoDamageEffects
                              ? 'Automatic damage effects are DISABLED. Click to re-enable movement, bleed HLT, and impairment penalties.'
                              : 'Disable all automatic changes from taking damage (reduced movement, impairment & spillover penalties, bleeding HLT loss)'
                          }
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                            character.disableAutoDamageEffects
                              ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
                          }`}
                        >
                          {character.disableAutoDamageEffects ? 'Auto Dmg: OFF' : 'Auto Dmg: ON'}
                        </button>
                      )}
                      {!isLocked && derived.hitLocRows.some((r) => r.turnShock > 0) && (
                        <button
                          type="button"
                          onClick={handleEndTurnShock}
                          title="Clear temporary blunt shock impairment (+turn shock) at end of turn"
                          className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] cursor-pointer hover:opacity-90"
                        >
                          End Turn
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDealDmgOpen((o) => !o)}
                        title="Deal damage to a party teammate, saved character, or custom NPC"
                        className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                          dealDmgOpen
                            ? 'border-[var(--danger)] bg-[var(--danger)] text-white'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--danger)]'
                        }`}
                      >
                        Deal Dmg
                      </button>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => setHealRestOpen((o) => !o)}
                          title="CORPS p. 51 healing & rest recovery timer with compounding hours/days and HLT modifiers"
                          className={`px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                            healRestOpen
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                          }`}
                        >
                          Heal / Rest{corpsRecClock.elapsedHours > 0 ? ` (${formatCorpsElapsed(corpsRecClock.elapsedHours)})` : ''}
                        </button>
                      )}
                    </div>
                  </div>
                  {character.disableAutoDamageEffects && (
                    <div className="px-1.5 py-1 bg-[var(--warn-soft)]/70 border-b border-[var(--warn)]/50 text-[10px] text-[var(--warn)] font-medium">
                      Automatic damage effects disabled (movement drop, impairment/spillover penalties &amp; bleed HLT loss paused).
                    </div>
                  )}
                  {!isLocked && healRestOpen && (
                    <div className="px-1.5 py-1.5 bg-[var(--bg-canvas)] border-b border-[var(--border-line)] space-y-1.5 text-[10px]">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[var(--ink-muted)] font-semibold">
                          Clock: <strong className="font-mono-num text-[var(--accent)]">{formatCorpsElapsed(corpsRecClock.elapsedHours)}</strong>
                          {' '}· Eff HLT:{' '}
                          <strong className={corpsEffRecHltLtRaw <= 0 ? 'text-[var(--danger)]' : 'text-[var(--ok)]'}>
                            {corpsEffRecHltEx}
                          </strong>
                          {corpsLtBonusIsCapped && (
                            <span className="text-[var(--warn)] font-normal"> (LT: {corpsEffRecHltLtRaw})</span>
                          )}
                        </span>
                        <div className="flex flex-wrap items-center gap-1">
                          <select
                            value={corpsRecClock.hltModPreset || 'custom'}
                            onChange={(e) => {
                              const found = HLT_RECOVERY_PRESETS.find((p) => p.id === e.target.value);
                              if (found) updateCorpsRecoveryMod(found.mod, found.id);
                            }}
                            title="CORPS v1.0 p. 51 care modifiers (positive bonus for LT healing capped at largest single lethal impairment)"
                            className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)] max-w-[230px]"
                          >
                            {HLT_RECOVERY_PRESETS.map((p) => (
                              <option key={p.id} value={p.id}>{p.label}</option>
                            ))}
                            {!HLT_RECOVERY_PRESETS.some((p) => p.id === corpsRecClock.hltModPreset) && (
                              <option value="custom">Custom ({corpsHltMod >= 0 ? `+${corpsHltMod}` : corpsHltMod})</option>
                            )}
                          </select>
                          <label className="inline-flex items-center gap-0.5 font-mono-num">
                            <span className="text-[var(--ink-muted)]">±HLT</span>
                            <input
                              type="number"
                              min={-10}
                              max={10}
                              value={corpsHltMod}
                              onChange={(e) => updateCorpsRecoveryMod(Number(e.target.value) || 0, 'custom')}
                              className="w-10 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-center text-[var(--ink-main)]"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={handleResetCorpsRecoveryClock}
                            title="Reset elapsed recovery timer and fractional progress to 0 without reversing any damage"
                            className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--warn)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] font-semibold cursor-pointer"
                          >
                            Reset 0h
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-num text-[var(--ink-muted)]">
                        <span>
                          Ex: <strong className="text-[var(--ink-main)]">1/{formatRateMinutes(60 / corpsEffRecHltEx)}</strong>
                          {character.exertionUsed > 0 && corpsExProgress > 0 ? ` (${Math.round(corpsExProgress * 100)}%)` : ''}
                        </span>
                        <span>
                          NL: <strong className="text-[var(--ink-main)]">1/{formatRateHours(24 / corpsEffRecHltNl)}</strong>
                          {corpsTotalNlDmg > 0 && corpsNlProgress > 0 ? ` (${Math.round(corpsNlProgress * 100)}%)` : ''}
                        </span>
                        <span>
                          LT: <strong className="text-[var(--ink-main)]">1/{formatRateDays(30 / corpsEffRecHltLt)}</strong>
                          {corpsTotalLtDmg > 0 && corpsLtProgress > 0 ? ` (${Math.round(corpsLtProgress * 100)}%)` : ''}
                          {' '}<span className="font-sans">(Broken = 4/LT)</span>
                        </span>
                      </div>
                      {corpsLtBonusIsCapped && (
                        <div className="text-[10px] text-[var(--warn)]">
                          CORPS p. 51: Positive HLT care bonus for LT healing is capped at{' '}
                          <strong>+{corpsLtHltModCapped}</strong>{' '}
                          {largestSingleLethalImp > 0
                            ? `(largest single lethal impairment is +${largestSingleLethalImp}).`
                            : '(no active lethal impairment).'}
                        </div>
                      )}
                      {corpsEffRecHltLtRaw <= 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 px-1.5 py-1 border border-[var(--danger)]/50 bg-[var(--danger)]/10 text-[10px] text-[var(--danger)]">
                          <span>
                            CORPS p. 51/52: Effective LT recovery HLT is <strong>{corpsEffRecHltLtRaw}</strong> (≤ 0) — lethal wounds{' '}
                            {corpsEffRecHltLtRaw < 0 ? 'worsen (largest injury first).' : 'cannot heal naturally.'}
                          </span>
                          {corpsEffRecHltLtRaw < 0 && corpsTotalLtDmg > 0 && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleApplyCorpsWorsening('1pt')}
                                title={`Apply +1 LT worsening to largest lethal injury (${formatRateDays(30 / Math.abs(corpsEffRecHltLtRaw))})`}
                                className="px-1.5 py-0.5 border border-[var(--danger)] bg-[var(--danger)] text-white font-mono-num font-bold cursor-pointer hover:opacity-90"
                              >
                                Worsen +1 LT ({formatRateDays(30 / Math.abs(corpsEffRecHltLtRaw))})
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApplyCorpsWorsening('30days')}
                                title={`Apply +${Math.abs(corpsEffRecHltLtRaw)} LT worsening over 30 days (CORPS p. 52)`}
                                className="px-1.5 py-0.5 border border-[var(--danger)] bg-[var(--bg-surface)] text-[var(--danger)] font-mono-num font-semibold cursor-pointer hover:bg-[var(--danger)] hover:text-white"
                              >
                                +30d (+{Math.abs(corpsEffRecHltLtRaw)} LT)
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      {(corpsDailyCareCostCr > 0 || corpsAccruedCareCostCr > 0) && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 px-1.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[10px] font-mono-num">
                          <span className="text-[var(--ink-muted)]">
                            Care Rate: <strong className="text-[var(--ink-main)]">{corpsDailyCareCostCr.toLocaleString()} Cr/d</strong>
                            {' '}· Accrued Bill: <strong className={corpsAccruedCareCostCr > 0 ? 'text-[var(--warn)]' : 'text-[var(--ink-main)]'}>{corpsAccruedCareCostCr.toLocaleString()} Cr</strong>
                          </span>
                          {corpsAccruedCareCostCr > 0 && (
                            <button
                              type="button"
                              onClick={handleBillCareCostToBank}
                              title="Deduct accrued care cost from Bank and record a Journal entry"
                              className="px-1.5 py-0.5 border border-[var(--warn)] bg-[var(--bg-surface)] text-[var(--warn)] hover:bg-[var(--warn)] hover:text-white font-sans font-semibold cursor-pointer"
                            >
                              Bill to Bank (−{corpsAccruedCareCostCr.toLocaleString()} Cr)
                            </button>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleHealRest('1ex')}
                          title={`Recover 1 Exertion point (${formatRateMinutes(60 / corpsEffRecHltEx)} at ${corpsEffRecHltEx} HLT)`}
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +1 Ex ({formatRateMinutes(60 / corpsEffRecHltEx)})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHealRest('1hr')}
                          title={`Advance 1 hour (−${corpsEffRecHltEx} Ex, plus fractional NL & LT progress)`}
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +1 Hr (−{corpsEffRecHltEx} Ex)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHealRest('1nl')}
                          title={`Recover 1 Non-Lethal point (${formatRateHours(24 / corpsEffRecHltNl)} at ${corpsEffRecHltNl} HLT)`}
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +1 NL ({formatRateHours(24 / corpsEffRecHltNl)})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHealRest('1day')}
                          title={`Advance 1 day (−${corpsEffRecHltNl} NL, plus fractional LT progress)`}
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +1 Day (−{corpsEffRecHltNl} NL)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHealRest('1lt')}
                          title={`CORPS p. 51: Recover 1 Lethal point (${formatRateDays(30 / corpsEffRecHltLt)} at ${corpsEffRecHltLt} HLT; broken bone banks 1/4).`}
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +1 LT ({formatRateDays(30 / corpsEffRecHltLt)})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleHealRest('30days')}
                          title="CORPS p. 51: Heals Eff Recovery HLT pts of Lethal per 30 days (Broken Bones = 4 HLT/pt)."
                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] font-mono-num cursor-pointer"
                        >
                          +30 Days ({Math.max(0, corpsEffRecHltLtRaw)} LT)
                        </button>
                        <button
                          type="button"
                          onClick={handleSecondWind}
                          disabled={Boolean(character.survivalState?.secondWindActive)}
                          title={
                            character.survivalState?.secondWindActive
                              ? 'Second Wind already active — must heal Entire Body LT before using again (CORPS p. 84).'
                              : 'CORPS p. 84 Second Wind: Resets Exertion to 0 at the cost of +1 Lethal / +1 Imp to Entire Body.'
                          }
                          className={`px-1.5 py-0.5 border font-mono-num ${
                            character.survivalState?.secondWindActive
                              ? 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                              : 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] hover:opacity-90 font-semibold cursor-pointer'
                          }`}
                        >
                          {character.survivalState?.secondWindActive ? '2nd Wind Used' : 'Second Wind (+1 LT)'}
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-[var(--border-line)]/60">
                        <span className="text-[var(--ink-muted)] font-semibold">Custom:</span>
                        <input
                          type="number"
                          min={0.1}
                          step="any"
                          value={customRestAmount}
                          onChange={(e) => setCustomRestAmount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && customRestValid) {
                              handleHealRest({ customHours: customRestHours });
                            }
                          }}
                          className="w-14 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] font-mono-num text-center text-[var(--ink-main)]"
                        />
                        <select
                          value={customRestUnit}
                          onChange={(e) => setCustomRestUnit(e.target.value as 'min' | 'hr' | 'day')}
                          className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                        >
                          <option value="min">min</option>
                          <option value="hr">hr</option>
                          <option value="day">day</option>
                        </select>
                        <button
                          type="button"
                          disabled={!customRestValid}
                          onClick={() => handleHealRest({ customHours: customRestHours })}
                          className={`px-1.5 py-0.5 border font-semibold ${
                            customRestValid
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90'
                              : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] opacity-60 cursor-not-allowed'
                          }`}
                        >
                          Advance
                        </button>
                        {customRestValid && (
                          <span className="font-mono-num text-[var(--ink-muted)]">
                            → Ex +{fmtRecNum(customRestHours * corpsEffRecHltEx, 2)} · NL +{fmtRecNum((customRestHours * corpsEffRecHltNl) / 24, 2)}
                            {corpsEffRecHltLtRaw > 0
                              ? ` · LT +${fmtRecNum((customRestHours * corpsEffRecHltLt) / 720, 2)}`
                              : ' · LT blocked'}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {dealDmgOpen && (
                    <div className="px-1.5 py-1.5 bg-[var(--bg-canvas)] border-b border-[var(--danger)]/40 space-y-1.5 text-[10px]">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                        <label className="col-span-2 flex flex-col gap-0.5">
                          <span className="text-[var(--ink-muted)] font-semibold">Target</span>
                          <select
                            value={dealTargetKey}
                            onChange={(e) => setDealTargetKey(e.target.value)}
                            className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                          >
                            <option value="custom">Custom Target (NPC)</option>
                            {corpsDamageTargets.map((t) => (
                              <option key={t.key} value={t.key}>
                                {t.name} [{t.kind === 'party' ? `Party · ${t.ownerName || 'Player'}` : 'Own Saved'}]
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[var(--ink-muted)] font-semibold">Location</span>
                          <select
                            value={dealLocKey}
                            onChange={(e) => setDealLocKey(e.target.value as HitLocKey)}
                            className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                          >
                            {HIT_LOCATION_META.map((m) => (
                              <option key={m.key} value={m.key}>{m.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-[var(--ink-muted)] font-semibold">Attack Label</span>
                          <input
                            type="text"
                            value={dealWeaponLabel}
                            onChange={(e) => setDealWeaponLabel(e.target.value)}
                            className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                          />
                        </label>
                      </div>
                      {!selectedDealTarget && (
                        <div className="grid grid-cols-3 gap-1">
                          <input
                            type="text"
                            value={dealCustomName}
                            onChange={(e) => setDealCustomName(e.target.value)}
                            placeholder="NPC Name"
                            className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                          />
                          <label className="inline-flex items-center gap-1 font-mono-num">
                            <span className="text-[var(--ink-muted)]">Sk</span>
                            <input
                              type="number"
                              min={0}
                              value={dealCustomSoak}
                              onChange={(e) => setDealCustomSoak(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1 font-mono-num">
                            <span className="text-[var(--ink-muted)]">BT</span>
                            <input
                              type="number"
                              min={0}
                              value={dealCustomBt}
                              onChange={(e) => setDealCustomBt(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                            />
                          </label>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 font-mono-num">
                          <span className="text-[var(--ink-muted)] font-semibold">DV</span>
                          <input
                            type="number"
                            min={0}
                            value={dealDv}
                            onChange={(e) => setDealDv(Math.max(0, Number(e.target.value) || 0))}
                            className="w-12 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] font-bold text-[var(--danger)]"
                          />
                        </label>
                        <select
                          value={dealMode}
                          onChange={(e) => setDealMode(e.target.value as 'lt' | 'nl' | 'comb')}
                          className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                        >
                          <option value="lt">Lethal</option>
                          <option value="nl">Non-Lethal</option>
                          <option value="comb">Combination</option>
                        </select>
                        <select
                          value={dealAmmo}
                          onChange={(e) => setDealAmmo(e.target.value as 'normal' | 'ap' | 'hp')}
                          className="bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[10px] text-[var(--ink-main)]"
                        >
                          <option value="normal">Normal</option>
                          <option value="ap">AP</option>
                          <option value="hp">HP</option>
                        </select>
                        <span className="font-mono-num text-[var(--ink-muted)]">
                          Sk {dealPreview.soak}/BT {dealPreview.bt} → <strong className="text-[var(--ink-main)]">{dealPreview.res.summary}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleApplyCorpsDealDamage()}
                          className="ml-auto px-2 py-0.5 bg-[var(--danger)] text-white font-bold text-[10px] cursor-pointer hover:opacity-90"
                        >
                          {selectedDealTarget?.kind === 'party'
                            ? `Send Hit → ${selectedDealTarget.name}`
                            : selectedDealTarget?.kind === 'saved'
                              ? `Apply → ${selectedDealTarget.name}`
                              : 'Log Hit'}
                        </button>
                      </div>
                      {dealRecentLog.length > 0 && (
                        <div className="max-h-16 overflow-y-auto space-y-0.5 font-mono-num text-[9.5px] text-[var(--ink-muted)] border-t border-[var(--border-line)] pt-1">
                          {dealRecentLog.map((line, i) => (
                            <div key={i}>{line}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="w-full overflow-x-auto">
                    <div className="min-w-[310px]">
                  <div className="bg-[var(--bg-well)]/70 border-b border-[var(--border-line)] px-1 py-0.5 grid grid-cols-[minmax(112px,1fr)_28px_28px_46px_54px_54px] gap-0.5 font-bold items-center text-[10px]">
                    <span className="italic truncate">Location</span>
                    <span className="text-center" title="Non-Lethal damage (max 10 − LT)">NL</span>
                    <span className="text-center" title="Lethal damage (replaces NL at +10 Imp cap)">LT</span>
                    <span className="text-center whitespace-nowrap" title="Auto Impairment (NL+LT with Head -1 / Limbs +1) + turn shock. Hover for spillover & global skill penalty.">Imp/Pen</span>
                    <span className="text-center whitespace-nowrap" title="Custom +/- Soak & B.T. modifiers (Whole Body row applies to ALL 7 locations)">±Sk/BT</span>
                    <span className="text-right whitespace-nowrap">Sk/BT</span>
                  </div>
                  <div className="divide-y divide-[var(--border-line)]">
                    {derived.hitLocRows.map((loc) => {
                      const isWhole = loc.key === 'wholeBody';
                      const soakMod =
                        getTraitModHighlight(`soak_${loc.key}` as TraitModTarget) ||
                        getTraitModHighlight('soak_all');
                      const btMod =
                        getTraitModHighlight(`bt_${loc.key}` as TraitModTarget) ||
                        getTraitModHighlight('bt_all');
                      const isQuickHitOpen = quickHitLoc === loc.key;
                      const brokenProg = Math.max(0, Math.min(3, Math.round(Number(character.hitLocs?.[loc.key]?.ltHealProgress) || 0)));
                      return (
                        <div key={loc.key}>
                          <div
                            className={`grid grid-cols-[minmax(112px,1fr)_28px_28px_46px_54px_54px] items-center px-1 py-0.5 gap-0.5 ${
                              isWhole ? 'bg-[var(--accent-soft)]/35 font-semibold' : ''
                            }`}
                            title={
                              isWhole
                                ? 'Entire Body: ±Sk / ±BT entered here automatically applies to every individual hit location! Impairment here applies globally.'
                                : [loc.skillPenaltyBreakdown, soakMod?.title, btMod?.title].filter(Boolean).join(' · ') || undefined
                            }
                          >
                            <div className="flex items-center gap-0.5 min-w-0">
                              <span
                                className="truncate text-[11px]"
                                title={isWhole ? 'Entire Body (Global)' : `${loc.label} (Max single LT: ${loc.maxLt})`}
                              >
                                {isWhole ? 'Entire Body (All)' : loc.label}
                              </span>
                              {loc.ampFatal && (
                                <span
                                  className="px-0.5 text-[8.5px] font-bold bg-[var(--danger)] text-white shrink-0"
                                  title={loc.key === 'head' ? 'Fatal / Destroyed (LT ≥ 10)' : 'Amputated / Crippled (LT ≥ 10)'}
                                >
                                  {loc.key === 'head' ? 'Fatal' : 'Amp'}
                                </span>
                              )}
                              {!loc.ampFatal && loc.brokenBone && (
                                isLocked ? (
                                  <span
                                    className="px-0.5 text-[8.5px] font-bold bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--danger)] shrink-0"
                                    title={`Broken Bone (CORPS p. 48) — requires 4 HLT per 1 pt of lethal impairment healed${
                                      brokenProg > 0 ? ` (${brokenProg}/4 HLT banked toward next LT healed)` : ''
                                    }`}
                                  >
                                    Brk{brokenProg > 0 ? ` ${brokenProg}/4` : ''}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => toggleHitLocBroken(loc.key)}
                                    className="px-0.5 text-[8.5px] font-bold bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--danger)] cursor-pointer shrink-0 hover:bg-[var(--danger)] hover:text-white"
                                    title={`Broken Bone (click to remove tag) — requires 4 HLT per 1 pt of lethal impairment healed${
                                      brokenProg > 0 ? ` (${brokenProg}/4 HLT banked toward next LT healed)` : ''
                                    }`}
                                  >
                                    Brk{brokenProg > 0 ? ` ${brokenProg}/4` : ''}
                                  </button>
                                )
                              )}
                              {!isLocked && (
                                <div className="ml-auto flex items-center gap-0.5 shrink-0">
                                  {!isWhole && !loc.ampFatal && !loc.brokenBone && (
                                    <button
                                      type="button"
                                      disabled={loc.lt <= 0}
                                      onClick={() => toggleHitLocBroken(loc.key)}
                                      title={
                                        loc.lt <= 0
                                          ? `Requires Lethal damage (> 0 LT) on ${loc.label} before marking as Broken Bone`
                                          : `Mark ${loc.label} as Broken Bone (can happen from any lethal hit; 4 HLT/LT to heal)`
                                      }
                                      className="px-0.5 text-[8.5px] font-semibold border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:border-[var(--border-line)] disabled:hover:text-[var(--ink-muted)] leading-tight"
                                    >
                                      Brk
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isQuickHitOpen) {
                                        setQuickHitLoc(null);
                                      } else {
                                        setQuickHitLoc(loc.key);
                                        setQuickHitDv(5);
                                      }
                                    }}
                                    title={`Quick apply incoming hit to ${isWhole ? 'Entire Body (All)' : loc.label} (CORPS pp. 47–48 stacking)`}
                                    className={`px-0.5 text-[8.5px] font-semibold border cursor-pointer shrink-0 leading-tight ${
                                      isQuickHitOpen
                                        ? 'border-[var(--danger)] bg-[var(--danger)] text-white'
                                        : 'border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]'
                                    }`}
                                  >
                                    +Hit
                                  </button>
                                </div>
                              )}
                            </div>
                            <BufferedNumInput
                              value={loc.nl}
                              min={0}
                              max={10}
                              fallback={0}
                              locked={isLocked}
                              lockedClassName="w-full text-center font-mono-num text-[11px]"
                              onChange={(v) => updHitLoc(loc.key, 'nl', v)}
                              className="w-full px-0 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                            />
                            <BufferedNumInput
                              value={loc.lt}
                              min={0}
                              max={10}
                              fallback={0}
                              locked={isLocked}
                              lockedClassName="w-full text-center font-mono-num text-[11px]"
                              onChange={(v) => updHitLoc(loc.key, 'lt', v)}
                              className="w-full px-0 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[11px]"
                            />
                            <div
                              className="text-center font-mono-num text-[10.5px] leading-tight flex flex-wrap items-center justify-center gap-x-0.5"
                              title={loc.skillPenaltyBreakdown}
                            >
                              <span
                                className={
                                  loc.imp >= 10
                                    ? 'font-bold text-[var(--danger)]'
                                    : loc.imp > 0
                                      ? 'font-bold text-[var(--warn)]'
                                      : 'text-[var(--ink-muted)]'
                                }
                              >
                                {loc.imp}
                              </span>
                              {loc.turnShock > 0 && (
                                <span
                                  className="text-[9px] font-bold text-[var(--danger)]"
                                  title={`Shock ${loc.turnShock} for 1 turn (effective NL DV before ÷10; replaces lasting NL ${loc.nl} until End Turn)`}
                                >
                                  S{loc.turnShock}
                                </span>
                              )}
                              {!isWhole && loc.totalSkillPenalty > 0 && (
                                <span
                                  className="text-[9px] text-[var(--ink-muted)]"
                                  title={loc.skillPenaltyBreakdown}
                                >
                                  (−{loc.totalSkillPenalty})
                                </span>
                              )}
                            </div>
                            <div className="flex flex-col items-center justify-center gap-0.5">
                              {isLocked ? (
                                <span className="font-mono-num text-[10px] text-[var(--ink-muted)] whitespace-nowrap">
                                  {loc.modSoak === 0 && loc.modBt === 0 ? '—' : `${signed(loc.modSoak)}/${signed(loc.modBt)}`}
                                </span>
                              ) : (
                                <>
                                  <div className="w-full flex gap-0.5 justify-center">
                                    <BufferedNumInput
                                      value={loc.ownModSoak}
                                      fallback={0}
                                      title={
                                        isWhole
                                          ? `Manual Entire Body Soak +/- (automatically adds to all limbs${loc.traitModSoak !== 0 ? `; Powers/Traits add ${signed(loc.traitModSoak)}` : ''})`
                                          : `Manual Soak +/- for ${loc.label}${loc.traitModSoak !== 0 ? ` (Powers/Traits/Whole Body add ${signed(loc.traitModSoak)} automatically)` : ''}`
                                      }
                                      onChange={(v) => updHitLoc(loc.key, 'modSoak', v)}
                                      className="w-1/2 px-0 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[10.5px]"
                                    />
                                    <BufferedNumInput
                                      value={loc.ownModBt}
                                      fallback={0}
                                      title={
                                        isWhole
                                          ? `Manual Entire Body Blunt Trauma +/- (automatically adds to all limbs${loc.traitModBt !== 0 ? `; Powers/Traits add ${signed(loc.traitModBt)}` : ''})`
                                          : `Manual Blunt Trauma +/- for ${loc.label}${loc.traitModBt !== 0 ? ` (Powers/Traits/Whole Body add ${signed(loc.traitModBt)} automatically)` : ''}`
                                      }
                                      onChange={(v) => updHitLoc(loc.key, 'modBt', v)}
                                      className="w-1/2 px-0 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-[10.5px]"
                                    />
                                  </div>
                                  {(loc.traitModSoak !== 0 || loc.traitModBt !== 0) && (
                                    <span
                                      className="text-[8.5px] font-mono-num leading-none text-[var(--accent)] whitespace-nowrap"
                                      title="Automatic bonus from Powers, Traits, and Whole Body modifier (not overwritten by manual boxes above)"
                                    >
                                      {signed(loc.traitModSoak)}/{signed(loc.traitModBt)}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                            <span className="text-right font-mono-num font-bold text-[10.5px] whitespace-nowrap">
                              <span
                                className="text-[var(--accent)]"
                                style={soakMod ? { color: soakMod.color } : undefined}
                              >
                                {loc.soak}
                              </span>
                              <span className="text-[var(--ink-muted)]">/</span>
                              <span style={btMod ? { color: btMod.color } : undefined}>
                                {loc.bt}
                              </span>
                            </span>
                          </div>
                          {!isLocked && isQuickHitOpen && (
                            <div className="px-1.5 py-1 bg-[var(--danger-soft)]/50 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1.5 text-[10.5px]">
                              <span className="font-bold text-[var(--danger)]">+Hit {loc.label}:</span>
                              <label className="inline-flex items-center gap-1">
                                <span className="text-[var(--ink-muted)]">DV</span>
                                <BufferedNumInput
                                  value={quickHitDv}
                                  min={0}
                                  fallback={0}
                                  onChange={setQuickHitDv}
                                  className="w-12 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
                                />
                              </label>
                              <div className="inline-flex border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                <button
                                  type="button"
                                  onClick={() => setQuickHitMode('lt')}
                                  className={`px-1.5 py-0.5 cursor-pointer ${
                                    quickHitMode === 'lt' ? 'bg-[var(--danger)] text-white font-bold' : 'text-[var(--ink-muted)]'
                                  }`}
                                >
                                  LT
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickHitMode('nl')}
                                  className={`px-1.5 py-0.5 cursor-pointer ${
                                    quickHitMode === 'nl' ? 'bg-[var(--warn)] text-white font-bold' : 'text-[var(--ink-muted)]'
                                  }`}
                                >
                                  NL
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickHitMode('comb')}
                                  title="Combination damage (CORPS p. 45): splits half LT / half NL, rounding fractions toward NL; no Blunt Trauma"
                                  className={`px-1.5 py-0.5 cursor-pointer ${
                                    quickHitMode === 'comb' ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold' : 'text-[var(--ink-muted)]'
                                  }`}
                                >
                                  COMB
                                </button>
                              </div>
                              <div className="inline-flex border border-[var(--border-line)] bg-[var(--bg-surface)]">
                                {(['normal', 'ap', 'hp'] as const).map((am) => (
                                  <button
                                    key={am}
                                    type="button"
                                    onClick={() => setQuickHitAmmo(am)}
                                    className={`px-1.5 py-0.5 uppercase cursor-pointer ${
                                      quickHitAmmo === am
                                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold'
                                        : 'text-[var(--ink-muted)]'
                                    }`}
                                  >
                                    {am === 'normal' ? 'Norm' : am}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleApplyQuickHit(loc.key)}
                                className="px-2 py-0.5 bg-[var(--danger)] text-white font-semibold cursor-pointer hover:opacity-90 ml-auto"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => setQuickHitLoc(null)}
                                className="px-1 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer font-bold"
                                aria-label="Close quick hit popover"
                              >
                                ×
                              </button>
                              {(() => {
                                const { toughnessMult: tMult, painToleranceIgnore: pIgn } = parseToughnessAndPainTraits(
                                  character.advDisads,
                                  derived.attrApt.WIL
                                );
                                const effSk =
                                  quickHitAmmo === 'ap'
                                    ? Math.floor(loc.soak / 2)
                                    : quickHitAmmo === 'hp'
                                      ? Math.ceil(loc.soak * 1.5)
                                      : loc.soak;
                                const effB =
                                  quickHitAmmo === 'ap'
                                    ? Math.floor(loc.bt / 2)
                                    : quickHitAmmo === 'hp'
                                      ? Math.ceil(loc.bt * 1.5)
                                      : loc.bt;
                                const curHitState = character.hitLocs[loc.key] || {
                                  nl: 0,
                                  lt: 0,
                                  imp: 0,
                                  manualArmor: 0,
                                  modSoak: 0,
                                  modBt: 0,
                                };
                                const preview = applyCorpsHitToLocation(curHitState, loc.key, {
                                  rawDv: quickHitDv,
                                  isLethal: quickHitMode !== 'nl',
                                  damageMode:
                                    quickHitMode === 'lt'
                                      ? 'lethal'
                                      : quickHitMode === 'nl'
                                        ? 'non_lethal'
                                        : 'combination',
                                  ammoMode: quickHitAmmo,
                                  soak: loc.soak,
                                  bt: loc.bt,
                                  toughnessMult: tMult,
                                  painToleranceIgnore: pIgn,
                                });
                                return (
                                  <div className="w-full text-[10px] font-mono-num text-[var(--ink-main)] bg-[var(--bg-surface)]/80 border border-[var(--border-line)] px-1.5 py-0.5">
                                    Eff {effSk} Sk/{effB} BT
                                    {tMult !== 1 ? ` · ×${tMult}` : ''}
                                    {pIgn > 0 ? ` · PT ${pIgn}` : ''} → {preview.summary}
                                  </div>
                                );
                              })()}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {(() => {
                      const exMod = getTraitModHighlight('exertionMax') ?? getTraitModHighlight('HLT_exertion');
                      const exTitle = [
                        getTraitModHighlight('HLT_exertion')?.title,
                        getTraitModHighlight('exertionMax')?.title,
                        `Exertion Pool = Σ(1..${derived.exertionBaseHlt}) = ${derived.exertionMax}`,
                        derived.survivalExertion > 0
                          ? `Manual ${character.exertionUsed} + Survival (Food/Water) ${derived.survivalExertion} = ${derived.totalExertionUsed} used`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <div
                          className="flex items-center justify-between gap-1.5 px-1.5 py-1 bg-[var(--bg-well)] font-semibold text-[11px]"
                          title={exTitle}
                        >
                          <span className="whitespace-nowrap">
                            Exertion
                            {derived.survivalExertion > 0 && (
                              <span
                                className="ml-1 text-[9.5px] font-mono-num text-[var(--danger)]"
                                title="Unrecoverable Exertion from Food & Water deprivation (CORPS pp. 93–94)"
                              >
                                +{derived.survivalExertion}
                              </span>
                            )}
                          </span>
                          <BufferedNumInput
                            value={character.exertionUsed}
                            min={0}
                            fallback={0}
                            locked={isLocked}
                            lockedClassName="w-11 text-center font-mono-num"
                            title={
                              derived.survivalExertion > 0
                                ? `Manual Exertion Spent (+${derived.survivalExertion} unrecoverable from Food/Water = ${derived.totalExertionUsed} total)`
                                : 'Exertion Points Spent'
                            }
                            onChange={(v) => upd('exertionUsed', v)}
                            className="w-11 text-center bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num"
                          />
                          <span
                            className="text-center font-mono-num text-[10.5px] whitespace-nowrap"
                            style={exMod ? { color: exMod.color } : undefined}
                          >
                            Rem {derived.exertionRemaining}/{derived.exertionMax}
                          </span>
                          <span
                            className={`text-right font-mono-num font-bold text-[10.5px] whitespace-nowrap ${
                              derived.exertionKoRemaining <= 0 ? 'text-[var(--danger)]' : ''
                            }`}
                            title={[
                              `Exertion HLT (KO at 0): ${derived.exertionKoRemaining}/${derived.exertionBaseHlt} (CORPS p. 82)`,
                              `Baseline HLT (Bleed Death): ${derived.currentHlt}/${derived.effectiveAttrs.HLT}`,
                              `Exertion Rec HLT: ${derived.currentExertionRecoveryHlt}/${derived.exertionRecoveryBaseHlt} HLT/hr (p. 84)`,
                              `Injury Healing HLT: ${derived.recoveryHlt} (p. 51)`,
                            ].join(' · ')}
                          >
                            {derived.exertionBaseHlt !== derived.effectiveAttrs.HLT ? 'Ex HLT' : 'HLT'}{' '}
                            {derived.exertionKoRemaining}/{derived.exertionBaseHlt}
                            {derived.exertionKoRemaining <= 0 ? (
                              <span className="ml-1 text-[var(--danger)]">KO</span>
                            ) : derived.exertionPenalty > 0 ? (
                              <span className="text-[var(--danger)] ml-1">−{derived.exertionPenalty}</span>
                            ) : null}
                          </span>
                        </div>
                      );
                    })()}
                    </div>
                  </div>
                    {/* Weather & Thermal Exposure (CORPS p. 83) synced with Worn Armor BT & Winter Gear */}
                    {(() => {
                      const wx = derived.weatherExposure;
                      const wState: CorpsWeatherState = {
                        ambientC: character.weatherState?.ambientC ?? 22,
                        medium: character.weatherState?.medium ?? 'air',
                        windMs: character.weatherState?.windMs ?? 0,
                        wet: Boolean(character.weatherState?.wet),
                        humid: Boolean(character.weatherState?.humid),
                        winterClothing:
                          character.weatherState?.winterClothing !== undefined
                            ? Boolean(character.weatherState.winterClothing)
                            : derived.wornCoverage.winterCoverageTier !== 'none',
                        winterTl: character.weatherState?.winterTl ?? (character.campaignTl ?? 10),
                        winterBt: character.weatherState?.winterBt ?? Math.max(1, derived.wornCoverage.winterBt || 1),
                        winterCoverage:
                          character.weatherState?.winterCoverage ??
                          (derived.wornCoverage.winterCoverageTier !== 'none'
                            ? derived.wornCoverage.winterCoverageTier
                            : 'full'),
                        clothingWarmthC: character.weatherState?.clothingWarmthC ?? 0,
                        climateControlC: character.weatherState?.climateControlC ?? 0,
                        sealedSuit: Boolean(character.weatherState?.sealedSuit),
                        waterInsulated: Boolean(character.weatherState?.waterInsulated),
                        useFahrenheit: Boolean(character.weatherState?.useFahrenheit),
                      };
                      const patchWx = (patch: Partial<CorpsWeatherState>) =>
                        upd('weatherState', { ...wState, ...patch });
                      const wxActive = wx.tempExertionMod > 0 || wx.zone !== 'comfortable' || wState.medium === 'water';
                      const dispAmbient = wState.useFahrenheit
                        ? Math.round((wState.ambientC * 9) / 5 + 32)
                        : wState.ambientC;
                      return (
                        <div className="border-t border-[var(--border-line)] bg-[var(--bg-surface)]">
                          <button
                            type="button"
                            onClick={() => setWeatherOpen((v) => !v)}
                            className="w-full px-2 py-1 flex items-center justify-between gap-2 text-[11px] hover:bg-[var(--bg-well)] cursor-pointer"
                            title="CORPS p. 83 Weather & Thermal Exposure — factors windchill, water immersion, humidity, armor B.T., and winter gear into Exertion"
                          >
                            <span className="flex items-center gap-1 font-semibold text-[var(--ink-main)]">
                              {weatherOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                              <span>Weather & Thermal (p. 83)</span>
                            </span>
                            <span
                              className={`font-mono-num text-[10.5px] font-semibold truncate ${
                                wx.tempExertionMod > 0
                                  ? 'text-[var(--danger)]'
                                  : wxActive
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--ink-muted)]'
                              }`}
                            >
                              Felt {wState.useFahrenheit ? `${wx.feltF}°F` : `${wx.feltC}°C`}
                              {wx.tempExertionMod > 0
                                ? ` · +${wx.tempExertionMod} Ex`
                                : wx.zone !== 'comfortable'
                                  ? ` · ${wx.zone === 'cold' ? 'Cool (Lvl 1)' : 'Warm'}`
                                  : ' · Normal'}
                            </span>
                          </button>
                          {weatherOpen && (
                            <div className="px-2 pb-2 pt-1.5 border-t border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5 text-[11px]">
                              <div className="grid grid-cols-3 gap-1.5">
                                <label className="block">
                                  <span className="text-[10px] text-[var(--ink-muted)] uppercase block">
                                    Temp ({wState.useFahrenheit ? '°F' : '°C'})
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <BufferedNumInput
                                      value={dispAmbient}
                                      fallback={wState.useFahrenheit ? 72 : 22}
                                      locked={isLocked}
                                      onChange={(v) =>
                                        patchWx({
                                          ambientC: wState.useFahrenheit
                                            ? Math.round((((v - 32) * 5) / 9) * 10) / 10
                                            : v,
                                        })
                                      }
                                      className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => patchWx({ useFahrenheit: !wState.useFahrenheit })}
                                      className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10px] font-mono-num cursor-pointer"
                                      title="Toggle °C / °F"
                                    >
                                      {wState.useFahrenheit ? '°F' : '°C'}
                                    </button>
                                  </div>
                                </label>
                                <label className="block">
                                  <span className="text-[10px] text-[var(--ink-muted)] uppercase block">Medium</span>
                                  <select
                                    value={wState.medium}
                                    disabled={isLocked}
                                    onChange={(e) => patchWx({ medium: e.target.value as 'air' | 'water' })}
                                    className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
                                  >
                                    <option value="air">Air</option>
                                    <option value="water">Water</option>
                                  </select>
                                </label>
                                <label className="block">
                                  <span className="text-[10px] text-[var(--ink-muted)] uppercase block">Wind (m/s)</span>
                                  <BufferedNumInput
                                    value={wState.windMs}
                                    min={0}
                                    max={50}
                                    fallback={0}
                                    locked={isLocked}
                                    onChange={(v) => patchWx({ windMs: v })}
                                    className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                  />
                                </label>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]">
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={wState.wet}
                                    disabled={isLocked}
                                    onChange={(e) => patchWx({ wet: e.target.checked })}
                                  />
                                  <span>Wet (3× windchill)</span>
                                </label>
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={wState.humid}
                                    disabled={isLocked}
                                    onChange={(e) => patchWx({ humid: e.target.checked })}
                                  />
                                  <span>Humid (+1 Ex ≥16°C)</span>
                                </label>
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(wState.winterClothing)}
                                    disabled={isLocked}
                                    onChange={(e) => patchWx({ winterClothing: e.target.checked })}
                                  />
                                  <span>Winter Gear (TL {wState.winterTl})</span>
                                </label>
                                <label className="flex items-center gap-1 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(wState.sealedSuit)}
                                    disabled={isLocked}
                                    onChange={(e) => patchWx({ sealedSuit: e.target.checked })}
                                  />
                                  <span>Sealed Suit</span>
                                </label>
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                <label className="block">
                                  <span className="text-[10px] text-[var(--ink-muted)] uppercase block">Winter TL</span>
                                  <BufferedNumInput
                                    value={wState.winterTl ?? 10}
                                    min={1}
                                    max={20}
                                    fallback={10}
                                    locked={isLocked}
                                    onChange={(v) => patchWx({ winterTl: v })}
                                    className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                  />
                                </label>
                                <label className="block">
                                  <span className="text-[10px] text-[var(--ink-muted)] uppercase block">Climate ±°C</span>
                                  <BufferedNumInput
                                    value={wState.climateControlC ?? 0}
                                    min={0}
                                    max={100}
                                    fallback={0}
                                    locked={isLocked}
                                    onChange={(v) => patchWx({ climateControlC: v })}
                                    className="w-full px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
                                  />
                                </label>
                                <div className="flex flex-col justify-end">
                                  <button
                                    type="button"
                                    disabled={isLocked || wx.tempExertionMod <= 0}
                                    onClick={() => upd('exertionUsed', Math.max(0, (character.exertionUsed || 0) + wx.tempExertionMod))}
                                    className="px-1.5 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-[10.5px] disabled:opacity-40 cursor-pointer"
                                    title="Add 1 exertion interval (+tempExertionMod) to Exertion Used"
                                  >
                                    +{wx.tempExertionMod} Ex Tick
                                  </button>
                                </div>
                              </div>
                              <div className="px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[10.5px] font-mono-num flex flex-wrap items-center justify-between gap-1">
                                <span className="text-[var(--ink-main)]">{wx.condition}</span>
                                <span className="text-[var(--ink-muted)]">
                                  Armor +{wx.armorWarmthC}°C · Winter +{wx.winterBonusC}°C · Wind {wx.windChillC}°C
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                    {/* Survival Deprivation Tracker (CORPS Basic pp. 93-94: Hunger, Thirst & Sleep) */}
                    {(() => {
                      const surv = derived.survivalSummary;
                      const sState: SurvivalTrackerState = {
                        daysNoFood: character.survivalState?.daysNoFood ?? 0,
                        halfRations: character.survivalState?.halfRations ?? false,
                        restingFood: character.survivalState?.restingFood ?? false,
                        hoursNoWater: character.survivalState?.hoursNoWater ?? 0,
                        hotHumidWater: character.survivalState?.hotHumidWater ?? false,
                        daysSleepMissed: surv.daysSleepMissed,
                        hoursSleepMissed: character.survivalState?.hoursSleepMissed ?? 0,
                        poorSleepConditions: character.survivalState?.poorSleepConditions ?? false,
                        secondWindActive: character.survivalState?.secondWindActive ?? false,
                      };
                      const patchSurv = (patch: Partial<SurvivalTrackerState>) =>
                        upd('survivalState', { ...sState, ...patch });
                      const hasActiveDeprivation =
                        surv.totalSurvivalExertion > 0 || surv.sleepPenalty > 0 || Boolean(sState.secondWindActive);
                      return (
                        <div className="bg-[var(--bg-canvas)]/70">
                          <button
                            type="button"
                            onClick={() => setSurvivalOpen((o) => !o)}
                            className="w-full px-1.5 py-1 flex items-center justify-between gap-1 text-[10.5px] hover:bg-[var(--bg-well)]/70 cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink-muted)]">
                              {survivalOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                              <span>Survival: Food / Water / Sleep (pp. 93–94)</span>
                            </span>
                            <span className="font-mono-num text-[10px]">
                              {hasActiveDeprivation ? (
                                <strong className={surv.survivalDeathImminent ? 'text-[var(--danger)]' : 'text-[var(--warn)]'}>
                                  {surv.totalSurvivalExertion > 0 ? `+${surv.totalSurvivalExertion} Ex` : ''}
                                  {surv.sleepPenalty > 0 ? ` · +${surv.sleepPenalty} Sleep Diff` : ''}
                                  {sState.secondWindActive ? ' · 2nd Wind' : ''}
                                </strong>
                              ) : (
                                <span className="text-[var(--ink-muted)]">
                                  {surv.dailyFoodKg}kg · {surv.dailyWaterL}L · {surv.sleepNeededHrs}h/nt
                                </span>
                              )}
                            </span>
                          </button>
                          {survivalOpen && (
                            <div className="px-2 py-1.5 border-t border-[var(--border-line)] space-y-1.5 text-[10.5px]">
                              <div className="grid grid-cols-3 gap-1.5">
                                <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1 space-y-1">
                                  <div className="flex justify-between font-semibold">
                                    <span>Food</span>
                                    <span className="font-mono-num text-[var(--ink-muted)]">{surv.dailyFoodKg}kg/d</span>
                                  </div>
                                  <label className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="text-[var(--ink-muted)]">Days w/o</span>
                                    <BufferedNumInput
                                      value={sState.daysNoFood}
                                      min={0}
                                      fallback={0}
                                      locked={isLocked}
                                      onChange={(v) => patchSurv({ daysNoFood: v })}
                                      className="w-10 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                                    />
                                  </label>
                                  {!isLocked && (
                                    <div className="flex flex-wrap gap-1.5 text-[9.5px] text-[var(--ink-muted)]">
                                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={sState.halfRations}
                                          onChange={(e) => patchSurv({ halfRations: e.target.checked })}
                                          className="accent-[var(--accent)]"
                                        />
                                        <span>½ Rations</span>
                                      </label>
                                      <label className="inline-flex items-center gap-0.5 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={sState.restingFood}
                                          onChange={(e) => patchSurv({ restingFood: e.target.checked })}
                                          className="accent-[var(--accent)]"
                                        />
                                        <span>Resting</span>
                                      </label>
                                    </div>
                                  )}
                                  <div className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                                    Ex: <strong className={surv.hungerExertion > 0 ? 'text-[var(--danger)]' : ''}>+{surv.hungerExertion}</strong> · Starve: {surv.daysUntilStarvation}d
                                  </div>
                                </div>

                                <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1 space-y-1">
                                  <div className="flex justify-between font-semibold">
                                    <span>Water</span>
                                    <span className="font-mono-num text-[var(--ink-muted)]">{surv.dailyWaterL}L/d</span>
                                  </div>
                                  <label className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="text-[var(--ink-muted)]">Hrs w/o</span>
                                    <BufferedNumInput
                                      value={sState.hoursNoWater}
                                      min={0}
                                      fallback={0}
                                      locked={isLocked}
                                      onChange={(v) => patchSurv({ hoursNoWater: v })}
                                      className="w-10 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                                    />
                                  </label>
                                  {!isLocked && (
                                    <label className="inline-flex items-center gap-0.5 text-[9.5px] text-[var(--ink-muted)] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={sState.hotHumidWater}
                                        onChange={(e) => patchSurv({ hotHumidWater: e.target.checked })}
                                        className="accent-[var(--accent)]"
                                      />
                                      <span>Hot/Humid (3h grace)</span>
                                    </label>
                                  )}
                                  <div className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                                    Ex: <strong className={surv.thirstExertion > 0 ? 'text-[var(--danger)]' : ''}>+{surv.thirstExertion}</strong> · Fatal: {surv.hoursUntilDehydrationDeath}h
                                  </div>
                                </div>

                                <div
                                  className="border border-[var(--border-line)] bg-[var(--bg-surface)] p-1 space-y-1"
                                  title={`CORPS p. 94: Requires (12 − HLT) = ${surv.sleepNeededHrs}h sleep/night. Each day/night without full sleep adds cumulative +1 Diff to skills / −1 to attributes, starting ${derived.effectiveAttrs.HLT}h after bedtime.`}
                                >
                                  <div className="flex justify-between font-semibold">
                                    <span>Sleep</span>
                                    <span className="font-mono-num text-[var(--ink-muted)]">{surv.sleepNeededHrs}h/nt</span>
                                  </div>
                                  <label className="flex items-center justify-between gap-1 text-[10px]">
                                    <span className="text-[var(--ink-muted)]">Days Miss</span>
                                    <BufferedNumInput
                                      value={surv.daysSleepMissed}
                                      min={0}
                                      fallback={0}
                                      locked={isLocked}
                                      onChange={(v) => patchSurv({ daysSleepMissed: v, hoursSleepMissed: 0 })}
                                      className="w-10 text-center bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                                    />
                                  </label>
                                  {!isLocked && (
                                    <label className="inline-flex items-center gap-0.5 text-[9.5px] text-[var(--ink-muted)] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={sState.poorSleepConditions}
                                        onChange={(e) => patchSurv({ poorSleepConditions: e.target.checked })}
                                        className="accent-[var(--accent)]"
                                      />
                                      <span>Poor Cond.</span>
                                    </label>
                                  )}
                                  <div className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                                    Pen: <strong className={surv.sleepPenalty > 0 ? 'text-[var(--danger)]' : ''}>+{surv.sleepPenalty} Diff</strong>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[9.5px] text-[var(--ink-muted)]">
                                <span>{surv.sleepRecoveryNote}</span>
                                {surv.survivalDeathImminent && (
                                  <span className="font-bold text-[var(--danger)]">
                                    CRITICAL: Survival Exertion ({surv.totalSurvivalExertion}) ≥ Max Ex ({surv.maxEx}) — Fatal!
                                  </span>
                                )}
                                {!isLocked && hasActiveDeprivation && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      upd('survivalState', {
                                        daysNoFood: 0,
                                        halfRations: false,
                                        restingFood: false,
                                        hoursNoWater: 0,
                                        hotHumidWater: false,
                                        daysSleepMissed: 0,
                                        hoursSleepMissed: 0,
                                        poorSleepConditions: false,
                                        secondWindActive: false,
                                      })
                                    }
                                    className="text-[var(--accent)] hover:underline cursor-pointer font-semibold"
                                  >
                                    Reset Survival
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Bleeding / Trauma Tracker & Incoming Hit Calculator */}
              {isLocked ? (
                (character.bleedingWounds || []).length > 0 && (
                  <div className="border border-[var(--danger)] bg-[var(--danger-soft)]/40 px-2.5 py-1.5 text-[11px] space-y-1">
                    <div className="flex items-center justify-between font-bold text-[var(--danger)]">
                      <span>Active Bleeding / Trauma ({character.bleedingWounds!.length})</span>
                      <span className="font-mono-num">
                        Total Bleed Loss: {derived.bleedHltLost} HLT
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--border-line)]">
                      {character.bleedingWounds!.map((w) => (
                        <div key={w.id} className="py-0.5 flex items-center justify-between gap-2 font-mono-num">
                          <span className="text-[var(--ink-main)]">
                            {w.location} ({w.damage} LT{w.brokenBone ? ', Broken Bone' : ''})
                          </span>
                          <span className="text-[var(--danger)]">
                            {w.status === 'bleeding' ? `−${w.hltLost} HLT (Active)` : `${w.status} (−${w.hltLost} HLT)`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <BleedingTraumaPanel
                  character={character}
                  derived={derived}
                  onUpdateBleeders={(next) => upd('bleedingWounds', next)}
                  onApplyHitLocDamage={applyHitLocDamage}
                  onUpdatePermanentInjuries={(next) => upd('permanentInjuries', next)}
                  onUpdateCumulativeLethal={(next) => upd('cumulativeLethalTaken', next)}
                />
              )}
              </div>

              <div className="@container min-w-0 space-y-3">
              {/* Skills (Primary + Nested Secondary + Tertiary + Official CORPS Skill Catalog) */}
              <div className="border border-[var(--border-strong)] text-xs">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold italic">Skills (1° / 2° / 3°)</span>
                    {culturalEval.statuses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowCulturalLimitsDrawer((o) => !o)}
                        title="Inspect active party Cultural Skill Limits and gathered exemption points"
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold border cursor-pointer ${
                          culturalEval.violations.length > 0
                            ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                            : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        <ShieldAlert className="w-3 h-3 shrink-0" />
                        <span>
                          {culturalEval.violations.length > 0
                            ? `${culturalEval.violations.length} Cultural Limit Warning${culturalEval.violations.length === 1 ? '' : 's'}`
                            : `Cultural Limits (${culturalEval.statuses.length})`}
                        </span>
                      </button>
                    )}
                    {derived.skillsComputed.some((sk) => sk.secondaryComputed.length > 0) && (() => {
                      const anyExpanded = derived.skillsComputed.some(
                        (sk) => sk.secondaryComputed.length > 0 && !collapsedPrimaries[sk.id]
                      );
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            const next: Record<string, boolean> = {};
                            if (anyExpanded) {
                              for (const sk of derived.skillsComputed) {
                                if (sk.secondaryComputed.length > 0) next[sk.id] = true;
                              }
                            }
                            setCollapsedPrimaries(next);
                          }}
                          title={anyExpanded ? 'Collapse all 2°/3° sub-skills' : 'Expand all 2°/3° sub-skills'}
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          {anyExpanded ? <ChevronsDownUp className="w-3 h-3" /> : <ChevronsUpDown className="w-3 h-3" />}
                          <span>{anyExpanded ? 'Collapse Sub-Skills' : 'Expand All'}</span>
                        </button>
                      );
                    })()}
                  </div>
                  {!isLocked && (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSkillCatalogOpen((o) => !o)}
                        className={`px-2 py-0.5 min-h-[28px] border text-[11px] font-semibold cursor-pointer ${
                          skillCatalogOpen
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-line)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {skillCatalogOpen ? 'Hide Skill Tree' : 'Skill Catalog'}
                      </button>
                      <button
                        type="button"
                        onClick={addFreeSkills}
                        title="CORPS p.12: Adds Native Language (AWR) and Native Culture (ceil AWR/2) at 0 SP"
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--accent-sec)] cursor-pointer hover:border-[var(--accent-sec)]"
                      >
                        + Free Skills
                      </button>
                      <button
                        type="button"
                        onClick={addSkill}
                        className="px-2 py-0.5 min-h-[28px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--accent)] cursor-pointer hover:border-[var(--accent)]"
                      >
                        + Primary
                      </button>
                    </div>
                  )}
                </div>

                {/* Collapsible Unified CORPS + Custom Skill Tree Catalog Drawer */}
                {!isLocked && skillCatalogOpen && (
                  <div className="border-b border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 space-y-2 text-[11px]">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                      <input
                        type="text"
                        placeholder="Search Primary, Secondary, Tertiary skills..."
                        value={skillSearch}
                        onChange={(e) => setSkillSearch(e.target.value)}
                        className="sm:col-span-7 px-2 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs"
                      />
                      <select
                        value={skillGenreFilter}
                        onChange={(e) => setSkillGenreFilter(e.target.value)}
                        className="sm:col-span-5 px-1.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-line)] text-xs"
                      >
                        <option value="all">All Trees (Unified / Fused)</option>
                        <optgroup label="Official CORPS Skill Trees">
                          {Object.entries(SKILL_TREE_GENRE_LABELS)
                            .filter(([k]) => k !== 'all')
                            .map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                        </optgroup>
                        {customSkillTrees.length > 0 && (
                          <optgroup label={`Custom Skill Trees (${customSkillTrees.length})`}>
                            {customSkillTrees.map((tree) => (
                              <option key={tree.id} value={`custom:${tree.id}`}>
                                ★ {tree.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-line)] border border-[var(--border-line)] bg-[var(--bg-surface)]">
                      {filteredSkillCatalog.length === 0 ? (
                        <div className="p-3 text-center text-[var(--ink-muted)] italic">
                          No matching skills in this tree.
                        </div>
                      ) : (
                        filteredSkillCatalog.map((entry) => (
                          <div key={entry.id} className="p-2 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <div className="min-w-0 flex flex-wrap items-center gap-1">
                                <span className="font-bold text-[var(--ink-main)]">{entry.name}</span>
                                <span className="font-mono-num text-[var(--accent)]">
                                  ({entry.attr}
                                  {entry.altAttr ? `/${entry.altAttr}` : ''}
                                  {entry.costShift !== 0 ? `, Diff ${signed(entry.costShift)}` : ''})
                                </span>
                                <span className="text-[var(--ink-muted)]">· {entry.group}</span>
                                {entry.averaging && (
                                  <span className="px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                    Avg
                                  </span>
                                )}
                                {skillGenreFilter === 'all' &&
                                  entry.trees.map((tid) => (
                                    <span
                                      key={tid}
                                      className={`px-1 py-0 text-[9.5px] font-mono-num border ${
                                        tid.startsWith('custom:')
                                          ? 'border-[var(--accent-sec)] text-[var(--accent-sec)] bg-[var(--accent-sec-soft)]'
                                          : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-well)]'
                                      }`}
                                    >
                                      {getTreeShortLabel(tid, customSkillTrees)}
                                    </span>
                                  ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => addCatalogPrimary(entry)}
                                className="px-2 py-0.5 font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] shrink-0"
                              >
                                + Primary
                              </button>
                            </div>
                            {entry.notes && (
                              <div className="text-[var(--ink-muted)] leading-snug">{entry.notes}</div>
                            )}
                            {entry.secondary && entry.secondary.length > 0 && (
                              <div className="pl-2 pt-1 space-y-1 border-l-2 border-[var(--border-line)]">
                                {entry.secondary.map((sub, sIdx) => (
                                  <div key={sIdx} className="space-y-0.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="text-[var(--ink-main)] inline-flex flex-wrap items-center gap-1">
                                        <span>
                                          ↳ {sub.name}
                                          {sub.costShift ? ` (${signed(sub.costShift)})` : ''}
                                          {sub.standaloneAllowed ? ' (parenthesized)' : ''}
                                        </span>
                                        {skillGenreFilter === 'all' &&
                                          sub.trees.length < entry.trees.length &&
                                          sub.trees.map((tid) => (
                                            <span
                                              key={tid}
                                              className="px-1 text-[9px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]"
                                            >
                                              {getTreeShortLabel(tid, customSkillTrees)}
                                            </span>
                                          ))}
                                      </span>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => addCatalogSecondary(entry, sub)}
                                          className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent-sec)] font-semibold cursor-pointer hover:border-[var(--accent-sec)]"
                                        >
                                          + 2°
                                        </button>
                                        {sub.standaloneAllowed && (
                                          <button
                                            type="button"
                                            onClick={() => addCatalogStandalone(entry, sub)}
                                            title="CORPS p.8: Take parenthesized secondary as a standalone Primary at -1 Difficulty"
                                            className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
                                          >
                                            + Standalone (−1)
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    {sub.tertiary && sub.tertiary.length > 0 && (
                                      <div className="pl-3 flex flex-wrap gap-1 pt-0.5">
                                        {sub.tertiary.map((ter, tIdx) => (
                                          <button
                                            key={tIdx}
                                            type="button"
                                            onClick={() => addCatalogTertiary(entry, sub, ter)}
                                            title={`Add Tertiary specialty "${ter.name}"`}
                                            className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                                          >
                                            +3° {ter.name}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {derived.skillWarnings.length > 0 && (
                  <div className="bg-[var(--warn-soft)] border-b border-[var(--warn)] px-2 py-1 text-[11px] text-[var(--warn)] space-y-0.5">
                    {derived.skillWarnings.map((w, i) => (
                      <div key={i}>! {w}</div>
                    ))}
                  </div>
                )}

                {showCulturalLimitsDrawer && culturalEval.statuses.length > 0 && (
                  <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2.5 py-2 text-[11px] space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-bold text-[var(--ink-main)]">
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Active Party Cultural Skill Limits ({culturalEval.statuses.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCulturalLimitsDrawer(false)}
                        className="text-[10px] font-normal text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="space-y-1">
                      {culturalEval.statuses.map((st, idx) => {
                        const hasViolation = st.matchedSkills.some((m) => m.violating);
                        const capLabel =
                          st.effectiveCap >= 99
                            ? 'Unlocked (Normal Max)'
                            : st.effectiveCap === 0
                              ? '0 — Blocked until exempt'
                              : st.familiarityDisallowed
                                ? `Aptitude-only (Lv ${st.effectiveCap}, no Fam/training)`
                                : `Max Lv ${st.effectiveCap}`;
                        const otherOpts = st.optionEvals.filter((ev) => ev !== st.bestOption);
                        return (
                          <div
                            key={`${st.packId}:${st.ruleId}:${idx}`}
                            className={`px-2 py-1 border text-[10.5px] leading-snug ${
                              hasViolation
                                ? 'border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]'
                                : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <span>
                                <strong>{st.skillName}</strong>
                                {st.scope === 'subskill' && st.parentSkillName ? ` (${st.parentSkillName})` : ''}:{' '}
                                <span className="font-mono-num font-bold">{capLabel}</span>{' '}
                                <span className="text-[var(--ink-muted)]">
                                  (Base {st.baseLimit} · {st.allOrNothing ? 'All-or-Nothing' : 'Gradual +1/pt'}
                                  {st.bestOption
                                    ? ` · Using "${st.bestOption.option.name || 'Option 1'}" (${st.bestOption.earnedPoints}/${st.bestOption.totalMaxPoints} pts)`
                                    : ''}
                                  {st.optionEvals.length > 1
                                    ? ` · Best of ${st.optionEvals.length} options, only 1 applies`
                                    : ''}
                                  )
                                </span>
                              </span>
                              <span className="text-[10px] text-[var(--ink-muted)]">[{st.packName}]</span>
                            </div>
                            {st.earnedDetails.length > 0 && (
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                                ✓ Exemptions gathered: {st.earnedDetails.join(' · ')}
                              </div>
                            )}
                            {st.missingDetails.length > 0 && st.effectiveCap < 99 && (
                              <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                                Needed to unlock further: {st.missingDetails.join(' · ')}
                              </div>
                            )}
                            {otherOpts.length > 0 && (
                              <div className="mt-1 pt-1 border-t border-[var(--border-line)]/60 space-y-0.5 text-[10px] text-[var(--ink-muted)]">
                                {otherOpts.map((alt, aIdx) => {
                                  const altCap = alt.effectiveCap >= 99 ? 'Unlocked' : `Max Lv ${alt.effectiveCap}`;
                                  const altMissing = alt.itemEvals
                                    .filter((ie) => !ie.met && ie.missingText)
                                    .map((ie) => ie.missingText);
                                  return (
                                    <div key={alt.option.id || aIdx}>
                                      <span className="font-semibold">OR &ldquo;{alt.option.name || `Option ${aIdx + 2}`}&rdquo;:</span>{' '}
                                      <span className="font-mono-num">
                                        {alt.earnedPoints}/{alt.totalMaxPoints} pts
                                      </span>{' '}
                                      ({altCap})
                                      {altMissing.length > 0 ? ` — ${altMissing.join(' · ')}` : ''}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {culturalEval.violations.length > 0 && (
                  <div className="bg-[var(--warn-soft)] border-b border-[var(--warn)] px-2 py-1.5 text-[11px] text-[var(--warn)] space-y-1">
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Cultural Skill Limit Warning ({culturalEval.violations.length} skill{culturalEval.violations.length === 1 ? '' : 's'} exceed active campaign limits)
                        </span>
                      </span>
                    </div>
                    {culturalEval.violations.map((v, idx) => {
                      const otherOpts = v.optionEvals.filter((ev) => ev !== v.bestOption);
                      return (
                        <div key={`${v.ruleId}:${v.skillId}:${v.subSkillId || ''}:${v.tertiaryId || ''}:${idx}`} className="leading-snug pl-1.5 border-l-2 border-[var(--warn)] space-y-0.5">
                          <div>
                            <strong>{v.skillLabel}</strong>:{' '}
                            {v.effectiveCap === 0 ? (
                              <>
                                Cannot be taken without exemptions (allowed max <strong className="font-mono-num">0</strong>; currently Lv {v.currentLevel})
                              </>
                            ) : v.isFamiliarityViolation ? (
                              <>
                                Aptitude-only — Familiarity &amp; SP training disallowed without exemptions (Aptitude <strong className="font-mono-num">{v.effectiveCap}</strong>)
                              </>
                            ) : (
                              <>
                                Lv {v.currentLevel} exceeds allowed max <strong className="font-mono-num">{v.effectiveCap}</strong>
                              </>
                            )}{' '}
                            (Base {v.baseLimit}
                            {v.allOrNothing ? ' · All-or-Nothing' : ' · Gradual +1/pt'}
                            {v.bestOption
                              ? ` · Using "${v.bestOption.option.name || 'Option 1'}" (${v.bestOption.earnedPoints}/${v.bestOption.totalMaxPoints} pts)`
                              : ''}
                            {v.optionEvals.length > 1
                              ? ` · Best of ${v.optionEvals.length} options, only 1 applies`
                              : ''}
                            ). <span className="opacity-80">[{v.packName}]</span>
                          </div>
                          {v.earnedDetails.length > 0 && (
                            <div className="text-[10.5px] opacity-90">
                              ✓ Gathered: {v.earnedDetails.join('; ')}
                            </div>
                          )}
                          {v.missingDetails.length > 0 && (
                            <div className="text-[10.5px]">
                              ✗ Missing: {v.missingDetails.join('; ')}
                            </div>
                          )}
                          {otherOpts.length > 0 && (
                            <div className="text-[10px] opacity-85 space-y-0.5 pt-0.5">
                              {otherOpts.map((alt, aIdx) => {
                                const altCap = alt.effectiveCap >= 99 ? 'Unlocked' : `Max Lv ${alt.effectiveCap}`;
                                const altMissing = alt.itemEvals
                                  .filter((ie) => !ie.met && ie.missingText)
                                  .map((ie) => ie.missingText);
                                return (
                                  <div key={alt.option.id || aIdx}>
                                    <span className="font-semibold">OR &ldquo;{alt.option.name || `Option ${aIdx + 2}`}&rdquo;:</span>{' '}
                                    {alt.earnedPoints}/{alt.totalMaxPoints} pts ({altCap})
                                    {altMissing.length > 0 ? ` — ${altMissing.join('; ')}` : ''}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {derived.skillsComputed.length === 0 ? (
                  <div className="px-2.5 py-3 text-[11px] text-[var(--ink-muted)] italic">
                    {isLocked
                      ? 'No skills recorded.'
                      : 'No skills added yet. Open "Skill Catalog", click "+ Free Skills", or "+ Primary".'}
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full min-w-[560px] table-fixed border-collapse text-[11px]">
                      <colgroup>
                        <col className="min-w-[190px]" />
                        <col className="w-[82px]" />
                        <col className="w-[40px]" />
                        <col className="w-[40px]" />
                        <col className="w-[36px]" />
                        <col className="w-[38px]" />
                        <col className="w-[38px]" />
                        <col className={isLocked ? 'w-[30px]' : 'w-[76px]'} />
                      </colgroup>
                      <thead>
                        <tr className="text-[11px] text-[var(--ink-muted)] border-b border-[var(--border-line)] bg-[var(--bg-surface)] select-none">
                          <th className="text-left font-normal px-1.5 py-1">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('name')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                              title="Sort by Skill / Sub-skill name"
                            >
                              <span>Skill / Sub-skill</span>
                              {skillSort?.col === 'name' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('attr')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                              title="Sort by Attribute"
                            >
                              <span>Attr</span>
                              {skillSort?.col === 'attr' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('level')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                              title="Sort by Skill Level"
                            >
                              <span>Lv</span>
                              {skillSort?.col === 'level' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1" title="Difficulty modifier (+1 harder, -1/-2 easier)">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('diff')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <span>Diff</span>
                              {skillSort?.col === 'diff' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('sp')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                              title="Sort by SP Cost"
                            >
                              <span>SP</span>
                              {skillSort?.col === 'sp' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1" title="Extra SP spent — counts against Remaining SP">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('misc')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <span>Msc</span>
                              {skillSort?.col === 'misc' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-center font-normal px-0.5 py-1">
                            <button
                              type="button"
                              onClick={() => sortSkillsBy('exp')}
                              className="hover:text-[var(--accent)] cursor-pointer inline-flex items-center gap-0.5"
                              title="Sort by Experience"
                            >
                              <span>Exp</span>
                              {skillSort?.col === 'exp' && (
                                <span className="text-[9px] text-[var(--accent)]">{skillSort.dir === 'asc' ? '▲' : '▼'}</span>
                              )}
                            </button>
                          </th>
                          <th className="text-right font-normal px-1 py-1">{isLocked ? 'Roll' : 'Roll / Act'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-line)]">
                        {derived.skillsComputed.map((sk, skIdx) => {
                          const primaryCollapsed = Boolean(collapsedPrimaries[sk.id]);
                          const hasSecondary = sk.secondaryComputed.length > 0;
                          const priKey = `p:${sk.id}`;
                          const isPriDrop =
                            dragOverSkillKey === priKey &&
                            dragSkillItem?.level === 'primary' &&
                            dragSkillItem.id !== sk.id;
                          const nextSk = derived.skillsComputed[skIdx + 1];
                          const isLastPinnedSkill = Boolean(sk.pinned && nextSk && !nextSk.pinned);
                          return (
                          <React.Fragment key={sk.id}>
                            {/* Primary Skill Row (Brightest surface tier) */}
                            <tr
                              draggable={!isLocked}
                              onDragStart={(e) => {
                                if (isLocked) return;
                                e.stopPropagation();
                                setDragSkillItem({ level: 'primary', id: sk.id });
                              }}
                              onDragOver={(e) => {
                                if (isLocked || dragSkillItem?.level !== 'primary' || dragSkillItem.id === sk.id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                setDragOverSkillKey(priKey);
                              }}
                              onDragLeave={() => {
                                if (dragOverSkillKey === priKey) setDragOverSkillKey(null);
                              }}
                              onDrop={(e) => {
                                if (isLocked || dragSkillItem?.level !== 'primary') return;
                                e.preventDefault();
                                e.stopPropagation();
                                reorderPrimarySkill(dragSkillItem.id, sk.id);
                                setDragSkillItem(null);
                                setDragOverSkillKey(null);
                              }}
                              onDragEnd={() => {
                                setDragSkillItem(null);
                                setDragOverSkillKey(null);
                              }}
                              className={`${
                                sk.pinned ? 'bg-[var(--accent-soft)]/20' : 'bg-[var(--bg-surface)]'
                              } hover:bg-[var(--bg-hover)]/40 ${
                                isPriDrop ? 'border-t-2 border-t-[var(--accent)]' : ''
                              } ${isLastPinnedSkill && (!hasSecondary || primaryCollapsed) ? 'border-b-2 border-b-[var(--accent)]/60' : ''}`}
                            >
                              <td className="px-1.5 py-1 align-middle">
                                <div className="flex items-center gap-1 min-w-0">
                                  {!isLocked ? (
                                    <>
                                      <GripVertical className="w-3 h-3 text-[var(--ink-muted)] shrink-0 cursor-grab" />
                                      <button
                                        type="button"
                                        onClick={() => togglePinSkill(sk.id)}
                                        title={
                                          sk.pinned
                                            ? 'Unlock from top (return to auto-sorted skills below)'
                                            : 'Lock to top (keep custom order when auto-sorting)'
                                        }
                                        aria-label={sk.pinned ? 'Unlock skill from top' : 'Lock skill to top'}
                                        className={`p-0.5 shrink-0 cursor-pointer transition-colors ${
                                          sk.pinned
                                            ? 'text-[var(--accent)]'
                                            : 'text-[var(--ink-muted)]/60 hover:text-[var(--accent)]'
                                        }`}
                                      >
                                        {sk.pinned ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                                      </button>
                                    </>
                                  ) : sk.pinned ? (
                                    <Lock
                                      className="w-2.5 h-2.5 text-[var(--accent)] shrink-0"
                                      aria-label="Locked to top"
                                    />
                                  ) : null}
                                  {isLocked ? (
                                    <span className="font-semibold text-[var(--ink-main)] truncate">
                                      {sk.name || '—'}
                                    </span>
                                  ) : (
                                    <input
                                      type="text"
                                      placeholder="Primary skill..."
                                      value={sk.name}
                                      onChange={(e) => updSkill(sk.id, { name: e.target.value })}
                                      className="w-full min-w-0 bg-[var(--bg-canvas)] border border-[var(--border-line)] px-1.5 py-0.5 font-semibold text-[11px]"
                                    />
                                  )}
                                  {hasSecondary && primaryCollapsed && (
                                    <span className="shrink-0 px-1 py-0 text-[9.5px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                      +{sk.secondaryComputed.length} 2°
                                    </span>
                                  )}
                                  {culturalEval.byKey[`p:${sk.id}`]?.length ? (() => {
                                    const v = culturalEval.byKey[`p:${sk.id}`][0];
                                    const optInfo = v.bestOption
                                      ? ` [Best: "${v.bestOption.option.name || 'Option 1'}" ${v.bestOption.earnedPoints}/${v.bestOption.totalMaxPoints} pts]`
                                      : '';
                                    return (
                                      <span
                                        className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-mono-num font-bold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]"
                                        title={
                                          v.isFamiliarityViolation
                                            ? `Cultural Limit (${v.packName}): Aptitude-only — Familiarity & SP training disallowed without exemptions (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                            : `Cultural Limit (${v.packName}): Lv ${v.currentLevel} > max ${v.effectiveCap} (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                        }
                                      >
                                        <AlertTriangle className="w-2.5 h-2.5" />
                                        {v.isFamiliarityViolation ? 'No Fam' : `≤${v.effectiveCap}`}
                                      </span>
                                    );
                                  })() : null}
                                  {hasSecondary && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCollapsedPrimaries((prev) => ({ ...prev, [sk.id]: !prev[sk.id] }))
                                      }
                                      title={
                                        primaryCollapsed
                                          ? `Expand ${sk.secondaryComputed.length} secondary skill(s)`
                                          : 'Collapse secondary skills'
                                      }
                                      aria-label={primaryCollapsed ? 'Expand secondary skills' : 'Collapse secondary skills'}
                                      className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer shrink-0"
                                    >
                                      {primaryCollapsed ? (
                                        <ChevronRight className="w-3 h-3" />
                                      ) : (
                                        <ChevronDown className="w-3 h-3" />
                                      )}
                                    </button>
                                  )}
                                  {isLocked ? (
                                    <>
                                      {sk.isFree && (
                                        <span className="shrink-0 text-[10px] font-semibold text-[var(--accent)]">
                                          Free
                                        </span>
                                      )}
                                      {sk.familiarity && (
                                        <span className="shrink-0 text-[10px] font-semibold text-[var(--accent-sec)]">
                                          Fam
                                        </span>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        aria-pressed={Boolean(sk.isFree)}
                                        onClick={() => updSkill(sk.id, { isFree: !sk.isFree })}
                                        title="Free = 0 SP (CORPS p. 12)"
                                        className={`shrink-0 px-1 py-0.5 text-[10px] leading-tight border cursor-pointer transition-colors ${
                                          sk.isFree
                                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
                                            : 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
                                        }`}
                                      >
                                        Free
                                      </button>
                                      <button
                                        type="button"
                                        aria-pressed={Boolean(sk.familiarity)}
                                        onClick={() => updSkill(sk.id, { familiarity: !sk.familiarity })}
                                        title="Fam = 2 SP (credited toward raising skill past Aptitude, CORPS p. 7)"
                                        className={`shrink-0 px-1 py-0.5 text-[10px] leading-tight border cursor-pointer transition-colors ${
                                          sk.familiarity
                                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)] font-bold'
                                            : 'bg-[var(--bg-well)] text-[var(--ink-muted)] border-[var(--border-line)] hover:border-[var(--accent)] hover:text-[var(--ink-main)]'
                                        }`}
                                      >
                                        Fam
                                      </button>
                                    </>
                                  )}
                                  <TraitCostModPopover
                                    value={sk.costMultMode}
                                    onChange={(nextMod) => updSkill(sk.id, { costMultMode: nextMod })}
                                    checkDiffPenalty={Boolean(sk.checkDiffPenalty)}
                                    onToggleCheckDiffPenalty={(next) => updSkill(sk.id, { checkDiffPenalty: next })}
                                    labelContext={sk.name || 'Skill'}
                                    locked={isLocked}
                                  />
                                </div>
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                {(() => {
                                  const skillUsableAtts = CHAR_ATTR_KEYS.flatMap((ak) =>
                                    (derived.attrAttachments[ak] || []).filter((a) => a.allowForSkills)
                                  );
                                  const selectVal = sk.activeAttrMod ? `att:${sk.activeAttrMod.id}` : sk.attr;
                                  if (isLocked) {
                                    return (
                                      <span
                                        className="font-mono-num text-[10.5px] text-[var(--ink-muted)] truncate block"
                                        style={sk.activeAttrMod ? { color: sk.activeAttrMod.color } : undefined}
                                        title={
                                          sk.activeAttrMod
                                            ? `${sk.attr}: ${sk.activeAttrMod.label} (${sk.activeAttrMod.effectiveValue}, Apt ${sk.apt})`
                                            : `${sk.attr} (Apt ${sk.apt})`
                                        }
                                      >
                                        {sk.activeAttrMod
                                          ? `${sk.attr}:${sk.activeAttrMod.label.slice(0, 6)}(${sk.apt})`
                                          : `${sk.attr}(${sk.apt})`}
                                      </span>
                                    );
                                  }
                                  return (
                                    <select
                                      value={selectVal}
                                      aria-label={`Attribute for ${sk.name || 'skill'}`}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (val.startsWith('att:')) {
                                          const attId = val.slice(4);
                                          const found = skillUsableAtts.find((a) => a.id === attId);
                                          if (found) {
                                            updSkill(sk.id, { attr: found.parentAttr, customAttrModId: found.id });
                                          }
                                        } else {
                                          updSkill(sk.id, { attr: val as CharAttrKey, customAttrModId: undefined });
                                        }
                                      }}
                                      style={sk.activeAttrMod ? { color: sk.activeAttrMod.color, borderColor: sk.activeAttrMod.color } : undefined}
                                      className="w-full bg-[var(--bg-canvas)] border border-[var(--border-line)] py-0.5 text-[10px] min-w-0"
                                    >
                                      {CHAR_ATTR_KEYS.map((ak) => (
                                        <option key={ak} value={ak}>
                                          {ak}({derived.attrApt[ak]})
                                        </option>
                                      ))}
                                      {skillUsableAtts.length > 0 && (
                                        <optgroup label="Trait / Power Aspects">
                                          {skillUsableAtts.map((att) => (
                                            <option key={att.id} value={`att:${att.id}`}>
                                              {att.parentAttr}: {att.label} ({att.effectiveApt})
                                            </option>
                                          ))}
                                        </optgroup>
                                      )}
                                    </select>
                                  );
                                })()}
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                <div className="flex flex-col items-center">
                                  <BufferedNumInput
                                    value={sk.level}
                                    min={0}
                                    fallback={0}
                                    locked={isLocked}
                                    lockedDisplay={
                                      sk.powerSkillBoost !== 0
                                        ? `${sk.effectiveLevel}`
                                        : `${sk.level}`
                                    }
                                    lockedClassName={`w-full text-center font-mono-num font-bold ${sk.exceedsAttr ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                                    onChange={(v) => updSkill(sk.id, { level: v })}
                                    className={`w-full bg-[var(--bg-canvas)] border text-center font-mono-num min-w-0 py-0.5 ${
                                      sk.exceedsAttr ? 'border-[var(--danger)] text-[var(--danger)] font-bold' : 'border-[var(--border-line)]'
                                    }`}
                                    title={`Max equal to ${sk.activeAttrMod ? `${sk.attr}:${sk.activeAttrMod.label}` : sk.attr} (${sk.attrMax})${sk.powerSkillBoost !== 0 ? ` · Power Aptitude boost: ${sk.powerSkillBoost > 0 ? `+${sk.powerSkillBoost}` : sk.powerSkillBoost} → Eff. Lv ${sk.effectiveLevel} (no extra SP)` : ''}`}
                                  />
                                  {sk.powerSkillBoost !== 0 && (
                                    <span
                                      className="text-[9.5px] font-mono-num font-bold leading-none mt-0.5"
                                      style={{ color: sk.powerBoostColor || '#8b5cf6' }}
                                      title={`Power Aptitude boost (${sk.powerSkillBoost > 0 ? `+${sk.powerSkillBoost}` : sk.powerSkillBoost}) raises effective skill level to ${sk.effectiveLevel} without extra SP cost`}
                                    >
                                      →{sk.effectiveLevel}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                <BufferedNumInput
                                  value={sk.costShift}
                                  fallback={0}
                                  locked={isLocked}
                                  lockedDisplay={sk.costShift === 0 ? '0' : signed(sk.costShift)}
                                  lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                  onChange={(v) => updSkill(sk.id, { costShift: v })}
                                  title="Difficulty modifier (e.g. +1 Medicine)"
                                  className="w-full bg-[var(--bg-canvas)] border border-[var(--border-line)] text-center font-mono-num min-w-0 py-0.5"
                                />
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                <span
                                  className={`font-mono-num font-bold ${
                                    sk.easyZeroWarning ? 'text-[var(--warn)]' : 'text-[var(--accent)]'
                                  }`}
                                >
                                  {sk.cost}
                                </span>
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                <BufferedNumInput
                                  value={sk.misc}
                                  fallback={0}
                                  locked={isLocked}
                                  lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                  onChange={(v) => updSkill(sk.id, { misc: v })}
                                  className="w-full bg-[var(--bg-canvas)] border border-[var(--border-line)] text-center font-mono-num min-w-0 py-0.5"
                                />
                              </td>
                              <td className="px-0.5 py-1 text-center align-middle">
                                <BufferedNumInput
                                  value={sk.exp}
                                  min={0}
                                  fallback={0}
                                  locked={isLocked}
                                  lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                  onChange={(v) => updSkill(sk.id, { exp: v })}
                                  className="w-full bg-[var(--bg-canvas)] border border-[var(--border-line)] text-center font-mono-num min-w-0 py-0.5"
                                />
                              </td>
                              <td className="px-1 py-1 align-middle">
                                <div className="flex items-center justify-end gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openQuickRoll({
                                        mode: 'corps_test',
                                        skillKey: `sk:${sk.id}`,
                                        label: sk.name || 'Primary Skill',
                                        statValue: sk.effectiveLevel,
                                        autoRoll: true,
                                      })
                                    }
                                    title={`Roll ${sk.name || 'Primary'} (Lv ${sk.effectiveLevel}${sk.checkDiffPenalty ? ', +4 Diff Debility' : ''})`}
                                    aria-label={`Roll ${sk.name || 'Primary'}`}
                                    className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                                  >
                                    <Dices className="w-3 h-3" />
                                  </button>
                                  {!isLocked && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => addSecondarySkill(sk.id)}
                                        title="Add Secondary Skill"
                                        aria-label={`Add Secondary skill under ${sk.name || 'Primary'}`}
                                        className="px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[10.5px] font-bold text-[var(--accent-sec)] cursor-pointer hover:border-[var(--accent-sec)]"
                                      >
                                        +2°
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => delSkill(sk.id)}
                                        title="Delete skill"
                                        aria-label={`Delete skill ${sk.name || 'Primary'}`}
                                        className="text-[var(--danger)] font-bold cursor-pointer px-0.5"
                                      >
                                        ×
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>

                            {/* Nested Secondary & Tertiary Skills (Tonal Hierarchy: 1° surface > 2° canvas > 3° well) */}
                            {!primaryCollapsed && sk.secondaryComputed.map((sec) => {
                              const secKey = `${sk.id}:${sec.id}`;
                              const secCollapsed = Boolean(collapsedSecondaries[secKey]);
                              const hasTertiary = sec.tertiaryComputed.length > 0;
                              const secDropKey = `s:${secKey}`;
                              const isSecDrop =
                                dragOverSkillKey === secDropKey &&
                                dragSkillItem?.level === 'secondary' &&
                                dragSkillItem.parentId === sk.id &&
                                dragSkillItem.id !== sec.id;
                              return (
                              <React.Fragment key={sec.id}>
                                <tr
                                  draggable={!isLocked}
                                  onDragStart={(e) => {
                                    if (isLocked) return;
                                    e.stopPropagation();
                                    setDragSkillItem({ level: 'secondary', parentId: sk.id, id: sec.id });
                                  }}
                                  onDragOver={(e) => {
                                    if (
                                      isLocked ||
                                      dragSkillItem?.level !== 'secondary' ||
                                      dragSkillItem.parentId !== sk.id ||
                                      dragSkillItem.id === sec.id
                                    )
                                      return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setDragOverSkillKey(secDropKey);
                                  }}
                                  onDragLeave={() => {
                                    if (dragOverSkillKey === secDropKey) setDragOverSkillKey(null);
                                  }}
                                  onDrop={(e) => {
                                    if (isLocked || dragSkillItem?.level !== 'secondary' || dragSkillItem.parentId !== sk.id) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    reorderSecondarySkill(sk.id, dragSkillItem.id, sec.id);
                                    setDragSkillItem(null);
                                    setDragOverSkillKey(null);
                                  }}
                                  onDragEnd={() => {
                                    setDragSkillItem(null);
                                    setDragOverSkillKey(null);
                                  }}
                                  className={`bg-[var(--bg-canvas)] ${
                                    isSecDrop ? 'border-t-2 border-t-[var(--accent)]' : ''
                                  }`}
                                >
                                  <td className="pl-3.5 pr-1.5 py-0.5 align-middle border-l-2 border-l-[var(--accent-sec)]">
                                    <div className="flex items-center gap-1 min-w-0">
                                      {!isLocked && (
                                        <GripVertical className="w-2.5 h-2.5 text-[var(--ink-muted)] shrink-0 cursor-grab" />
                                      )}
                                      <span className="text-[var(--ink-muted)] shrink-0">↳</span>
                                      {isLocked ? (
                                        <span className="text-[var(--ink-main)] truncate">{sec.name || '—'}</span>
                                      ) : (
                                        <input
                                          type="text"
                                          placeholder="Secondary skill..."
                                          value={sec.name}
                                          onChange={(e) => updSecondarySkill(sk.id, sec.id, { name: e.target.value })}
                                          className="w-full min-w-0 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[11px]"
                                        />
                                      )}
                                      {hasTertiary && secCollapsed && (
                                        <span className="shrink-0 px-1 text-[9px] font-mono-num border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                          +{sec.tertiaryComputed.length} 3°
                                        </span>
                                      )}
                                      {culturalEval.byKey[`s:${sk.id}:${sec.id}`]?.length ? (() => {
                                        const v = culturalEval.byKey[`s:${sk.id}:${sec.id}`][0];
                                        const optInfo = v.bestOption
                                          ? ` [Best: "${v.bestOption.option.name || 'Option 1'}" ${v.bestOption.earnedPoints}/${v.bestOption.totalMaxPoints} pts]`
                                          : '';
                                        return (
                                          <span
                                            className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-mono-num font-bold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]"
                                            title={
                                              v.isFamiliarityViolation
                                                ? `Cultural Limit (${v.packName}): Aptitude-only — SP training disallowed without exemptions (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                                : `Cultural Limit (${v.packName}): Total Lv ${v.currentLevel} > max ${v.effectiveCap} (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                            }
                                          >
                                            <AlertTriangle className="w-2.5 h-2.5" />
                                            {v.isFamiliarityViolation ? 'No Fam' : `≤${v.effectiveCap}`}
                                          </span>
                                        );
                                      })() : null}
                                      {hasTertiary && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setCollapsedSecondaries((prev) => ({
                                              ...prev,
                                              [secKey]: !prev[secKey],
                                            }))
                                          }
                                          title={secCollapsed ? 'Expand tertiary specialties' : 'Collapse tertiary specialties'}
                                          className="p-0 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer shrink-0"
                                        >
                                          {secCollapsed ? (
                                            <ChevronRight className="w-3 h-3" />
                                          ) : (
                                            <ChevronDown className="w-3 h-3" />
                                          )}
                                        </button>
                                      )}
                                      <TraitCostModPopover
                                        value={sec.costMultMode}
                                        onChange={(nextMod) => updSecondarySkill(sk.id, sec.id, { costMultMode: nextMod })}
                                        checkDiffPenalty={Boolean(sec.checkDiffPenalty)}
                                        onToggleCheckDiffPenalty={(next) =>
                                          updSecondarySkill(sk.id, sec.id, { checkDiffPenalty: next })
                                        }
                                        labelContext={sec.name || 'Secondary Skill'}
                                        locked={isLocked}
                                      />
                                    </div>
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                    2° (≤{sec.maxAllowed})
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle">
                                    {isLocked ? (
                                      <div
                                        className={`w-full text-center font-mono-num leading-tight ${sec.exceedsLimit ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                                        title={`Total ${sec.totalLevel} = ${sk.name || 'Primary'} ${sk.level} + ${sec.level} Secondary`}
                                      >
                                        <span className="font-bold">{sec.totalLevel}</span>
                                        <span className="text-[9.5px] text-[var(--ink-muted)] ml-0.5">(+{sec.level})</span>
                                      </div>
                                    ) : (
                                      <BufferedNumInput
                                        value={sec.level}
                                        min={0}
                                        fallback={0}
                                        onChange={(v) => updSecondarySkill(sk.id, sec.id, { level: v })}
                                        className={`w-full bg-[var(--bg-surface)] border text-center font-mono-num text-[11px] min-w-0 py-0.5 ${
                                          sec.exceedsLimit ? 'border-[var(--danger)] text-[var(--danger)] font-bold' : 'border-[var(--border-line)]'
                                        }`}
                                        title={`Secondary level (max +${sec.maxAllowed}; Locked total = ${sec.totalLevel})`}
                                      />
                                    )}
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle">
                                    <BufferedNumInput
                                      value={sec.costShift}
                                      fallback={0}
                                      locked={isLocked}
                                      lockedDisplay={sec.costShift === 0 ? '0' : signed(sec.costShift)}
                                      lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                      onChange={(v) => updSecondarySkill(sk.id, sec.id, { costShift: v })}
                                      title="Secondary difficulty modifier"
                                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                    />
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle">
                                    <span className="font-mono-num font-bold text-[var(--accent-sec)]">
                                      {sec.cost}
                                    </span>
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle">
                                    <BufferedNumInput
                                      value={sec.misc}
                                      fallback={0}
                                      locked={isLocked}
                                      lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                      onChange={(v) => updSecondarySkill(sk.id, sec.id, { misc: v })}
                                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                    />
                                  </td>
                                  <td className="px-0.5 py-0.5 text-center align-middle">
                                    <BufferedNumInput
                                      value={sec.exp}
                                      min={0}
                                      fallback={0}
                                      locked={isLocked}
                                      lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                      onChange={(v) => updSecondarySkill(sk.id, sec.id, { exp: v })}
                                      className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                    />
                                  </td>
                                  <td className="px-1 py-0.5 align-middle">
                                    <div className="flex items-center justify-end gap-0.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openQuickRoll({
                                            mode: 'corps_test',
                                            skillKey: `sec:${sk.id}:${sec.id}`,
                                            label: `${sk.name || 'Primary'} / ${sec.name || 'Secondary'}`,
                                            statValue: sec.totalLevel,
                                            autoRoll: true,
                                          })
                                        }
                                        title={`Roll ${sec.name || 'Secondary'} (Eff ${sec.totalLevel} = ${sk.effectiveLevel}+${sec.level})`}
                                        aria-label={`Roll ${sec.name || 'Secondary'}`}
                                        className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                                      >
                                        <Dices className="w-3 h-3" />
                                      </button>
                                      {!isLocked && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => addTertiarySkill(sk.id, sec.id)}
                                            title="Add Tertiary Skill"
                                            aria-label={`Add Tertiary specialty under ${sec.name || 'Secondary'}`}
                                            className="px-1 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[10.5px] font-bold text-[var(--ink-main)] cursor-pointer hover:border-[var(--accent)]"
                                          >
                                            +3°
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => delSecondarySkill(sk.id, sec.id)}
                                            aria-label={`Delete secondary skill ${sec.name || 'Secondary'}`}
                                            className="text-[var(--danger)] font-bold cursor-pointer px-0.5"
                                          >
                                            ×
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>

                                {!secCollapsed && sec.tertiaryComputed.map((ter) => {
                                  const terDropKey = `t:${sk.id}:${sec.id}:${ter.id}`;
                                  const isTerDrop =
                                    dragOverSkillKey === terDropKey &&
                                    dragSkillItem?.level === 'tertiary' &&
                                    dragSkillItem.parentId === sk.id &&
                                    dragSkillItem.secId === sec.id &&
                                    dragSkillItem.id !== ter.id;
                                  return (
                                  <tr
                                    key={ter.id}
                                    draggable={!isLocked}
                                    onDragStart={(e) => {
                                      if (isLocked) return;
                                      e.stopPropagation();
                                      setDragSkillItem({ level: 'tertiary', parentId: sk.id, secId: sec.id, id: ter.id });
                                    }}
                                    onDragOver={(e) => {
                                      if (
                                        isLocked ||
                                        dragSkillItem?.level !== 'tertiary' ||
                                        dragSkillItem.parentId !== sk.id ||
                                        dragSkillItem.secId !== sec.id ||
                                        dragSkillItem.id === ter.id
                                      )
                                        return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setDragOverSkillKey(terDropKey);
                                    }}
                                    onDragLeave={() => {
                                      if (dragOverSkillKey === terDropKey) setDragOverSkillKey(null);
                                    }}
                                    onDrop={(e) => {
                                      if (
                                        isLocked ||
                                        dragSkillItem?.level !== 'tertiary' ||
                                        dragSkillItem.parentId !== sk.id ||
                                        dragSkillItem.secId !== sec.id
                                      )
                                        return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      reorderTertiarySkill(sk.id, sec.id, dragSkillItem.id, ter.id);
                                      setDragSkillItem(null);
                                      setDragOverSkillKey(null);
                                    }}
                                    onDragEnd={() => {
                                      setDragSkillItem(null);
                                      setDragOverSkillKey(null);
                                    }}
                                    className={`bg-[var(--bg-well)] ${
                                      isTerDrop ? 'border-t-2 border-t-[var(--accent)]' : ''
                                    }`}
                                  >
                                    <td className="pl-6 pr-1.5 py-0.5 align-middle border-l-2 border-l-[var(--border-strong)]">
                                      <div className="flex items-center gap-1 min-w-0">
                                        {!isLocked && (
                                          <GripVertical className="w-2.5 h-2.5 text-[var(--ink-muted)] shrink-0 cursor-grab" />
                                        )}
                                        <span className="text-[var(--ink-muted)] shrink-0">↳↳</span>
                                        {isLocked ? (
                                          <span className="text-[var(--ink-main)] truncate">{ter.name || '—'}</span>
                                        ) : (
                                          <input
                                            type="text"
                                            placeholder="Tertiary specialty..."
                                            value={ter.name}
                                            onChange={(e) => updTertiarySkill(sk.id, sec.id, ter.id, { name: e.target.value })}
                                            className="w-full min-w-0 bg-[var(--bg-surface)] border border-[var(--border-line)] px-1 py-0.5 text-[11px]"
                                          />
                                        )}
                                        {culturalEval.byKey[`t:${sk.id}:${sec.id}:${ter.id}`]?.length ? (() => {
                                          const v = culturalEval.byKey[`t:${sk.id}:${sec.id}:${ter.id}`][0];
                                          const optInfo = v.bestOption
                                            ? ` [Best: "${v.bestOption.option.name || 'Option 1'}" ${v.bestOption.earnedPoints}/${v.bestOption.totalMaxPoints} pts]`
                                            : '';
                                          return (
                                            <span
                                              className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0 text-[9.5px] font-mono-num font-bold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]"
                                              title={
                                                v.isFamiliarityViolation
                                                  ? `Cultural Limit (${v.packName}): Aptitude-only — SP training disallowed without exemptions (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                                  : `Cultural Limit (${v.packName}): Total Lv ${v.currentLevel} > max ${v.effectiveCap} (${v.allOrNothing ? 'All-or-Nothing' : 'Gradual'}).${optInfo} ${v.missingDetails.join('; ')}`
                                              }
                                            >
                                              <AlertTriangle className="w-2.5 h-2.5" />
                                              {v.isFamiliarityViolation ? 'No Fam' : `≤${v.effectiveCap}`}
                                            </span>
                                          );
                                        })() : null}
                                        <TraitCostModPopover
                                          value={ter.costMultMode}
                                          onChange={(nextMod) =>
                                            updTertiarySkill(sk.id, sec.id, ter.id, { costMultMode: nextMod })
                                          }
                                          checkDiffPenalty={Boolean(ter.checkDiffPenalty)}
                                          onToggleCheckDiffPenalty={(next) =>
                                            updTertiarySkill(sk.id, sec.id, ter.id, { checkDiffPenalty: next })
                                          }
                                          labelContext={ter.name || 'Tertiary Skill'}
                                          locked={isLocked}
                                        />
                                      </div>
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                                      3° (≤{ter.maxAllowed})
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle">
                                      {isLocked ? (
                                        <div
                                          className={`w-full text-center font-mono-num leading-tight ${ter.exceedsLimit ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}
                                          title={`Total ${ter.totalLevel} = ${sk.level} + ${sec.level} + ${ter.level}`}
                                        >
                                          <span className="font-bold">{ter.totalLevel}</span>
                                          <span className="text-[9.5px] text-[var(--ink-muted)] ml-0.5">(+{ter.level})</span>
                                        </div>
                                      ) : (
                                        <BufferedNumInput
                                          value={ter.level}
                                          min={0}
                                          fallback={0}
                                          onChange={(v) => updTertiarySkill(sk.id, sec.id, ter.id, { level: v })}
                                          className={`w-full bg-[var(--bg-surface)] border text-center font-mono-num text-[11px] min-w-0 py-0.5 ${
                                            ter.exceedsLimit ? 'border-[var(--danger)] text-[var(--danger)] font-bold' : 'border-[var(--border-line)]'
                                          }`}
                                          title={`Tertiary level (max +${ter.maxAllowed}; Locked total = ${ter.totalLevel})`}
                                        />
                                      )}
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle">
                                      <BufferedNumInput
                                        value={ter.costShift}
                                        fallback={0}
                                        locked={isLocked}
                                        lockedDisplay={ter.costShift === 0 ? '0' : signed(ter.costShift)}
                                        lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                        onChange={(v) => updTertiarySkill(sk.id, sec.id, ter.id, { costShift: v })}
                                        title="Tertiary difficulty modifier"
                                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                      />
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle">
                                      <span className="font-mono-num font-bold text-[var(--ink-main)]">
                                        {ter.cost}
                                      </span>
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle">
                                      <BufferedNumInput
                                        value={ter.misc}
                                        fallback={0}
                                        locked={isLocked}
                                        lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                        onChange={(v) => updTertiarySkill(sk.id, sec.id, ter.id, { misc: v })}
                                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                      />
                                    </td>
                                    <td className="px-0.5 py-0.5 text-center align-middle">
                                      <BufferedNumInput
                                        value={ter.exp}
                                        min={0}
                                        fallback={0}
                                        locked={isLocked}
                                        lockedClassName="w-full text-center font-mono-num text-[var(--ink-muted)]"
                                        onChange={(v) => updTertiarySkill(sk.id, sec.id, ter.id, { exp: v })}
                                        className="w-full bg-[var(--bg-surface)] border border-[var(--border-line)] text-center font-mono-num text-[11px] min-w-0 py-0.5"
                                      />
                                    </td>
                                    <td className="px-1 py-0.5 align-middle">
                                      <div className="flex items-center justify-end gap-0.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openQuickRoll({
                                              mode: 'corps_test',
                                              skillKey: `ter:${sk.id}:${sec.id}:${ter.id}`,
                                              label: `${sk.name || 'Primary'} / ${sec.name || 'Secondary'} / ${ter.name || 'Tertiary'}`,
                                              statValue: ter.totalLevel,
                                              autoRoll: true,
                                            })
                                          }
                                          title={`Roll ${ter.name || 'Tertiary'} (Eff ${ter.totalLevel})`}
                                          aria-label={`Roll ${ter.name || 'Tertiary'}`}
                                          className="p-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--accent-sec)] hover:border-[var(--accent-sec)] hover:bg-[var(--accent-sec)] hover:text-white cursor-pointer"
                                        >
                                          <Dices className="w-3 h-3" />
                                        </button>
                                        {!isLocked && (
                                          <button
                                            type="button"
                                            onClick={() => delTertiarySkill(sk.id, sec.id, ter.id)}
                                            aria-label={`Delete tertiary specialty ${ter.name || 'Tertiary'}`}
                                            className="text-[var(--danger)] font-bold cursor-pointer px-1"
                                          >
                                            ×
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                  );
                                })}
                              </React.Fragment>
                            );
                            })}
                          </React.Fragment>
                        );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="bg-[var(--bg-well)] border-t border-[var(--border-line)] px-2 py-1.5 flex flex-wrap items-center justify-between gap-2 font-bold text-[11px]">
                  <span>Total SP</span>
                  <span className="font-mono-num">
                    1° {derived.skillPrimaryCostSum} + 2°/3° {derived.skillSubCostSum} = {derived.skillCostSum} SP · Misc {derived.skillMiscSum}
                  </span>
                </div>
              </div>

              {/* Permanent Injury Record */}
              <div className="border border-[var(--border-strong)] text-xs">
                <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-2 py-1.5 flex items-center justify-between font-bold italic">
                  <span>Permanent Injury Record</span>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => upd('injuries', [...character.injuries, ''])}
                      className="px-2 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--accent)] cursor-pointer not-italic hover:border-[var(--accent)]"
                    >
                      + Add Injury
                    </button>
                  )}
                </div>
                <div className="p-2 space-y-1">
                  {character.injuries.filter((x) => !isLocked || x.trim()).length === 0 ? (
                    <div className="text-[11px] text-[var(--ink-muted)] italic py-1.5 text-center">
                      Clean medical record
                    </div>
                  ) : (
                    character.injuries.map((inj, i) => {
                      if (isLocked && !inj.trim()) return null;
                      return (
                        <div key={i} className="flex gap-1 items-center">
                          {isLocked ? (
                            <div className="text-[11px] text-[var(--ink-main)]">• {inj}</div>
                          ) : (
                            <>
                              <input
                                type="text"
                                value={inj}
                                placeholder="Scar / permanent impairment..."
                                onChange={(e) => {
                                  const next = [...character.injuries];
                                  next[i] = e.target.value;
                                  upd('injuries', next);
                                }}
                                className="w-full px-1.5 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => upd('injuries', character.injuries.filter((_, j) => j !== i))}
                                aria-label="Remove injury entry"
                                className="text-[var(--danger)] font-bold cursor-pointer px-1"
                              >
                                ×
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              </div>
            </div>
          </div>

          {/* Spacious Full-Width Notes Section (moved out of crowded portrait column) */}
          <div className="border border-[var(--border-strong)]">
            <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-3 py-1.5 flex items-center justify-between text-xs">
              <span className="font-bold italic">Character Notes, History &amp; Background</span>
              <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                {character.notes.trim() ? `${character.notes.trim().split(/\s+/).length} words` : 'Empty'}
              </span>
            </div>
            {isLocked ? (
              <div className="p-2.5 text-xs text-[var(--ink-main)] whitespace-pre-wrap leading-relaxed min-h-[44px]">
                {character.notes.trim() ? (
                  character.notes
                ) : (
                  <span className="text-[var(--ink-muted)] italic">No notes recorded.</span>
                )}
              </div>
            ) : (
              <textarea
                rows={5}
                placeholder="Write character history, contacts, mannerisms, goals, and background details..."
                value={character.notes}
                onChange={(e) => upd('notes', e.target.value)}
                className="w-full p-2.5 text-xs bg-[var(--bg-canvas)] text-[var(--ink-main)] resize-y focus:outline-none leading-relaxed"
              />
            )}
          </div>
        </div>
      )}

      {/* ── SUB-TAB 1.5: CORPS COMBAT & INITIATIVE TRACKER (SOLO OR PARTY) ── */}
      {subTab === 'combat' && (
        <PartyCombatTrackerPanel
          user={user}
          mode="sheet"
          activePartyCode={activePartyCode}
          partyOwnerUid={partyOwnerUid}
          partyMembers={activePartyMembers || []}
          encounterNpcs={[]}
          partyCombatState={partyCombatState}
          sheetCharacter={character}
          sheetCharacterId={activeRecordId || character.id}
          onUpdateSheetCharacter={(updater) => {
            if (isLocked) return;
            setCharacter(updater);
          }}
          onAdvanceCombatClockSeconds={(secs, summary) => {
            if (onAdvanceCombatClockSeconds) {
              onAdvanceCombatClockSeconds(secs, summary);
            } else if (!isLocked && secs > 0) {
              const addHours = secs / 3600;
              setCharacter((prev) => {
                const rc = prev.recoveryClock ?? {
                  elapsedHours: 0,
                  carryNlHours: 0,
                  carryLtDays: 0,
                  hltMod: 0,
                };
                return {
                  ...prev,
                  recoveryClock: {
                    ...rc,
                    elapsedHours: Math.round(((rc.elapsedHours || 0) + addHours) * 10000) / 10000,
                    carryNlHours: Math.round(((rc.carryNlHours || 0) + addHours) * 10000) / 10000,
                    carryLtDays: Math.round(((rc.carryLtDays || 0) + addHours / 24) * 100000) / 100000,
                  },
                };
              });
            }
          }}
          onNotify={onNotify}
        />
      )}

      {/* ── SUB-TAB 2: EQUIPMENT & FUNDING TRACKER (DRAG-AND-DROP) ── */}
      {subTab === 'equipment' && (
        <div className="space-y-4">
          <CorpsEquipmentExtras
            character={character}
            derived={derived}
            allBuilds={allBuilds}
            isLocked={isLocked}
            onUpdateCharacter={setCharacter}
            onNotify={onNotify}
          />
          {isLocked && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-muted)]">
                {isSharedTab
                  ? 'Viewing a live shared character (read-only). Save a personal copy to modify equipment.'
                  : 'Sheet is currently locked. Unlock to edit equipment, slots, or funding.'}
              </span>
              {isSharedTab ? (
                <button
                  type="button"
                  onClick={() => onSavePersonalCopyFromTab(activeTab.tabId)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Save Personal Copy
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleTabLock(activeTab.tabId)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Unlock to Edit
                </button>
              )}
            </div>
          )}
          {/* Live Funding Balance Strip */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 text-xs">
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase text-[var(--ink-muted)] font-semibold">In the Bank</div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  Charged: −{derived.chargedToBankCr.toLocaleString()}Cr
                  {derived.cashLoansBankCr > 0 ? ` · Cash Loan +${derived.cashLoansBankCr.toLocaleString()}` : ''}
                </div>
              </div>
              <span className={`font-mono-num text-sm font-bold ${derived.inTheBankCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent)]'}`}>
                {derived.inTheBankCr.toLocaleString()}Cr
              </span>
            </div>
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase text-[var(--ink-muted)] font-semibold">Monthly Income</div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  Upkeep: −{derived.totalMonthlyUpkeepCr.toLocaleString()}/mo
                  {derived.sharedPartyUpkeepCr > 0
                    ? ` (incl. ${derived.sharedPartyUpkeepCr.toLocaleString()} shared)`
                    : ''}
                  {derived.totalLoanMonthlyCr > 0 ? ` · Loans: −${derived.totalLoanMonthlyCr.toLocaleString()}/mo` : ''}
                </div>
              </div>
              <span className={`font-mono-num text-sm font-bold ${derived.monthlyIncomeCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--accent-sec)]'}`}>
                {derived.monthlyIncomeCr.toLocaleString()}Cr
              </span>
            </div>
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase text-[var(--ink-muted)] font-semibold">Material Goods</div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  Charged: −{derived.chargedToGoodsCr.toLocaleString()}Cr
                </div>
              </div>
              <span className={`font-mono-num text-sm font-bold ${derived.materialGoodsCr < 0 ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'}`}>
                {derived.materialGoodsCr.toLocaleString()}Cr
              </span>
            </div>
            <div className="border border-[var(--border-line)] bg-[var(--bg-well)] px-2.5 py-1.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] uppercase text-[var(--ink-muted)] font-semibold">Loans (10× Cap)</div>
                <div className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                  Cap: {derived.maxLoanedGoodsCr.toLocaleString()}Cr · Debt: {derived.totalLoanRemainingCr.toLocaleString()}Cr
                </div>
              </div>
              <span
                className={`font-mono-num text-sm font-bold ${
                  derived.loanOverCap ? 'text-[var(--danger)]' : 'text-[var(--ink-main)]'
                }`}
              >
                {derived.chargedToLoanCr.toLocaleString()}Cr
              </span>
            </div>
          </div>

          {/* Active Party Carries Banner (Body & Items Carried For / By Teammates) */}
          {activeCarryInfo && (
            <div className="border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                  <Hand className="w-3.5 h-3.5" />
                  <span>Active Party Carry Load Adjustment</span>
                </div>
                <span className="font-mono-num text-[11px] text-[var(--ink-main)]">
                  Total Carried: <strong>{derived.carriedMassKg} kg</strong> ({derived.encumbranceLabel})
                  {activeCarryInfo.extraMassKg > 0 && ` · +${activeCarryInfo.extraMassKg} kg party load`}
                </span>
              </div>

              {activeCarryInfo.carryingRecords.length > 0 && (
                <div className="space-y-1">
                  {activeCarryInfo.carryingRecords.map((rec) => {
                    const carriedItems = parseCarryItemsJson(rec.itemsJson);
                    return (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--ink-main)]">
                            Carrying for {rec.targetCharName}:
                          </span>{' '}
                          <span className="text-[var(--ink-muted)]">
                            {rec.carryBody ? `Body (${rec.bodyMassKg} kg)` : ''}
                            {rec.carryBody && carriedItems.length > 0 ? ' + ' : ''}
                            {carriedItems.length > 0
                              ? `${carriedItems.length} item${carriedItems.length === 1 ? '' : 's'} (${carriedItems
                                  .slice(0, 3)
                                  .map((i) => i.name)
                                  .join(', ')}${carriedItems.length > 3 ? '…' : ''})`
                              : ''}
                          </span>{' '}
                          <span className="font-mono-num font-semibold text-[var(--accent)]">
                            (+{rec.totalCarriedMassKg} kg)
                          </span>
                        </div>
                        {!isSharedTab && user?.uid === rec.carrierUid && (
                          <button
                            type="button"
                            disabled={carryPoolBusyKey === rec.id}
                            onClick={() => void handleReleaseCarryFromSheet(rec, false)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-50"
                          >
                            <Undo2 className="w-3 h-3" />
                            Put Down
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeCarryInfo.carriedByRecords.length > 0 && (
                <div className="space-y-1">
                  {activeCarryInfo.carriedByRecords.map((rec) => {
                    const carriedItems = parseCarryItemsJson(rec.itemsJson);
                    return (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-line)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--accent-sec)]">
                            {rec.carrierCharName} is carrying:
                          </span>{' '}
                          <span className="text-[var(--ink-muted)]">
                            {rec.carryBody ? 'Your body' : ''}
                            {rec.carryBody && carriedItems.length > 0 ? ' + ' : ''}
                            {carriedItems.length > 0
                              ? `${carriedItems.length} of your item${carriedItems.length === 1 ? '' : 's'} (excluded from your Carried Weight)`
                              : ''}
                          </span>
                        </div>
                        {!isSharedTab && user?.uid === rec.targetUid && (
                          <button
                            type="button"
                            disabled={carryPoolBusyKey === rec.id}
                            onClick={() => void handleReleaseCarryFromSheet(rec, true)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer disabled:opacity-50"
                          >
                            <Undo2 className="w-3 h-3" />
                            Undo / Reclaim
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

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
                    {sharedMonthlyUpkeepCr > 0
                      ? ` · −${sharedMonthlyUpkeepCr.toLocaleString()} Cr/mo auto-upkeep`
                      : ''}
                  </span>
                </div>
                {onOpenPartyInSidebar && (
                  <button
                    type="button"
                    onClick={() => onOpenPartyInSidebar(activePartyCode)}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Manage in Party Stash
                  </button>
                )}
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
                      ((activeCarryCharId && s.charId === activeCarryCharId) ||
                        (user?.uid && s.uid === user.uid))
                  );
                  const myMonthlyPaid = Boolean(
                    myMonthlyShare &&
                      myMonthlyShare.source !== 'income' &&
                      (myMonthlyShare.paidCycle || 0) >= monthlyCycle
                  );
                  const myUnpaidManualMonthly =
                    myMonthlyShare && myMonthlyShare.source !== 'income' && !myMonthlyPaid
                      ? myMonthlyShare
                      : null;
                  const heldByMe = Boolean(activeCarryCharId && meta.holderCharId === activeCarryCharId);
                  const heldByOther = Boolean(meta.holderCharId && !heldByMe);
                  const linkedSplit = findLinkedSplitPurchase(stash, activePartySplitPurchases);
                  const splitContribs = parseSplitContributions(linkedSplit);
                  const paidTotal = splitContribs
                    .filter((c) => c.applied)
                    .reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
                  const myContribs = splitContribs.filter(
                    (c) =>
                      c.source !== 'party_credits' &&
                      c.amountCr > 0 &&
                      ((activeCarryCharId && c.charId === activeCarryCharId) ||
                        (user?.uid && c.uid === user.uid))
                  );
                  const myUnpaidContribs = myContribs.filter((c) => !c.applied);
                  const myUnpaidTotalCr = myUnpaidContribs.reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
                  const myPaidTotalCr = myContribs
                    .filter((c) => c.applied)
                    .reduce((s, c) => s + (Number(c.amountCr) || 0), 0);
                  const myAllPaid = myContribs.length > 0 && myUnpaidContribs.length === 0;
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
                            myMonthlyShare?.source === 'income'
                              ? `Your upkeep: −${myMonthlyShare.amountCr.toLocaleString()} Cr/mo (Auto Income)`
                              : '',
                            myMonthlyPaid && myMonthlyShare
                              ? `Month #${monthlyCycle} upkeep paid (${myMonthlyShare.amountCr.toLocaleString()} Cr)`
                              : '',
                            linkedSplit
                              ? linkedSplit.status === 'settled'
                                ? 'Split paid in full'
                                : `Split paid ${paidTotal.toLocaleString()} / ${linkedSplit.totalCostCr.toLocaleString()} Cr`
                              : '',
                            myAllPaid ? `Your share paid (${myPaidTotalCr.toLocaleString()} Cr)` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>

                      {!isSharedTab && user && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {linkedSplit && myUnpaidContribs.length > 0 && (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => void handlePayMySharedItemShare(linkedSplit, myUnpaidContribs)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Check className="w-3 h-3" />
                              <span>Pay My Share ({myUnpaidTotalCr.toLocaleString()} Cr)</span>
                            </button>
                          )}
                          {myUnpaidManualMonthly && (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() =>
                                void handlePayMyMonthlyUpkeepShare(stash, myUnpaidManualMonthly, monthlyCycle)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              <Check className="w-3 h-3" />
                              <span>
                                Pay Month #{monthlyCycle} ({myUnpaidManualMonthly.amountCr.toLocaleString()} Cr)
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

          {/* Multi-Player Equipment Pool Filter (when in an Active Party) */}
          {activePartyCode && parsedPartyTeammates.length > 0 && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[var(--ink-main)]">
                  <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Equipment Pool View</span>
                  <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                    (Filter teammate gear &amp; carry items for consenting party members)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Filter equipment pool by party member"
                    value={equipPoolFilter}
                    onChange={(e) => setEquipPoolFilter(e.target.value)}
                    className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                  >
                    <option value="mine">My Items Only (Default)</option>
                    <option value="all_party">
                      All Party Gear ({parsedPartyTeammates.length} teammate{parsedPartyTeammates.length === 1 ? '' : 's'})
                    </option>
                    {parsedPartyTeammates.map(({ snap, ch }) => (
                      <option key={snap.id} value={snap.id}>
                        {snap.name || ch.name || 'Teammate'} ({snap.ownerName}) — {ch.equipment.length} items
                      </option>
                    ))}
                  </select>
                  {equipPoolFilter !== 'mine' && (
                    <input
                      type="text"
                      value={equipPoolSearch}
                      onChange={(e) => setEquipPoolSearch(e.target.value)}
                      placeholder="Filter teammate items..."
                      className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] w-44"
                    />
                  )}
                </div>
              </div>

              {equipPoolFilter !== 'mine' && (() => {
                const q = equipPoolSearch.trim().toLowerCase();
                const visibleMembers =
                  equipPoolFilter === 'all_party'
                    ? parsedPartyTeammates
                    : parsedPartyTeammates.filter((t) => t.snap.id === equipPoolFilter);
                const rows = visibleMembers.flatMap(({ snap, ch }) =>
                  ch.equipment
                    .filter(
                      (it) =>
                        !q ||
                        it.name.toLowerCase().includes(q) ||
                        (it.summaryText || '').toLowerCase().includes(q) ||
                        (snap.name || '').toLowerCase().includes(q)
                    )
                    .map((it) => ({ snap, ch, item: it }))
                );

                if (rows.length === 0) {
                  return (
                    <div className="border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--ink-muted)] text-center">
                      No teammate equipment items match the current filter.
                    </div>
                  );
                }

                return (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {rows.map(({ snap, ch, item }) => {
                      const massKg = calcItemTotalMassKg(item);
                      const ownerAllows =
                        snap.allowCarry !== false &&
                        !(snap.blockedCarrierUids || []).includes(user?.uid || '');
                      const carriedByMe = (activePartyCarries || []).some(
                        (c) =>
                          c.carrierCharId === activeRecordId &&
                          c.targetCharId === snap.id &&
                          (c.itemIds || []).includes(item.id)
                      );
                      const otherCarrier = (activePartyCarries || []).find(
                        (c) =>
                          c.carrierCharId !== activeRecordId &&
                          c.targetCharId === snap.id &&
                          (c.itemIds || []).includes(item.id)
                      );
                      const busyKey = `${snap.id}:${item.id}`;
                      return (
                        <div
                          key={`${snap.id}-${item.id}`}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[var(--ink-main)] truncate">
                                {item.name}
                              </span>
                              <span className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                                {snap.name || ch.name} · {item.equipped ? 'Equipped' : 'Stowed'}
                              </span>
                              {carriedByMe && (
                                <span className="px-1.5 py-0.5 text-[10px] font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]">
                                  Carried by You
                                </span>
                              )}
                              {otherCarrier && (
                                <span className="px-1.5 py-0.5 text-[10px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent-sec)]">
                                  Carried by {otherCarrier.carrierCharName}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate">
                              {massKg.toFixed(2)} kg · {EQUIP_SLOT_LABELS[item.slot] || item.slot}
                              {item.dvSummary || item.dvFormula
                                ? ` · ${computeItemTotalDv(item, calcCharacter(ch)).totalText || item.dvSummary}`
                                : ''}
                              {!(item.dvSummary || item.dvFormula) && item.summaryText ? ` · ${item.summaryText}` : ''}
                            </div>
                          </div>
                          <div className="shrink-0">
                            {isSharedTab || !user || !activeRecordId ? (
                              <span className="text-[10px] text-[var(--ink-muted)]">
                                Link cloud sheet to carry
                              </span>
                            ) : !ownerAllows ? (
                              <span className="text-[10px] text-[var(--ink-muted)]">
                                Carry disabled by owner
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={carryPoolBusyKey === busyKey}
                                onClick={() => void handleToggleCarryTeammateItem(snap, ch, item)}
                                className={`px-2 py-1 text-[11px] font-semibold border cursor-pointer disabled:opacity-50 ${
                                  carriedByMe
                                    ? 'border-[var(--danger)] text-[var(--danger)] bg-[var(--bg-surface)] hover:bg-[var(--bg-well)]'
                                    : 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90'
                                }`}
                              >
                                {carriedByMe ? 'Return Item' : 'Carry For Them'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0 max-w-full">
            {/* Left Column: 3-Mode Source Dock (Forge Builds | Core Book Items | Custom Item) — hidden when locked */}
            {!isLocked && (
            <div className="lg:col-span-5 min-w-0 max-w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-line)]">
                <div className="flex border border-[var(--border-line)] text-xs">
                  {(
                    [
                      ['forge', `Forge (${nonPowerBuilds.length})`],
                      ['core', 'Core Book Items'],
                      ['custom', 'Custom Item'],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setEquipSourceTab(k)}
                      className={`px-2.5 py-1 border-r last:border-r-0 border-[var(--border-line)] cursor-pointer ${
                        equipSourceTab === k
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'bg-[var(--bg-well)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {equipSourceTab === 'forge' && (
                  <button
                    type="button"
                    onClick={onOpenForge}
                    className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--accent)] font-semibold cursor-pointer hover:border-[var(--accent)]"
                  >
                    Open Forge →
                  </button>
                )}
              </div>

              {equipSourceTab === 'forge' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      placeholder="Filter saved guns, armor, vehicles..."
                      value={buildSearch}
                      onChange={(e) => setBuildSearch(e.target.value)}
                      className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                    />
                    <select
                      value={buildChargeSource}
                      onChange={(e) => setBuildChargeSource(e.target.value as ChargeSource)}
                      className="w-full px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                      title="Payment source when attaching Forge builds"
                    >
                      {Object.entries(CHARGE_SOURCE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  {filteredBuilds.length === 0 ? (
                    <div className="p-4 border border-dashed border-[var(--border-line)] text-xs text-[var(--ink-muted)] text-center">
                      No saved Forge builds match. Create weapons or armor in the Forge tab or browse Core Book Items!
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
                      {filteredBuilds.map((b) => (
                        <div
                          key={b.id}
                          draggable
                          onDragStart={() => setDragBuild(b)}
                          onDragEnd={() => setDragBuild(null)}
                          className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 flex items-center gap-2 cursor-grab active:cursor-grabbing hover:border-[var(--accent)]"
                        >
                          {b.imageData ? (
                            <img src={b.imageData} alt={b.name} className="w-10 h-10 object-contain bg-[var(--bg-well)] border border-[var(--border-line)] shrink-0" />
                          ) : (
                            <div className="w-10 h-10 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-center text-[11px] font-mono-num text-[var(--ink-muted)] shrink-0">
                              TL{b.tl}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-[var(--ink-main)] truncate">{b.name}</div>
                            <div className="text-[11px] font-mono-num text-[var(--ink-muted)] truncate">
                              {b.summary.massKg}kg · Sz {b.summary.sizeMod} · {Math.round(b.summary.costCr || 0).toLocaleString()}Cr · {b.summary.primaryStat || b.category}
                            </div>
                          </div>
                          <div className="flex flex-col gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => attachBuildToChar(b, true)}
                              className="px-2 py-0.5 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                            >
                              + Equip
                            </button>
                            <button
                              type="button"
                              onClick={() => attachBuildToChar(b, false)}
                              className="px-2 py-0.5 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] cursor-pointer"
                            >
                              + Own
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {equipSourceTab === 'core' && (
                <CoreItemsCatalogPanel
                  onAddItem={(item) =>
                    setCharacter((prev) => ({ ...prev, equipment: [...prev.equipment, item] }))
                  }
                />
              )}

              {equipSourceTab === 'custom' && (
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="col-span-2">
                      <span className="text-[11px] text-[var(--ink-muted)]">Item Name</span>
                      <input
                        type="text"
                        placeholder="e.g. Level II Vest, Lockpicks, Sedan, Safehouse..."
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                      />
                    </label>
                    <label className="col-span-2">
                      <span className="text-[11px] text-[var(--ink-muted)]">Summary / Notes</span>
                      <input
                        type="text"
                        placeholder="Extra description or notes..."
                        value={newItemSummary}
                        onChange={(e) => setNewItemSummary(e.target.value)}
                        className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                      />
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">Slot</span>
                      <select
                        value={newItemSlot}
                        onChange={(e) => setNewItemSlot(e.target.value as EquipSlot)}
                        className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                      >
                        {Object.entries(EQUIP_SLOT_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">Upfront Charge To</span>
                      <select
                        value={newItemChargeTo}
                        onChange={(e) => setNewItemChargeTo(e.target.value as ChargeSource)}
                        className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                      >
                        {Object.entries(CHARGE_SOURCE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">Mass (kg)</span>
                      <BufferedNumInput value={newItemMass} min={0} allowFloat fallback={0} onChange={setNewItemMass} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)] flex items-center justify-between gap-1">
                        <span>Size</span>
                        <button
                          type="button"
                          onClick={() => setNewItemSizeCalcOpen(true)}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                          title="Open CORPS Item Size Calculator"
                        >
                          <Calculator className="w-2.5 h-2.5" /> Calc
                        </button>
                      </span>
                      <BufferedNumInput value={newItemSize} min={0} fallback={0} onChange={setNewItemSize} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">Upfront Cost (Cr)</span>
                      <BufferedNumInput value={newItemCost} min={0} fallback={0} onChange={setNewItemCost} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                    </label>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">Monthly Upkeep (Cr/mo)</span>
                      <BufferedNumInput value={newItemMonthlyCost} min={0} fallback={0} onChange={setNewItemMonthlyCost} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                    </label>
                    <label className="col-span-2 flex items-center gap-1.5 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newItemChargeMonthly}
                        onChange={(e) => setNewItemChargeMonthly(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>Deduct Monthly Upkeep from Monthly Income (can combine with upfront Bank/Goods purchase)</span>
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Armor Soak</span>
                        <BufferedNumInput value={newItemSoak} min={0} fallback={0} onChange={setNewItemSoak} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Armor B.T.</span>
                        <BufferedNumInput value={newItemBt} min={0} fallback={0} onChange={setNewItemBt} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Item AV</span>
                        <BufferedNumInput value={newItemWeaponAv} min={0} fallback={0} onChange={setNewItemWeaponAv} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Init Mod</span>
                        <BufferedNumInput value={newItemInit} fallback={0} onChange={setNewItemInit} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                    </div>
                    <label>
                      <span className="text-[11px] text-[var(--ink-muted)]">DV (e.g. 6DV or 5/4DV)</span>
                      <input type="text" placeholder="e.g. 5/4DV" value={newItemDv} onChange={(e) => setNewItemDv(e.target.value)} className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">RM</span>
                        <input type="text" placeholder="2" value={newItemRm} onChange={(e) => setNewItemRm(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">ROF</span>
                        <input type="text" placeholder="4" value={newItemRof} onChange={(e) => setNewItemRof(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Clip</span>
                        <input type="text" placeholder="15c" value={newItemClip} onChange={(e) => setNewItemClip(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                    </div>
                    <div className="col-span-1 sm:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-1">
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Melee Len</span>
                        <input type="text" placeholder="1-6" value={newItemMeleeLen} onChange={(e) => setNewItemMeleeLen(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Hands</span>
                        <input type="text" placeholder="1H/2H" value={newItemMeleeHands} onChange={(e) => setNewItemMeleeHands(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Skill Mod</span>
                        <input type="text" placeholder="+0" value={newItemMeleeSkillMod} onChange={(e) => setNewItemMeleeSkillMod(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num" />
                      </label>
                      <label>
                        <span className="text-[11px] text-[var(--ink-muted)]">Dmg Type</span>
                        <input type="text" placeholder="Lethal" value={newItemDmgType} onChange={(e) => setNewItemDmgType(e.target.value)} className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]" />
                      </label>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <input ref={itemFileRef} type="file" accept="image/*" onChange={handleCustomItemPhotoUpload} className="hidden" />
                    <button
                      type="button"
                      onClick={() => itemFileRef.current?.click()}
                      className="px-2.5 py-1 border border-[var(--border-line)] bg-[var(--bg-well)] cursor-pointer hover:border-[var(--accent)]"
                    >
                      Upload Picture
                    </button>
                    <input
                      type="url"
                      placeholder="or image URL..."
                      value={newItemImage.startsWith('data:') ? '' : newItemImage}
                      onChange={(e) => setNewItemImage(e.target.value)}
                      className="flex-1 min-w-[120px] px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                    />
                    {newItemImage && (
                      <img src={newItemImage} alt="Preview" className="w-8 h-8 object-contain bg-[var(--bg-well)] border border-[var(--border-line)]" />
                    )}
                  </div>
                  {itemImgError && <div className="text-[11px] text-[var(--danger)]">{itemImgError}</div>}

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-line)]">
                    <label className="flex items-center gap-1.5 text-[11px]">
                      <input
                        type="checkbox"
                        checked={newItemEquipped}
                        onChange={(e) => setNewItemEquipped(e.target.checked)}
                        className="accent-[var(--accent)]"
                      />
                      <span>Equip immediately</span>
                    </label>
                    <button
                      type="button"
                      onClick={addCustomItem}
                      className="px-3 py-1.5 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                    >
                      + Add Item
                    </button>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Right Column: Two Dropzones — Equipped Loadout & Owned Locker */}
            <div className={`${isLocked ? 'lg:col-span-12' : 'lg:col-span-7'} min-w-0 max-w-full space-y-4`}>
              <div
                onDragOver={(e) => {
                  if (!isLocked) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (isLocked) return;
                  e.preventDefault();
                  handleDropOnZone(true);
                }}
                className="border-2 border-[var(--accent)] bg-[var(--bg-surface)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border-line)]">
                  <div>
                    <h2 className="text-sm font-bold text-[var(--ink-main)]">
                      Equipped Loadout ({equippedList.length})
                    </h2>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Counts toward Carried Weight ({derived.carriedMassKg} kg · {derived.encumbranceLabel}) &amp; Hit Location Soak / B.T.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-[var(--accent)]">
                    {derived.encumbrancePenalty === 0 ? 'No Enc. Pen' : `Enc. ${derived.encumbrancePenalty}`}
                  </span>
                </div>

                {equippedList.length === 0 ? (
                  <div className="h-24 border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] flex items-center justify-center text-xs text-[var(--ink-muted)]">
                    {isLocked
                      ? 'No equipped items. Unlock the sheet to add or equip gear.'
                      : 'Drop saved weapons, armor, or owned items here to equip'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {equippedList.map((it) => (
                      <EquipmentItemCard
                        key={it.id}
                        item={it}
                        derived={derived}
                        allItems={character.equipment}
                        allBuilds={allBuilds}
                        linkedVehicles={character.linkedVehicles || []}
                        carriedByNames={itemCarriersById.get(it.id)}
                        locked={isLocked}
                        readOnly={isSharedTab}
                        onDragStart={() => setDragEquipId(it.id)}
                        onDragEnd={() => setDragEquipId(null)}
                        onSetReadiness={(r) => setItemReadiness(it, r)}
                        onUpdate={(patch) =>
                          upd(
                            'equipment',
                            character.equipment.map((x) => (x.id === it.id ? { ...x, ...patch } : x))
                          )
                        }
                        onRemove={() =>
                          upd(
                            'equipment',
                            character.equipment
                              .filter((x) => x.id !== it.id)
                              .map((x) => (x.containerId === it.id ? { ...x, containerId: undefined } : x))
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              <div
                onDragOver={(e) => {
                  if (!isLocked) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (isLocked) return;
                  e.preventDefault();
                  handleDropOnZone(false);
                }}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border-line)]">
                  <div>
                    <h2 className="text-sm font-bold text-[var(--ink-main)]">
                      Owned Items &amp; Locker ({ownedLockerList.length})
                    </h2>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Stowed gear, vehicles, housing &amp; lifestyle assets ({derived.totalEquipmentCostCr.toLocaleString()} Cr upfront · {derived.totalMonthlyUpkeepCr.toLocaleString()} Cr/mo upkeep).
                    </p>
                  </div>
                  <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                    Total Owned: {derived.ownedMassKg} kg
                  </span>
                </div>

                {ownedLockerList.length === 0 ? (
                  <div className="h-20 border border-dashed border-[var(--border-line)] bg-[var(--bg-canvas)] flex items-center justify-center text-xs text-[var(--ink-muted)]">
                    {isLocked
                      ? 'No stowed items in locker.'
                      : 'Drop items, vehicles, or housing here to store in Owned Locker'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {ownedLockerList.map((it) => (
                      <EquipmentItemCard
                        key={it.id}
                        item={it}
                        derived={derived}
                        allItems={character.equipment}
                        allBuilds={allBuilds}
                        linkedVehicles={character.linkedVehicles || []}
                        carriedByNames={itemCarriersById.get(it.id)}
                        locked={isLocked}
                        readOnly={isSharedTab}
                        onDragStart={() => setDragEquipId(it.id)}
                        onDragEnd={() => setDragEquipId(null)}
                        onSetReadiness={(r) => setItemReadiness(it, r)}
                        onUpdate={(patch) =>
                          upd(
                            'equipment',
                            character.equipment.map((x) => (x.id === it.id ? { ...x, ...patch } : x))
                          )
                        }
                        onRemove={() =>
                          upd(
                            'equipment',
                            character.equipment
                              .filter((x) => x.id !== it.id)
                              .map((x) => (x.containerId === it.id ? { ...x, containerId: undefined } : x))
                          )
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── SUB-TAB 3: CAMPAIGN JOURNAL (AP / SP / ASP / MONEY / TRAITS) ── */}
      {subTab === 'journal' && (
        <div className="space-y-3">
          {isLocked && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-muted)]">
                {isSharedTab
                  ? 'Viewing a live shared character journal (read-only).'
                  : 'Sheet is currently locked. Unlock to add or delete journal entries.'}
              </span>
              {!isSharedTab && (
                <button
                  type="button"
                  onClick={() => onToggleTabLock(activeTab.tabId)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Unlock to Edit
                </button>
              )}
            </div>
          )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0 max-w-full">
          {/* Add Campaign Log Entry */}
          {!isLocked && (
          <div className="lg:col-span-5 min-w-0 max-w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5 text-xs">
            <div className="pb-1.5 border-b border-[var(--border-line)] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--ink-main)]">Add Campaign Journal Entry</h2>
              <span className="text-[11px] text-[var(--ink-muted)] font-mono-num">
                Use − values to spend/deduct
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Date</span>
                <input
                  type="date"
                  value={jDate}
                  onChange={(e) => setJDate(e.target.value)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label className="col-span-2">
                <span className="text-[11px] text-[var(--ink-muted)]">Session / Event Title</span>
                <input
                  type="text"
                  placeholder="e.g. Session 3 Reward, Surgery, Buying off Enemy..."
                  value={jTitle}
                  onChange={(e) => setJTitle(e.target.value)}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[11px] text-[var(--ink-muted)]">Log Notes</span>
              <textarea
                rows={3}
                placeholder="What changed in play..."
                value={jNotes}
                onChange={(e) => setJNotes(e.target.value)}
                className="w-full p-2 bg-[var(--bg-canvas)] border border-[var(--border-line)] resize-y"
              />
            </label>

            <div className="grid grid-cols-3 gap-2">
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">AP +/−</span>
                <BufferedNumInput
                  value={jApDelta}
                  fallback={0}
                  onChange={setJApDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">SP +/−</span>
                <BufferedNumInput
                  value={jSpDelta}
                  fallback={0}
                  onChange={setJSpDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">ASP +/−</span>
                <BufferedNumInput
                  value={jAspDelta}
                  fallback={0}
                  onChange={setJAspDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Bank Cr +/−</span>
                <BufferedNumInput
                  value={jBankDelta}
                  fallback={0}
                  onChange={setJBankDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Income Cr +/−</span>
                <BufferedNumInput
                  value={jIncomeDelta}
                  fallback={0}
                  onChange={setJIncomeDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
              <label>
                <span className="text-[11px] text-[var(--ink-muted)]">Goods Cr +/−</span>
                <BufferedNumInput
                  value={jGoodsDelta}
                  fallback={0}
                  onChange={setJGoodsDelta}
                  className="w-full px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
                />
              </label>
            </div>

            <div className="border-t border-[var(--border-line)] pt-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                Optional Trait Acquired / Added to Ads &amp; Disads
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                <input
                  type="text"
                  placeholder="Trait name (optional)..."
                  value={jTraitName}
                  onChange={(e) => setJTraitName(e.target.value)}
                  className="col-span-2 sm:col-span-6 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
                />
                <BufferedNumInput
                  value={jTraitAp}
                  fallback={0}
                  placeholder="AP"
                  title="Trait AP cost (+cost, -bonus)"
                  onChange={setJTraitAp}
                  className="col-span-1 sm:col-span-3 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                />
                <BufferedNumInput
                  value={jTraitSp}
                  fallback={0}
                  placeholder="SP"
                  title="Trait SP cost (+cost, -bonus)"
                  onChange={setJTraitSp}
                  className="col-span-1 sm:col-span-3 px-2 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-right"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={addJournalEntry}
              className="w-full py-2 font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
            >
              + Record Journal Entry
            </button>
          </div>
          )}

          {/* Journal Timeline & Totals */}
          <div className={`${isLocked ? 'lg:col-span-12' : 'lg:col-span-7'} min-w-0 max-w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-3 text-xs`}>
            <div className="pb-2 border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[var(--ink-main)]">
                Campaign Progression Log ({(character.journal || []).length})
              </h2>
              <div className="font-mono-num text-[11px] flex flex-wrap gap-2">
                <span>AP: <strong>{signed(derived.journalApDelta)}</strong></span>
                <span>SP: <strong>{signed(derived.journalSpDelta)}</strong></span>
                <span>ASP: <strong>{signed(derived.journalAspDelta)}</strong></span>
                <span>Bank: <strong>{signed(derived.journalBankDelta)}Cr</strong></span>
                <span>Inc: <strong>{signed(derived.journalIncomeDelta)}Cr</strong></span>
                <span>Goods: <strong>{signed(derived.journalGoodsDelta)}Cr</strong></span>
              </div>
            </div>

            {(character.journal || []).length === 0 ? (
              <div className="p-6 border border-dashed border-[var(--border-line)] text-center text-[var(--ink-muted)]">
                No journal entries logged yet. Track AP/SP awards, ASP conversions, salary raises, cash payouts, and new Contacts/Enemies here.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {(character.journal || []).map((entry) => {
                  const badges = [
                    entry.apDelta !== 0 ? `${signed(entry.apDelta)} AP` : '',
                    entry.spDelta !== 0 ? `${signed(entry.spDelta)} SP` : '',
                    entry.aspDelta !== 0 ? `${signed(entry.aspDelta)} ASP` : '',
                    entry.bankDelta !== 0 ? `${signed(entry.bankDelta)} Cr Bank` : '',
                    entry.incomeDelta !== 0 ? `${signed(entry.incomeDelta)} Cr/mo` : '',
                    entry.goodsDelta !== 0 ? `${signed(entry.goodsDelta)} Cr Goods` : '',
                  ].filter(Boolean);

                  return (
                    <div key={entry.id} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-mono-num text-[11px] text-[var(--ink-muted)] mr-2">{entry.date}</span>
                          <span className="font-bold text-[var(--ink-main)]">{entry.title}</span>
                        </div>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => removeJournalEntry(entry.id)}
                            className="text-[var(--danger)] font-bold cursor-pointer px-1"
                            title="Delete journal entry"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      {badges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 font-mono-num text-[11px]">
                          {badges.map((b, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] font-semibold"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                      {entry.traitAdded && (
                        <div className="text-[11px] font-mono-num text-[var(--accent-sec)]">
                          Added Trait: {entry.traitAdded.name} ({entry.traitAdded.ap} AP / {entry.traitAdded.sp} SP)
                        </div>
                      )}
                      {entry.notes && <p className="text-[11px] text-[var(--ink-muted)]">{entry.notes}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* ── SUB-TAB: CHARACTER POWERS GRIMOIRE (INHERENT LIVE EDITOR) & FORGE IMPORT ── */}
      {subTab === 'powers' && (
        <div className="space-y-4">
          {isLocked && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-well)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-muted)]">
                {isSharedTab
                  ? 'Viewing a live shared character (read-only). Save a personal copy to add or edit powers.'
                  : 'Sheet is currently locked. Unlock to add, edit, or remove powers.'}
              </span>
              {isSharedTab ? (
                <button
                  type="button"
                  onClick={() => onSavePersonalCopyFromTab(activeTab.tabId)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Save Personal Copy
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleTabLock(activeTab.tabId)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Unlock to Edit
                </button>
              )}
            </div>
          )}

          {/* Inherent Character Powers Grimoire */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs">
            <div className="bg-[var(--bg-well)] border-b border-[var(--border-line)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span className="font-bold text-sm text-[var(--ink-main)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                  Powers Grimoire ({(character.powers || []).length})
                </span>
                <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                  {derived.powerApSum} AP · {derived.powerSpSum} SP spent · {mainSheetPowersAll.length} on Main Sheet
                </span>
              </div>
              {!isLocked && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(() => {
                    const dupInfo = findDuplicateCharPowers(character.powers || []);
                    if (dupInfo.removedCount <= 0) return null;
                    return (
                      <button
                        type="button"
                        onClick={handleCleanCharDuplicatePowers}
                        title={`Remove ${dupInfo.removedCount} identical duplicate power(s) from this character`}
                        className="px-2 py-1 text-[11px] font-semibold border border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Clean Dupes ({dupInfo.removedCount})
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={handleCreateInherentPower}
                    className="px-2.5 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Make New Power
                  </button>
                  {onOpenPowersForge && (
                    <button
                      type="button"
                      onClick={onOpenPowersForge}
                      className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)] cursor-pointer"
                      title="Open standalone Powers Forge templates"
                    >
                      Powers Forge ↗
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact Grimoire Filter & Sort Toolbar */}
            {(character.powers || []).length > 0 && (
              <div className="border-b border-[var(--border-line)] px-3 py-1.5 flex flex-wrap items-center gap-2 bg-[var(--bg-surface)]">
                <input
                  type="text"
                  value={grimoireSearch}
                  onChange={(e) => setGrimoireSearch(e.target.value)}
                  placeholder="Search grimoire..."
                  className="px-2 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] w-44 min-w-[140px]"
                />
                <div className="flex items-center border border-[var(--border-line)] text-[10.5px]">
                  {(
                    [
                      ['all', 'All'],
                      ['main', `Main Sheet (${mainSheetPowersAll.length})`],
                      ['grimoire', `Grimoire Only (${hiddenMainPowerCount})`],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGrimoireVisibilityFilter(val)}
                      className={`px-2 py-1 cursor-pointer ${
                        grimoireVisibilityFilter === val
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <select
                  value={grimoireTypeFilter}
                  onChange={(e) => setGrimoireTypeFilter(e.target.value)}
                  className="px-2 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  <option value="all">All Effects</option>
                  {charPowerTypeOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <select
                  value={grimoireSortBy}
                  onChange={(e) =>
                    setGrimoireSortBy(
                      e.target.value as 'default' | 'name' | 'type' | 'attr' | 'sp' | 'main_first'
                    )
                  }
                  className="px-2 py-1 text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
                >
                  <option value="default">Sort: Default</option>
                  <option value="main_first">Sort: Main Sheet First</option>
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="type">Sort: Effect Type</option>
                  <option value="attr">Sort: POW vs. HLT</option>
                  <option value="sp">Sort: SP Cost (High–Low)</option>
                </select>
              </div>
            )}

            {/* Compact Grimoire Rows with Expandable Live Editor */}
            {(character.powers || []).length === 0 ? (
              <div className="p-4 text-xs text-[var(--ink-muted)] italic">
                No powers on {character.name || 'this character'} yet. Click <strong>+ Make New Power</strong> to create an inherent power directly on this sheet, or import a pre-made template from the Powers Forge below.
              </div>
            ) : displayedGrimoirePowers.length === 0 ? (
              <div className="p-4 text-xs text-[var(--ink-muted)] italic flex items-center justify-between gap-2">
                <span>No powers match the current filter.</span>
                <button
                  type="button"
                  onClick={() => {
                    setGrimoireSearch('');
                    setGrimoireVisibilityFilter('all');
                    setGrimoireTypeFilter('all');
                  }}
                  className="text-[var(--accent)] font-semibold hover:underline cursor-pointer"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-line)]">
                {displayedGrimoirePowers.map((rawPwr) => {
                  const pwr = resolveCharPowerEntry(rawPwr);
                  const isExpanded = editingPowerId === pwr.id;
                  const onMainSheet = pwr.showOnMainSheet !== false;
                  const isAptOnly = Boolean(pwr.limitationsText && /Aptitude Only/i.test(pwr.limitationsText));
                  const normAttr = normalizePowerAttrSource(pwr.attrSource);
                  const baseAttrTag = formatPowerAttrLabel(normAttr);
                  const attrTag = isAptOnly ? `${baseAttrTag} Apt` : baseAttrTag;
                  const rollAttrKey: CharAttrKey =
                    pwr.rollAttr || (normAttr !== 'item_pow' ? normAttr : 'POW');
                  const rollTarget = resolvePowerRollTarget(pwr, rollAttrKey, pwr.powerLevel);
                  const pwrMods = Array.isArray(pwr.statModifiers) ? pwr.statModifiers : [];
                  const pwrModsActive = pwr.modsActive !== false;
                  const isExpandedRules = getPowerRulesMode(pwr) === 'expansion';
                  const playSummary = formatPowerPlaySummary(pwr);
                  return (
                    <div
                      key={pwr.id}
                      className={isExpanded ? 'bg-[var(--bg-well)]/35' : 'hover:bg-[var(--bg-well)]/30'}
                    >
                      {/* Compact single-line/two-line grimoire row */}
                      <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPowerId(isExpanded ? null : pwr.id)}
                            className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer shrink-0"
                            title={isExpanded ? 'Collapse editor' : 'Expand live editor'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[var(--accent)]" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openQuickRoll({
                                mode: 'corps_test',
                                label: `Power: ${pwr.name} (${rollTarget.boundLabel || `${attrTag} ${pwr.powerLevel}`})`,
                                level: rollTarget.level,
                                difficulty: pwr.difficulty || 4,
                                skillKey: rollTarget.skillKey,
                              })
                            }
                            title={rollTarget.boundLabel ? `Roll using ${rollTarget.boundLabel}` : `Roll ${pwr.name}`}
                            className="p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer shrink-0"
                          >
                            <Dices className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPowerId(isExpanded ? null : pwr.id)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              <span className="font-bold text-[13px] text-[var(--ink-main)] truncate">
                                {pwr.name}
                              </span>
                              <span className="text-[10.5px] font-mono-num text-[var(--accent)]">
                                {pwr.category} · {attrTag} {pwr.powerLevel} · {pwr.apCost > 0 ? `${pwr.apCost}AP/` : ''}{pwr.spCost}SP
                                {isExpandedRules ? ' · Expanded' : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] truncate">
                              {playSummary}
                              {pwr.visibleLabel ? ` · ${pwr.visibleLabel}` : ''}
                              {pwr.religiousMagicDiff ? ` · Rel. Diff ${pwr.religiousMagicDiff}` : ''}
                            </div>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1 shrink-0">
                          {!isLocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTogglePowerShowOnMainSheet(pwr.id)}
                                title={
                                  onMainSheet
                                    ? 'Shown on Main Sheet — click to keep in Powers tab grimoire only'
                                    : 'Hidden from Main Sheet — click to show on Main Sheet'
                                }
                                className={`px-2 py-1 text-[10.5px] border inline-flex items-center gap-1 cursor-pointer ${
                                  onMainSheet
                                    ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/50 text-[var(--accent)] font-semibold'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                                }`}
                              >
                                {onMainSheet ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                                <span>{onMainSheet ? 'Main Sheet' : 'Grimoire'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPowerModModalId(pwr.id)}
                                title="Attach or edit characteristics, attacks, movement, or custom stats on this power"
                                className={`px-2 py-1 text-[10.5px] border cursor-pointer ${
                                  pwrMods.length > 0
                                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                                }`}
                              >
                                Stats{pwrMods.length > 0 ? ` (${pwrMods.length})` : ''}
                              </button>
                              {pwrMods.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePowerModsActive(pwr.id)}
                                  title="Toggle whether this power's attached characteristics are currently active"
                                  className={`px-1.5 py-1 text-[10px] font-bold border cursor-pointer ${
                                    pwrModsActive
                                      ? 'border-[var(--ok)] text-[var(--ok)] bg-[var(--ok-soft)]/40'
                                      : 'border-[var(--border-line)] text-[var(--ink-muted)] bg-[var(--bg-surface)]'
                                  }`}
                                >
                                  {pwrModsActive ? 'ON' : 'OFF'}
                                </button>
                              )}
                              {onSavePowerBuild && (
                                <button
                                  type="button"
                                  onClick={() => void handleExportCharPowerToLibrary(pwr, user ? 'cloud' : 'local')}
                                  title={`Save a reusable template copy to your ${user ? 'Cloud' : 'Local'} Powers Forge`}
                                  className="px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink-main)] cursor-pointer"
                                >
                                  Save to Forge
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingPowerId(isExpanded ? null : pwr.id)}
                                className={`px-2 py-1 text-[10.5px] border cursor-pointer ${
                                  isExpanded
                                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                                }`}
                              >
                                {isExpanded ? 'Done' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCharacterPower(pwr.id)}
                                title="Delete power from character"
                                className="p-1 text-[var(--danger)] border border-transparent hover:border-[var(--danger)]/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Inline attached chips summary when collapsed */}
                      {!isExpanded && pwrMods.length > 0 && (
                        <div className={`px-3 pb-2 pl-12 flex flex-wrap gap-1 ${pwrModsActive ? '' : 'opacity-50 line-through'}`}>
                          {pwrMods.map((m) => (
                            <span
                              key={m.id}
                              className="px-1.5 py-0 text-[9.5px] border border-[var(--accent)]/40 bg-[var(--bg-surface)] text-[var(--ink-main)] font-mono-num"
                            >
                              {formatTraitModChip(m, { attrs: derived.effectiveAttrs, powerEffectivePow: pwr.powerLevel })}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Expanded inline live editor (or read-only detail when locked) */}
                      {isExpanded && (
                        <div className="border-t border-[var(--border-line)] bg-[var(--bg-canvas)]/60 p-3">
                          {isLocked ? (
                            <div className="space-y-2 text-[11px]">
                              <div className="font-mono-num text-[var(--ink-muted)]">
                                6-Category: {pwr.categoryBreakdown || '—'}
                              </div>
                              <div>
                                <strong className="text-[var(--ink-main)]">Effect:</strong> {playSummary}
                              </div>
                              {pwr.limitationsText && pwr.limitationsText !== 'None' && (
                                <div className="text-[var(--ink-muted)]">
                                  <strong className="text-[var(--ink-main)]">Limitations:</strong> {pwr.limitationsText}
                                </div>
                              )}
                              {pwrMods.length > 0 && (
                                <div className={`flex flex-wrap gap-1 ${pwrModsActive ? '' : 'opacity-50 line-through'}`}>
                                  {pwrMods.map((m) => (
                                    <span
                                      key={m.id}
                                      className="px-1.5 py-0.5 border border-[var(--accent)]/40 bg-[var(--bg-surface)] text-[var(--ink-main)] font-mono-num text-[10px]"
                                    >
                                      {formatTraitModChip(m, { attrs: derived.effectiveAttrs, powerEffectivePow: pwr.powerLevel })}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {pwr.notes && (
                                <div className="text-[var(--ink-muted)] italic">{pwr.notes}</div>
                              )}
                            </div>
                          ) : (
                            <PowerBuilderPanel
                              key={pwr.id}
                              mode="dossier-live"
                              characterPow={derived.effectiveAttrs.POW}
                              characterAttrs={derived.effectiveAttrs}
                              sheetSkillOptions={sheetSkillOptions}
                              editingEntry={pwr}
                              isCloudSignedIn={Boolean(user)}
                              onLiveChange={handleLiveUpdateCharacterPower}
                              onOpenAttachModal={() => setPowerModModalId(pwr.id)}
                              onSaveToLibrary={
                                onSavePowerBuild
                                  ? (inp, res, mode, target) =>
                                      void handleSavePowerVariantToLibrary(inp, res, mode, target)
                                  : undefined
                              }
                              onNotify={onNotify}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Import Pre-Made Templates from Standalone Powers Forge */}
          {!isLocked && (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-line)] pb-1.5">
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-[var(--ink-main)]">
                    Import from Powers Forge ({libraryPowerBuilds.length})
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Pre-made templates live in the Powers Forge. Importing copies one onto this character as an independent inherent power.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={powerLibSearch}
                    onChange={(e) => setPowerLibSearch(e.target.value)}
                    placeholder="Filter Forge templates..."
                    className="px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)] w-48"
                  />
                  {onOpenPowersForge && (
                    <button
                      type="button"
                      onClick={onOpenPowersForge}
                      className="px-2.5 py-1 text-xs border border-[var(--border-strong)] bg-[var(--bg-well)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                    >
                      Powers Forge ↗
                    </button>
                  )}
                </div>
              </div>

              {filteredLibraryPowers.length === 0 ? (
                <div className="p-3 text-center text-xs text-[var(--ink-muted)] border border-dashed border-[var(--border-line)]">
                  {libraryPowerBuilds.length === 0
                    ? 'No saved templates in the Powers Forge yet. Open the Powers Forge tab at the top to design reusable powers.'
                    : 'No Forge templates match that search.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {filteredLibraryPowers.map((b) => {
                    const parsed = normalizePowerInput((b.payload || {}) as Partial<PowerBuilderInput>);
                    const calc = calcCorpsPower(parsed);
                    return (
                      <div
                        key={`${b.storage}-${b.id}`}
                        className="border border-[var(--border-line)] bg-[var(--bg-well)] p-2 flex flex-col justify-between gap-1.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[var(--ink-main)] truncate">{b.name}</span>
                            <span className="text-[10px] font-mono-num text-[var(--accent)] shrink-0">
                              {calc.finalApCost > 0 ? `${calc.finalApCost}AP/` : ''}{calc.finalSpCost}SP
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-num text-[var(--ink-muted)]">
                            {calc.typeDef.shortLabel} ·{' '}
                            {calc.aptitudeOnly ? `${calc.attrLabel} Apt ${calc.effectivePow}` : `Eff. ${calc.attrLabel} ${calc.effectivePow}`}
                            {parsed.rulesMode === 'expansion' ? ' · Expanded' : ''}
                          </div>
                          <div className="text-[11px] text-[var(--ink-main)] truncate">{calc.effectSummary}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddLibraryPowerCopy(b)}
                          className="w-full py-1 px-2 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Import to Character
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── SUB-TAB 4: CORPS RAW FIELD RULES CALCULATORS ── */}
      {subTab === 'calculators' && (
        <FieldCalculatorsPanel
          character={character}
          derived={derived}
          inputs={calcInputs}
          setInputs={setCalcInputs}
          results={calcResults}
        />
      )}

      {/* ── SUB-TAB 5: CORPS QUICK REFERENCE & HAZARDS COMPENDIUM ── */}
      {subTab === 'reference' && (
        <ReferenceCompendiumPanel
          mode="reference"
          character={character}
          derived={derived}
          onAddCompanion={addCompanion}
        />
      )}

      {/* ── SUB-TAB 7: SAVED CHARACTERS ROSTER & TEMPLATES ── */}
      {subTab === 'roster' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-w-0 max-w-full">
          <div className="lg:col-span-4 min-w-0 max-w-full border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2">
            <h2 className="text-sm font-bold text-[var(--ink-main)] pb-1.5 border-b border-[var(--border-line)]">
              Start From Template
            </h2>
            {CHARACTER_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2.5">
                <div className="text-xs font-bold text-[var(--ink-main)]">{tpl.label}</div>
                <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{tpl.desc}</p>
                <button
                  type="button"
                  onClick={() => {
                    onNewCharacter(tpl.build());
                    setSubTab('sheet');
                  }}
                  className="mt-2 px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                >
                  Load Clean Sheet
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-8 min-w-0 max-w-full border border-[var(--border-line)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-line)]">
              <h2 className="text-sm font-bold text-[var(--ink-main)]">
                Saved Character Dossiers ({filteredRosterChars.length}
                {rosterFolderFilter !== 'all' ? ` / ${savedCharacters.length}` : ''})
              </h2>
              <button
                type="button"
                onClick={() =>
                  onOpenShareCharacterModal({
                    scope: rosterFolderFilter !== 'all' ? 'folder' : 'all',
                    folder: rosterFolderFilter !== 'all' ? rosterFolderFilter : undefined,
                  })
                }
                className="px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
              >
                {rosterFolderFilter !== 'all'
                  ? `Share Folder "${rosterFolderFilter}"`
                  : 'Share Roster / Folder'}
              </button>
            </div>

            {/* Roster Folders Filter & Add / Edit / Delete Bar */}
            <div className="space-y-2 border border-[var(--border-line)] bg-[var(--bg-well)] p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Folders ({existingCharFolders.length})
                </span>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCreateRosterFolder();
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    maxLength={48}
                    placeholder="New folder name..."
                    value={newFolderDraft}
                    onChange={(e) => setNewFolderDraft(e.target.value)}
                    className="w-36 sm:w-44 px-2 py-1 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer hover:opacity-90"
                  >
                    <FolderPlus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                </form>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRosterFolderFilter('all')}
                  className={`px-2 py-1 border cursor-pointer ${
                    rosterFolderFilter === 'all'
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  All Folders ({savedCharacters.length})
                </button>
                {existingCharFolders.map((folder) => {
                  const count = savedCharacters.filter(
                    (c) => sanitizeCharFolder(c.folder) === folder
                  ).length;
                  const isRenaming = renamingFolder === folder;
                  return (
                    <div
                      key={folder}
                      className={`inline-flex items-center border ${
                        rosterFolderFilter === folder
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)]'
                      }`}
                    >
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleRenameRosterFolder(folder, renameFolderDraft);
                          }}
                          className="inline-flex items-center gap-1 px-1 py-0.5 bg-[var(--bg-surface)] text-[var(--ink-main)]"
                        >
                          <input
                            type="text"
                            autoFocus
                            maxLength={48}
                            value={renameFolderDraft}
                            onChange={(e) => setRenameFolderDraft(e.target.value)}
                            className="w-28 px-1 py-0.5 text-[11px] border border-[var(--accent)] bg-[var(--bg-canvas)] focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--accent)] text-[var(--accent-fg)] cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolder(null);
                              setRenameFolderDraft('');
                            }}
                            className="px-1 py-0.5 text-[10px] text-[var(--ink-muted)] cursor-pointer"
                          >
                            ×
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setRosterFolderFilter(folder)}
                            className="px-2 py-1 cursor-pointer"
                          >
                            {folder} ({count})
                          </button>
                          {folder !== 'General' && (
                            <div className="inline-flex items-center border-l border-[var(--border-line)]/60 pr-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingFolder(folder);
                                  setRenameFolderDraft(folder);
                                }}
                                title={`Rename folder "${folder}"`}
                                className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
                              >
                                <Pencil className="w-2.5 h-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteRosterFolder(folder)}
                                title={`Delete folder "${folder}" (characters move to General)`}
                                className="p-1 opacity-75 hover:opacity-100 hover:text-[var(--danger)] cursor-pointer"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {filteredRosterChars.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
                {savedCharacters.length === 0
                  ? 'No saved characters yet. Use "Save Local" or "Save Cloud" in the top bar.'
                  : 'No characters in this folder yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredRosterChars.map((rec) => {
                  const recKey = `${rec.storage}:${rec.id}`;
                  const isActive = rec.id === activeRecordId && rec.storage === activeRecordStorage;
                  const confirming = confirmDelKey === recKey;
                  const folderName = sanitizeCharFolder(rec.folder);
                  const privacy = sanitizePresencePrivacy(rec.presencePrivacy);
                  const thumb = rosterThumbByKey[recKey] || '';
                  const initials = (rec.name || 'OP')
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('');
                  return (
                    <div
                      key={recKey}
                      onDoubleClick={() => {
                        onLoadCharacter(rec);
                        setSubTab('sheet');
                      }}
                      title="Double-click to open character sheet"
                      className={`border p-2.5 flex items-center gap-2.5 cursor-pointer hover:border-[var(--accent)] transition-colors ${
                        isActive
                          ? 'border-2 border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-line)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={rec.name || 'Character portrait'}
                          className="w-14 h-14 object-contain bg-[var(--bg-well)] border border-[var(--border-line)] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 bg-[var(--bg-well)] border border-[var(--border-line)] flex items-center justify-center font-mono-num text-sm font-bold text-[var(--ink-muted)] shrink-0">
                          {initials || 'OP'}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[var(--ink-main)] truncate">
                            {rec.name || 'Unnamed Operative'}
                          </span>
                          <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                            {folderName}
                          </span>
                          {privacy !== 'public' && (
                            <span className="text-[10px] font-mono-num px-1 py-0.5 border border-[var(--border-line)] text-[var(--ink-muted)]">
                              {privacy === 'hidden' ? 'Private' : 'View Only'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                          {rec.occupation || 'No occupation'} · Age {rec.age} ·{' '}
                          <span className="uppercase font-mono-num">{rec.storage}</span>
                        </div>
                      </div>
                      <div className="ml-auto flex flex-wrap items-center justify-end gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadCharacter(rec);
                            setSubTab('sheet');
                          }}
                          className="px-2.5 py-1 min-h-[30px] text-[11px] font-semibold bg-[var(--accent-sec)] text-white cursor-pointer"
                        >
                          Open
                        </button>
                        {rec.storage === 'local' && user && (
                          <button
                            type="button"
                            disabled={savingBusy}
                            onClick={() => onSyncCharToCloud(rec)}
                            title="Upload this local dossier to Cloud Firestore"
                            className="px-2 py-1 min-h-[30px] text-[11px] border border-[var(--accent)] text-[var(--accent)] cursor-pointer hover:bg-[var(--accent-soft)] disabled:opacity-40"
                          >
                            Sync → Cloud
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (!confirming) {
                              setConfirmDelKey(recKey);
                              return;
                            }
                            setConfirmDelKey(null);
                            void onDeleteCharacter(rec);
                          }}
                          className={`px-2 py-1 min-h-[30px] text-[11px] border cursor-pointer transition-colors ${
                            confirming
                              ? 'border-[var(--danger)] bg-[var(--danger)] text-white font-semibold'
                              : 'border-[var(--border-line)] text-[var(--danger)] hover:border-[var(--danger)]'
                          }`}
                        >
                          {confirming ? 'Confirm?' : 'Del'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CORPS DICE & TEST ROLLER MODAL ── */}
      <ItemSizeCalcModal
        open={newItemSizeCalcOpen}
        onClose={() => setNewItemSizeCalcOpen(false)}
        initialMassKg={newItemMass}
        itemLabel={newItemName.trim() || 'New Custom Item'}
        onApplySize={(res) => {
          setNewItemSize(res.size);
        }}
      />

      <DiceRollerModal
        open={diceModalOpen}
        onClose={() => setDiceModalOpen(false)}
        character={character}
        initialRequest={dicePreset}
        canShareToParty={Boolean(activePartyCode && onShareRollToParty)}
        onShareRollToParty={onShareRollToParty}
        onRollCompleted={(rec) => {
          onLogActivity?.(
            'dice',
            `${rec.characterName} rolled ${rec.label}`,
            rec.detail
          );
        }}
      />

      {/* ── CUSTOM ATTACK / STAT FORMULA CALCULATOR MODAL ── */}
      {(() => {
        if (!formulaModalTarget) return null;
        const defaultPunch: AttackFormulaConfig = {
          label: 'Punch Dmg',
          baseMode: 'attr',
          attr: 'STR',
          flatBase: 0,
          preAdd: 0,
          op: 'divide',
          factor: 4,
          roundMode: 'nearest',
          postAdd: 0,
          unit: 'DV',
        };
        const defaultKick: AttackFormulaConfig = {
          label: 'Kick Dmg',
          baseMode: 'attr',
          attr: 'STR',
          flatBase: 0,
          preAdd: 0,
          op: 'divide',
          factor: 3,
          roundMode: 'nearest',
          postAdd: 0,
          unit: 'DV',
        };
        const isPunch = formulaModalTarget.kind === 'punch';
        const isKick = formulaModalTarget.kind === 'kick';
        const isItem = formulaModalTarget.kind === 'item';
        const customIdx = formulaModalTarget.kind === 'custom' ? formulaModalTarget.idx : -1;
        const targetItem = isItem
          ? character.equipment.find((it) => it.id === formulaModalTarget.itemId) || null
          : null;
        if (isItem && !targetItem) return null;
        const itemDvInfo = targetItem ? computeItemTotalDv(targetItem, derived) : null;

        const initialCfg: AttackFormulaConfig = isPunch
          ? {
              ...(character.punchFormula || defaultPunch),
              label: character.punchDisplayName ?? character.punchFormula?.label ?? 'Punch Dmg',
            }
          : isKick
            ? {
                ...(character.kickFormula || defaultKick),
                label: character.kickDisplayName ?? character.kickFormula?.label ?? 'Kick Dmg',
              }
            : isItem && targetItem && itemDvInfo
              ? {
                  ...(targetItem.dvFormula || itemDvInfo.defaultFormula),
                  label: targetItem.attackDisplayName ?? targetItem.dvFormula?.label ?? targetItem.name,
                }
              : character.customStatFormulas?.[customIdx] || {
                  label: character.customStats[customIdx] || 'Custom Attack',
                  baseMode: 'attr',
                  attr: 'STR',
                  flatBase: 0,
                  preAdd: 0,
                  op: 'divide',
                  factor: 4,
                  roundMode: 'nearest',
                  postAdd: 0,
                  unit: 'DV',
                };
        return (
          <AttackFormulaModal
            open
            title={
              isPunch
                ? 'Customize Punch Damage Formula & Name'
                : isKick
                  ? 'Customize Kick Damage Formula & Name'
                  : isItem && targetItem
                    ? `Customize Total DV — ${targetItem.name}`
                    : `Formula Calculator — ${character.customStats[customIdx] || `Custom Stat #${customIdx + 1}`}`
            }
            subtitle={
              isPunch || isKick
                ? 'Customize unarmed formula and optional cosmetic display name while keeping Martial Arts bonus.'
                : isItem && targetItem
                  ? `Customize total DV damage & display name for ${targetItem.name} (leaves item stats & Forge untouched).`
                  : 'Live-calculated stat/attack value & cosmetic display name for this Custom Stat row.'
            }
            initialConfig={initialCfg}
            defaultConfig={
              isPunch
                ? defaultPunch
                : isKick
                  ? defaultKick
                  : isItem && itemDvInfo
                    ? itemDvInfo.defaultFormula
                    : undefined
            }
            attrs={derived.effectiveAttrs}
            punchDvBase={derived.punchDamage}
            autoPreBonus={
              isPunch ? derived.punchSkillEffective : isKick ? derived.kickSkillEffective : 0
            }
            autoPreBonusLabel={
              isPunch ? 'Martial Arts / Punch' : isKick ? 'Martial Arts / Kick' : undefined
            }
            allowLabelEdit={true}
            onSave={(cfg) => {
              if (isPunch) {
                const cleanName = cfg.label?.trim();
                setCharacter((prev) => ({
                  ...prev,
                  punchFormula: cfg,
                  punchDisplayName: cleanName && cleanName !== 'Punch Dmg' ? cleanName : undefined,
                }));
              } else if (isKick) {
                const cleanName = cfg.label?.trim();
                setCharacter((prev) => ({
                  ...prev,
                  kickFormula: cfg,
                  kickDisplayName: cleanName && cleanName !== 'Kick Dmg' ? cleanName : undefined,
                }));
              } else if (isItem && targetItem) {
                const cleanName = cfg.label?.trim();
                setCharacter((prev) => ({
                  ...prev,
                  equipment: prev.equipment.map((it) =>
                    it.id === targetItem.id
                      ? {
                          ...it,
                          dvFormula: cfg,
                          attackDisplayName: cleanName && cleanName !== it.name ? cleanName : undefined,
                        }
                      : it
                  ),
                }));
              } else if (customIdx >= 0) {
                setCharacter((prev) => {
                  const nextStats = [...prev.customStats];
                  if (cfg.label && !nextStats[customIdx]?.trim()) {
                    nextStats[customIdx] = cfg.label;
                  }
                  const nextFormulas: (AttackFormulaConfig | null)[] = Array.isArray(prev.customStatFormulas)
                    ? [...prev.customStatFormulas]
                    : nextStats.map(() => null);
                  while (nextFormulas.length <= customIdx) nextFormulas.push(null);
                  nextFormulas[customIdx] = cfg;
                  return {
                    ...prev,
                    customStats: nextStats,
                    customStatFormulas: nextFormulas,
                  };
                });
              }
              setFormulaModalTarget(null);
            }}
            onResetToDefault={
              isPunch
                ? () => {
                    setCharacter((prev) => ({
                      ...prev,
                      punchFormula: undefined,
                      punchDisplayName: undefined,
                    }));
                    setFormulaModalTarget(null);
                  }
                : isKick
                  ? () => {
                      setCharacter((prev) => ({
                        ...prev,
                        kickFormula: undefined,
                        kickDisplayName: undefined,
                      }));
                      setFormulaModalTarget(null);
                    }
                  : isItem && targetItem
                    ? () => {
                        setCharacter((prev) => ({
                          ...prev,
                          equipment: prev.equipment.map((it) =>
                            it.id === targetItem.id
                              ? { ...it, dvFormula: undefined, attackDisplayName: undefined }
                              : it
                          ),
                        }));
                        setFormulaModalTarget(null);
                      }
                    : customIdx >= 0
                      ? () => {
                          setCharacter((prev) => {
                            const nextFormulas: (AttackFormulaConfig | null)[] = Array.isArray(prev.customStatFormulas)
                              ? [...prev.customStatFormulas]
                              : prev.customStats.map(() => null);
                            if (customIdx < nextFormulas.length) nextFormulas[customIdx] = null;
                            return { ...prev, customStatFormulas: nextFormulas };
                          });
                          setFormulaModalTarget(null);
                        }
                      : undefined
            }
            onClose={() => setFormulaModalTarget(null)}
          />
        );
      })()}

      {/* ── ADVANTAGE / DISADVANTAGE STAT MODIFIER MODAL ── */}
      {(() => {
        if (!traitModModalId) return null;
        const targetTrait = character.advDisads.find((a) => a.id === traitModModalId) || null;
        if (!targetTrait) return null;
        const isDisad = targetTrait.ap < 0 || (targetTrait.ap === 0 && targetTrait.sp < 0);
        return (
          <TraitModifierModal
            open
            trait={targetTrait}
            kindLabel={isDisad ? 'Disadvantage' : 'Advantage'}
            charAttrs={derived.effectiveAttrs}
            onSave={(modifiers, highlightColor) => {
              updAdvDisad(targetTrait.id, { modifiers, highlightColor });
              setTraitModModalId(null);
            }}
            onClose={() => setTraitModModalId(null)}
          />
        );
      })()}

      {/* ── POWER STAT MODIFIER MODAL ── */}
      {(() => {
        if (!powerModModalId) return null;
        const targetPower = (character.powers || []).find((p) => p.id === powerModModalId) || null;
        if (!targetPower) return null;
        return (
          <TraitModifierModal
            open
            trait={{
              id: targetPower.id,
              name: targetPower.name,
              modifiers: Array.isArray(targetPower.statModifiers) ? targetPower.statModifiers : [],
              highlightColor: targetPower.highlightColor || '#6d28d9',
            }}
            kindLabel="Power"
            charAttrs={derived.effectiveAttrs}
            powerEffectivePow={targetPower.powerLevel}
            onSave={(rawMods, highlightColor) => {
              const cleanMods = Array.isArray(rawMods) ? rawMods : [];
              setCharacter((prev) => ({
                ...prev,
                powers: (prev.powers || []).map((p) => {
                  if (p.id !== targetPower.id) return p;
                  let nextPayloadJson = p.payloadJson;
                  if (p.payloadJson) {
                    try {
                      const parsed = JSON.parse(p.payloadJson) as Record<string, unknown>;
                      nextPayloadJson = JSON.stringify({
                        ...parsed,
                        statModifiers: cleanMods,
                        highlightColor,
                      });
                    } catch {
                      // leave payloadJson unchanged if malformed
                    }
                  }
                  return {
                    ...p,
                    statModifiers: cleanMods,
                    highlightColor,
                    modsActive: cleanMods.length > 0 ? (p.modsActive ?? true) : p.modsActive,
                    showOnMainSheet: p.showOnMainSheet !== false,
                    payloadJson: nextPayloadJson,
                  };
                }),
              }));
              setPowerModModalId(null);
            }}
            onClose={() => setPowerModModalId(null)}
          />
        );
      })()}

      {/* ── FULLSCREEN DISCORD-STYLE PORTRAIT GALLERY LIGHTBOX ── */}
      <PortraitLightboxModal
        open={lightboxIdx !== null}
        photos={character.photos}
        initialIndex={lightboxIdx ?? 0}
        characterName={character.name || 'Operative'}
        onClose={() => setLightboxIdx(null)}
        onSelectAsActive={
          !isLocked
            ? (idx) => {
                upd('activePhotoIdx', idx);
              }
            : undefined
        }
        onCopyPhoto={(ph, idx) => handleCopyPhoto(ph, idx)}
        onDownloadPhoto={(ph, idx) => handleDownloadPhoto(ph, idx)}
        onSharePhoto={(ph, idx) => handleSharePhoto(ph, idx)}
      />

      {/* ── FLOATING SHEET UPDATE TOAST (Bottom-Left, Zero Layout Shift) ── */}
      {activeSheetNotice && dismissedNotice !== activeSheetNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 left-4 z-50 max-w-[min(92vw,420px)] print:hidden flex items-start gap-2 px-3 py-2 border-2 shadow-lg bg-[var(--bg-surface)] text-xs font-mono-num ${
            !liveNotice && saveStatusIsError
              ? 'border-[var(--danger)] text-[var(--danger)]'
              : 'border-[var(--ok)] text-[var(--ink-main)]'
          }`}
        >
          {!liveNotice && saveStatusIsError ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--danger)]" />
          ) : (
            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--ok)]" />
          )}
          <span
            className={
              !liveNotice && saveStatusIsError
                ? 'font-semibold leading-snug'
                : 'text-[var(--ok)] font-medium leading-snug'
            }
          >
            {activeSheetNotice}
          </span>
          <button
            type="button"
            onClick={() => {
              if (liveNotice) setLiveNotice('');
              else setDismissedNotice(activeSheetNotice);
            }}
            aria-label="Dismiss notification"
            className="ml-1 p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-main)] shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {quickCheckReq && (
        <CorpsQuickCheckBar
          request={quickCheckReq}
          character={character}
          derived={derived}
          activeCombatant={activeSheetCombatant}
          liveTurnMods={liveCombatTurnMods}
          onActionRolled={() => {
            if (combatHudOpen) {
              setCombatTurnState((prev) => ({
                ...prev,
                actionsTaken: Math.min(8, prev.actionsTaken + 1),
                aimSeconds: 0,
              }));
            }
          }}
          onClose={() => setQuickCheckReq(null)}
          onConsumeWeaponAmmo={(itemId) => {
            if (isLocked) return;
            setCharacter((prev) => ({
              ...prev,
              equipment: prev.equipment.map((it) => {
                if (it.id !== itemId || !it.ammo?.enabled) return it;
                return {
                  ...it,
                  ammo: {
                    ...it.ammo,
                    loaded: Math.max(0, (it.ammo.loaded || 0) - 1),
                  },
                };
              }),
            }));
          }}
          onShareRollToParty={
            onShareRollToParty
              ? async (summaryText) => {
                  await onShareRollToParty(summaryText, {
                    id: `qc_${Date.now()}`,
                    timestampMs: Date.now(),
                    characterName: character.name || 'Character',
                    label: quickCheckReq.label,
                    formula: '1d10 CORPS',
                    rolls: [],
                    modifier: 0,
                    total: 0,
                    outcome: 'flat',
                    detail: summaryText,
                  });
                }
              : undefined
          }
          onNotify={onNotify}
        />
      )}
      {!combatHudOpen && !quickCheckReq && (
        <button
          type="button"
          onClick={() => setCombatHudOpen(true)}
          className="fixed bottom-4 right-4 z-[65] lg:hidden min-h-[48px] px-4 py-2.5 inline-flex items-center gap-2 font-bold text-sm bg-[var(--accent)] text-[var(--accent-fg)] shadow-xl border-2 border-[var(--bg-surface)] cursor-pointer active:scale-95 transition-transform"
          aria-label="Open Combat HUD"
        >
          <Swords className="w-4 h-4" />
          <span>Combat HUD</span>
        </button>
      )}
      <MobileCombatHudDrawer
        open={combatHudOpen}
        onClose={() => setCombatHudOpen(false)}
        character={character}
        derived={derived}
        isLocked={isLocked}
        turnState={combatTurnState}
        onUpdateTurnState={setCombatTurnState}
        onUpdateCharacter={setCharacter}
        onOpenQuickCheck={(req) => setQuickCheckReq(req)}
        onNotify={onNotify}
      />
    </div>
  );
};

const EquipmentItemCard: React.FC<{
  item: CharEquipmentItem;
  derived?: CharDerived;
  allItems: CharEquipmentItem[];
  allBuilds: SavedBuild[];
  linkedVehicles?: CharLinkedVehicle[];
  carriedByNames?: string[];
  locked?: boolean;
  readOnly?: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onSetReadiness: (next: EquipReadiness) => void;
  onUpdate: (patch: Partial<CharEquipmentItem>) => void;
  onRemove: () => void;
}> = ({
  item,
  derived,
  allItems,
  allBuilds,
  linkedVehicles = [],
  carriedByNames,
  locked = false,
  readOnly = false,
  onDragStart,
  onDragEnd,
  onSetReadiness,
  onUpdate,
  onRemove,
}) => {
  const [editingStats, setEditingStats] = useState(false);
  const [sizeCalcOpen, setSizeCalcOpen] = useState(false);
  const soakVal = resolveArmorSoak(item);
  const btVal = item.bt ?? 0;
  const abSk = Math.max(0, item.ablationSoak || 0);
  const abBt = Math.max(0, item.ablationBt || 0);
  const effSoakVal = Math.max(0, soakVal - abSk);
  const effBtVal = Math.max(0, btVal - abBt);
  const resolvedImage =
    item.imageData || (item.sourceBuildId ? allBuilds.find((b) => b.id === item.sourceBuildId)?.imageData || '' : '');

  const readiness = resolveItemReadiness(item);
  const effStowed = isItemEffectivelyStowed(item, allItems);

  // Prevent selecting self or any descendant container as parent (cycle-safe)
  const isDescendant = (candidateId: string): boolean => {
    let cur = allItems.find((x) => x.id === candidateId);
    const seen = new Set<string>();
    while (cur && cur.containerId && !seen.has(cur.id)) {
      seen.add(cur.id);
      if (cur.containerId === item.id) return true;
      cur = allItems.find((x) => x.id === cur?.containerId);
    }
    return false;
  };
  const availableContainers = allItems.filter(
    (c) => c.isContainer && c.id !== item.id && !isDescendant(c.id)
  );
  const containedItems = item.isContainer
    ? allItems.filter((x) => x.containerId === item.id)
    : [];
  const contentsMassKg = item.isContainer
    ? Math.round(calcContainerContentsMassKg(item.id, allItems) * 100) / 100
    : 0;
  const contentsSize = item.isContainer
    ? calcContainerContentsSize(item.id, allItems)
    : 0;
  const volOverloaded = Boolean(
    item.isContainer && item.containerCapacitySize && contentsSize > item.containerCapacitySize
  );
  const kgOverloaded = Boolean(
    item.isContainer && item.containerCapacityKg && contentsMassKg > item.containerCapacityKg
  );
  const parentContainer = item.containerId
    ? allItems.find((c) => c.id === item.containerId)
    : null;

  const statBadges: string[] = [];
  if (item.isShield && item.shieldBlockBonus) statBadges.push(`+${item.shieldBlockBonus} Block/Parry`);
  if (item.dvSummary || item.dvFormula) {
    const resolvedDv = derived ? computeItemTotalDv(item, derived).totalText : '';
    const dvBadge = resolvedDv || formatWeaponDvStat(item.dvSummary) || item.dvSummary;
    if (dvBadge) statBadges.push(dvBadge);
  }
  if (item.rm !== undefined) statBadges.push(`RM ${item.rm}`);
  if (item.initSummary) statBadges.push(`Init ${item.initSummary}`);
  else if (item.initMod !== 0) statBadges.push(`Init ${signed(item.initMod)}`);
  if (item.rof) statBadges.push(`ROF ${item.rof}`);
  if (item.clip) statBadges.push(`Clip ${item.clip}`);
  if (item.weaponAv && item.weaponAv > 0) statBadges.push(`${item.isShield ? 'Shield' : 'Item'} AV ${item.weaponAv}`);
  if (item.meleeLength !== undefined) statBadges.push(`Len ${item.meleeLength}`);
  if (item.meleeHands) statBadges.push(item.meleeHands);
  if (item.meleeSkillMod !== undefined && item.meleeSkillMod !== 0) {
    statBadges.push(`Skill ${signed(item.meleeSkillMod)}`);
  }
  if (item.damageType) statBadges.push(item.damageType);

  const isWearableArmorOrClothing =
    !item.isShield &&
    (soakVal > 0 ||
      btVal > 0 ||
      Boolean(item.clothingLayer) ||
      Boolean(item.winterClothing) ||
      ['head', 'torso', 'arms', 'legs', 'full_suit'].includes(item.slot) ||
      Boolean(item.locArmor && Object.keys(item.locArmor).length > 0) ||
      Boolean(item.coveredLimbs && item.coveredLimbs.length > 0));
  const coveredLimbsList = isWearableArmorOrClothing ? getItemCoveredLimbs(item) : [];
  const coveredLimbsLabel = isWearableArmorOrClothing ? formatLimbCoverageLabel(coveredLimbsList) : '';

  const applyCoveredLimbs = (nextLimbs: Exclude<HitLocKey, 'wholeBody'>[]) => {
    const nextLocArmor: Partial<Record<HitLocKey, { soak: number; bt: number }>> = {};
    for (const k of nextLimbs) {
      const existing = item.locArmor?.[k];
      if (existing && (existing.soak > 0 || existing.bt > 0)) {
        nextLocArmor[k] = { soak: existing.soak, bt: existing.bt };
      } else if (soakVal > 0 || btVal > 0) {
        nextLocArmor[k] = { soak: soakVal, bt: btVal };
      }
    }
    const all7 = (BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[]).every((k) => nextLimbs.includes(k));
    if (all7 && Object.keys(nextLocArmor).length === 7) {
      nextLocArmor.wholeBody = {
        soak: Math.min(...nextLimbs.map((k) => nextLocArmor[k]!.soak)),
        bt: Math.min(...nextLimbs.map((k) => nextLocArmor[k]!.bt)),
      };
    }
    onUpdate({
      coveredLimbs: nextLimbs,
      locArmor: Object.keys(nextLocArmor).length > 0 ? nextLocArmor : undefined,
    });
  };

  const locZoneSummary =
    item.locArmor && Object.keys(item.locArmor).length > 0
      ? Object.entries(item.locArmor)
          .filter(([k]) => k !== 'wholeBody')
          .map(([k, v]) => `${BODY_LIMB_SHORT_LABELS[k as Exclude<HitLocKey, 'wholeBody'>] || k}:${v?.soak ?? 0}/${v?.bt ?? 0}`)
          .join(' ')
      : '';

  return (
    <div
      draggable={!locked}
      onDragStart={locked ? undefined : onDragStart}
      onDragEnd={locked ? undefined : onDragEnd}
      className={`border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5 ${
        locked ? '' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        {resolvedImage ? (
          <img
            src={resolvedImage}
            alt={item.name}
            className="w-11 h-11 object-contain bg-[var(--bg-well)] border border-[var(--border-line)] shrink-0"
          />
        ) : (
          <div className="w-11 h-11 border border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-center text-[10px] font-mono-num text-[var(--ink-muted)] shrink-0">
            {item.isContainer ? (
              <Backpack className="w-4 h-4 text-[var(--accent-sec)]" />
            ) : soakVal > 0 || btVal > 0 ? (
              `${soakVal}/${btVal}`
            ) : (
              `Sz ${item.size}`
            )}
          </div>
        )}

        <div className="flex-1 min-w-[140px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-[var(--ink-main)] truncate">{item.name}</span>
            {carriedByNames && carriedByNames.length > 0 && (() => {
              const tip = `This item is being carried by ${carriedByNames.join(', ')}.`;
              return (
                <span
                  title={tip}
                  aria-label={tip}
                  className="group relative inline-flex items-center justify-center px-1 py-0.5 border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shrink-0 cursor-help"
                >
                  <Hand className="w-3.5 h-3.5" />
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-40 whitespace-nowrap px-2 py-1 text-[10.5px] font-medium bg-[var(--ink-main)] text-[var(--bg-surface)] border border-[var(--border-strong)] shadow-lg">
                    {tip}
                  </span>
                </span>
              );
            })()}
            {(() => {
              const resolvedTl =
                item.tl ??
                item.sourceBuildSnapshot?.tl ??
                (item.sourceBuildId ? allBuilds.find((b) => b.id === item.sourceBuildId)?.tl : undefined) ??
                (item.sourceCategory?.startsWith('core:')
                  ? CORPS_CORE_ITEMS.find((ci) => ci.name === item.name)?.tl
                  : undefined);
              if (resolvedTl === undefined || resolvedTl === '') return null;
              return (
                <span className="text-[10px] font-mono-num px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)] font-semibold">
                  TL {resolvedTl}
                </span>
              );
            })()}
            {item.isContainer && (
              <span
                className={`text-[10px] font-mono-num px-1 border font-semibold ${
                  volOverloaded || kgOverloaded
                    ? 'border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)]'
                    : 'border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] text-[var(--accent-sec)]'
                }`}
              >
                Container ({containedItems.length} · Vol {contentsSize}
                {item.containerCapacitySize ? `/${item.containerCapacitySize}` : ''} Sz · +{contentsMassKg}kg)
                {volOverloaded ? ' · OVERLOADED' : ''}
              </span>
            )}
            {parentContainer && (
              <span className="text-[10px] font-mono-num px-1 border border-[var(--border-line)] bg-[var(--bg-well)] text-[var(--ink-muted)]">
                In {parentContainer.name}
                {effStowed && readiness !== 'stowed' ? ' (Stowed)' : ''}
              </span>
            )}
            {(soakVal > 0 || btVal > 0) && (
              <span
                className={`text-[10px] font-mono-num px-1 border font-semibold ${
                  abSk > 0 || abBt > 0
                    ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--accent-sec)] text-[var(--accent-sec)]'
                }`}
                title={locZoneSummary || 'Body Armor Soak / Blunt Trauma'}
              >
                AV {effSoakVal}/{effBtVal}
                {(abSk > 0 || abBt > 0) && ` (base ${soakVal}/${btVal})`}
                {item.hardened ? 'H' : ''}
                {coveredLimbsLabel ? ` · ${coveredLimbsLabel}` : ''}
              </span>
            )}
            {item.dropped && (
              <span className="text-[10px] font-mono-num px-1 border border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                DROPPED
              </span>
            )}
            {item.stowedInVehicleId && (
              <span className="text-[10px] font-mono-num px-1 border border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-semibold">
                In {linkedVehicles.find((v) => v.id === item.stowedInVehicleId)?.name || 'Vehicle'}
              </span>
            )}
            {item.winterClothing && (
              <span className="text-[10px] font-mono-num px-1 border border-[var(--accent)] text-[var(--accent)] font-semibold">
                Winter{item.winterTl ? ` TL${item.winterTl}` : ''}
              </span>
            )}
          </div>
          <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
            {item.massKg}kg
            {item.isContainer && contentsMassKg > 0
              ? ` (+${contentsMassKg}kg contents = ${Math.round((item.massKg + contentsMassKg) * 100) / 100}kg)`
              : ''}{' '}
            · Sz {item.size} · {item.costCr.toLocaleString()}Cr
            {item.monthlyCostCr && item.monthlyCostCr > 0
              ? ` + ${item.monthlyCostCr.toLocaleString()}Cr/mo`
              : ''}
          </div>
          {statBadges.length > 0 && (
            <div className="text-[10px] font-mono-num text-[var(--accent)] leading-snug">
              {statBadges.join(' · ')}
            </div>
          )}
          {!statBadges.length && item.summaryText && (
            <div className="text-[10px] font-mono-num text-[var(--ink-muted)] truncate">{item.summaryText}</div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* 3-State Readiness Control: Drawn / Carried / Stowed (owners may still toggle while sheet is locked) */}
          <div className="inline-flex border border-[var(--border-line)] text-[10.5px]">
            {(
              [
                ['drawn', 'Drawn', Hand],
                ['carried', 'Carried', null],
                ['stowed', 'Stowed', null],
              ] as const
            ).map(([mode, lbl, Icon]) => (
              <button
                key={mode}
                type="button"
                disabled={readOnly}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!readOnly) onSetReadiness(mode);
                }}
                className={`inline-flex items-center gap-0.5 px-1.5 py-1 border-r last:border-r-0 border-[var(--border-line)] font-semibold ${
                  readOnly ? 'cursor-default opacity-80' : 'cursor-pointer'
                } ${
                  readiness === mode
                    ? mode === 'drawn'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : mode === 'carried'
                        ? 'bg-[var(--accent-sec)] text-white'
                        : 'bg-[var(--bg-well)] text-[var(--ink-main)]'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                }`}
              >
                {Icon && <Icon className="w-2.5 h-2.5" />}
                <span>{lbl}</span>
              </button>
            ))}
          </div>
          {/* 1-Click Drop / Pick Up Toggle */}
          {!readOnly && (
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({ dropped: !item.dropped, stowedInVehicleId: null });
              }}
              title={item.dropped ? 'Pick up dropped item' : 'Drop item on ground (immediately removes carried mass)'}
              className={`px-1.5 py-1 text-[10px] font-semibold border cursor-pointer ${
                item.dropped
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
              }`}
            >
              {item.dropped ? 'Pick Up' : 'Drop'}
            </button>
          )}
          {/* Armor Ablation Controls (-Sk / -BT / Repair) */}
          {!locked && (soakVal > 0 || btVal > 0) && (
            <div className="inline-flex items-center border border-[var(--border-line)] text-[10px] font-mono-num">
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate({ ablationSoak: abSk + 1 });
                }}
                title="Ablate 1 point of armor Soak from incoming hits"
                className="px-1.5 py-1 border-r border-[var(--border-line)] bg-[var(--bg-surface)] text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 cursor-pointer font-semibold"
              >
                -Sk
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate({ ablationBt: abBt + 1 });
                }}
                title="Ablate 1 point of armor Blunt Trauma (BT)"
                className="px-1.5 py-1 border-r border-[var(--border-line)] bg-[var(--bg-surface)] text-red-600 dark:text-red-400 hover:bg-red-500/15 cursor-pointer font-semibold"
              >
                -BT
              </button>
              {(abSk > 0 || abBt > 0) && (
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdate({ ablationSoak: 0, ablationBt: 0 });
                  }}
                  title="Repair all armor ablation"
                  className="px-1.5 py-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer font-semibold"
                >
                  Fix
                </button>
              )}
            </div>
          )}
          {/* Vehicle Cargo Selector */}
          {!locked && linkedVehicles.length > 0 && (
            <select
              value={item.stowedInVehicleId || ''}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) =>
                onUpdate({
                  stowedInVehicleId: e.target.value || null,
                  dropped: false,
                })
              }
              title="Stow this item inside a linked Vehicle / Mount / Drone (removes from personal encumbrance)"
              className="px-1.5 py-1 text-[10px] bg-[var(--bg-surface)] border border-[var(--border-line)] max-w-[120px]"
            >
              <option value="">On Person</option>
              {linkedVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  In: {v.name}
                </option>
              ))}
            </select>
          )}
          {!locked && (
            <>
              <select
                value={item.slot}
                onChange={(e) => {
                  const slot = e.target.value as EquipSlot;
                  onUpdate({
                    slot,
                    equipped: slot !== 'stowed',
                    readiness:
                      slot === 'stowed'
                        ? 'stowed'
                        : slot === 'weapon_hand'
                          ? 'drawn'
                          : 'carried',
                  });
                }}
                className="px-1.5 py-1 text-[10.5px] bg-[var(--bg-surface)] border border-[var(--border-line)]"
              >
                {Object.entries(EQUIP_SLOT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingStats((v) => !v);
                }}
                title="Edit this character's item Size & statistics (does not modify Forge or pre-made items)"
                className={`inline-flex items-center gap-1 px-2 py-1 min-h-[30px] text-[10.5px] font-semibold border cursor-pointer ${
                  editingStats
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span>Stats</span>
              </button>
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${item.name}`}
                title="Remove item"
                className="px-2 py-1 min-h-[30px] text-[11px] border border-[var(--border-line)] text-[var(--danger)] cursor-pointer hover:border-[var(--danger)]"
              >
                ×
              </button>
            </>
          )}
        </div>
      </div>

      {/* Per-Character Isolated Item Stats & Size Editor */}
      {!locked && editingStats && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="border border-[var(--accent)] bg-[var(--bg-surface)] p-2.5 space-y-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1 border-b border-[var(--border-line)]">
            <span className="font-bold text-[var(--accent)]">
              Edit Character Item Stats &amp; Size
            </span>
            <span className="text-[10px] text-[var(--ink-muted)]">
              Changes apply ONLY to this character&apos;s copy (Forge &amp; Core items remain untouched)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="col-span-2 space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Item Name</span>
              <input
                type="text"
                value={item.name}
                onChange={(e) => onUpdate({ name: e.target.value })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-semibold"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)] flex items-center justify-between gap-1">
                <span>Size</span>
                <button
                  type="button"
                  onClick={() => setSizeCalcOpen(true)}
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  title="Calculate CORPS Size"
                >
                  <Calculator className="w-2.5 h-2.5" /> Calc
                </button>
              </span>
              <BufferedNumInput
                value={item.size}
                min={0}
                fallback={0}
                onChange={(v) => onUpdate({ size: Math.max(0, v) })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Mass (kg)</span>
              <BufferedNumInput
                value={item.massKg}
                min={0}
                allowFloat
                fallback={0}
                onChange={(v) => onUpdate({ massKg: Math.max(0, v) })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>

            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">DV Summary</span>
              <input
                type="text"
                value={item.dvSummary || ''}
                placeholder="e.g. DV 6 or 5/2"
                onChange={(e) => onUpdate({ dvSummary: e.target.value })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Range Mod (RM)</span>
              <BufferedNumInput
                value={item.rm ?? 0}
                fallback={0}
                onChange={(v) => onUpdate({ rm: v === 0 ? undefined : v })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">CORPS Init Mod</span>
              <BufferedNumInput
                value={item.initMod}
                fallback={0}
                onChange={(v) => onUpdate({ initMod: v })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">ROF</span>
              <input
                type="text"
                value={item.rof || ''}
                placeholder="e.g. 3/10"
                onChange={(e) => onUpdate({ rof: e.target.value })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>

            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Clip / Mag</span>
              <input
                type="text"
                value={item.clip || ''}
                placeholder="e.g. 15"
                onChange={(e) => onUpdate({ clip: e.target.value })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Item / Shield AV</span>
              <BufferedNumInput
                value={item.weaponAv ?? 0}
                min={0}
                fallback={0}
                onChange={(v) => onUpdate({ weaponAv: v > 0 ? v : undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Melee Length</span>
              <BufferedNumInput
                value={item.meleeLength ?? 0}
                min={0}
                fallback={0}
                onChange={(v) => onUpdate({ meleeLength: v > 0 ? v : undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Hands / Type</span>
              <input
                type="text"
                value={item.meleeHands || ''}
                placeholder="e.g. 1H / 2H"
                onChange={(e) => onUpdate({ meleeHands: e.target.value || undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>

            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Melee Skill Mod</span>
              <BufferedNumInput
                value={item.meleeSkillMod ?? 0}
                fallback={0}
                onChange={(v) => onUpdate({ meleeSkillMod: v !== 0 ? v : undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Damage Type</span>
              <input
                type="text"
                value={item.damageType || ''}
                placeholder="e.g. Ballistic, Slash"
                onChange={(e) => onUpdate({ damageType: e.target.value || undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)]"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Cost (Cr)</span>
              <BufferedNumInput
                value={item.costCr}
                min={0}
                fallback={0}
                onChange={(v) => onUpdate({ costCr: Math.max(0, v) })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-[var(--ink-muted)]">Upkeep (Cr/mo)</span>
              <BufferedNumInput
                value={item.monthlyCostCr ?? 0}
                min={0}
                fallback={0}
                onChange={(v) => onUpdate({ monthlyCostCr: v > 0 ? v : undefined })}
                className="w-full px-1.5 py-1 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--border-line)]">
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(item.hardened)}
                onChange={(e) => onUpdate({ hardened: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>Hardened Armor (H)</span>
            </label>
            <label className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(item.isShield)}
                onChange={(e) => onUpdate({ isShield: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              <span>Shield</span>
            </label>
            {item.isShield && (
              <label className="inline-flex items-center gap-1">
                <span className="text-[var(--ink-muted)]">Block/Parry Bonus:</span>
                <BufferedNumInput
                  value={item.shieldBlockBonus ?? 0}
                  min={0}
                  fallback={0}
                  onChange={(v) => onUpdate({ shieldBlockBonus: v })}
                  className="w-12 px-1 py-0.5 bg-[var(--bg-canvas)] border border-[var(--border-line)] font-mono-num text-center"
                />
              </label>
            )}
          </div>
        </div>
      )}

      <ItemSizeCalcModal
        open={sizeCalcOpen}
        onClose={() => setSizeCalcOpen(false)}
        initialTab={
          item.isContainer
            ? 'container'
            : item.isShield
              ? 'shield'
              : item.dvSummary
                ? 'weapon'
                : soakVal > 0 || btVal > 0 || item.clothingLayer || item.winterClothing
                  ? 'armor'
                  : 'gear'
        }
        initialMassKg={item.massKg}
        itemLabel={item.name}
        onApplySize={(res) => {
          onUpdate({
            size: res.size,
            ...(item.isContainer && res.internalCapacitySize !== undefined
              ? { containerCapacitySize: res.internalCapacitySize }
              : {}),
          });
        }}
      />

      {/* Container / Backpack & Placement Row */}
      {!locked && (
      <div className="pt-1 border-t border-[var(--border-line)] flex flex-wrap items-center gap-2.5 text-[11px]">
        <label className="inline-flex items-center gap-1 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(item.isContainer)}
            onChange={(e) => onUpdate({ isContainer: e.target.checked })}
            className="accent-[var(--accent-sec)]"
          />
          <Backpack className="w-3 h-3 text-[var(--accent-sec)]" />
          <span className="text-[var(--ink-muted)] font-medium">Container / Backpack</span>
        </label>
        {item.isContainer && (
          <>
            <label className="inline-flex items-center gap-1" title="Max volume capacity in CORPS Size units (sum of Size of items inside; 0 = unlimited)">
              <span className="text-[var(--ink-muted)]">Vol Cap:</span>
              <BufferedNumInput
                value={item.containerCapacitySize ?? 0}
                min={0}
                allowFloat
                fallback={0}
                onChange={(v) => onUpdate({ containerCapacitySize: v > 0 ? v : undefined })}
                className="w-12 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
              />
              <span className="text-[var(--ink-muted)]">Sz</span>
            </label>
            <label className="inline-flex items-center gap-1" title="Optional max mass capacity in kg (0 = unlimited)">
              <span className="text-[var(--ink-muted)]">Mass Cap:</span>
              <BufferedNumInput
                value={item.containerCapacityKg ?? 0}
                min={0}
                allowFloat
                fallback={0}
                onChange={(v) => onUpdate({ containerCapacityKg: v > 0 ? v : undefined })}
                className="w-12 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-right"
              />
              <span className="text-[var(--ink-muted)]">kg</span>
            </label>
          </>
        )}
        {availableContainers.length > 0 && (
          <label className="inline-flex items-center gap-1">
            <span className="text-[var(--ink-muted)]">Inside:</span>
            <select
              value={item.containerId || ''}
              onChange={(e) => {
                const cid = e.target.value || undefined;
                onUpdate({
                  containerId: cid,
                  ...(cid && readiness === 'drawn' ? { readiness: 'carried', slot: 'carried' } : {}),
                });
              }}
              className="px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px]"
            >
              <option value="">— Loose (Not in container) —</option>
              {availableContainers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({resolveItemReadiness(c) === 'stowed' ? 'Stowed' : 'Carried'})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      )}

      {item.isContainer && (containedItems.length > 0 || Boolean(item.containerCapacitySize)) && (
        <div
          className={`pl-2.5 border-l-2 text-[10.5px] space-y-1 ${
            volOverloaded || kgOverloaded
              ? 'border-[var(--danger)] text-[var(--danger)]'
              : 'border-[var(--accent-sec)] text-[var(--ink-muted)]'
          }`}
        >
          <div className="font-semibold text-[var(--ink-main)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Inside {item.name} ({containedItems.length} item{containedItems.length === 1 ? '' : 's'})
            </span>
            <span className={`font-mono-num ${volOverloaded ? 'text-[var(--danger)] font-bold' : 'text-[var(--accent-sec)]'}`}>
              Volume: {contentsSize}
              {item.containerCapacitySize ? ` / ${item.containerCapacitySize} Size` : ' Size'}
            </span>
            <span className={`font-mono-num ${kgOverloaded ? 'text-[var(--danger)] font-bold' : ''}`}>
              Mass: {contentsMassKg}kg{item.containerCapacityKg ? ` / ${item.containerCapacityKg}kg` : ''}
            </span>
          </div>
          {volOverloaded && item.containerCapacitySize && (
            <div className="px-2 py-1 border border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)] font-semibold text-[10.5px]">
              OVERLOADED by +{Math.round((contentsSize - item.containerCapacitySize) * 10) / 10} Size — remove items or pack into a larger container.
            </div>
          )}
          {kgOverloaded && item.containerCapacityKg && (
            <div className="px-2 py-1 border border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)] font-semibold text-[10.5px]">
              OVER WEIGHT CAP by +{Math.round((contentsMassKg - item.containerCapacityKg) * 100) / 100} kg.
            </div>
          )}
          {containedItems.length > 0 && (
            <div className="flex flex-wrap gap-1 text-[var(--ink-muted)]">
              {containedItems.map((ci) => (
                <span
                  key={ci.id}
                  className="px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-well)] font-mono-num"
                >
                  {ci.name} (Sz {ci.size} · {Math.round(calcItemTotalMassKg(ci) * 100) / 100}kg)
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Granular Per-Limb Armor / Clothing Coverage Toggles (feeds Hit Locations & Felt Temperature) */}
      {!locked && isWearableArmorOrClothing && (
        <div className="pt-1 border-t border-[var(--border-line)] flex flex-wrap items-center gap-1 text-[10.5px]">
          <span className="text-[var(--ink-muted)] font-semibold mr-0.5" title="Select exact limbs covered by this armor/clothing (factors into Hit Locations and Felt Temperature)">
            Limbs:
          </span>
          {(BODY_LIMB_KEYS as Exclude<HitLocKey, 'wholeBody'>[]).map((lk) => {
            const on = coveredLimbsList.includes(lk);
            return (
              <button
                key={lk}
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const next = on
                    ? coveredLimbsList.filter((x) => x !== lk)
                    : [...coveredLimbsList, lk];
                  applyCoveredLimbs(next);
                }}
                className={`px-1.5 py-0.5 border font-mono-num cursor-pointer ${
                  on
                    ? 'border-[var(--accent-sec)] bg-[var(--accent-sec)] text-white font-semibold'
                    : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--accent-sec)]'
                }`}
              >
                {BODY_LIMB_SHORT_LABELS[lk]}
              </button>
            );
          })}
          <span className="text-[var(--border-strong)] mx-0.5">|</span>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              applyCoveredLimbs(['head', 'torso', 'abdomen', 'lArm', 'rArm', 'lLeg', 'rLeg']);
            }}
            className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer text-[9.5px]"
          >
            All
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              applyCoveredLimbs(['torso', 'abdomen', 'lArm', 'rArm', 'lLeg', 'rLeg']);
            }}
            className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer text-[9.5px]"
          >
            −Head
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              applyCoveredLimbs(['lArm']);
            }}
            className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer text-[9.5px]"
          >
            L.Arm
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              applyCoveredLimbs(['rArm']);
            }}
            className="px-1 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)] cursor-pointer text-[9.5px]"
          >
            R.Arm
          </button>
        </div>
      )}

      {/* Funding Source (Goods / Bank / Loan Multi-Pool Split) + Monthly Upkeep + Food/Combat stats */}
      {!locked && (
      <div className="space-y-1.5 text-[11px]">
        <MultiPoolFundingBar
          asset={item}
          locked={locked}
          onUpdate={(patch) => onUpdate(patch)}
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
        {/^food:/i.test(item.name) && (() => {
          const cleanName = item.name.replace(/\s*\[(Cheap|Luxury)\]\s*$/i, '').trim();
          const baseCr = /fixed at home/i.test(cleanName)
            ? 150
            : /1[×x]\/week/i.test(cleanName)
              ? 200
              : /2[×x]\/week/i.test(cleanName)
                ? 250
                : /1[×x]\/day/i.test(cleanName)
                  ? 400
                  : /all the time/i.test(cleanName)
                    ? 750
                    : Math.max(0, item.monthlyCostCr ?? 0);
          const curCr = item.monthlyCostCr ?? 0;
          const activeTier =
            curCr === Math.round(baseCr * 0.75)
              ? 'cheap'
              : curCr === Math.round(baseCr * 2.0)
                ? 'lux'
                : curCr === baseCr
                  ? 'avg'
                  : '';
          return (
            <div
              className="inline-flex items-center border border-[var(--border-line)] text-[10px]"
              title="CORPS p. 29 Food Quality modifier (Cheap ×0.75, Average ×1.0, Luxury ×2.0)"
            >
              {(
                [
                  ['cheap', 'Cheap ×0.75', 0.75, 'Cheap'],
                  ['avg', 'Avg ×1', 1.0, ''],
                  ['lux', 'Luxury ×2', 2.0, 'Luxury'],
                ] as const
              ).map(([tid, lbl, mult, tag]) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() =>
                    onUpdate({
                      name: tag ? `${cleanName} [${tag}]` : cleanName,
                      monthlyCostCr: Math.round(baseCr * mult),
                      chargeMonthlyTo: 'income',
                    })
                  }
                  className={`px-1.5 py-0.5 border-r last:border-r-0 border-[var(--border-line)] font-semibold cursor-pointer ${
                    activeTier === tid
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:text-[var(--ink-main)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          );
        })()}
        {(item.slot === 'weapon_hand' || Boolean(item.dvSummary)) && (
          <label className="flex items-center gap-1" title="Weapon Damage Value — supports dual notation like 5/4DV">
            <span className="text-[var(--ink-muted)]">DV</span>
            <input
              type="text"
              placeholder="e.g. 5/4DV"
              value={item.dvSummary || ''}
              onChange={(e) => onUpdate({ dvSummary: e.target.value })}
              className="w-20 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-[11px]"
            />
          </label>
        )}
        {(item.isShield || item.slot === 'weapon_hand') && (
          <label className="flex items-center gap-1" title="Shield Block / Parry bonus (adds to +Block when Drawn)">
            <input
              type="checkbox"
              checked={Boolean(item.isShield)}
              onChange={(e) =>
                onUpdate({
                  isShield: e.target.checked,
                  shieldBlockBonus: e.target.checked ? item.shieldBlockBonus || 2 : undefined,
                })
              }
              className="accent-[var(--accent-sec)]"
            />
            <span className="text-[var(--ink-muted)]">Shield</span>
            {item.isShield && (
              <>
                <span className="text-[var(--ink-muted)]">+Blk</span>
                <BufferedNumInput
                  value={item.shieldBlockBonus ?? 0}
                  min={0}
                  fallback={0}
                  onChange={(v) => onUpdate({ shieldBlockBonus: v })}
                  className="w-10 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-center"
                />
              </>
            )}
          </label>
        )}
        {!item.isShield && (
          <>
            <label className="flex items-center gap-1">
              <span className="text-[var(--ink-muted)]">Soak</span>
              <BufferedNumInput
                value={soakVal}
                min={0}
                fallback={0}
                onChange={(v) => {
                  const nextLoc = item.locArmor
                    ? Object.fromEntries(
                        Object.entries(item.locArmor).map(([k, z]) => [k, { soak: v, bt: z?.bt ?? btVal }])
                      )
                    : undefined;
                  onUpdate({ soak: v, av: v + btVal, ...(nextLoc ? { locArmor: nextLoc } : {}) });
                }}
                className="w-10 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-center"
              />
            </label>
            <label className="flex items-center gap-1">
              <span className="text-[var(--ink-muted)]">B.T.</span>
              <BufferedNumInput
                value={btVal}
                min={0}
                fallback={0}
                onChange={(v) => {
                  const nextLoc = item.locArmor
                    ? Object.fromEntries(
                        Object.entries(item.locArmor).map(([k, z]) => [k, { soak: z?.soak ?? soakVal, bt: v }])
                      )
                    : undefined;
                  onUpdate({ bt: v, av: soakVal + v, ...(nextLoc ? { locArmor: nextLoc } : {}) });
                }}
                className="w-10 px-1 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] font-mono-num text-center"
              />
            </label>
          </>
        )}
        </div>
      </div>
      )}

      {/* Editable Individual Item Notes */}
      {(!locked || Boolean(item.notes?.trim())) && (
        <div className="pt-1 border-t border-[var(--border-line)] flex items-center gap-1.5 text-[11px]">
          <span className="text-[var(--ink-muted)] font-medium shrink-0">Notes:</span>
          {locked ? (
            <span className="text-[11px] text-[var(--ink-main)]">{item.notes}</span>
          ) : (
            <input
              type="text"
              value={item.notes || ''}
              placeholder="Add or edit notes for this item..."
              onChange={(e) => onUpdate({ notes: e.target.value })}
              className="flex-1 min-w-0 px-1.5 py-0.5 bg-[var(--bg-surface)] border border-[var(--border-line)] text-[11px] text-[var(--ink-main)]"
            />
          )}
        </div>
      )}

      {/* Individual Bullet, Magazine & Spare Mag Tracker */}
      {!readOnly && (
        <AmmoTrackerBar
          item={item}
          onUpdateAmmo={(ammo) => onUpdate({ ammo })}
        />
      )}
    </div>
  );
};
