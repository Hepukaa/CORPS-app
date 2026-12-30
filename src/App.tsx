import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Check,
  RotateCcw,
  Sun,
  Moon,
  Info,
  SlidersHorizontal,
  Table2,
  Save,
  MapPin,
  Cloud,
  Type,
  GraduationCap,
  Layers,
  Monitor,
  Plus,
  Trash2,
  EyeOff,
  Radio,
  Calculator,
  Sparkles,
  Menu,
  Shield,
  User as UserIcon,
  AlertTriangle,
  HardDrive,
  LogOut,
  Megaphone,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ACT_OPTS,
  ARCHAIC_OPTS,
  ConventionalInput,
  DEFAULT_CONV,
  DEFAULT_ENERGY,
  DEFAULT_MELEE,
  DEFAULT_REVERSE,
  DEFAULT_SPECIAL,
  DISPOSABLE_OPTS,
  EXT_CLIP_OPTS,
  EnergyInput,
  FUTURE_GOODIE_OPTS,
  IGNITION_OPTS,
  ILV,
  KO_OPTS,
  LW_OPTS,
  MLV,
  MNT,
  MeleeDamageModeType,
  MeleeInput,
  OVERP_OPTS,
  OutputRow,
  ReverseInput,
  SPEC,
  SZ_OPTS,
  SpecialInput,
  UNDERBARREL_OPTS,
  VISION_OPTS,
  calcConventional,
  calcEnergy,
  calcMelee,
  calcReverse,
  calcSpecial,
} from './engine/weaponMath';
import {
  ANTIGRAV_ALT_OPTS,
  CONTROL_QUAL_OPTS,
  ControlQualKey,
  CustomRoom,
  DEFAULT_VEHICLE,
  DRIVE_TYPES,
  DriveTypeKey,
  FUEL_TYPES,
  FuelTypeKey,
  MATERIAL_CLASSES,
  MEDIUM_OPTS,
  MaterialClassKey,
  MediumKey,
  PLANT_TIERS,
  PlantTierKey,
  RoomLayoutEntry,
  SEAL_OPTS,
  SEATING_GRADE_OPTS,
  SEAT_LAYOUT_OPTS,
  SLOPE_OPTS,
  SPECIAL_PLANT_OPTS,
  STANDARD_VDS_ROOMS,
  STREAMLINE_OPTS,
  SUSP_SHIFT_OPTS,
  SealKey,
  SeatLayoutKey,
  SeatingGradeKey,
  SpecialPlantKey,
  THROTTLE_OPTS,
  TOW_HITCH_OPTS,
  TURRET_OPTS,
  ThrottleKey,
  TowHitchKey,
  VDS_SHAPES,
  VEHICLE_PRESETS,
  VehicleInput,
  VehicleVisualConfig,
  VdsShapeKey,
  calcVehicle,
  reactionMaxFuelMult,
} from './engine/vehicleMath';
import {
  CharCompanion,
  CharEquipmentItem,
  CharLoanEntry,
  CharPhoto,
  CharPowerEntry,
  CorpsCharacter,
  HitLocKey,
  applyCorpsHitToLocation,
  calcCharacter,
  getHitLocImpMod,
  makeDefaultCharacter,
  normalizeTraitCostMod,
  parseToughnessAndPainTraits,
  resolveAgingConfig,
  resolveArmorSoak,
  sanitizeEquipmentAmmo,
} from './engine/characterMath';
import type { CorpsCombatSession } from './engine/corpsCombatEngine';
import {
  AI_COMP_PRESETS,
  ARMOR_PRESETS,
  ArmorInput,
  AttachedBug,
  BUILDING_PRESETS,
  BuildingInput,
  CRAFTING_PRESETS,
  ComputerAiInput,
  CraftingInput,
  DEFAULT_AI_COMP,
  DEFAULT_ARMOR,
  DEFAULT_BUILDING,
  DEFAULT_CRAFTING,
  DEFAULT_EXPLOSION,
  DEFAULT_POWER_PLANT,
  DEFAULT_TRAIN,
  DEFAULT_VEH_COMBAT,
  DEFAULT_VEH_WEAPON,
  EXPLOSION_PRESETS,
  ExplosionInput,
  POWER_PLANT_PRESETS,
  PowerPlantInput,
  SystemSubTab,
  TRAIN_PRESETS,
  TrainInput,
  VEH_COMBAT_PRESETS,
  VEH_WEAPON_PRESETS,
  VehicleCombatInput,
  VehicleWeaponInput,
  calcArmor,
  calcBuilding,
  calcComputerAi,
  calcCrafting,
  calcExplosion,
  calcPowerPlant,
  calcTrain,
  calcVehicleCombat,
  calcVehicleWeapon,
} from './engine/systemsMath';
import { WeaponVisual } from './components/WeaponVisual';
import { VehicleVisual } from './components/VehicleVisual';
import { BasicInfoPanel } from './components/BasicInfoPanel';
import {
  CheckField,
  CollapsibleGroup,
  CompactNumInput,
  GroupHeader,
  MiniNumField,
  NumField,
  SelField,
} from './components/FormFields';
import {
  ArmorForm,
  BuildingForm,
  ComputerAiForm,
  CraftingForm,
  ExplosionForm,
  PowerPlantForm,
  SYSTEM_SUB_TABS,
  TrainForm,
  VehicleCombatForm,
  VehicleWeaponForm,
} from './components/SystemsForm';
import { BugAttachmentPanel } from './components/BugAttachmentPanel';
import { BuildWizard, WizardCompletePayload } from './components/BuildWizard';
import { TemplatePickerModal } from './components/TemplatePickerModal';
import { ItemSizeCalcModal } from './components/ItemSizeCalcModal';
import { PowersForgeView } from './components/PowersForgeView';
import { ShareLibraryModal } from './components/ShareLibraryModal';
import { ShareCharacterModal } from './components/ShareCharacterModal';
import { ElectronAuthHandoff, ElectronAuthWaitModal } from './components/ElectronAuthHandoff';
import { BuildTemplate } from './data/templates';
import {
  formatCharacterDiscord,
  formatDebugSnapshot,
  formatExportText,
  formatRealisticPlainText,
} from './utils/formatters';
import { backdropDismissProps } from './utils/modalBackdrop';
import {
  User,
  cancelPendingElectronSignIn,
  consumeAuthRedirect,
  isElectronApp,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
  testConnection,
} from './lib/firebase';
import {
  BlockedUserRecord,
  BuildCategory,
  BuildSummary,
  CharShareCollection,
  CharShareScope,
  FriendRequestRecord,
  HexToken,
  LivePresenceEntry,
  NpcEncounterGroup,
  PartyActionRequest,
  PartyActivityLog,
  PartyActivityLogKind,
  PartyCarryRecord,
  PartyChatMessage,
  PartyCollection,
  PartyCombatTrackerState,
  PartyHandoutRecord,
  PartyInviteRecord,
  PartySplitPurchase,
  PartyStashItem,
  PresenceActivityState,
  SavedBuild,
  SavedCharacterRecord,
  SavedHexMap,
  SavedSubscription,
  SharedCharacterSnapshot,
  SharedCollection,
  UserProfileRecord,
  UserReadMarkers,
  addPartyActivityLog,
  charMatchesCharShare,
  clearCharSharePresence,
  clearPartyPresence,
  createCharShare,
  createPartyActionRequest,
  createSharedCollection,
  deleteCharShare,
  SavedEabaRecord,
  SavedSpaceTimeRecord,
  StoredCulturalLimitPack,
  StoredDutyPackage,
  deleteCloudBuild,
  deleteCloudCharacter,
  deleteCloudCulturalLimit,
  deleteCloudDutyPackage,
  deleteCloudMap,
  deleteCloudNpcEncounter,
  deleteCloudSkillTree,
  deleteCloudSpaceTimeChar,
  deleteLocalBuild,
  deleteLocalCharacter,
  deleteLocalCulturalLimit,
  deleteLocalDutyPackage,
  deleteLocalEabaChar,
  deleteLocalMap,
  deleteLocalNpcEncounter,
  deleteLocalSkillTree,
  deletePartyCarry,
  deletePartyCulturalLimit,
  deletePartyDutyPackage,
  deletePartySkillTree,
  computeCloudRecordSig,
  deleteSharedCollection,
  findPartiesContainingCharacter,
  getCloudCharacterRecord,
  getPayloadSystem,
  listCloudBuilds,
  listCloudCharacters,
  listCloudCulturalLimits,
  listCloudDutyPackages,
  listCloudMaps,
  listCloudNpcEncounters,
  listCloudSkillTrees,
  listMyCharShares,
  listMyParties,
  listMyShares,
  loadLocalBuilds,
  loadLocalCharacters,
  loadLocalCulturalLimits,
  loadLocalDutyPackages,
  loadLocalEabaChars,
  loadLocalSpaceTimeChars,
  loadLocalMaps,
  loadLocalNpcEncounters,
  loadLocalSkillTrees,
  loadLocalSubscriptions,
  makePartyCarryId,
  makeSafeId,
  normalizeCharShareCode,
  normalizePartyCode,
  normalizeShareCode,
  publishUserPublicKey,
  removeBuildFromMyShares,
  removeCharacterFromMySharesAndParties,
  removeUserSubscription,
  resyncCharShareItems,
  resyncShareItems,
  sanitizeCharFolder,
  sanitizePresencePrivacy,
  saveCloudBuild,
  saveCloudCharacter,
  saveCloudCulturalLimit,
  saveCloudDutyPackage,
  saveCloudEabaChar,
  saveCloudMap,
  saveCloudNpcEncounter,
  saveCloudSkillTree,
  saveCloudSpaceTimeChar,
  savePartyCombatState,
  saveUserReadMarkers,
  saveUserSubscription,
  sendPartyChatMessage,
  setPartyCampaignActive,
  toEabaRecordFromCloud,
  toSpaceTimeRecordFromCloud,
  upsertLocalEabaChar,
  subscribeCloudCharacters,
  subscribeMyDmThreads,
  subscribeToBlockedUsers,
  subscribeToFriendRequests,
  subscribeToMyProfile,
  subscribeToParty,
  subscribeToPartyActionRequests,
  subscribeToPartyActivityLogs,
  subscribeToPartyCarries,
  subscribeToPartyChat,
  subscribeToPartyCombatState,
  subscribeToPartyCulturalLimits,
  subscribeToPartyDutyPackages,
  subscribeToPartyHandouts,
  subscribeToPartyInvites,
  subscribeToPartySkillTrees,
  subscribeToPartySplitPurchases,
  subscribeToSingleSharedCharacter,
  subscribeToUserReadMarkers,
  subscribeUserSubscriptions,
  syncBuildToMyShares,
  syncCharacterToMySharesAndParties,
  updateCharShare,
  updatePartyActionRequest,
  updateSharedCollection,
  hydrateCharacterPayloadMedia,
  upsertCharSharePresence,
  upsertLocalBuild,
  upsertLocalCharacterAsync,
  upsertLocalCulturalLimit,
  upsertLocalDutyPackage,
  upsertLocalMap,
  upsertLocalNpcEncounter,
  upsertLocalSkillTree,
  upsertPartyCarry,
  upsertPartyCulturalLimit,
  upsertPartyDutyPackage,
  upsertPartyParticipant,
  upsertPartyPresence,
  upsertPartySharedFolder,
  upsertPartySkillTree,
} from './lib/storage';
import {
  CulturalLimitPack,
  DutyPackage,
  dutyPackageToAdvDisad,
} from './data/campaignRules';
import {
  CLOUD_MEDIA_PREFIX,
  IDB_MEDIA_PREFIX,
  isMediaPointer,
  isRenderableMediaUrl,
} from './lib/localMediaStore';
import { CustomSkillTree } from './data/corpsSkills';
import { playNotificationPing } from './lib/audioNotify';
import { getOrCreateLocalIdentity, isWebCryptoAvailable } from './lib/e2eCrypto';
import { SaveBuildModal } from './components/SaveBuildModal';
import { LibraryView } from './components/LibraryView';
import { HexMapView, buildToHexToken } from './components/HexMapView';
import { StartWindow } from './components/StartWindow';
import { CharacterSheetView } from './components/CharacterSheetView';
import { ReferenceCompendiumPanel } from './components/ReferenceCompendiumPanel';
import { SpaceTimeSheetView, SpaceTimeTabSession } from './components/SpaceTimeSheetView';
import { ConversionsView } from './components/ConversionsView';
import type { EabaCharacter } from './engine/eabaConverter';
import {
  SpaceTimeCharacter,
  STDamageClass,
  STImpairStatKey,
  STWalletTx,
  calcSpaceTimeCharacter,
  convertForgeBuildToTimeLords,
  convertSavedBuildToTimeLords,
  createBlankSpaceTimeCharacter,
  normalizeSpaceTimeCharacter,
} from './engine/spacetimeMath';
import {
  STHitSector,
  STSpecialAmmo,
  STWeaponEffect,
  advanceSpaceTimeGlobalTime,
  applySpaceTimeHitToCharacter,
  resolveIncomingHit,
  revertSpaceTimeHitEntry,
} from './engine/spacetimeRulesEngine';
import type { STPartyDamageRequestPayload } from './components/SpaceTimeDamageRecoveryPanel';
import { CharacterTabSession } from './components/CharacterSheetPopovers';
import {
  buildSyncedDiscordBuildsPayload,
  buildSyncedDiscordCharactersPayload,
} from './lib/discordFoundation';
import {
  deleteDiscordSyncedCharacter,
  loadUserDiscordConfig,
  saveDiscordChannelDefaults,
  saveDiscordLinkAndSyncCharacters,
  sanitizeCharDocId,
  type DiscordChannelDefaultInput,
} from './lib/discordLinkStore';
import { parseSharedCharacterPayload } from './components/LiveCharacterViewerModal';
import { CommsTab, DmPeerContact } from './components/DirectMessagesModal';
import { CampaignGmView } from './components/CampaignGmView';
import { RightWorkbenchSidebar, SidebarPanelId } from './components/RightWorkbenchSidebar';
import { CampaignLogWidget } from './components/CampaignLogWidget';
import { AccountProfileModal } from './components/AccountProfileModal';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { installGlobalOverlayScrollGuard } from './utils/scrollLock';
import { installPwaAutoUpdate } from './hooks/useAppUpdater';
import {
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_CLOUD_LIMITS,
  emptyAdminContext,
  evaluateCloudStorageStatus,
  formatTimeoutRemaining,
  getRestrictionSummaryLines,
  hasAnyActiveRestriction,
  isCloudUploadsBlocked,
  isDmsBlocked,
  isMessagesBlocked,
  isPartiesBlocked,
  isViewSheetsBlocked,
  listSystemAnnouncements,
  loadAnnouncementConfig,
  loadCloudLimitsConfig,
  loadMyAdminContext,
  loadMyRestriction,
  loadMyStorageUsage,
  saveUserStorageUsageSummary,
  subscribeActiveAnnouncements,
  subscribeLegacyAnnouncementConfig,
  syncMyDirectoryEntry,
  utf8Len,
  type AdminRoleContext,
  type AnnouncementConfig,
  type CloudLimitsConfig,
  type SystemAnnouncementRecord,
  type UserRestrictionRecord,
  type UserStorageUsageRecord,
} from './lib/adminStore';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { STForgeCatalogPanel } from './components/STForgeCatalogPanel';
import { G3WeaponForgePanel } from './components/G3WeaponForgePanel';
import { ForgeCopyModal, ForgeCopyOption } from './components/ForgeCopyModal';
import type { STSheetItemTarget } from './data/stForgeCatalog';

type TabKey =
  | 'conventional'
  | 'energy'
  | 'melee'
  | 'special'
  | 'vehicle'
  | 'systems'
  | 'reverse'
  | 'st_catalog'
  | 'g3_forge'
  | 'library';

const TABS: { key: TabKey; label: string; shortLabel?: string }[] = [
  { key: 'conventional', label: 'Conventional', shortLabel: 'Conv.' },
  { key: 'energy', label: 'Energy' },
  { key: 'melee', label: 'Melee' },
  { key: 'special', label: 'Special' },
  { key: 'vehicle', label: 'Vehicle VDS', shortLabel: 'Vehicle' },
  { key: 'systems', label: 'Systems & Tools', shortLabel: 'Systems' },
  { key: 'reverse', label: 'Reverse' },
  { key: 'st_catalog', label: 'ST / TL Catalog', shortLabel: 'Catalog' },
  { key: 'g3_forge', label: '3G3 Weapon Forge', shortLabel: '3G3' },
  { key: 'library', label: 'Library' },
];

const CONV_PRESETS: { name: string; input: ConventionalInput }[] = [
  { name: '9mm Pistol', input: DEFAULT_CONV },
  {
    name: '5.56 Rifle',
    input: { ...DEFAULT_CONV, tl: 11, d: 5.56, lw: 3, pm: 1.7, blPct: 0, bl: 45, act: 'AT+SA', rds: 30, sz: 0 },
  },
  {
    name: '.50 Sniper (+42% Bbl)',
    input: {
      ...DEFAULT_CONV,
      tl: 12,
      d: 12.7,
      lw: 3,
      pm: 15,
      blPct: 42,
      bl: 0,
      act: 'B',
      rds: 5,
      sz: 0,
      ml: 3,
      sc: 200,
      mbrake: true,
      bipod: true,
    },
  },
  {
    name: '9mm SMG (Stockless)',
    input: { ...DEFAULT_CONV, tl: 11, d: 9, lw: 2, pm: 0.45, blPct: 0, bl: 20, act: 'AT+SA', rds: 30, sz: 0, noStk: true },
  },
  {
    name: 'Flintlock Musket (TL6)',
    input: {
      ...DEFAULT_CONV,
      tl: 6,
      d: 17.5,
      lw: 1,
      sg: 11,
      ammo: 'loose',
      ign: 'F',
      pm: 6.5,
      bl: 105,
      act: 'SS',
      mag: 'none',
      rds: 1,
      sz: 0,
      smth: true,
      lowTechRel: true,
    },
  },
];

function getElectronAuthParams(): { sessionId: string; electronPort: number } | null {
  if (typeof window === 'undefined' || isElectronApp()) return null;
  const qs = new URLSearchParams(window.location.search);
  const rawSid = qs.get('electronAuth')?.trim() || '';
  if (!rawSid || !(rawSid === 'manual' || /^[a-zA-Z0-9_-]{12,128}$/.test(rawSid))) return null;
  const rawPort = qs.get('electronPort')?.trim() || '';
  let electronPort = 41735;
  if (/^\d{1,5}$/.test(rawPort)) {
    const parsed = Number.parseInt(rawPort, 10);
    if (parsed >= 1 && parsed <= 65535) electronPort = parsed;
  }
  return { sessionId: rawSid, electronPort };
}

export default function App() {
  const electronAuth = getElectronAuthParams();
  if (electronAuth) {
    return (
      <ElectronAuthHandoff
        sessionId={electronAuth.sessionId}
        electronPort={electronAuth.electronPort}
        mode="page"
      />
    );
  }
  return <WorkbenchApp />;
}

function WorkbenchApp() {
  const initialShareCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('share');
    const code = raw ? normalizeShareCode(raw) : '';
    return code || null;
  }, []);

  const initialCharShareCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('charShare');
    const code = raw ? normalizeCharShareCode(raw) : '';
    return code || null;
  }, []);

  const initialPartyCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('party');
    const code = raw ? normalizePartyCode(raw) : '';
    return code || null;
  }, []);

  const [workspaceMode, setWorkspaceMode] = useState<'start' | 'character' | 'spacetime' | 'forge' | 'powers' | 'conversions' | 'hexmap' | 'bestiary' | 'campaign'>(() =>
    initialPartyCode || initialCharShareCode ? 'campaign' : initialShareCode ? 'forge' : 'start'
  );
  const [stCharTabs, setStCharTabs] = useState<SpaceTimeTabSession[]>(() => {
    try {
      const rawTabs = localStorage.getItem('3g3_spacetime_tabs_v1');
      if (rawTabs) {
        const parsed = JSON.parse(rawTabs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((t: any) => ({
            tabId: typeof t?.tabId === 'string' && t.tabId ? t.tabId : makeSafeId('sttab'),
            character: normalizeSpaceTimeCharacter(t?.character || {}),
            recordId: typeof t?.recordId === 'string' ? t.recordId : null,
            storage: t?.storage === 'local' || t?.storage === 'cloud' ? t.storage : null,
            dirty: Boolean(t?.dirty),
            syncedUpdatedAtMs:
              Number.isFinite(Number(t?.syncedUpdatedAtMs)) && Number(t?.syncedUpdatedAtMs) > 0
                ? Number(t.syncedUpdatedAtMs)
                : undefined,
            cloudUpdateAvailable: null,
          }));
        }
      }
      const legacyRaw = localStorage.getItem('3g3_spacetime_active_char_v1');
      if (legacyRaw) {
        const ch = normalizeSpaceTimeCharacter(JSON.parse(legacyRaw));
        return [
          {
            tabId: makeSafeId('sttab'),
            character: ch,
            recordId: ch.id || null,
            storage: null,
            dirty: false,
            syncedUpdatedAtMs: undefined,
            cloudUpdateAvailable: null,
          },
        ];
      }
    } catch {
      // ignore storage errors
    }
    return [
      {
        tabId: makeSafeId('sttab'),
        character: createBlankSpaceTimeCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
        syncedUpdatedAtMs: undefined,
        cloudUpdateAvailable: null,
      },
    ];
  });
  const [activeStTabId, setActiveStTabId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('3g3_spacetime_active_tab_v1');
      if (saved && stCharTabs.some((t) => t.tabId === saved)) return saved;
    } catch {
      // ignore
    }
    return stCharTabs[0]?.tabId || '';
  });
  const activeStTab = useMemo(
    () => stCharTabs.find((t) => t.tabId === activeStTabId) || stCharTabs[0],
    [stCharTabs, activeStTabId]
  );
  const spaceTimeChar = activeStTab.character;
  const setSpaceTimeChar: React.Dispatch<React.SetStateAction<SpaceTimeCharacter>> = (updater) => {
    const targetId = activeStTab.tabId;
    setStCharTabs((prevTabs) =>
      prevTabs.map((t) => {
        if (t.tabId !== targetId) return t;
        const nextChar =
          typeof updater === 'function'
            ? (updater as (prev: SpaceTimeCharacter) => SpaceTimeCharacter)(t.character)
            : updater;
        if (nextChar === t.character) return t;
        const onlyPhotoViewChanged =
          (nextChar.photoViewMode !== t.character.photoViewMode ||
            nextChar.activePhotoIdx !== t.character.activePhotoIdx) &&
          JSON.stringify({
            ...nextChar,
            photoViewMode: t.character.photoViewMode,
            activePhotoIdx: t.character.activePhotoIdx,
          }) === JSON.stringify(t.character);
        return {
          ...t,
          character: nextChar,
          dirty: onlyPhotoViewChanged ? t.dirty : true,
        };
      })
    );
  };
  const openSpaceTimeInTab = (
    ch: SpaceTimeCharacter,
    recordId: string | null = null,
    storage: 'local' | 'cloud' | null = null,
    markDirty = false,
    syncedUpdatedAtMs?: number
  ) => {
    const norm = normalizeSpaceTimeCharacter(ch);
    const resolvedSyncedMs =
      storage === 'cloud'
        ? syncedUpdatedAtMs ??
          (recordId ? cloudSpaceTimeChars.find((c) => c.id === recordId)?.updatedAtMs : undefined)
        : undefined;
    if (recordId) {
      const existing = stCharTabs.find(
        (t) =>
          (t.recordId === recordId || (storage === 'cloud' && t.storage === null && t.character.id === recordId)) &&
          (t.storage === storage || (storage === 'cloud' && t.storage === null))
      );
      if (existing) {
        setStCharTabs((prev) =>
          prev.map((t) => {
            if (t.tabId !== existing.tabId) return t;
            if (!t.dirty) {
              const prevPhotosById = new Map(
                (t.character.photos || [])
                  .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
                  .map((p) => [p.id, p.imageData])
              );
              const mergedPhotos = (norm.photos || []).map((p) =>
                !isRenderableMediaUrl(p.imageData) && prevPhotosById.has(p.id)
                  ? { ...p, imageData: prevPhotosById.get(p.id)! }
                  : p
              );
              const nextIdx =
                mergedPhotos.length > 0
                  ? Math.min(t.character.activePhotoIdx || 0, mergedPhotos.length - 1)
                  : 0;
              return {
                ...t,
                recordId,
                storage,
                syncedUpdatedAtMs: resolvedSyncedMs ?? t.syncedUpdatedAtMs,
                cloudUpdateAvailable: null,
                character: {
                  ...norm,
                  photos: mergedPhotos,
                  photoViewMode: t.character.photoViewMode,
                  activePhotoIdx: nextIdx,
                },
              };
            }
            const incomingById = new Map(
              norm.photos
                .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
                .map((p) => [p.id, p.imageData])
            );
            if (incomingById.size === 0) return t;
            let changed = false;
            const patchedPhotos = (t.character.photos || []).map((p) => {
              if (!isRenderableMediaUrl(p.imageData) && incomingById.has(p.id)) {
                changed = true;
                return { ...p, imageData: incomingById.get(p.id)! };
              }
              return p;
            });
            return changed ? { ...t, character: { ...t.character, photos: patchedPhotos } } : t;
          })
        );
        setActiveStTabId(existing.tabId);
        return;
      }
    }
    const isSinglePristineBlank =
      stCharTabs.length === 1 &&
      !stCharTabs[0].dirty &&
      !stCharTabs[0].recordId &&
      stCharTabs[0].character.skills.length === 0 &&
      stCharTabs[0].character.traits.length === 0 &&
      (!stCharTabs[0].character.name.trim() || stCharTabs[0].character.name === 'New Operative');
    if (isSinglePristineBlank) {
      const tid = stCharTabs[0].tabId;
      setStCharTabs([
        {
          tabId: tid,
          character: norm,
          recordId,
          storage,
          dirty: markDirty,
          syncedUpdatedAtMs: resolvedSyncedMs,
          cloudUpdateAvailable: null,
        },
      ]);
      setActiveStTabId(tid);
      return;
    }
    const newTabId = makeSafeId('sttab');
    setStCharTabs((prev) => [
      ...prev,
      {
        tabId: newTabId,
        character: norm,
        recordId,
        storage,
        dirty: markDirty,
        syncedUpdatedAtMs: resolvedSyncedMs,
        cloudUpdateAvailable: null,
      },
    ]);
    setActiveStTabId(newTabId);
  };
  const handleNewStTab = () => {
    const newTabId = makeSafeId('sttab');
    setStCharTabs((prev) => [
      ...prev,
      {
        tabId: newTabId,
        character: createBlankSpaceTimeCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
      },
    ]);
    setActiveStTabId(newTabId);
    setStCloudSaveStatus('');
  };
  const handleCloseStTab = (tabId: string) => {
    setStCharTabs((prev) => {
      if (prev.length <= 1) {
        const freshId = makeSafeId('sttab');
        setActiveStTabId(freshId);
        return [
          {
            tabId: freshId,
            character: createBlankSpaceTimeCharacter(),
            recordId: null,
            storage: null,
            dirty: false,
          },
        ];
      }
      const idx = prev.findIndex((t) => t.tabId === tabId);
      const next = prev.filter((t) => t.tabId !== tabId);
      if (tabId === activeStTab.tabId && next.length > 0) {
        const fallback = next[Math.max(0, idx - 1)] || next[0];
        setActiveStTabId(fallback.tabId);
      }
      return next;
    });
  };
  const handleReorderStTabs = (fromTabId: string, toTabId: string, position: 'before' | 'after') => {
    setStCharTabs((prev) => {
      const fromIdx = prev.findIndex((t) => t.tabId === fromTabId);
      const toIdx = prev.findIndex((t) => t.tabId === toTabId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      const newTargetIdx = next.findIndex((t) => t.tabId === toTabId);
      if (newTargetIdx < 0) return prev;
      const insertAt = position === 'after' ? newTargetIdx + 1 : newTargetIdx;
      next.splice(insertAt, 0, moved);
      return next;
    });
  };
  useEffect(() => {
    try {
      const lightTabs = stCharTabs.map((t) => ({
        tabId: t.tabId,
        recordId: t.recordId,
        storage: t.storage,
        dirty: t.dirty,
        syncedUpdatedAtMs: t.syncedUpdatedAtMs,
        character: {
          ...t.character,
          photos: (t.character.photos || []).map((ph) => {
            if (ph.imageData.length <= 180000) return ph;
            if (t.storage === 'cloud' && t.recordId && ph.id) {
              return { ...ph, imageData: `${CLOUD_MEDIA_PREFIX}${ph.id}` };
            }
            return { ...ph, imageData: '' };
          }),
        },
      }));
      localStorage.setItem('3g3_spacetime_tabs_v1', JSON.stringify(lightTabs));
      localStorage.setItem('3g3_spacetime_active_tab_v1', activeStTab.tabId);
      localStorage.setItem('3g3_spacetime_active_char_v1', JSON.stringify(lightTabs.find((t) => t.tabId === activeStTab.tabId)?.character || lightTabs[0].character));
    } catch {
      // ignore storage quota errors on auto-draft
    }
  }, [stCharTabs, activeStTab.tabId]);
  const [tab, setTab] = useState<TabKey>(() => {
    if (initialShareCode) return 'library';
    try {
      const saved = localStorage.getItem('corps_forge_tab_v1') as TabKey | null;
      if (saved && TABS.some((t) => t.key === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'conventional';
  });
  const [lastCalcTab, setLastCalcTab] = useState<BuildCategory>('conventional');
  const [sysSub, setSysSub] = useState<SystemSubTab>(() => {
    try {
      const saved = localStorage.getItem('corps_forge_syssub_v1') as SystemSubTab | null;
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return 'armor';
  });
  const [mobilePane, setMobilePane] = useState<'params' | 'results'>('params');
  const mobileScrollRef = useRef<{ params: number; results: number }>({ params: 0, results: 0 });
  const isFirstPaneRender = useRef(true);

  useEffect(() => {
    try {
      localStorage.setItem('corps_forge_tab_v1', tab);
    } catch {
      // ignore
    }
  }, [tab]);

  useEffect(() => {
    try {
      localStorage.setItem('corps_forge_syssub_v1', sysSub);
    } catch {
      // ignore
    }
  }, [sysSub]);

  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });
  const [a11yLarge, setA11yLarge] = useState<boolean>(() => {
    try {
      return localStorage.getItem('3g3_a11y_large') === '1';
    } catch {
      return false;
    }
  });
  const [forgeCopyModalOpen, setForgeCopyModalOpen] = useState(false);
  const [forgeCopyOptionId, setForgeCopyOptionId] = useState<string>('code_full');
  const [resultDetailMode, setResultDetailMode] = useState<'detailed' | 'basic' | 'timelords'>('detailed');
  const [toast, setToast] = useState<string | null>(null);

  // Guided Build-from-Scratch Tutorial & Optional Templates state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardInitialTemplate, setWizardInitialTemplate] = useState<BuildTemplate | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [forgeSizeCalcOpen, setForgeSizeCalcOpen] = useState(false);
  const [loadedPowerBuild, setLoadedPowerBuild] = useState<SavedBuild | null>(null);

  // Firebase Auth + Local & Cloud Library + Characters + Live Campaign Shares + Parties State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [localBuilds, setLocalBuilds] = useState<SavedBuild[]>(() => loadLocalBuilds());
  const [cloudBuilds, setCloudBuilds] = useState<SavedBuild[]>([]);
  const [localMaps, setLocalMaps] = useState<SavedHexMap[]>(() => loadLocalMaps());
  const [cloudMaps, setCloudMaps] = useState<SavedHexMap[]>([]);
  const [myShares, setMyShares] = useState<SharedCollection[]>([]);
  const [myCharShares, setMyCharShares] = useState<CharShareCollection[]>([]);
  const [myParties, setMyParties] = useState<PartyCollection[]>([]);
  const [localSubscriptions, setLocalSubscriptions] = useState<SavedSubscription[]>(() =>
    loadLocalSubscriptions()
  );
  const [cloudSubscriptions, setCloudSubscriptions] = useState<SavedSubscription[]>([]);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareModalFolder, setShareModalFolder] = useState<string | undefined>(undefined);
  const [activeShareCode, setActiveShareCode] = useState<string | null>(initialShareCode);
  const [activeCharShareCode, setActiveCharShareCode] = useState<string | null>(initialCharShareCode);
  const [activePartyCode, setActivePartyCode] = useState<string | null>(() => {
    if (initialPartyCode) return initialPartyCode;
    try {
      const saved = localStorage.getItem('corps_active_party_code_v1');
      return saved ? normalizePartyCode(saved) || null : null;
    } catch {
      return null;
    }
  });
  const [deletedPartyCodes, setDeletedPartyCodes] = useState<string[]>([]);
  const [shareCharModalOpen, setShareCharModalOpen] = useState(false);
  const [shareCharModalScope, setShareCharModalScope] = useState<CharShareScope | undefined>(undefined);
  const [shareCharModalFolder, setShareCharModalFolder] = useState<string | undefined>(undefined);

  const [charTabs, setCharTabs] = useState<CharacterTabSession[]>(() => {
    const initialChar = makeDefaultCharacter();
    return [
      {
        tabId: makeSafeId('tab'),
        kind: 'own',
        character: initialChar,
        recordId: null,
        storage: null,
        dirty: false,
        locked: false,
      },
    ];
  });
  const [activeCharTabId, setActiveCharTabId] = useState<string>(() => charTabs[0]?.tabId || '');
  const activeCharTab = useMemo(
    () => charTabs.find((t) => t.tabId === activeCharTabId) || charTabs[0],
    [charTabs, activeCharTabId]
  );
  const character = activeCharTab.character;
  const activeCharRecordId = activeCharTab.kind === 'own' ? activeCharTab.recordId : null;
  const activeCharStorage = activeCharTab.kind === 'own' ? activeCharTab.storage : null;
  const isActiveSharedTab = activeCharTab.kind === 'shared';

  const lastLockWarnRef = useRef<number>(0);
  const warnSheetLocked = (isShared: boolean, charName?: string) => {
    const now = Date.now();
    if (now - lastLockWarnRef.current < 1500) return;
    lastLockWarnRef.current = now;
    const label = charName?.trim() ? `"${charName.trim()}"` : 'This character sheet';
    showToast(
      isShared
        ? `${label} is a shared read-only sheet — save a personal copy to make changes.`
        : `${label} is locked — click Unlock on the character sheet to make changes.`
    );
  };

  const setCharacter: React.Dispatch<React.SetStateAction<CorpsCharacter>> = (updater) => {
    const targetTabId = activeCharTab.tabId;
    let blockedInfo: { isShared: boolean; name: string } | null = null;
    setCharTabs((prevTabs) =>
      prevTabs.map((t) => {
        if (t.tabId !== targetTabId) return t;
        const nextChar =
          typeof updater === 'function'
            ? (updater as (prev: CorpsCharacter) => CorpsCharacter)(t.character)
            : updater;
        if (nextChar === t.character) return t;
        // View-only portrait carousel fields are always permitted even in locked/shared tabs
        const onlyPhotoViewChanged =
          (nextChar.photoViewMode !== t.character.photoViewMode ||
            nextChar.activePhotoIdx !== t.character.activePhotoIdx) &&
          JSON.stringify({ ...nextChar, photoViewMode: t.character.photoViewMode, activePhotoIdx: t.character.activePhotoIdx }) ===
            JSON.stringify(t.character);
        // Owners may Draw / Carry / Stow equipment (and adjust ammo) even while their own sheet is locked
        const onlyReadinessChanged =
          t.kind !== 'shared' &&
          nextChar.equipment !== t.character.equipment &&
          nextChar.equipment.length === t.character.equipment.length &&
          JSON.stringify({ ...nextChar, equipment: t.character.equipment }) === JSON.stringify(t.character) &&
          nextChar.equipment.every((it, idx) => {
            const orig = t.character.equipment[idx];
            if (!orig || it.id !== orig.id) return false;
            return (
              JSON.stringify({
                ...it,
                readiness: orig.readiness,
                equipped: orig.equipped,
                slot: orig.slot,
                containerId: orig.containerId,
                ammo: orig.ammo,
              }) === JSON.stringify(orig)
            );
          });
        if (t.kind === 'shared' || t.locked) {
          if (onlyPhotoViewChanged) {
            return {
              ...t,
              character: {
                ...t.character,
                photoViewMode: nextChar.photoViewMode,
                activePhotoIdx: nextChar.activePhotoIdx,
              },
            };
          }
          if (onlyReadinessChanged) {
            return {
              ...t,
              character: {
                ...t.character,
                equipment: nextChar.equipment,
              },
              dirty: true,
            };
          }
          blockedInfo = { isShared: t.kind === 'shared', name: t.character.name };
          return t;
        }
        return {
          ...t,
          character: nextChar,
          dirty: onlyPhotoViewChanged ? t.dirty : true,
        };
      })
    );
    queueMicrotask(() => {
      if (blockedInfo) warnSheetLocked(blockedInfo.isShared, blockedInfo.name);
    });
  };

  const [localChars, setLocalChars] = useState<SavedCharacterRecord[]>(() => loadLocalCharacters());
  const [cloudChars, setCloudChars] = useState<SavedCharacterRecord[]>([]);
  const [cloudSpaceTimeChars, setCloudSpaceTimeChars] = useState<(SavedSpaceTimeRecord & { storage: 'cloud' })[]>([]);
  const [stCloudSaving, setStCloudSaving] = useState(false);
  const [stCloudSaveStatus, setStCloudSaveStatus] = useState('');
  const [stCloudSaveError, setStCloudSaveError] = useState(false);
  const [localEabaChars, setLocalEabaChars] = useState<SavedEabaRecord[]>(() => loadLocalEabaChars());
  const [cloudEabaChars, setCloudEabaChars] = useState<SavedEabaRecord[]>([]);
  const [charSaving, setCharSaving] = useState(false);
  const [charSaveStatus, setCharSaveStatus] = useState('');
  const [charSaveError, setCharSaveError] = useState(false);

  const allEabaRecords = useMemo(() => {
    const map = new Map<string, SavedEabaRecord>();
    for (const c of cloudEabaChars) map.set(c.id, { ...c, storage: 'cloud' });
    for (const l of localEabaChars) {
      if (!map.has(l.id)) map.set(l.id, { ...l, storage: 'local' });
    }
    return [...map.values()].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [cloudEabaChars, localEabaChars]);
  const lastCharEditAtRef = useRef<number>(0);
  const suppressEditMarkRef = useRef<boolean>(true);
  const lastPresenceStateRef = useRef<PresenceActivityState | null>(null);
  const lastPresenceBeatAtRef = useRef<number>(0);
  const presenceClientIdRef = useRef<string>(
    (() => {
      try {
        const key = 'corps_presence_client_id_v1';
        let id = localStorage.getItem(key);
        if (!id) {
          id = `cid_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
          localStorage.setItem(key, id);
        }
        return id;
      } catch {
        return `cid_${Math.random().toString(36).slice(2, 10)}`;
      }
    })()
  );
  const presenceSessionIdRef = useRef<string>(
    (() => {
      try {
        const key = 'corps_presence_session_id_v1';
        let id = sessionStorage.getItem(key);
        if (!id) {
          id = `sid_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
          sessionStorage.setItem(key, id);
        }
        return id;
      } catch {
        return `sid_${Math.random().toString(36).slice(2, 10)}`;
      }
    })()
  );
  const [inspectedSharedChar, setInspectedSharedChar] = useState<{
    charId: string;
    ownerId: string;
    sourceType: 'party' | 'char_share';
  } | null>(null);
  const [dossierServerSummary, setDossierServerSummary] = useState<{
    targetCharId: string;
    accounts: Array<{
      uid: string;
      displayName: string;
      avatarUrl?: string;
      state?: string;
      sourceType?: string;
      updatedAtMs?: number;
    }>;
    guestCount: number;
    totalOtherViewers: number;
  } | null>(null);

  // Global Invisible Mode (hides Online / Viewing / Editing status across the whole app)
  const [globalInvisible, setGlobalInvisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem('corps_global_invisible_v1') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('corps_global_invisible_v1', globalInvisible ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [globalInvisible]);

  // Collapsible Right Workbench Sidebar (Party Quick Panel + E2E DMs + Party Chat + Requests)
  const headerRef = useRef<HTMLElement | null>(null);
  const [sidebarTopPx, setSidebarTopPx] = useState<number>(52);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarSticky, setSidebarSticky] = useState(false);
  const [sidebarWide, setSidebarWide] = useState(false);

  useLayoutEffect(() => {
    const updateTop = () => {
      const el = headerRef.current;
      if (!el) {
        setSidebarTopPx(0);
        return;
      }
      const rect = el.getBoundingClientRect();
      setSidebarTopPx(Math.max(0, Math.round(rect.bottom)));
    };
    updateTop();
    window.addEventListener('scroll', updateTop, { passive: true });
    window.addEventListener('resize', updateTop);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && headerRef.current) {
      ro = new ResizeObserver(updateTop);
      ro.observe(headerRef.current);
    }
    return () => {
      window.removeEventListener('scroll', updateTop);
      window.removeEventListener('resize', updateTop);
      ro?.disconnect();
    };
  }, [workspaceMode, tab]);
  const [sidebarPanel, setSidebarPanel] = useState<SidebarPanelId>(() => {
    try {
      const raw = localStorage.getItem('corps_sidebar_panel_v1') as SidebarPanelId | null;
      if (raw === 'party' || raw === 'dm' || raw === 'party_chat' || raw === 'requests') {
        return raw;
      }
    } catch {
      // ignore
    }
    return 'party';
  });
  const [dmInitialPeerUid, setDmInitialPeerUid] = useState<string | null>(null);
  const [dmExtraPeers, setDmExtraPeers] = useState<DmPeerContact[]>([]);

  // User Profile, Friends, Blocking, Direct Party Invites & Discord Modal state
  const [myProfile, setMyProfile] = useState<UserProfileRecord | null>(null);
  const [friendRequests, setFriendRequests] = useState<FriendRequestRecord[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [partyInvites, setPartyInvites] = useState<PartyInviteRecord[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [pendingSignOutAction, setPendingSignOutAction] = useState<'sign_out' | 'switch_account' | null>(null);
  const [myAdminCtx, setMyAdminCtx] = useState<AdminRoleContext>(() => emptyAdminContext());
  const [myRestriction, setMyRestriction] = useState<UserRestrictionRecord | null>(null);
  const [cloudLimits, setCloudLimits] = useState<CloudLimitsConfig>({ ...DEFAULT_CLOUD_LIMITS });
  const [announcement, setAnnouncement] = useState<AnnouncementConfig>({ ...DEFAULT_ANNOUNCEMENT });
  const [activeAnnouncements, setActiveAnnouncements] = useState<SystemAnnouncementRecord[]>([]);
  const [myStorageUsage, setMyStorageUsage] = useState<UserStorageUsageRecord | null>(null);
  const lastSyncedUsageSigRef = useRef<string>('');

  const visibleAnnouncements = useMemo<SystemAnnouncementRecord[]>(() => {
    const items = [...activeAnnouncements];
    if (announcement.enabled && (announcement.title.trim() || announcement.message.trim())) {
      items.push({
        id: 'legacy_banner',
        severity: announcement.severity,
        title: announcement.title.trim(),
        message: announcement.message.trim(),
        active: true,
        authorUid: announcement.updatedByUid || '',
        authorName: announcement.updatedByName || 'Staff',
        authorRole: 'Staff',
        createdAtMs: announcement.updatedAtMs || 0,
        updatedAtMs: announcement.updatedAtMs || 0,
      });
    }
    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [activeAnnouncements, announcement]);

  const liveCloudUsage = useMemo(() => {
    const charactersBytes =
      cloudChars.reduce((s, c) => s + utf8Len(JSON.stringify(c)), 0) +
      cloudSpaceTimeChars.reduce((s, c) => s + utf8Len(JSON.stringify(c)), 0) +
      cloudEabaChars.reduce((s, c) => s + utf8Len(JSON.stringify(c)), 0);
    const buildsBytes = cloudBuilds.reduce((s, b) => s + utf8Len(JSON.stringify(b)), 0);
    const mapsBytes = cloudMaps.reduce((s, m) => s + utf8Len(JSON.stringify(m)), 0);
    const docCount =
      cloudChars.length +
      cloudSpaceTimeChars.length +
      cloudEabaChars.length +
      cloudBuilds.length +
      cloudMaps.length;
    return {
      charactersBytes,
      buildsBytes,
      mapsBytes,
      totalBytes: charactersBytes + buildsBytes + mapsBytes,
      docCount,
    };
  }, [cloudChars, cloudSpaceTimeChars, cloudEabaChars, cloudBuilds, cloudMaps]);

  const cloudStorageEval = useMemo(
    () =>
      evaluateCloudStorageStatus(
        Math.max(liveCloudUsage.totalBytes, myStorageUsage?.totalBytes || 0),
        cloudLimits,
        myAdminCtx.isSuperAdmin ? null : myRestriction,
      ),
    [liveCloudUsage.totalBytes, myStorageUsage?.totalBytes, cloudLimits, myAdminCtx.isSuperAdmin, myRestriction],
  );

  const assertCanUploadToCloud = () => {
    if (myAdminCtx.isSuperAdmin) return;
    if (isCloudUploadsBlocked(myRestriction)) {
      throw new Error(
        'Cloud uploads are restricted on your account. Use Save Local — all offline tools keep working 100%.',
      );
    }
    if (cloudStorageEval.hardLocked) {
      throw new Error(
        `${cloudLimits.alertMessage || DEFAULT_CLOUD_LIMITS.alertMessage} (${cloudLimits.resetNote || 'Save Local keeps working 100%.'})`,
      );
    }
  };
  const [profileModalTab, setProfileModalTab] = useState<
    'profile' | 'friends' | 'requests' | 'discord' | 'blocked'
  >('profile');
  const [pendingDiscordLinkToken, setPendingDiscordLinkToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const token = (params.get('discordLink') || '').trim();
      return token || null;
    } catch {
      return null;
    }
  });
  const [cloudRosterReady, setCloudRosterReady] = useState(false);
  const [localStRevision, setLocalStRevision] = useState(0);

  useEffect(() => {
    if (!pendingDiscordLinkToken) return;
    setProfileModalTab('discord');
    setProfileModalOpen(true);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('discordLink')) {
        url.searchParams.delete('discordLink');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // ignore history errors
    }
  }, [pendingDiscordLinkToken]);

  useEffect(() => {
    try {
      localStorage.setItem('corps_sidebar_panel_v1', sidebarPanel);
    } catch {
      // ignore
    }
  }, [sidebarPanel]);

  // Active Party live meta, members, presence, carries, chat, activity logs & action requests
  const [activePartyMeta, setActivePartyMeta] = useState<PartyCollection | null>(null);
  const [activePartyName, setActivePartyName] = useState<string>('');
  const [activePartyMembers, setActivePartyMembers] = useState<SharedCharacterSnapshot[]>([]);
  const [activePartyPresence, setActivePartyPresence] = useState<LivePresenceEntry[]>([]);
  const [activePartyCarries, setActivePartyCarries] = useState<PartyCarryRecord[]>([]);
  const [activePartyStash, setActivePartyStash] = useState<PartyStashItem[]>([]);
  const [activePartySplitPurchases, setActivePartySplitPurchases] = useState<PartySplitPurchase[]>([]);
  const [activePartyChatMessages, setActivePartyChatMessages] = useState<PartyChatMessage[]>([]);
  const [activePartyActionRequests, setActivePartyActionRequests] = useState<PartyActionRequest[]>([]);
  const [activePartyActivityLogs, setActivePartyActivityLogs] = useState<PartyActivityLog[]>([]);
  const [activePartyCombatState, setActivePartyCombatState] = useState<PartyCombatTrackerState | null>(null);
  const [activePartyHandouts, setActivePartyHandouts] = useState<PartyHandoutRecord[]>([]);

  // Custom Skill Trees (Local + Cloud + Active Party)
  const [localSkillTrees, setLocalSkillTrees] = useState<CustomSkillTree[]>(() =>
    loadLocalSkillTrees()
  );
  const [cloudSkillTrees, setCloudSkillTrees] = useState<CustomSkillTree[]>([]);
  const [partySkillTrees, setPartySkillTrees] = useState<CustomSkillTree[]>([]);
  const [charLinkedPartyCodes, setCharLinkedPartyCodes] = useState<string[]>([]);
  const [sheetSkillTreesByParty, setSheetSkillTreesByParty] = useState<
    Record<string, CustomSkillTree[]>
  >({});

  const allCustomSkillTrees = useMemo<CustomSkillTree[]>(() => {
    const map = new Map<string, CustomSkillTree>();
    for (const t of localSkillTrees) map.set(t.id, t);
    for (const t of cloudSkillTrees) map.set(t.id, t);
    for (const list of Object.values(sheetSkillTreesByParty)) {
      for (const t of list) map.set(t.id, t);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [localSkillTrees, cloudSkillTrees, sheetSkillTreesByParty]);

  // Cultural Skill Limits (Local + Cloud + Active Party + Active Character's Linked Parties)
  const [localCulturalLimits, setLocalCulturalLimits] = useState<StoredCulturalLimitPack[]>(() =>
    loadLocalCulturalLimits()
  );
  const [cloudCulturalLimits, setCloudCulturalLimits] = useState<StoredCulturalLimitPack[]>([]);
  const [partyCulturalLimits, setPartyCulturalLimits] = useState<StoredCulturalLimitPack[]>([]);
  const [sheetCulturalLimitsByParty, setSheetCulturalLimitsByParty] = useState<
    Record<string, StoredCulturalLimitPack[]>
  >({});

  // Duty Packages (Local + Cloud + Active Party + Active Character's Linked Parties)
  const [localDutyPackages, setLocalDutyPackages] = useState<StoredDutyPackage[]>(() =>
    loadLocalDutyPackages()
  );
  const [cloudDutyPackages, setCloudDutyPackages] = useState<StoredDutyPackage[]>([]);
  const [partyDutyPackages, setPartyDutyPackages] = useState<StoredDutyPackage[]>([]);
  const [sheetDutyPackagesByParty, setSheetDutyPackagesByParty] = useState<
    Record<string, StoredDutyPackage[]>
  >({});

  // Sheet-level cultural limits ONLY come from parties the active character is actually linked to
  const sheetCulturalLimits = useMemo<StoredCulturalLimitPack[]>(() => {
    const map = new Map<string, StoredCulturalLimitPack>();
    for (const list of Object.values(sheetCulturalLimitsByParty)) {
      for (const pack of list) map.set(pack.id, pack);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [sheetCulturalLimitsByParty]);

  // Sheet-level duty packages include personal (local/cloud) + ONLY parties the active character is linked to
  const availableDutyPackages = useMemo<DutyPackage[]>(() => {
    const map = new Map<string, DutyPackage>();
    for (const p of localDutyPackages) map.set(p.id, p);
    for (const p of cloudDutyPackages) map.set(p.id, p);
    for (const list of Object.values(sheetDutyPackagesByParty)) {
      for (const p of list) map.set(p.id, p);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [localDutyPackages, cloudDutyPackages, sheetDutyPackagesByParty]);

  // Standalone CORPS Bestiary target sheet picker (defaults to active CORPS sheet tab)
  const [bestiaryTargetTabId, setBestiaryTargetTabId] = useState<string>(() => activeCharTabId);
  const bestiaryTargetTab = useMemo(
    () => charTabs.find((t) => t.tabId === bestiaryTargetTabId) || activeCharTab,
    [charTabs, bestiaryTargetTabId, activeCharTab]
  );
  const bestiaryTargetChar = bestiaryTargetTab?.character || character;
  const bestiaryTargetDerived = useMemo(
    () => calcCharacter(bestiaryTargetChar),
    [bestiaryTargetChar]
  );
  const bestiaryAttachTargets = useMemo(
    () =>
      charTabs.map((t) => ({
        tabId: t.tabId,
        label: `${t.character.name || 'Unnamed Operative'}${t.kind === 'shared' ? ' (Shared)' : ''}`,
        locked: t.kind === 'shared' || t.locked,
        wil: calcCharacter(t.character).effectiveAttrs.WIL,
      })),
    [charTabs]
  );

  // Unread tracking for DMs, Party Chat, @Mentions, and Incoming Requests (with cross-device Firestore sync & audible pings)
  const [dmUnreadCount, setDmUnreadCount] = useState(0);
  const [partyChatUnreadCount, setPartyChatUnreadCount] = useState(0);
  const [partyMentionUnreadCount, setPartyMentionUnreadCount] = useState(0);
  const lastSeenDmMsRef = useRef<number>((() => {
    try {
      return Number(localStorage.getItem('corps_last_seen_dm_ms_v1') || '0') || Date.now();
    } catch {
      return Date.now();
    }
  })());
  const lastSeenPartyChatMsRef = useRef<number>((() => {
    try {
      return Number(localStorage.getItem('corps_last_seen_pchat_ms_v1') || '0') || Date.now();
    } catch {
      return Date.now();
    }
  })());
  const lastSeenPartyChatByPartyRef = useRef<Record<string, number>>((() => {
    try {
      const raw = localStorage.getItem('corps_last_seen_pchat_map_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed as Record<string, number>;
      }
    } catch {
      // ignore
    }
    return {};
  })());
  const readMarkerSyncTimerRef = useRef<number | null>(null);
  const dmThreadsHydratedRef = useRef(false);
  const lastDmPingMsRef = useRef(0);
  const partyChatHydratedRef = useRef(false);
  const lastPartyChatPingMsRef = useRef(0);
  const lastMentionPingMsRef = useRef(0);
  const actionReqsHydratedRef = useRef(false);
  const seenPendingReqIdsRef = useRef<Set<string>>(new Set());
  const reconciledReqIdsRef = useRef<Set<string>>((() => {
    try {
      const raw = localStorage.getItem('corps_reconciled_med_reqs_v1');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr.filter((x) => typeof x === 'string'));
      }
    } catch {
      // ignore
    }
    return new Set<string>();
  })());

  // Simplified NPC & Enemy Encounters (Local + Cloud)
  const [localNpcEncounters, setLocalNpcEncounters] = useState<NpcEncounterGroup[]>(() =>
    loadLocalNpcEncounters()
  );
  const [cloudNpcEncounters, setCloudNpcEncounters] = useState<NpcEncounterGroup[]>([]);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [editingBuild, setEditingBuild] = useState<SavedBuild | null>(null);
  const [loadedBuild, setLoadedBuild] = useState<SavedBuild | null>(null);
  const [pendingDropToken, setPendingDropToken] = useState<Omit<HexToken, 'id' | 'q' | 'r' | 'facing'> | null>(null);

  const [conv, setConv] = useState<ConventionalInput>(DEFAULT_CONV);
  const [en, setEn] = useState<EnergyInput>(DEFAULT_ENERGY);
  const [mel, setMel] = useState<MeleeInput>(DEFAULT_MELEE);
  const [spc, setSpc] = useState<SpecialInput>(DEFAULT_SPECIAL);
  const [veh, setVeh] = useState<VehicleInput>(DEFAULT_VEHICLE);
  const [rev, setRev] = useState<ReverseInput>(DEFAULT_REVERSE);

  // 9 Official Rulebook Systems (incl. Personal Armor, Battlesuits & Vehicle Combat)
  const [arm, setArm] = useState<ArmorInput>(DEFAULT_ARMOR);
  const [exp, setExp] = useState<ExplosionInput>(DEFAULT_EXPLOSION);
  const [vw, setVw] = useState<VehicleWeaponInput>(DEFAULT_VEH_WEAPON);
  const [crf, setCrf] = useState<CraftingInput>(DEFAULT_CRAFTING);
  const [pp, setPp] = useState<PowerPlantInput>(DEFAULT_POWER_PLANT);
  const [trn, setTrn] = useState<TrainInput>(DEFAULT_TRAIN);
  const [ai, setAi] = useState<ComputerAiInput>(DEFAULT_AI_COMP);
  const [bld, setBld] = useState<BuildingInput>(DEFAULT_BUILDING);
  const [vcb, setVcb] = useState<VehicleCombatInput>(DEFAULT_VEH_COMBAT);

  // Directly attached design/field bugs saved with the current item
  const [attachedBugs, setAttachedBugs] = useState<AttachedBug[]>([]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const prevCampaignTlRef = useRef<number | null>(null);
  const activeCharCampaignTl = useMemo(() => {
    const raw = Number(activeCharTab?.character?.campaignTl);
    if (!Number.isFinite(raw) || raw < 1) return 10;
    return Math.max(1, Math.min(19, Math.round(raw)));
  }, [activeCharTab?.character?.campaignTl]);

  useEffect(() => {
    if (prevCampaignTlRef.current === activeCharCampaignTl) return;
    prevCampaignTlRef.current = activeCharCampaignTl;
    const tl = activeCharCampaignTl;
    setConv((p) => ({ ...p, tl }));
    setEn((p) => ({ ...p, tl }));
    setMel((p) => ({ ...p, tl }));
    setSpc((p) => ({ ...p, tl }));
    setRev((p) => ({ ...p, tl }));
    setVeh((p) => ({ ...p, tl }));
    setArm((p) => ({ ...p, tl }));
    setVw((p) => ({ ...p, tl }));
    setCrf((p) => ({ ...p, tl }));
    setPp((p) => ({ ...p, tl }));
    setTrn((p) => ({ ...p, tl }));
    setAi((p) => ({ ...p, tl }));
    setBld((p) => ({ ...p, tl }));
  }, [activeCharCampaignTl]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    document.documentElement.classList.toggle('a11y-large', a11yLarge);
    try {
      localStorage.setItem('3g3_a11y_large', a11yLarge ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [a11yLarge]);

  // Keep ?share= / ?charShare= / ?party= synced in browser URL only while viewing that workspace
  // so refreshing/reloading from Start or other tabs always opens Start instead of Campaign/GM.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (workspaceMode === 'forge' && activeShareCode) {
        url.searchParams.set('share', activeShareCode);
      } else {
        url.searchParams.delete('share');
      }
      if (workspaceMode === 'campaign' && activeCharShareCode) {
        url.searchParams.set('charShare', activeCharShareCode);
      } else {
        url.searchParams.delete('charShare');
      }
      if (workspaceMode === 'campaign' && activePartyCode) {
        url.searchParams.set('party', activePartyCode);
      } else {
        url.searchParams.delete('party');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore history errors in sandboxed iframes
    }
  }, [workspaceMode, activeShareCode, activeCharShareCode, activePartyCode]);

  // Startup Firestore connectivity check & auth listener
  useEffect(() => {
    void testConnection();
    void consumeAuthRedirect()
      .then((u) => {
        if (u) showToast(`Signed in as ${u.email}`);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Google Sign-In redirect failed.');
      });
    const unsubActiveAnnouncements = subscribeActiveAnnouncements(setActiveAnnouncements);
    const unsubLegacyAnnouncement = subscribeLegacyAnnouncementConfig(setAnnouncement);
    const unsubAuth = subscribeAuth((u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void syncMyDirectoryEntry(u);
        void loadMyAdminContext(u).then(setMyAdminCtx);
        void loadMyRestriction(u.uid).then(setMyRestriction);
        void loadMyStorageUsage(u.uid).then(setMyStorageUsage);
        void loadCloudLimitsConfig().then(setCloudLimits);
        void listSystemAnnouncements(true).then(setActiveAnnouncements);
        void loadAnnouncementConfig().then(setAnnouncement);
      } else {
        setMyAdminCtx(emptyAdminContext());
        setMyRestriction(null);
        setMyStorageUsage(null);
        lastSyncedUsageSigRef.current = '';
        setAdminModalOpen(false);
      }
    });
    return () => {
      unsubAuth();
      unsubActiveAnnouncements();
      unsubLegacyAnnouncement();
    };
  }, []);

  // Lock background sheet scroll whenever any modal/dialog/overlay is open, and block scroll chaining
  useEffect(() => installGlobalOverlayScrollGuard(), []);

  // Check for PWA service worker updates globally on launch/focus (not only on the Start screen)
  useEffect(
    () =>
      installPwaAutoUpdate(() => {
        const msg = 'New app version ready — reload to apply.';
        setToast(msg);
        window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 6000);
      }),
    []
  );

  // Load Cloud builds, maps, characters, shares & parties whenever user signs in
  const refreshCloud = async (uid: string) => {
    setCloudLoading(true);
    try {
      let charErrMsg: string | null = null;
      const [bList, mList, cList, sList, csList, pList, nList, stList, clList, dpList] = await Promise.all([
        listCloudBuilds(uid),
        listCloudMaps(uid),
        listCloudCharacters(uid).catch((err) => {
          console.error('Failed loading cloud characters:', err);
          charErrMsg = err instanceof Error ? err.message : 'Could not load cloud characters.';
          return [] as SavedCharacterRecord[];
        }),
        listMyShares(uid).catch(() => [] as SharedCollection[]),
        listMyCharShares(uid).catch(() => [] as CharShareCollection[]),
        listMyParties(uid).catch(() => [] as PartyCollection[]),
        listCloudNpcEncounters(uid).catch(() => [] as NpcEncounterGroup[]),
        listCloudSkillTrees(uid).catch(() => [] as CustomSkillTree[]),
        listCloudCulturalLimits(uid).catch(() => [] as StoredCulturalLimitPack[]),
        listCloudDutyPackages(uid).catch(() => [] as StoredDutyPackage[]),
      ]);
      setCloudBuilds(bList);
      setCloudMaps(mList);
      const corpsCloudList = cList.filter((c) => getPayloadSystem(c.payloadJson) === 'corps');
      const stCloudList = cList
        .filter((c) => getPayloadSystem(c.payloadJson) === 'spacetime')
        .map(toSpaceTimeRecordFromCloud);
      const eabaCloudList = cList
        .filter((c) => getPayloadSystem(c.payloadJson) === 'eaba')
        .map(toEabaRecordFromCloud);
      setCloudChars(corpsCloudList);
      setCloudSpaceTimeChars(stCloudList);
      setCloudEabaChars(eabaCloudList);
      setMyShares(sList);
      setMyCharShares(csList);
      setMyParties(pList);
      setCloudNpcEncounters(nList);
      setCloudSkillTrees(stList);
      setCloudCulturalLimits(clList);
      setCloudDutyPackages(dpList);
      if (charErrMsg) {
        showToast(charErrMsg);
      } else {
        setCloudRosterReady(true);
      }
      return { bList, mList, cList: corpsCloudList, sList, csList, pList, nList, stList, clList, dpList };
    } catch (err) {
      console.error('Failed loading cloud library:', err);
      showToast(err instanceof Error ? err.message : 'Could not refresh cloud library.');
      return null;
    } finally {
      setCloudLoading(false);
    }
  };

  // Cross-device cloud sync helpers & conflict protection
  const allBuildsRef = useRef<SavedBuild[]>([]);
  const ownSavedCloudSigRef = useRef<Map<string, string>>(new Map());
  const lastCloudFocusPullAtRef = useRef<number>(0);
  const [cloudSyncConflict, setCloudSyncConflict] = useState<{
    system: 'corps' | 'spacetime';
    tabId: string;
    recordId: string;
    localName: string;
    cloudRecord: SavedCharacterRecord;
    localUpdatedHintMs?: number;
    pendingSpaceTimeChar?: SpaceTimeCharacter;
  } | null>(null);

  useEffect(() => {
    if (!cloudSyncConflict) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCloudSyncConflict(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cloudSyncConflict]);

  const parseCorpsRecordToCharacter = (
    rec: SavedCharacterRecord,
    buildsForAmmo: SavedBuild[]
  ): CorpsCharacter => {
    const parsed = JSON.parse(rec.payloadJson) as Partial<CorpsCharacter>;
    const base = makeDefaultCharacter();
    const loadedHitLocs = { ...base.hitLocs };
    if (parsed.hitLocs) {
      for (const k of Object.keys(base.hitLocs) as (keyof typeof base.hitLocs)[]) {
        const rawLoc = parsed.hitLocs[k];
        if (rawLoc) {
          loadedHitLocs[k] = {
            ...base.hitLocs[k],
            ...rawLoc,
            modSoak: rawLoc.modSoak !== undefined ? rawLoc.modSoak : (rawLoc.manualArmor || 0),
            modBt: rawLoc.modBt !== undefined ? rawLoc.modBt : 0,
          };
        }
      }
    }
    return {
      ...base,
      ...parsed,
      id: rec.id,
      folder: sanitizeCharFolder(rec.folder || parsed.folder),
      presencePrivacy: sanitizePresencePrivacy(rec.presencePrivacy || parsed.presencePrivacy),
      sizeLevel: Number.isFinite(Number(parsed.sizeLevel))
        ? Math.round(Number(parsed.sizeLevel))
        : 0,
      agingConfig: parsed.agingConfig ? resolveAgingConfig(parsed.agingConfig) : undefined,
      locked: Boolean(parsed.locked),
      attrs: { ...base.attrs, ...(parsed.attrs || {}) },
      attrCostMods: { ...base.attrCostMods, ...(parsed.attrCostMods || {}) },
      hitLocs: loadedHitLocs,
      bankMultiplier: Number.isFinite(Number(parsed.bankMultiplier)) ? Number(parsed.bankMultiplier) : 1,
      customStats: Array.isArray(parsed.customStats)
        ? parsed.customStats.map((x) => String(x || ''))
        : base.customStats,
      injuries: Array.isArray(parsed.injuries) ? parsed.injuries : base.injuries,
      advDisads: Array.isArray(parsed.advDisads)
        ? parsed.advDisads.map((a) => ({ ...a, note: typeof a.note === 'string' ? a.note : '' }))
        : base.advDisads,
      skills: Array.isArray(parsed.skills)
        ? parsed.skills.map((sk) => ({
            ...sk,
            isFree: Boolean(sk.isFree),
            familiarity: Boolean(sk.familiarity),
            costMultMode: normalizeTraitCostMod(sk.costMultMode),
            secondary: Array.isArray(sk.secondary) ? sk.secondary : [],
          }))
        : base.skills,
      journal: Array.isArray(parsed.journal) ? parsed.journal : base.journal,
      bleedingWounds: Array.isArray(parsed.bleedingWounds) ? parsed.bleedingWounds : [],
      companions: Array.isArray(parsed.companions) ? parsed.companions : [],
      equipment: Array.isArray(parsed.equipment)
        ? sanitizeEquipmentAmmo(
            parsed.equipment.map((it) => ({
              ...it,
              chargeTo: it.chargeTo || 'free',
              monthlyCostCr: Number.isFinite(Number(it.monthlyCostCr)) ? Number(it.monthlyCostCr) : 0,
              chargeMonthlyTo: it.chargeMonthlyTo === 'income' ? 'income' : 'none',
              soak: resolveArmorSoak(it),
              bt: it.bt !== undefined ? it.bt : 0,
              weaponAv: Number.isFinite(Number(it.weaponAv)) ? Number(it.weaponAv) : 0,
            })),
            buildsForAmmo
          )
        : base.equipment,
      photos: Array.isArray(parsed.photos) ? parsed.photos : base.photos,
      activePhotoIdx:
        Number.isFinite(Number(parsed.activePhotoIdx)) && Array.isArray(parsed.photos) && parsed.photos.length > 0
          ? Math.max(0, Math.min(Math.round(Number(parsed.activePhotoIdx)), parsed.photos.length - 1))
          : 0,
    };
  };

  const corpsSyncFingerprint = (ch: CorpsCharacter): string =>
    JSON.stringify({
      ...ch,
      photoViewMode: 'single',
      activePhotoIdx: 0,
      photos: (ch.photos || []).map((p) => ({
        id: p.id,
        caption: p.caption || '',
      })),
    });

  const spaceTimeSyncFingerprint = (ch: SpaceTimeCharacter): string =>
    JSON.stringify({
      ...ch,
      photoViewMode: 'single',
      activePhotoIdx: 0,
      photos: (ch.photos || []).map((p) => ({
        id: p.id,
        caption: p.caption || '',
      })),
    });

  const spaceTimeRecordToCloudSig = (rec: SavedSpaceTimeRecord): string =>
    computeCloudRecordSig({
      name: rec.name || 'Unnamed Operative',
      occupation: rec.background || 'SpaceTime / TimeLords',
      age: Math.max(1, Math.min(999, parseInt(rec.age, 10) || 24)),
      folder: sanitizeCharFolder(rec.folder || 'SpaceTime'),
      presencePrivacy: 'hidden',
      payloadJson: rec.payloadJson,
    });

  const applyCloudCorpsRecordToTab = (
    tabId: string,
    rec: SavedCharacterRecord,
    notifyMsg?: string
  ) => {
    try {
      const loaded = parseCorpsRecordToCharacter(rec, allBuildsRef.current);
      suppressEditMarkRef.current = true;
      lastCharEditAtRef.current = 0;
      setCharTabs((prev) =>
        prev.map((t) => {
          if (t.tabId !== tabId || t.kind !== 'own') return t;
          const prevPhotosById = new Map(
            (t.character.photos || [])
              .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
              .map((p) => [p.id, p.imageData])
          );
          const mergedPhotos = (loaded.photos || []).map((p) =>
            !isRenderableMediaUrl(p.imageData) && prevPhotosById.has(p.id)
              ? { ...p, imageData: prevPhotosById.get(p.id)! }
              : p
          );
          const nextIdx =
            mergedPhotos.length > 0
              ? Math.min(t.character.activePhotoIdx || 0, mergedPhotos.length - 1)
              : 0;
          return {
            ...t,
            character: {
              ...loaded,
              photos: mergedPhotos,
              photoViewMode: t.character.photoViewMode,
              activePhotoIdx: nextIdx,
            },
            recordId: rec.id,
            storage: 'cloud',
            dirty: false,
            locked: Boolean(loaded.locked),
            syncedUpdatedAtMs: rec.updatedAtMs,
            cloudUpdateAvailable: null,
          };
        })
      );
      if (notifyMsg) {
        setCharSaveError(false);
        setCharSaveStatus(notifyMsg);
        showToast(notifyMsg);
      }
    } catch (err) {
      console.error('Failed applying cloud CORPS record to tab:', err);
      showToast('Could not parse newer cloud character version.');
    }
  };

  const applyCloudSpaceTimeRecordToTab = (
    tabId: string,
    rec: SavedSpaceTimeRecord & { storage: 'cloud' },
    notifyMsg?: string
  ) => {
    try {
      const parsed = normalizeSpaceTimeCharacter(JSON.parse(rec.payloadJson || '{}'));
      setStCharTabs((prev) =>
        prev.map((t) => {
          if (t.tabId !== tabId) return t;
          const prevPhotosById = new Map(
            (t.character.photos || [])
              .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
              .map((p) => [p.id, p.imageData])
          );
          const mergedPhotos = (parsed.photos || []).map((p) =>
            !isRenderableMediaUrl(p.imageData) && prevPhotosById.has(p.id)
              ? { ...p, imageData: prevPhotosById.get(p.id)! }
              : p
          );
          const nextIdx =
            mergedPhotos.length > 0
              ? Math.min(t.character.activePhotoIdx || 0, mergedPhotos.length - 1)
              : 0;
          return {
            ...t,
            character: {
              ...parsed,
              photos: mergedPhotos,
              photoViewMode: t.character.photoViewMode,
              activePhotoIdx: nextIdx,
            },
            recordId: rec.id,
            storage: 'cloud',
            dirty: false,
            syncedUpdatedAtMs: rec.updatedAtMs,
            cloudUpdateAvailable: null,
          };
        })
      );
      if (notifyMsg) {
        setStCloudSaveError(false);
        setStCloudSaveStatus(notifyMsg);
        showToast(notifyMsg);
      }
    } catch (err) {
      console.error('Failed applying cloud SpaceTime record to tab:', err);
      showToast('Could not parse newer cloud SpaceTime sheet.');
    }
  };

  useEffect(() => {
    if (!authReady) return;
    if (user?.uid) {
      setCloudRosterReady(false);
      void refreshCloud(user.uid);
    } else {
      ownSavedCloudSigRef.current.clear();
      setCloudSyncConflict(null);
      setCloudRosterReady(false);
      setCloudBuilds([]);
      setCloudMaps([]);
      setCloudChars([]);
      setCloudSpaceTimeChars([]);
      setCloudEabaChars([]);
      setMyShares([]);
      setMyCharShares([]);
      setMyParties([]);
      setCloudSubscriptions([]);
      setCloudNpcEncounters([]);
      setCloudSkillTrees([]);
      setCloudCulturalLimits([]);
      setCloudDutyPackages([]);
    }
  }, [authReady, user?.uid]);

  // Real-time cloud character listener + visibility resume pull so saves from other devices sync immediately
  useEffect(() => {
    if (!authReady || !user?.uid) return;
    const uid = user.uid;
    const applyCloudCharacterSnapshot = (cList: SavedCharacterRecord[]) => {
      const corpsCloudList = cList.filter((c) => getPayloadSystem(c.payloadJson) === 'corps');
      const stCloudList = cList
        .filter((c) => getPayloadSystem(c.payloadJson) === 'spacetime')
        .map(toSpaceTimeRecordFromCloud);
      const eabaCloudList = cList
        .filter((c) => getPayloadSystem(c.payloadJson) === 'eaba')
        .map(toEabaRecordFromCloud);
      setCloudChars(corpsCloudList);
      setCloudSpaceTimeChars(stCloudList);
      setCloudEabaChars(eabaCloudList);
      setCloudRosterReady(true);
    };

    const unsub = subscribeCloudCharacters(
      uid,
      (cList) => {
        applyCloudCharacterSnapshot(cList);
      },
      (err) => {
        console.error('Cloud character subscription error:', err);
      }
    );

    const pullOnResume = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastCloudFocusPullAtRef.current < 15_000) return;
      lastCloudFocusPullAtRef.current = now;
      void listCloudCharacters(uid)
        .then((cList) => {
          applyCloudCharacterSnapshot(cList);
        })
        .catch(() => {});
    };

    document.addEventListener('visibilitychange', pullOnResume);
    window.addEventListener('focus', pullOnResume);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', pullOnResume);
      window.removeEventListener('focus', pullOnResume);
    };
  }, [authReady, user?.uid]);

  // Reconcile open CORPS cloud tabs whenever newer cloud records arrive from another device
  useEffect(() => {
    if (!user?.uid || cloudChars.length === 0) return;
    const byId = new Map(cloudChars.map((c) => [c.id, c]));
    const syncedNames: string[] = [];
    setCharTabs((prev) => {
      let anyChanged = false;
      const next = prev.map((t) => {
        if (t.kind !== 'own' || t.storage !== 'cloud' || !t.recordId) return t;
        const cloudRec = byId.get(t.recordId);
        if (!cloudRec) return t;
        const cloudSig = computeCloudRecordSig(cloudRec);
        if (ownSavedCloudSigRef.current.get(cloudRec.id) === cloudSig) {
          if ((t.syncedUpdatedAtMs || 0) < cloudRec.updatedAtMs || t.cloudUpdateAvailable) {
            anyChanged = true;
            return {
              ...t,
              syncedUpdatedAtMs: Math.max(t.syncedUpdatedAtMs || 0, cloudRec.updatedAtMs),
              cloudUpdateAvailable: null,
            };
          }
          return t;
        }
        const isNewer = !t.syncedUpdatedAtMs || cloudRec.updatedAtMs > t.syncedUpdatedAtMs + 1500;
        if (!isNewer) return t;
        try {
          const parsedCloud = parseCorpsRecordToCharacter(cloudRec, allBuildsRef.current);
          if (corpsSyncFingerprint(parsedCloud) === corpsSyncFingerprint(t.character)) {
            if (t.syncedUpdatedAtMs !== cloudRec.updatedAtMs || t.cloudUpdateAvailable) {
              anyChanged = true;
              return { ...t, syncedUpdatedAtMs: cloudRec.updatedAtMs, cloudUpdateAvailable: null };
            }
            return t;
          }
          if (!t.dirty) {
            const prevPhotosById = new Map(
              (t.character.photos || [])
                .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
                .map((p) => [p.id, p.imageData])
            );
            const mergedPhotos = (parsedCloud.photos || []).map((p) =>
              !isRenderableMediaUrl(p.imageData) && prevPhotosById.has(p.id)
                ? { ...p, imageData: prevPhotosById.get(p.id)! }
                : p
            );
            const nextIdx =
              mergedPhotos.length > 0
                ? Math.min(t.character.activePhotoIdx || 0, mergedPhotos.length - 1)
                : 0;
            suppressEditMarkRef.current = true;
            anyChanged = true;
            syncedNames.push(cloudRec.name || parsedCloud.name || 'Operative');
            return {
              ...t,
              character: {
                ...parsedCloud,
                photos: mergedPhotos,
                photoViewMode: t.character.photoViewMode,
                activePhotoIdx: nextIdx,
              },
              locked: Boolean(parsedCloud.locked),
              syncedUpdatedAtMs: cloudRec.updatedAtMs,
              cloudUpdateAvailable: null,
            };
          }
          if (t.cloudUpdateAvailable?.updatedAtMs !== cloudRec.updatedAtMs) {
            anyChanged = true;
            return {
              ...t,
              cloudUpdateAvailable: {
                updatedAtMs: cloudRec.updatedAtMs,
                name: cloudRec.name || parsedCloud.name || 'Operative',
              },
            };
          }
        } catch {
          // ignore malformed remote payload
        }
        return t;
      });
      return anyChanged ? next : prev;
    });
    if (syncedNames.length > 0) {
      const label = syncedNames.map((n) => `"${n}"`).join(', ');
      showToast(`Synced newer cloud save for ${label} from another device.`);
    }
  }, [user?.uid, cloudChars]);

  // Reconcile open SpaceTime / TimeLords cloud tabs (including localStorage-restored tabs) whenever newer cloud records arrive
  useEffect(() => {
    if (!user?.uid || cloudSpaceTimeChars.length === 0) return;
    const byId = new Map(cloudSpaceTimeChars.map((c) => [c.id, c]));
    const syncedNames: string[] = [];
    setStCharTabs((prev) => {
      let anyChanged = false;
      const next = prev.map((t) => {
        const candidateId = t.recordId || t.character.id;
        if (!candidateId) return t;
        const cloudRec = byId.get(candidateId);
        if (!cloudRec) return t;
        if (t.storage === 'local') return t;
        const cloudSig = spaceTimeRecordToCloudSig(cloudRec);
        if (ownSavedCloudSigRef.current.get(cloudRec.id) === cloudSig) {
          if (
            t.storage !== 'cloud' ||
            (t.syncedUpdatedAtMs || 0) < cloudRec.updatedAtMs ||
            t.cloudUpdateAvailable
          ) {
            anyChanged = true;
            return {
              ...t,
              recordId: cloudRec.id,
              storage: 'cloud' as const,
              syncedUpdatedAtMs: Math.max(t.syncedUpdatedAtMs || 0, cloudRec.updatedAtMs),
              cloudUpdateAvailable: null,
            };
          }
          return t;
        }
        const isNewer = !t.syncedUpdatedAtMs || cloudRec.updatedAtMs > t.syncedUpdatedAtMs + 1500;
        if (!isNewer) return t;
        try {
          const parsedCloud = normalizeSpaceTimeCharacter(JSON.parse(cloudRec.payloadJson || '{}'));
          if (spaceTimeSyncFingerprint(parsedCloud) === spaceTimeSyncFingerprint(t.character)) {
            if (
              t.storage !== 'cloud' ||
              t.syncedUpdatedAtMs !== cloudRec.updatedAtMs ||
              t.cloudUpdateAvailable
            ) {
              anyChanged = true;
              return {
                ...t,
                recordId: cloudRec.id,
                storage: 'cloud' as const,
                syncedUpdatedAtMs: cloudRec.updatedAtMs,
                cloudUpdateAvailable: null,
              };
            }
            return t;
          }
          if (!t.dirty) {
            const prevPhotosById = new Map(
              (t.character.photos || [])
                .filter((p) => p && p.id && isRenderableMediaUrl(p.imageData))
                .map((p) => [p.id, p.imageData])
            );
            const mergedPhotos = (parsedCloud.photos || []).map((p) =>
              !isRenderableMediaUrl(p.imageData) && prevPhotosById.has(p.id)
                ? { ...p, imageData: prevPhotosById.get(p.id)! }
                : p
            );
            const nextIdx =
              mergedPhotos.length > 0
                ? Math.min(t.character.activePhotoIdx || 0, mergedPhotos.length - 1)
                : 0;
            anyChanged = true;
            syncedNames.push(cloudRec.name || parsedCloud.name || 'Operative');
            return {
              ...t,
              character: {
                ...parsedCloud,
                photos: mergedPhotos,
                photoViewMode: t.character.photoViewMode,
                activePhotoIdx: nextIdx,
              },
              recordId: cloudRec.id,
              storage: 'cloud' as const,
              dirty: false,
              syncedUpdatedAtMs: cloudRec.updatedAtMs,
              cloudUpdateAvailable: null,
            };
          }
          if (t.cloudUpdateAvailable?.updatedAtMs !== cloudRec.updatedAtMs) {
            anyChanged = true;
            return {
              ...t,
              recordId: cloudRec.id,
              storage: 'cloud' as const,
              cloudUpdateAvailable: {
                updatedAtMs: cloudRec.updatedAtMs,
                name: cloudRec.name || parsedCloud.name || 'Operative',
              },
            };
          }
        } catch {
          // ignore malformed remote payload
        }
        return t;
      });
      return anyChanged ? next : prev;
    });
    if (syncedNames.length > 0) {
      const label = syncedNames.map((n) => `"${n}"`).join(', ');
      showToast(`Synced newer cloud save for ${label} from another device.`);
    }
  }, [user?.uid, cloudSpaceTimeChars]);

  // Sync user cloud storage footprint to user_storage_usage/{uid} whenever totals change
  useEffect(() => {
    if (!authReady || !user?.uid || !cloudRosterReady) return;
    const sig = `${user.uid}|${liveCloudUsage.totalBytes}|${liveCloudUsage.docCount}`;
    if (lastSyncedUsageSigRef.current === sig) return;
    lastSyncedUsageSigRef.current = sig;
    void saveUserStorageUsageSummary({
      uid: user.uid,
      charactersBytes: liveCloudUsage.charactersBytes,
      buildsBytes: liveCloudUsage.buildsBytes,
      mapsBytes: liveCloudUsage.mapsBytes,
      docCount: liveCloudUsage.docCount,
    }).then(setMyStorageUsage);
  }, [authReady, user?.uid, cloudRosterReady, liveCloudUsage]);

  const handleSaveSpaceTimeToCloud = async (
    ch: SpaceTimeCharacter,
    opts?: { forceOverwrite?: boolean; saveAsNew?: boolean; targetTabId?: string }
  ) => {
    if (!user?.uid) {
      showToast('Sign in with Google to save SpaceTime / TimeLords characters to the Cloud.');
      return;
    }
    try {
      assertCanUploadToCloud();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud uploads are currently locked.';
      setStCloudSaveError(true);
      setStCloudSaveStatus(msg);
      showToast(msg);
      return;
    }
    const forceOverwrite = Boolean(opts?.forceOverwrite);
    const saveAsNew = Boolean(opts?.saveAsNew);
    const targetTab =
      (opts?.targetTabId ? stCharTabs.find((t) => t.tabId === opts.targetTabId) : undefined) ||
      stCharTabs.find((t) => t.tabId === activeStTab.tabId) ||
      stCharTabs.find((t) => t.recordId === ch.id || t.character.id === ch.id);
    setStCloudSaving(true);
    try {
      const now = Date.now();
      const targetId = saveAsNew ? makeSafeId('stchar') : ch.id || makeSafeId('stchar');
      const outgoingChar: SpaceTimeCharacter = saveAsNew
        ? {
            ...ch,
            id: targetId,
            name: ch.name?.trim() ? `${ch.name.trim()} (Copy)` : 'Unnamed Operative (Copy)',
          }
        : { ...ch, id: targetId };
      const existing = saveAsNew ? undefined : cloudSpaceTimeChars.find((r) => r.id === targetId);

      // Guard against overwriting a newer save made on another device
      if (!saveAsNew && !forceOverwrite && (existing || targetTab?.storage === 'cloud')) {
        const remoteDoc = await getCloudCharacterRecord(user.uid, targetId);
        if (remoteDoc && getPayloadSystem(remoteDoc.payloadJson) === 'spacetime') {
          const remoteSig = computeCloudRecordSig(remoteDoc);
          const isOwnLastSave = ownSavedCloudSigRef.current.get(targetId) === remoteSig;
          const remoteIsNewer =
            !isOwnLastSave &&
            (!targetTab?.syncedUpdatedAtMs || remoteDoc.updatedAtMs > targetTab.syncedUpdatedAtMs + 2000);
          if (remoteIsNewer) {
            let contentDiffers = true;
            try {
              const remoteParsed = normalizeSpaceTimeCharacter(JSON.parse(remoteDoc.payloadJson || '{}'));
              contentDiffers =
                spaceTimeSyncFingerprint(remoteParsed) !== spaceTimeSyncFingerprint(outgoingChar);
            } catch {
              contentDiffers = true;
            }
            if (contentDiffers) {
              setCloudSyncConflict({
                system: 'spacetime',
                tabId: targetTab?.tabId || activeStTab.tabId,
                recordId: targetId,
                localName: outgoingChar.name || 'Unnamed Operative',
                cloudRecord: remoteDoc,
                localUpdatedHintMs: targetTab?.syncedUpdatedAtMs,
                pendingSpaceTimeChar: outgoingChar,
              });
              setStCloudSaveError(true);
              setStCloudSaveStatus('Newer cloud version detected from another device — choose how to resolve.');
              return;
            }
          }
        }
      }

      const rec: SavedSpaceTimeRecord = {
        id: targetId,
        name: outgoingChar.name || 'Unnamed Operative',
        background: outgoingChar.background || '',
        age: outgoingChar.age || '',
        folder: outgoingChar.folder || 'SpaceTime',
        payloadJson: JSON.stringify(outgoingChar),
        createdAtMs: existing?.createdAtMs || now,
        updatedAtMs: now,
      };
      const saved = await saveCloudSpaceTimeChar(user.uid, rec, Boolean(existing));
      ownSavedCloudSigRef.current.set(saved.id, spaceTimeRecordToCloudSig(saved));
      setCloudSpaceTimeChars((prev) => {
        const idx = prev.findIndex((x) => x.id === saved.id);
        return idx >= 0 ? prev.map((x, i) => (i === idx ? saved : x)) : [saved, ...prev];
      });
      setStCharTabs((prev) =>
        prev.map((t) => {
          const matchesTarget = saveAsNew
            ? t.tabId === (targetTab?.tabId || activeStTab.tabId)
            : t.character.id === saved.id || t.recordId === saved.id || t.tabId === targetTab?.tabId;
          if (!matchesTarget) return t;
          return {
            ...t,
            character: saveAsNew ? outgoingChar : { ...t.character, id: saved.id },
            recordId: saved.id,
            storage: 'cloud',
            dirty: false,
            syncedUpdatedAtMs: saved.updatedAtMs,
            cloudUpdateAvailable: null,
          };
        })
      );
      const hhmm = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setStCloudSaveError(false);
      setStCloudSaveStatus(saveAsNew ? `Saved copy to Cloud ${hhmm}` : `Saved to Cloud ${hhmm}`);
      showToast(
        saveAsNew
          ? `Saved new copy "${saved.name}" to Firebase Cloud!`
          : `Saved "${saved.name}" to Firebase Cloud!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save SpaceTime character to Cloud.';
      console.error('Failed saving SpaceTime character to cloud:', err);
      setStCloudSaveError(true);
      setStCloudSaveStatus(msg);
      showToast(msg);
    } finally {
      setStCloudSaving(false);
    }
  };

  const handleDeleteCloudSpaceTime = async (id: string) => {
    if (!user?.uid) return;
    try {
      await deleteCloudSpaceTimeChar(user.uid, id);
      setCloudSpaceTimeChars((prev) => prev.filter((x) => x.id !== id));
      if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
        void removeCharacterFromMySharesAndParties(
          user.uid,
          id,
          myCharShares,
          joinedPartyCodes
        )
          .then(({ deletedShareIds }) => {
            if (deletedShareIds.length > 0) {
              setMyCharShares((prev) => prev.filter((s) => !deletedShareIds.includes(s.id)));
              setActiveCharShareCode((prev) =>
                prev && deletedShareIds.includes(prev) ? null : prev
              );
            }
          })
          .catch((err) => console.error('SpaceTime share/party delete sync error:', err));
      }
      const stillInLocalSt = loadLocalSpaceTimeChars().some((c) => c.id === id);
      if (!stillInLocalSt) {
        void deleteDiscordSyncedCharacter(user.uid, id).catch(() => {});
      }
      showToast('Deleted SpaceTime character from Cloud.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete Cloud SpaceTime character.');
    }
  };

  const handleSaveEabaCharacter = async (eabaChar: EabaCharacter, saveToCloud: boolean) => {
    const now = Date.now();
    const rec: SavedEabaRecord = {
      id: eabaChar.id || makeSafeId('eaba'),
      name: eabaChar.name || 'Converted EABA Character',
      sourceSystem: eabaChar.sourceSystem,
      sourceCharacterName: eabaChar.sourceCharacterName,
      payloadJson: JSON.stringify(eabaChar),
      storage: saveToCloud && user?.uid ? 'cloud' : 'local',
      createdAtMs: now,
      updatedAtMs: now,
    };
    const nextLocal = upsertLocalEabaChar(rec);
    setLocalEabaChars(nextLocal);
    if (saveToCloud && user?.uid) {
      try {
        assertCanUploadToCloud();
        const isExisting = cloudEabaChars.some((c) => c.id === rec.id);
        const saved = await saveCloudEabaChar(user.uid, rec, isExisting);
        setCloudEabaChars((prev) => {
          const idx = prev.findIndex((x) => x.id === saved.id);
          return idx >= 0 ? prev.map((x, i) => (i === idx ? saved : x)) : [saved, ...prev];
        });
      } catch (err) {
        console.error('Failed saving EABA character to cloud:', err);
        showToast(err instanceof Error ? err.message : 'Saved locally, but Cloud sync failed.');
      }
    }
  };

  const handleDeleteEabaRecord = async (id: string, storage?: 'local' | 'cloud') => {
    setLocalEabaChars(deleteLocalEabaChar(id));
    if (storage === 'cloud' && user?.uid) {
      try {
        await deleteCloudCharacter(user.uid, id);
        setCloudEabaChars((prev) => prev.filter((c) => c.id !== id));
        if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
          void removeCharacterFromMySharesAndParties(
            user.uid,
            id,
            myCharShares,
            joinedPartyCodes
          )
            .then(({ deletedShareIds }) => {
              if (deletedShareIds.length > 0) {
                setMyCharShares((prev) => prev.filter((s) => !deletedShareIds.includes(s.id)));
                setActiveCharShareCode((prev) =>
                  prev && deletedShareIds.includes(prev) ? null : prev
                );
              }
            })
            .catch((err) => console.error('EABA share/party delete sync error:', err));
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not delete Cloud EABA character.');
      }
    }
    showToast('Deleted converted EABA character.');
  };

  // Real-time synced bookmarks & joined parties across Web & Desktop
  useEffect(() => {
    if (!authReady || !user?.uid) {
      setCloudSubscriptions([]);
      return;
    }
    return subscribeUserSubscriptions(user.uid, (subs) => setCloudSubscriptions(subs));
  }, [authReady, user?.uid]);

  // Track last calculator tab so Save/Map always know active build
  const isFullWidthForgeTab =
    tab === 'library' || tab === 'st_catalog' || tab === 'g3_forge';

  useEffect(() => {
    if (!isFullWidthForgeTab) {
      setLastCalcTab(tab);
      mobileScrollRef.current = { params: 0, results: 0 };
    }
  }, [tab, isFullWidthForgeTab]);

  // Mobile pane scroll memory (prevents jumping to bottom then animating up!)
  const switchMobilePane = (next: 'params' | 'results') => {
    if (next === mobilePane) return;
    mobileScrollRef.current[mobilePane] = window.scrollY;
    setMobilePane(next);
  };

  useLayoutEffect(() => {
    if (isFirstPaneRender.current) {
      isFirstPaneRender.current = false;
      return;
    }
    const targetY = mobileScrollRef.current[mobilePane] || 0;
    window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
  }, [mobilePane]);

  // Ctrl+S / Cmd+S shortcut to save current build
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (workspaceMode === 'forge' && !wizardOpen && !isFullWidthForgeTab) {
          e.preventDefault();
          setEditingBuild(null);
          setSaveModalOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [workspaceMode, wizardOpen, isFullWidthForgeTab]);

  const allBuilds = useMemo(() => [...cloudBuilds, ...localBuilds], [cloudBuilds, localBuilds]);
  allBuildsRef.current = allBuilds;
  const allMaps = useMemo(() => [...cloudMaps, ...localMaps], [cloudMaps, localMaps]);
  const allChars = useMemo(() => [...cloudChars, ...localChars], [cloudChars, localChars]);
  const allNpcEncounters = useMemo(
    () => [...cloudNpcEncounters, ...localNpcEncounters],
    [cloudNpcEncounters, localNpcEncounters]
  );
  const allSubscriptions = useMemo(() => {
    const map = new Map<string, SavedSubscription>();
    for (const s of localSubscriptions) map.set(s.id, s);
    for (const s of cloudSubscriptions) map.set(s.id, s);
    return Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [localSubscriptions, cloudSubscriptions]);
  const savedArmorySubscriptions = useMemo(
    () => allSubscriptions.filter((s) => s.kind === 'armory'),
    [allSubscriptions]
  );
  const joinedPartyCodes = useMemo(() => {
    const deletedSet = new Set(deletedPartyCodes);
    const set = new Set<string>();
    for (const p of myParties) {
      if (!deletedSet.has(p.id)) set.add(p.id);
    }
    for (const s of allSubscriptions) {
      if (s.kind === 'party' && !deletedSet.has(s.code)) set.add(s.code);
    }
    if (activePartyCode && !deletedSet.has(activePartyCode)) set.add(activePartyCode);
    return Array.from(set);
  }, [myParties, allSubscriptions, activePartyCode, deletedPartyCodes]);

  const availableParties = useMemo(() => {
    const deletedSet = new Set(deletedPartyCodes);
    const map = new Map<string, { code: string; name: string }>();
    for (const p of myParties) {
      if (!deletedSet.has(p.id)) {
        map.set(p.id, {
          code: p.id,
          name: p.campaignName ? `${p.campaignName} · ${p.name}` : p.name || p.id,
        });
      }
    }
    for (const s of allSubscriptions) {
      if (s.kind === 'party' && !deletedSet.has(s.code) && !map.has(s.code)) {
        map.set(s.code, { code: s.code, name: s.title || s.code });
      }
    }
    if (activePartyCode && !deletedSet.has(activePartyCode) && !map.has(activePartyCode)) {
      map.set(activePartyCode, {
        code: activePartyCode,
        name: activePartyMeta?.campaignName
          ? `${activePartyMeta.campaignName} · ${activePartyMeta.name}`
          : activePartyMeta?.name || activePartyName || activePartyCode,
      });
    }
    return Array.from(map.values());
  }, [myParties, allSubscriptions, activePartyCode, activePartyMeta?.name, activePartyMeta?.campaignName, activePartyName, deletedPartyCodes]);

  // Real-time Profile, Friend Requests, Blocked Users, and Direct Party Invites subscriptions
  useEffect(() => {
    if (!user?.uid) {
      setMyProfile(null);
      setFriendRequests([]);
      setBlockedUsers([]);
      setPartyInvites([]);
      return;
    }
    const unsubProfile = subscribeToMyProfile(user.uid, (p) => setMyProfile(p));
    const unsubFriends = subscribeToFriendRequests(user.uid, (list) => setFriendRequests(list));
    const unsubBlocked = subscribeToBlockedUsers(user.uid, (list) => setBlockedUsers(list));
    const unsubInvites = subscribeToPartyInvites(user.uid, (list) => setPartyInvites(list));
    return () => {
      unsubProfile();
      unsubFriends();
      unsubBlocked();
      unsubInvites();
    };
  }, [user?.uid]);

  // React immediately to local SpaceTime saves/deletes performed inside SpaceTimeSheetView
  useEffect(() => {
    const onLocalStChanged = (evt: Event) => {
      setLocalStRevision((n) => n + 1);
      const detail = (evt as CustomEvent<{ action?: string; id?: string }>).detail;
      if (detail?.action === 'delete' && detail?.id && user?.uid) {
        const stillInCloud = cloudSpaceTimeChars.some((c) => c.id === detail.id);
        if (!stillInCloud) {
          void deleteDiscordSyncedCharacter(user.uid, detail.id).catch(() => {});
        }
      }
    };
    window.addEventListener('corps-local-spacetime-changed', onLocalStChanged);
    return () => window.removeEventListener('corps-local-spacetime-changed', onLocalStChanged);
  }, [user?.uid, cloudSpaceTimeChars]);

  const cloudCharsRef = useRef(cloudChars);
  cloudCharsRef.current = cloudChars;
  const localCharsRef = useRef(localChars);
  localCharsRef.current = localChars;
  const myCharSharesRef = useRef(myCharShares);
  myCharSharesRef.current = myCharShares;
  const joinedPartyCodesRef = useRef(joinedPartyCodes);
  joinedPartyCodesRef.current = joinedPartyCodes;
  const appliedDiscordMutationKeysRef = useRef<Set<string>>(new Set());
  const pullPendingDiscordUpdatesRef = useRef<(() => Promise<number>) | null>(null);

  // Real-time diff sync of saved CORPS + SpaceTime characters to Firestore Discord link (including empty rosters)
  useEffect(() => {
    if (!user?.uid || !cloudRosterReady) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const cfg = await loadUserDiscordConfig(user.uid);
        if (!cfg || cancelled) return;

        // Always pull pending Discord bot mutations before pushing web state so rapid bot edits aren't overwritten
        const pulled = pullPendingDiscordUpdatesRef.current
          ? await pullPendingDiscordUpdatesRef.current()
          : 0;
        if (cancelled || pulled > 0) return;

        const localSt = loadLocalSpaceTimeChars();
        const stMap = new Map(cloudSpaceTimeChars.map((c) => [c.id, c]));
        for (const l of localSt) if (!stMap.has(l.id)) stMap.set(l.id, { ...l, storage: 'cloud' });

        const payloadChars = await buildSyncedDiscordCharactersPayload({
          userUid: user.uid,
          corpsRecords: allChars,
          spaceTimeRecords: Array.from(stMap.values()),
          includeUnsavedActive: false,
        });
        const payloadBuilds = buildSyncedDiscordBuildsPayload(allBuilds);
        if (cancelled) return;

        const syncRes = await saveDiscordLinkAndSyncCharacters({
          uid: user.uid,
          linkKey: cfg.linkKey,
          discordId: cfg.discordId,
          discordUsername: cfg.discordUsername,
          characters: payloadChars,
          builds: payloadBuilds,
        });
        if (cancelled) return;

        if (syncRes.writtenCount > 0 || syncRes.deletedCount > 0) {
          const idToken = await user.getIdToken().catch(() => '');
          if (idToken) {
            await fetch('/api/discord/cache/invalidate', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({ discordId: cfg.discordId, linkKey: cfg.linkKey }),
            }).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('Background Discord sync failed:', err);
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [allChars, allBuilds, cloudSpaceTimeChars, localStRevision, cloudRosterReady, user?.uid]);

  // Sync user's Campaign Parties to Discord bot so `/corps combat start` can link directly to a Party or Solo sheet
  const myPartiesRef = useRef<PartyCollection[]>(myParties);
  myPartiesRef.current = myParties;
  useEffect(() => {
    if (!user?.uid || !cloudRosterReady) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const cfg = await loadUserDiscordConfig(user.uid);
        if (!cfg || cancelled) return;
        const idToken = await user.getIdToken().catch(() => '');
        if (!idToken || cancelled) return;
        const ownedCharIds = allChars.map((c) => c.id);
        const ownerIdsByCode = new Map<string, boolean>();
        for (const p of myParties) {
          ownerIdsByCode.set(p.id, p.ownerId === user.uid);
        }
        const partiesPayload = availableParties.map((p) => ({
          partyCode: p.code,
          partyName: p.name,
          charIds: ownedCharIds,
          isOwner: ownerIdsByCode.get(p.code) === true,
        }));
        await fetch('/api/discord/party-context', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            discordId: cfg.discordId,
            linkKey: cfg.linkKey,
            parties: partiesPayload,
          }),
        }).catch(() => {});
      } catch {
        // silent background sync
      }
    }, 1500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [availableParties, myParties, allChars, cloudRosterReady, user?.uid]);

  // Pull live Discord bot CORPS mutations (damage, inventory, forge) & channel defaults back into open sheets & cloud records
  useEffect(() => {
    if (!user?.uid || !cloudRosterReady) {
      pullPendingDiscordUpdatesRef.current = null;
      return;
    }
    let cancelled = false;
    let inflightPull: Promise<number> | null = null;

    const pullPendingDiscordUpdates = async (): Promise<number> => {
      if (cancelled) return 0;
      if (inflightPull) return inflightPull;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return 0;

      inflightPull = (async (): Promise<number> => {
        let appliedCount = 0;
        try {
          const cfg = await loadUserDiscordConfig(user.uid);
          if (!cfg || cancelled) return 0;
          const idToken = await user.getIdToken().catch(() => '');
          if (!idToken || cancelled) return 0;

          const params = new URLSearchParams({
            discordId: cfg.discordId,
            linkKey: cfg.linkKey,
          });
          const resp = await fetch(`/api/discord/pending-updates?${params.toString()}`, {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (!resp.ok || cancelled) return 0;
          const data = (await resp.json().catch(() => null)) as {
            updates?: Array<{
              mutationId: string;
              charId: string;
              charName: string;
              mutatedAtMs: number;
              summary: string;
              corpsStateJson: string;
            }>;
            channelDefaults?: DiscordChannelDefaultInput[];
            combatUpdates?: Array<{
              syncId: string;
              channelId: string;
              linkedPartyCode?: string;
              linkedPartyName?: string;
              soloCharId?: string;
              ended?: boolean;
              mutatedAtMs: number;
              sessionJson: string;
            }>;
          } | null;

          const updates = Array.isArray(data?.updates) ? data!.updates : [];
          const channelDefaults = Array.isArray(data?.channelDefaults) ? data!.channelDefaults : [];
          const combatUpdates = Array.isArray(data?.combatUpdates) ? data!.combatUpdates : [];
          if (updates.length === 0 && channelDefaults.length === 0 && combatUpdates.length === 0) return 0;
          if (cancelled) return 0;

          let ackedChannelIds: string[] = [];
          if (channelDefaults.length > 0) {
            try {
              ackedChannelIds = await saveDiscordChannelDefaults(
                user.uid,
                cfg.linkKey,
                cfg.discordId,
                channelDefaults
              );
            } catch (err) {
              console.warn('Discord channel default sync warning:', err);
            }
          }

          const ackIds: string[] = [];
          if (updates.length > 0 && !cancelled) {
            const mergeBotState = (prev: CorpsCharacter, bot: Partial<CorpsCharacter>): CorpsCharacter => {
              const prevImgById = new Map<string, string>();
              for (const it of prev.equipment || []) {
                if (it.id && it.imageData) prevImgById.set(it.id, it.imageData);
              }
              const nextEquipment = Array.isArray(bot.equipment)
                ? bot.equipment.map((it) => ({
                    ...it,
                    imageData: it.imageData || prevImgById.get(it.id) || '',
                  }))
                : prev.equipment;
              return {
                ...prev,
                hitLocs: bot.hitLocs ? { ...prev.hitLocs, ...bot.hitLocs } : prev.hitLocs,
                bleedingWounds: Array.isArray(bot.bleedingWounds) ? bot.bleedingWounds : prev.bleedingWounds,
                injuries: Array.isArray(bot.injuries) ? bot.injuries : prev.injuries,
                cumulativeLethalTaken:
                  typeof bot.cumulativeLethalTaken === 'number'
                    ? bot.cumulativeLethalTaken
                    : prev.cumulativeLethalTaken,
                exertionUsed:
                  typeof bot.exertionUsed === 'number'
                    ? bot.exertionUsed
                    : prev.exertionUsed,
                equipment: nextEquipment,
              };
            };

            const latestCloudById = new Map<string, SavedCharacterRecord>();
            for (const c of cloudCharsRef.current) {
              latestCloudById.set(c.id, c);
              latestCloudById.set(sanitizeCharDocId(c.id, 0), c);
            }
            const latestLocalById = new Map<string, SavedCharacterRecord>();
            for (const c of localCharsRef.current) {
              latestLocalById.set(c.id, c);
              latestLocalById.set(sanitizeCharDocId(c.id, 0), c);
            }
            const curShares = myCharSharesRef.current;
            const curParties = joinedPartyCodesRef.current;
            const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';

            for (const u of updates) {
              if (!u?.mutationId || !u?.charId || !u?.corpsStateJson) continue;
              const dedupeKey = `${u.charId}:${u.mutationId}`;
              if (appliedDiscordMutationKeysRef.current.has(dedupeKey)) {
                ackIds.push(u.mutationId);
                continue;
              }
              let parsedBot: Partial<CorpsCharacter> | null = null;
              try {
                parsedBot = JSON.parse(u.corpsStateJson) as Partial<CorpsCharacter>;
              } catch {
                parsedBot = null;
              }
              if (!parsedBot) {
                ackIds.push(u.mutationId);
                continue;
              }

              const botState = parsedBot;
              let persisted = true;
              const cleanUpdateCharId = sanitizeCharDocId(u.charId, 0);

              // 1. Update any open own tab for this CORPS character immediately
              setCharTabs((prev) =>
                prev.map((t) => {
                  if (t.kind !== 'own') return t;
                  const recMatch =
                    t.recordId === u.charId ||
                    t.character.id === u.charId ||
                    (t.recordId ? sanitizeCharDocId(t.recordId, 0) === cleanUpdateCharId : false) ||
                    sanitizeCharDocId(t.character.id, 0) === cleanUpdateCharId;
                  if (!recMatch) return t;
                  return { ...t, character: mergeBotState(t.character, botState) };
                })
              );

              // 2. Persist back to saved cloud record if present
              const existingCloud = latestCloudById.get(u.charId) || latestCloudById.get(cleanUpdateCharId);
              if (existingCloud) {
                try {
                  const prevParsed = JSON.parse(existingCloud.payloadJson || '{}') as CorpsCharacter;
                  const merged = mergeBotState(prevParsed, botState);
                  const nextRec: SavedCharacterRecord = {
                    ...existingCloud,
                    payloadJson: JSON.stringify(merged),
                    updatedAtMs: Date.now(),
                  };
                  const saved = await saveCloudCharacter(user.uid, nextRec, true);
                  latestCloudById.set(saved.id, saved);
                  latestCloudById.set(sanitizeCharDocId(saved.id, 0), saved);
                  setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
                  if (curShares.length > 0 || curParties.length > 0) {
                    void syncCharacterToMySharesAndParties(
                      user.uid,
                      ownerAlias,
                      saved,
                      curShares,
                      curParties
                    ).catch((err) => console.warn('Discord update share/party sync warning:', err));
                  }
                } catch (err) {
                  persisted = false;
                  console.error('Failed persisting Discord character update to Cloud:', err);
                  showToast(
                    err instanceof Error
                      ? `Discord update for ${u.charName || 'character'} failed to save to Cloud: ${err.message}`
                      : 'Discord character update failed to save to Cloud.'
                  );
                }
              } else {
                const existingLocal = latestLocalById.get(u.charId) || latestLocalById.get(cleanUpdateCharId);
                if (existingLocal) {
                  try {
                    const prevParsed = JSON.parse(existingLocal.payloadJson || '{}') as CorpsCharacter;
                    const merged = mergeBotState(prevParsed, botState);
                    const nextRec: SavedCharacterRecord = {
                      ...existingLocal,
                      payloadJson: JSON.stringify(merged),
                      updatedAtMs: Date.now(),
                    };
                    const nextLocal = await upsertLocalCharacterAsync(nextRec);
                    latestLocalById.set(nextRec.id, nextRec);
                    latestLocalById.set(sanitizeCharDocId(nextRec.id, 0), nextRec);
                    setLocalChars(nextLocal);
                  } catch (err) {
                    persisted = false;
                    console.error('Failed persisting Discord character update locally:', err);
                  }
                }
              }

              if (persisted) {
                appliedDiscordMutationKeysRef.current.add(dedupeKey);
                ackIds.push(u.mutationId);
                appliedCount++;
              }
            }
          }

          const ackCombatSyncIds: string[] = [];
          if (combatUpdates.length > 0 && !cancelled) {
            const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';
            const latestCloudById = new Map<string, SavedCharacterRecord>();
            for (const c of cloudCharsRef.current) {
              latestCloudById.set(c.id, c);
              latestCloudById.set(sanitizeCharDocId(c.id, 0), c);
            }
            const latestLocalById = new Map<string, SavedCharacterRecord>();
            for (const c of localCharsRef.current) {
              latestLocalById.set(c.id, c);
              latestLocalById.set(sanitizeCharDocId(c.id, 0), c);
            }
            for (const cu of combatUpdates) {
              if (!cu?.syncId || !cu?.sessionJson) continue;
              const dedupeKey = `combat:${cu.syncId}`;
              if (appliedDiscordMutationKeysRef.current.has(dedupeKey)) {
                ackCombatSyncIds.push(cu.syncId);
                continue;
              }
              let parsedCombat: CorpsCombatSession | null = null;
              try {
                parsedCombat = JSON.parse(cu.sessionJson) as CorpsCombatSession;
              } catch {
                parsedCombat = null;
              }
              if (!parsedCombat) {
                ackCombatSyncIds.push(cu.syncId);
                continue;
              }

              let syncedOk = true;
              const partyCode = (cu.linkedPartyCode || parsedCombat.linkedPartyCode || '').trim();
              const soloCharId = (cu.soloCharId || parsedCombat.soloCharId || '').trim();

              if (partyCode) {
                try {
                  const isGmOwner = myPartiesRef.current.some(
                    (p) => p.id === partyCode && p.ownerId === user.uid
                  );
                  const { id: _ignoreId, partyId: _ignorePartyId, updatedAtMs: _ignoreTs, ...restCombat } =
                    parsedCombat;
                  await savePartyCombatState(
                    partyCode,
                    {
                      ...restCombat,
                      active: cu.ended ? false : Boolean(parsedCombat.active),
                      updatedByUid: user.uid,
                      updatedByName: `${ownerAlias} (Discord)`,
                    } as Omit<PartyCombatTrackerState, 'id' | 'partyId' | 'updatedAtMs'>,
                    { isGmOwner }
                  );
                } catch (err) {
                  syncedOk = false;
                  console.warn('Discord party combat sync warning:', err);
                }
              } else if (soloCharId) {
                const nextSolo = cu.ended || !parsedCombat.active ? undefined : parsedCombat;
                const cleanSoloId = sanitizeCharDocId(soloCharId, 0);
                setCharTabs((prev) =>
                  prev.map((t) => {
                    if (t.kind !== 'own') return t;
                    const recMatch =
                      t.recordId === soloCharId ||
                      t.character.id === soloCharId ||
                      (t.recordId ? sanitizeCharDocId(t.recordId, 0) === cleanSoloId : false) ||
                      sanitizeCharDocId(t.character.id, 0) === cleanSoloId;
                    if (!recMatch) return t;
                    return { ...t, character: { ...t.character, soloCombat: nextSolo } };
                  })
                );
                const existingCloud = latestCloudById.get(soloCharId) || latestCloudById.get(cleanSoloId);
                if (existingCloud) {
                  try {
                    const prevParsed = JSON.parse(existingCloud.payloadJson || '{}') as CorpsCharacter;
                    const nextRec: SavedCharacterRecord = {
                      ...existingCloud,
                      payloadJson: JSON.stringify({ ...prevParsed, soloCombat: nextSolo }),
                      updatedAtMs: Date.now(),
                    };
                    const saved = await saveCloudCharacter(user.uid, nextRec, true);
                    setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
                  } catch (err) {
                    syncedOk = false;
                    console.warn('Discord solo combat cloud sync warning:', err);
                  }
                } else {
                  const existingLocal = latestLocalById.get(soloCharId) || latestLocalById.get(cleanSoloId);
                  if (existingLocal) {
                    try {
                      const prevParsed = JSON.parse(existingLocal.payloadJson || '{}') as CorpsCharacter;
                      const nextRec: SavedCharacterRecord = {
                        ...existingLocal,
                        payloadJson: JSON.stringify({ ...prevParsed, soloCombat: nextSolo }),
                        updatedAtMs: Date.now(),
                      };
                      const nextLocal = await upsertLocalCharacterAsync(nextRec);
                      setLocalChars(nextLocal);
                    } catch {
                      syncedOk = false;
                    }
                  }
                }
              }

              if (syncedOk) {
                appliedDiscordMutationKeysRef.current.add(dedupeKey);
                ackCombatSyncIds.push(cu.syncId);
                appliedCount++;
              }
            }
          }

          if ((ackIds.length > 0 || ackedChannelIds.length > 0 || ackCombatSyncIds.length > 0) && !cancelled) {
            await fetch('/api/discord/pending-updates/ack', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                discordId: cfg.discordId,
                linkKey: cfg.linkKey,
                mutationIds: ackIds,
                channelIds: ackedChannelIds,
                combatSyncIds: ackCombatSyncIds,
              }),
            }).catch(() => {});
          }
        } catch {
          // silent background pull
        } finally {
          inflightPull = null;
        }
        return appliedCount;
      })();

      return inflightPull;
    };

    pullPendingDiscordUpdatesRef.current = pullPendingDiscordUpdates;
    void pullPendingDiscordUpdates();

    // Real-time SSE push stream (<100ms updates when Discord commands or combat run)
    let streamConnected = false;
    let streamAbort: AbortController | null = null;
    let reconnectTimer: number | null = null;
    let reconnectDelayMs = 1_500;

    const connectStream = async () => {
      if (cancelled) return;
      try {
        const cfg = await loadUserDiscordConfig(user.uid);
        if (!cfg || cancelled) return;
        const idToken = await user.getIdToken().catch(() => '');
        if (!idToken || cancelled) return;

        streamAbort = new AbortController();
        const params = new URLSearchParams({
          discordId: cfg.discordId,
          linkKey: cfg.linkKey,
        });
        const resp = await fetch(`/api/discord/stream?${params.toString()}`, {
          headers: { Authorization: `Bearer ${idToken}` },
          signal: streamAbort.signal,
        });
        if (!resp.ok || !resp.body || cancelled) {
          throw new Error(`Stream ${resp.status}`);
        }
        streamConnected = true;
        reconnectDelayMs = 1_500;
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() || '';
          for (const chunk of chunks) {
            if (chunk.includes('"type":"update"')) {
              void pullPendingDiscordUpdates();
            }
          }
        }
      } catch {
        // fallback poll handles brief drops
      } finally {
        streamConnected = false;
        if (!cancelled) {
          const delay = reconnectDelayMs;
          reconnectDelayMs = Math.min(15_000, Math.round(reconnectDelayMs * 1.6));
          reconnectTimer = window.setTimeout(() => void connectStream(), delay);
        }
      }
    };
    void connectStream();

    // Safety-net fallback poll (12s when SSE stream is active, 3s if disconnected)
    let pollTick = 0;
    const interval = window.setInterval(() => {
      pollTick++;
      if (!streamConnected || pollTick % 4 === 0) {
        void pullPendingDiscordUpdates();
      }
    }, 3_000);
    const onFocus = () => void pullPendingDiscordUpdates();
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void pullPendingDiscordUpdates();
      }
    };
    window.addEventListener('focus', onFocus);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    return () => {
      cancelled = true;
      pullPendingDiscordUpdatesRef.current = null;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        streamAbort?.abort();
      } catch {
        // ignore
      }
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [user?.uid, cloudRosterReady]);

  // Subscribe in real time to every open shared/party character tab without tearing down on tab switches
  const openSharedTabsKey = useMemo(
    () =>
      charTabs
        .filter((t) => t.kind === 'shared' && t.shareSource)
        .map((t) => `${t.tabId}|${t.shareSource!.sourceType}|${t.shareSource!.code}|${t.shareSource!.charId}`)
        .join(';;'),
    [charTabs]
  );

  useEffect(() => {
    if (!openSharedTabsKey) return;
    let cancelled = false;
    const entries = openSharedTabsKey.split(';;').filter(Boolean);
    const unsubs: (() => void)[] = [];

    for (const entry of entries) {
      const [tabId, rawSourceType, code, charId] = entry.split('|');
      const sourceType = rawSourceType === 'party' ? 'party' : 'char_share';
      const unsub = subscribeToSingleSharedCharacter(
        sourceType,
        code,
        charId,
        (snap) => {
          setCharTabs((prev) =>
            prev.map((t) => {
              if (t.tabId !== tabId || t.kind !== 'shared' || !t.shareSource) return t;
              if (!snap) {
                return {
                  ...t,
                  shareSource: {
                    ...t.shareSource,
                    connectionError: 'Character was removed from this share or party.',
                  },
                };
              }
              const parsed = parseSharedCharacterPayload(snap);
              const prevResolvedById = new Map(
                t.character.photos
                  .filter((p) => p.id && isRenderableMediaUrl(p.imageData))
                  .map((p) => [p.id, p.imageData])
              );
              const mergedPhotos = parsed.photos.map((p) =>
                isMediaPointer(p.imageData) && prevResolvedById.has(p.id)
                  ? { ...p, imageData: prevResolvedById.get(p.id)! }
                  : p
              );
              const nextIdx =
                mergedPhotos.length > 0
                  ? Math.min(t.character.activePhotoIdx, mergedPhotos.length - 1)
                  : 0;
              return {
                ...t,
                character: {
                  ...parsed,
                  photos: mergedPhotos,
                  photoViewMode: t.character.photoViewMode,
                  activePhotoIdx: nextIdx,
                },
                shareSource: {
                  ...t.shareSource,
                  ownerId: snap.ownerId,
                  ownerName: snap.ownerName,
                  presencePrivacy: sanitizePresencePrivacy(snap.presencePrivacy),
                  connectionError: null,
                },
              };
            })
          );
          if (snap && snap.payloadJson.includes(CLOUD_MEDIA_PREFIX)) {
            const mediaScope =
              sourceType === 'party'
                ? ({ kind: 'party_member', partyCode: code, uid: snap.ownerId, charId: snap.id } as const)
                : ({ kind: 'char_share', shareCode: code, uid: snap.ownerId, charId: snap.id } as const);
            void hydrateCharacterPayloadMedia(snap.payloadJson, mediaScope)
              .then((hydratedJson) => {
                if (cancelled) return;
                const hydratedChar = JSON.parse(hydratedJson) as Partial<CorpsCharacter>;
                if (!Array.isArray(hydratedChar.photos)) return;
                const resolvedMap = new Map(
                  hydratedChar.photos
                    .filter((p) => p && typeof p.id === 'string' && isRenderableMediaUrl(p.imageData))
                    .map((p) => [p.id, p.imageData])
                );
                if (resolvedMap.size === 0) return;
                setCharTabs((prev) =>
                  prev.map((t) => {
                    if (t.tabId !== tabId || t.kind !== 'shared') return t;
                    let changed = false;
                    const nextPhotos = t.character.photos.map((p) => {
                      const nextData = resolvedMap.get(p.id);
                      if (nextData && nextData !== p.imageData) {
                        changed = true;
                        return { ...p, imageData: nextData };
                      }
                      return p;
                    });
                    return changed ? { ...t, character: { ...t.character, photos: nextPhotos } } : t;
                  })
                );
              })
              .catch(() => {});
          }
        },
        (presenceList) => {
          setCharTabs((prev) =>
            prev.map((t) => {
              if (t.tabId !== tabId || t.kind !== 'shared' || !t.shareSource) return t;
              return {
                ...t,
                shareSource: {
                  ...t.shareSource,
                  livePresence: presenceList,
                },
              };
            })
          );
        },
        (errMsg) => {
          setCharTabs((prev) =>
            prev.map((t) => {
              if (t.tabId !== tabId || t.kind !== 'shared' || !t.shareSource) return t;
              return {
                ...t,
                shareSource: {
                  ...t.shareSource,
                  connectionError: errMsg,
                },
              };
            })
          );
        }
      );
      unsubs.push(unsub);
    }

    return () => {
      cancelled = true;
      for (const u of unsubs) u();
    };
  }, [openSharedTabsKey]);

  // Automatically hydrate any unresolved cloudmedia:// / idbmedia:// (or draft-stripped) photos
  // in open CORPS and SpaceTime tabs whenever the user is signed in or cloud records arrive.
  const autoHydratedPhotoKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    autoHydratedPhotoKeysRef.current.clear();
  }, [user?.uid]);

  useEffect(() => {
    let cancelled = false;
    const uid = user?.uid || '';

    // 1. Own CORPS tabs with unresolved media pointers
    for (const t of charTabs) {
      if (t.kind !== 'own') continue;
      const pending = (t.character.photos || []).filter((p) => p && isMediaPointer(p.imageData));
      if (pending.length === 0) continue;
      const charId = t.recordId || t.character.id;
      const needsCloud = pending.some((p) => p.imageData.startsWith(CLOUD_MEDIA_PREFIX));
      if (needsCloud && (!uid || !charId)) continue;
      const attemptKey = `corps|${uid}|${t.tabId}|${charId}|${pending.map((p) => `${p.id}:${p.imageData}`).join(',')}`;
      if (autoHydratedPhotoKeysRef.current.has(attemptKey)) continue;
      autoHydratedPhotoKeysRef.current.add(attemptKey);

      const scope =
        needsCloud && uid && charId ? ({ kind: 'user', uid, charId } as const) : undefined;
      void hydrateCharacterPayloadMedia(JSON.stringify({ photos: t.character.photos }), scope)
        .then((hydratedJson) => {
          if (cancelled) return;
          const hydrated = JSON.parse(hydratedJson) as { photos?: CharPhoto[] };
          if (!Array.isArray(hydrated.photos)) return;
          const resolvedById = new Map(
            hydrated.photos
              .filter((p) => p && typeof p.id === 'string' && isRenderableMediaUrl(p.imageData))
              .map((p) => [p.id, p.imageData])
          );
          if (resolvedById.size === 0) return;
          suppressEditMarkRef.current = true;
          setCharTabs((prev) =>
            prev.map((tab) => {
              if (tab.tabId !== t.tabId || tab.kind !== 'own') return tab;
              let changed = false;
              const nextPhotos = tab.character.photos.map((p) => {
                if (!isRenderableMediaUrl(p.imageData) && resolvedById.has(p.id)) {
                  changed = true;
                  return { ...p, imageData: resolvedById.get(p.id)! };
                }
                return p;
              });
              return changed ? { ...tab, character: { ...tab.character, photos: nextPhotos } } : tab;
            })
          );
        })
        .catch(() => {});
    }

    // 2. SpaceTime / TimeLords tabs with unresolved pointers or previously draft-stripped empty photos
    for (const t of stCharTabs) {
      const charId = t.recordId || t.character.id;
      const cloudMatch = charId ? cloudSpaceTimeChars.find((c) => c.id === charId) : undefined;
      const isCloudBacked = t.storage === 'cloud' || Boolean(cloudMatch);
      const photos = t.character.photos || [];
      const pending = photos.filter(
        (p) => p && (isMediaPointer(p.imageData) || (!p.imageData && isCloudBacked))
      );
      if (pending.length === 0) continue;

      const needsCloud =
        isCloudBacked &&
        pending.some((p) => !p.imageData || p.imageData.startsWith(CLOUD_MEDIA_PREFIX));
      if (needsCloud && (!uid || !charId)) continue;

      // Recover any empty imageData slots from the matching cloud record's photo pointers first
      let cloudPhotoPointerById = new Map<string, string>();
      if (cloudMatch) {
        try {
          const parsedCloud = JSON.parse(cloudMatch.payloadJson || '{}') as { photos?: CharPhoto[] };
          if (Array.isArray(parsedCloud.photos)) {
            cloudPhotoPointerById = new Map(
              parsedCloud.photos
                .filter((p) => p && typeof p.id === 'string' && typeof p.imageData === 'string' && p.imageData.length > 0)
                .map((p) => [p.id, p.imageData])
            );
          }
        } catch {
          // ignore parse error
        }
      }

      const candidatePhotos = photos.map((p) => {
        if (!p.imageData && isCloudBacked) {
          const recovered = cloudPhotoPointerById.get(p.id);
          if (recovered) return { ...p, imageData: recovered };
          if (p.id) return { ...p, imageData: `${CLOUD_MEDIA_PREFIX}${p.id}` };
        }
        return p;
      });
      const stillActionable = candidatePhotos.filter(
        (p) => isMediaPointer(p.imageData) || (!photos.find((orig) => orig.id === p.id)?.imageData && isRenderableMediaUrl(p.imageData))
      );
      if (stillActionable.length === 0) continue;

      const attemptKey = `st|${uid}|${t.tabId}|${charId}|${stillActionable.map((p) => `${p.id}:${p.imageData}`).join(',')}`;
      if (autoHydratedPhotoKeysRef.current.has(attemptKey)) continue;
      autoHydratedPhotoKeysRef.current.add(attemptKey);

      const scope =
        isCloudBacked && uid && charId ? ({ kind: 'user', uid, charId } as const) : undefined;
      void hydrateCharacterPayloadMedia(JSON.stringify({ photos: candidatePhotos }), scope)
        .then((hydratedJson) => {
          if (cancelled) return;
          const hydrated = JSON.parse(hydratedJson) as { photos?: CharPhoto[] };
          if (!Array.isArray(hydrated.photos)) return;
          const resolvedById = new Map(
            hydrated.photos
              .filter((p) => p && typeof p.id === 'string' && isRenderableMediaUrl(p.imageData))
              .map((p) => [p.id, p.imageData])
          );
          if (resolvedById.size === 0) return;
          setStCharTabs((prev) =>
            prev.map((tab) => {
              if (tab.tabId !== t.tabId) return tab;
              let changed = false;
              const nextPhotos = (tab.character.photos || []).map((p) => {
                if (!isRenderableMediaUrl(p.imageData) && resolvedById.has(p.id)) {
                  changed = true;
                  return { ...p, imageData: resolvedById.get(p.id)! };
                }
                return p;
              });
              return changed ? { ...tab, character: { ...tab.character, photos: nextPhotos } } : tab;
            })
          );
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [user?.uid, charTabs, stCharTabs, cloudSpaceTimeChars]);

  // Mark active own character edits (NEVER mark editing when sheet is locked or shared!)
  useEffect(() => {
    if (isActiveSharedTab || activeCharTab.locked) {
      lastCharEditAtRef.current = 0;
      return;
    }
    if (suppressEditMarkRef.current) {
      suppressEditMarkRef.current = false;
      return;
    }
    lastCharEditAtRef.current = Date.now();
  }, [character, isActiveSharedTab, activeCharTab.locked]);

  // Auto-publish E2E public key on sign-in so party members can message you immediately
  useEffect(() => {
    if (!user?.uid || !isWebCryptoAvailable()) return;
    const displayName = user.displayName || user.email?.split('@')[0] || 'Operative';
    let cancelled = false;
    void (async () => {
      try {
        const id = await getOrCreateLocalIdentity(user.uid);
        if (!cancelled) {
          await publishUserPublicKey(user.uid, displayName, id.publicKeyJwk, id.fingerprint);
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, user?.displayName, user?.email]);

  const persistReadMarkers = (patch: { dmMs?: number; partyCode?: string; partyMs?: number }) => {
    if (patch.dmMs && patch.dmMs > lastSeenDmMsRef.current) {
      lastSeenDmMsRef.current = patch.dmMs;
      try {
        localStorage.setItem('corps_last_seen_dm_ms_v1', String(patch.dmMs));
      } catch {
        // ignore
      }
    }
    if (patch.partyCode && patch.partyMs) {
      const prev = lastSeenPartyChatByPartyRef.current[patch.partyCode] || 0;
      if (patch.partyMs > prev) {
        lastSeenPartyChatByPartyRef.current = {
          ...lastSeenPartyChatByPartyRef.current,
          [patch.partyCode]: patch.partyMs,
        };
        lastSeenPartyChatMsRef.current = Math.max(lastSeenPartyChatMsRef.current, patch.partyMs);
        try {
          localStorage.setItem('corps_last_seen_pchat_ms_v1', String(lastSeenPartyChatMsRef.current));
          localStorage.setItem(
            'corps_last_seen_pchat_map_v1',
            JSON.stringify(lastSeenPartyChatByPartyRef.current)
          );
        } catch {
          // ignore
        }
      }
    }
    if (!user?.uid) return;
    if (readMarkerSyncTimerRef.current) window.clearTimeout(readMarkerSyncTimerRef.current);
    const uid = user.uid;
    readMarkerSyncTimerRef.current = window.setTimeout(() => {
      void saveUserReadMarkers(uid, {
        lastSeenDmMs: lastSeenDmMsRef.current,
        lastSeenPartyChatByParty: lastSeenPartyChatByPartyRef.current,
      }).catch(() => {});
    }, 800);
  };

  // Cross-device read watermarks sync from Firestore (/users/{uid}/notification_state/read_markers)
  useEffect(() => {
    if (!user?.uid) return;
    const unsub = subscribeToUserReadMarkers(user.uid, (markers) => {
      if (!markers) return;
      if (markers.lastSeenDmMs > lastSeenDmMsRef.current) {
        lastSeenDmMsRef.current = markers.lastSeenDmMs;
        try {
          localStorage.setItem('corps_last_seen_dm_ms_v1', String(markers.lastSeenDmMs));
        } catch {
          // ignore
        }
      }
      const mergedMap = { ...lastSeenPartyChatByPartyRef.current };
      let changed = false;
      for (const [pCode, ts] of Object.entries(markers.lastSeenPartyChatByParty || {})) {
        if (ts > (mergedMap[pCode] || 0)) {
          mergedMap[pCode] = ts;
          changed = true;
        }
      }
      if (changed) {
        lastSeenPartyChatByPartyRef.current = mergedMap;
        try {
          localStorage.setItem('corps_last_seen_pchat_map_v1', JSON.stringify(mergedMap));
        } catch {
          // ignore
        }
      }
    });
    return () => unsub();
  }, [user?.uid]);

  // Global E2E DM threads watcher for header unread count & audible notification ping
  useEffect(() => {
    if (!user?.uid) {
      setDmUnreadCount(0);
      dmThreadsHydratedRef.current = false;
      return;
    }
    dmThreadsHydratedRef.current = false;
    const unsub = subscribeMyDmThreads(user.uid, (threads) => {
      if (sidebarOpen && sidebarPanel === 'dm') {
        persistReadMarkers({ dmMs: Date.now() });
        setDmUnreadCount(0);
        dmThreadsHydratedRef.current = true;
        return;
      }
      const unread = threads.filter((t) => t.updatedAtMs > lastSeenDmMsRef.current).length;
      setDmUnreadCount(unread);
      const newestMs = threads.reduce((mx, t) => Math.max(mx, t.updatedAtMs), 0);
      if (dmThreadsHydratedRef.current && newestMs > lastDmPingMsRef.current && unread > 0) {
        lastDmPingMsRef.current = newestMs;
        playNotificationPing('message');
      } else if (!dmThreadsHydratedRef.current) {
        lastDmPingMsRef.current = newestMs;
      }
      dmThreadsHydratedRef.current = true;
    });
    return () => unsub();
  }, [user?.uid, sidebarOpen, sidebarPanel]);

  const myChatMentionTerms = useMemo<string[]>(() => {
    const terms: string[] = [];
    const add = (raw?: string | null) => {
      if (!raw) return;
      const clean = raw
        .trim()
        .replace(/[^A-Za-z0-9_.\s-]/g, '')
        .replace(/\s+/g, '_')
        .toLowerCase();
      if (clean.length >= 2) terms.push(clean);
      const first = raw.trim().split(/\s+/)[0]?.replace(/[^A-Za-z0-9_.-]/g, '').toLowerCase();
      if (first && first.length >= 2 && first !== clean) terms.push(first);
    };
    add(myProfile?.displayName);
    add(user?.displayName);
    add(user?.email?.split('@')[0]);
    if (user?.uid && activePartyMeta?.ownerId === user.uid) terms.push('gm');
    for (const m of activePartyMembers) {
      if (m.ownerId === user?.uid) add(m.name);
    }
    return Array.from(new Set(terms));
  }, [myProfile?.displayName, user?.displayName, user?.email, user?.uid, activePartyMeta?.ownerId, activePartyMembers]);

  const myChatMentionTermsRef = useRef<string[]>([]);
  myChatMentionTermsRef.current = myChatMentionTerms;

  const isMyCombatTurn = useMemo(() => {
    if (!user?.uid || !activePartyCombatState?.active) return false;
    const curSeg = activePartyCombatState.currentSegment;
    if (typeof curSeg === 'number') {
      const segHit = activePartyCombatState.combatants.some(
        (c) =>
          c.ownerUid === user.uid &&
          !c.holdingAction &&
          c.status === 'active' &&
          (c.nextActionSegment ?? c.initiative) === curSeg
      );
      if (segHit) return true;
    }
    const active = activePartyCombatState.combatants[activePartyCombatState.turnIndex];
    return Boolean(active && active.ownerUid && active.ownerUid === user.uid);
  }, [user?.uid, activePartyCombatState]);

  // Subscribe to active party's live meta, members, presence, carries, chat, combat, handouts, skill trees, activity logs & action requests
  useEffect(() => {
    if (!activePartyCode) {
      setActivePartyMeta(null);
      setActivePartyName('');
      setActivePartyMembers([]);
      setActivePartyPresence([]);
      setActivePartyCarries([]);
      setActivePartyStash([]);
      setActivePartySplitPurchases([]);
      setActivePartyChatMessages([]);
      setActivePartyActionRequests([]);
      setActivePartyActivityLogs([]);
      setActivePartyCombatState(null);
      setActivePartyHandouts([]);
      setPartySkillTrees([]);
      setPartyCulturalLimits([]);
      setPartyDutyPackages([]);
      setPartyChatUnreadCount(0);
      setPartyMentionUnreadCount(0);
      return;
    }
    partyChatHydratedRef.current = false;
    actionReqsHydratedRef.current = false;

    const hadHydratedPartyRef = { current: false };
    const lastKnownPartyNameRef = { current: activePartyName || activePartyCode };

    const unsubParty = subscribeToParty(
      activePartyCode,
      (meta) => {
        if (!meta) {
          // Party was deleted by host or no longer exists: immediately un-sync characters, shared gear, carries & hosting state
          const deletedName = lastKnownPartyNameRef.current;
          const wasHydrated = hadHydratedPartyRef.current;
          handlePartyDeletedRef.current(activePartyCode, {
            remoteDeleted: wasHydrated,
            deletedName,
          });
          return;
        }
        hadHydratedPartyRef.current = true;
        lastKnownPartyNameRef.current = meta.name || activePartyCode;
        setActivePartyMeta(meta);
        setActivePartyName(meta.name || activePartyCode);
        setMyParties((prev) =>
          prev.some((p) => p.id === meta.id)
            ? prev.map((p) => (p.id === meta.id ? meta : p))
            : prev
        );
      },
      (members) => setActivePartyMembers(members),
      (stash) => setActivePartyStash(stash),
      (presence) => setActivePartyPresence(presence),
      () => {}
    );
    const unsubCarries = subscribeToPartyCarries(activePartyCode, (carries) =>
      setActivePartyCarries(carries)
    );
    const unsubSplits = subscribeToPartySplitPurchases(activePartyCode, (splits) =>
      setActivePartySplitPurchases(splits)
    );
    const unsubSkillTrees = subscribeToPartySkillTrees(activePartyCode, (trees) =>
      setPartySkillTrees(trees)
    );
    const unsubCulturalLimits = subscribeToPartyCulturalLimits(activePartyCode, (packs) =>
      setPartyCulturalLimits(packs)
    );
    const unsubDutyPackages = subscribeToPartyDutyPackages(activePartyCode, (pkgs) =>
      setPartyDutyPackages(pkgs)
    );
    const unsubLogs = subscribeToPartyActivityLogs(activePartyCode, (logs) =>
      setActivePartyActivityLogs(logs)
    );
    const unsubHandouts = subscribeToPartyHandouts(
      activePartyCode,
      user?.uid ?? null,
      (list) => setActivePartyHandouts(list)
    );
    const unsubChat = subscribeToPartyChat(activePartyCode, (msgs) => {
      setActivePartyChatMessages(msgs);
      if (sidebarOpen && sidebarPanel === 'party_chat') {
        persistReadMarkers({ partyCode: activePartyCode, partyMs: Date.now() });
        setPartyChatUnreadCount(0);
        setPartyMentionUnreadCount(0);
        partyChatHydratedRef.current = true;
        return;
      }
      const lastSeenForParty = Math.max(
        lastSeenPartyChatByPartyRef.current[activePartyCode] || 0,
        lastSeenPartyChatMsRef.current
      );
      const othersNew = msgs.filter(
        (m) => m.senderId !== user?.uid && !m.deleted && m.createdAtMs > lastSeenForParty
      );
      setPartyChatUnreadCount(othersNew.length);

      const terms = myChatMentionTermsRef.current;
      const mentionsNew = othersNew.filter((m) => {
        if (!m.text || !m.text.includes('@')) return false;
        const matches = m.text.match(/(?:^|[\s([{"'])@([A-Za-z0-9_.-]{1,32})/g) || [];
        return matches.some((raw) => {
          const handle = raw.replace(/^[\s([{"']*@/, '').toLowerCase();
          return (
            handle === 'everyone' ||
            handle === 'party' ||
            terms.some((t) => t === handle || handle.startsWith(t) || t.startsWith(handle))
          );
        });
      });
      setPartyMentionUnreadCount(mentionsNew.length);

      const newestOtherMs = othersNew.reduce((mx, m) => Math.max(mx, m.createdAtMs), 0);
      const newestMention = mentionsNew[mentionsNew.length - 1];
      if (
        partyChatHydratedRef.current &&
        newestMention &&
        newestMention.createdAtMs > lastMentionPingMsRef.current
      ) {
        lastMentionPingMsRef.current = newestMention.createdAtMs;
        lastPartyChatPingMsRef.current = Math.max(lastPartyChatPingMsRef.current, newestOtherMs);
        playNotificationPing('request');
        showToast(`${newestMention.senderName} mentioned you in Party Chat!`);
      } else if (
        partyChatHydratedRef.current &&
        newestOtherMs > lastPartyChatPingMsRef.current &&
        othersNew.length > 0
      ) {
        lastPartyChatPingMsRef.current = newestOtherMs;
        playNotificationPing('message');
      } else if (!partyChatHydratedRef.current) {
        lastPartyChatPingMsRef.current = newestOtherMs;
        if (newestMention) lastMentionPingMsRef.current = newestMention.createdAtMs;
      }
      partyChatHydratedRef.current = true;
    });
    const unsubReqs = subscribeToPartyActionRequests(activePartyCode, user?.uid ?? null, (reqs) => {
      setActivePartyActionRequests(reqs);
      const incomingPending = reqs.filter(
        (r) => r.targetUid === user?.uid && r.status === 'pending'
      );
      if (actionReqsHydratedRef.current) {
        let hasBrandNew = false;
        for (const r of incomingPending) {
          if (!seenPendingReqIdsRef.current.has(r.id)) {
            hasBrandNew = true;
            seenPendingReqIdsRef.current.add(r.id);
          }
        }
        if (hasBrandNew) {
          playNotificationPing('request');
          showToast('New party permission request — open the sidebar Requests tab to review.');
        }
      } else {
        for (const r of incomingPending) seenPendingReqIdsRef.current.add(r.id);
        actionReqsHydratedRef.current = true;
      }
    });
    return () => {
      unsubParty();
      unsubCarries();
      unsubSplits();
      unsubSkillTrees();
      unsubCulturalLimits();
      unsubDutyPackages();
      unsubLogs();
      unsubHandouts();
      unsubChat();
      unsubReqs();
    };
  }, [activePartyCode, user?.uid, sidebarOpen, sidebarPanel]);

  // Dedicated Party Combat subscription so GM owners seamlessly receive private gm_private state
  const isActivePartyGmOwner = Boolean(user?.uid && activePartyMeta?.ownerId === user.uid);
  useEffect(() => {
    if (!activePartyCode) {
      setActivePartyCombatState(null);
      return;
    }
    const unsubCombat = subscribeToPartyCombatState(
      activePartyCode,
      (state) => setActivePartyCombatState(state),
      { isGmOwner: isActivePartyGmOwner }
    );
    return () => unsubCombat();
  }, [activePartyCode, isActivePartyGmOwner]);

  // Persist activePartyCode and auto-select the first joined party on startup so Party rules apply immediately
  useEffect(() => {
    try {
      if (activePartyCode) {
        localStorage.setItem('corps_active_party_code_v1', activePartyCode);
      } else {
        localStorage.removeItem('corps_active_party_code_v1');
      }
    } catch {
      // ignore storage errors
    }
  }, [activePartyCode]);

  useEffect(() => {
    if (!activePartyCode && joinedPartyCodes.length > 0) {
      setActivePartyCode(joinedPartyCodes[0]);
    }
  }, [activePartyCode, joinedPartyCodes]);

  // Discover which joined party(s) the active character is actually linked to
  useEffect(() => {
    if (activeCharTab.kind === 'shared' && activeCharTab.shareSource?.sourceType === 'party') {
      setCharLinkedPartyCodes([activeCharTab.shareSource.code]);
      return;
    }
    if (activeCharTab.kind === 'shared') {
      setCharLinkedPartyCodes([]);
      return;
    }
    if (!activeCharRecordId || activeCharTab.storage !== 'cloud' || joinedPartyCodes.length === 0) {
      setCharLinkedPartyCodes([]);
      return;
    }
    let cancelled = false;
    const immediate =
      activePartyCode && activePartyMembers.some((m) => m.id === activeCharRecordId)
        ? [activePartyCode]
        : [];
    setCharLinkedPartyCodes(immediate);
    void findPartiesContainingCharacter(joinedPartyCodes, activeCharRecordId).then((codes) => {
      if (!cancelled) {
        setCharLinkedPartyCodes(codes);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeCharTab.kind,
    activeCharTab.storage,
    activeCharTab.shareSource?.sourceType,
    activeCharTab.shareSource?.code,
    activeCharRecordId,
    joinedPartyCodes,
    activePartyCode,
    activePartyMembers,
  ]);

  // Subscribe to Cultural Limits, Duty Packages & Custom Skill Trees ONLY for parties the active character is linked to
  const effectiveSheetPartyCodes = charLinkedPartyCodes;

  const effectiveSheetPartyCodesKey = effectiveSheetPartyCodes.join('|');

  useEffect(() => {
    if (effectiveSheetPartyCodes.length === 0) {
      setSheetCulturalLimitsByParty({});
      setSheetDutyPackagesByParty({});
      setSheetSkillTreesByParty({});
      return;
    }
    const activeSet = new Set(effectiveSheetPartyCodes);
    setSheetCulturalLimitsByParty((prev) => {
      const next: Record<string, StoredCulturalLimitPack[]> = {};
      for (const [code, list] of Object.entries(prev)) {
        if (activeSet.has(code)) next[code] = list;
      }
      return next;
    });
    setSheetDutyPackagesByParty((prev) => {
      const next: Record<string, StoredDutyPackage[]> = {};
      for (const [code, list] of Object.entries(prev)) {
        if (activeSet.has(code)) next[code] = list;
      }
      return next;
    });
    setSheetSkillTreesByParty((prev) => {
      const next: Record<string, CustomSkillTree[]> = {};
      for (const [code, list] of Object.entries(prev)) {
        if (activeSet.has(code)) next[code] = list;
      }
      return next;
    });
    const unsubs: Array<() => void> = [];
    for (const code of effectiveSheetPartyCodes) {
      unsubs.push(
        subscribeToPartyCulturalLimits(code, (packs) => {
          setSheetCulturalLimitsByParty((prev) => ({ ...prev, [code]: packs }));
        })
      );
      unsubs.push(
        subscribeToPartyDutyPackages(code, (pkgs) => {
          setSheetDutyPackagesByParty((prev) => ({ ...prev, [code]: pkgs }));
        })
      );
      unsubs.push(
        subscribeToPartySkillTrees(code, (trees) => {
          setSheetSkillTreesByParty((prev) => ({ ...prev, [code]: trees }));
        })
      );
    }
    return () => {
      for (const u of unsubs) u();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSheetPartyCodesKey]);

  // One-time-per-session reconciliation: remove pre-existing zombie single-char shares whose character was deleted
  const reconciledSharesUidRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user?.uid || !cloudRosterReady || myCharShares.length === 0) return;
    if (reconciledSharesUidRef.current === user.uid) return;
    reconciledSharesUidRef.current = user.uid;

    const liveOwnedIds = new Set<string>([
      ...cloudChars.map((c) => c.id),
      ...cloudSpaceTimeChars.map((c) => c.id),
      ...cloudEabaChars.map((c) => c.id),
    ]);
    const zombieShares = myCharShares.filter(
      (s) =>
        s.ownerId === user.uid &&
        s.scope === 'single' &&
        Boolean(s.targetCharId) &&
        !liveOwnedIds.has(s.targetCharId)
    );
    if (zombieShares.length === 0) return;
    const zombieIds = zombieShares.map((s) => s.id);
    void Promise.all(zombieShares.map((s) => deleteCharShare(user.uid, s.id).catch(() => {}))).then(
      () => {
        setMyCharShares((prev) => prev.filter((s) => !zombieIds.includes(s.id)));
        setActiveCharShareCode((prev) => (prev && zombieIds.includes(prev) ? null : prev));
      }
    );
  }, [user?.uid, cloudRosterReady, myCharShares, cloudChars, cloudSpaceTimeChars, cloudEabaChars]);

  // Auto-prune zombie party members owned by the signed-in user whose cloud character was deleted
  const prunedPartyMemberKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!user?.uid || !cloudRosterReady || !activePartyCode || activePartyMembers.length === 0) {
      return;
    }
    const liveOwnedIds = new Set<string>([
      ...cloudChars.map((c) => c.id),
      ...cloudSpaceTimeChars.map((c) => c.id),
      ...cloudEabaChars.map((c) => c.id),
    ]);
    const zombieMembers = activePartyMembers.filter(
      (m) =>
        m.ownerId === user.uid &&
        !liveOwnedIds.has(m.id) &&
        !prunedPartyMemberKeysRef.current.has(`${activePartyCode}:${m.id}`)
    );
    if (zombieMembers.length === 0) return;
    for (const m of zombieMembers) {
      prunedPartyMemberKeysRef.current.add(`${activePartyCode}:${m.id}`);
      void removeCharacterFromMySharesAndParties(
        user.uid,
        m.id,
        myCharShares,
        [activePartyCode]
      ).catch(() => {});
    }
  }, [
    user?.uid,
    cloudRosterReady,
    activePartyCode,
    activePartyMembers,
    cloudChars,
    cloudSpaceTimeChars,
    cloudEabaChars,
    myCharShares,
  ]);

  const emitCampaignLog = (
    kind: PartyActivityLogKind,
    summary: string,
    detail?: string
  ) => {
    if (!activePartyCode || !activePartyMeta?.campaignActive || !user) return;
    const actorName = user.displayName || user.email?.split('@')[0] || 'Player';
    void addPartyActivityLog(activePartyCode, {
      actorUid: user.uid,
      actorName,
      charName: character.name || undefined,
      kind,
      summary,
      detail,
    }).catch((err) => console.warn('Could not record campaign activity log:', err));
  };

  const handleToggleCampaignActive = async (nextActive: boolean) => {
    if (!activePartyCode || !user) return;
    try {
      await setPartyCampaignActive(activePartyCode, nextActive);
      if (nextActive) {
        const actorName = user.displayName || user.email?.split('@')[0] || 'Player';
        await addPartyActivityLog(activePartyCode, {
          actorUid: user.uid,
          actorName,
          kind: 'system',
          summary: `${actorName} started the Campaign Session`,
          detail: 'Live dice rolls & player actions are now being logged.',
        });
        showToast('Campaign Started! Floating Activity & Dice Log is now active.');
      } else {
        showToast('Campaign Session ended. Activity log paused.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not toggle Campaign Session.');
    }
  };

  const handleSaveSkillTreeLocal = (tree: CustomSkillTree) => {
    const next = upsertLocalSkillTree(tree);
    setLocalSkillTrees(next);
    showToast(`Saved Custom Skill Tree "${tree.name}" locally.`);
  };

  const handleSaveSkillTreeCloud = async (tree: CustomSkillTree) => {
    if (!user) return;
    try {
      assertCanUploadToCloud();
      await saveCloudSkillTree(user.uid, tree);
      const list = await listCloudSkillTrees(user.uid);
      setCloudSkillTrees(list);
      showToast(`Saved Custom Skill Tree "${tree.name}" to Cloud.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save skill tree to Cloud.');
    }
  };

  const handlePublishSkillTreeToParty = async (tree: CustomSkillTree) => {
    if (!user || !activePartyCode) return;
    try {
      const ownerName = user.displayName || user.email?.split('@')[0] || 'Player';
      await upsertPartySkillTree(activePartyCode, user.uid, ownerName, tree);
      showToast(`Published Custom Skill Tree "${tree.name}" to Party ${activePartyCode}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish skill tree to Party.');
    }
  };

  const handleDeleteSkillTree = async (
    tree: CustomSkillTree,
    scope: 'local' | 'cloud' | 'party'
  ) => {
    try {
      if (scope === 'local') {
        setLocalSkillTrees(deleteLocalSkillTree(tree.id));
        showToast(`Deleted local skill tree "${tree.name}".`);
      } else if (scope === 'cloud' && user) {
        await deleteCloudSkillTree(user.uid, tree.id);
        setCloudSkillTrees((prev) => prev.filter((t) => t.id !== tree.id));
        showToast(`Deleted cloud skill tree "${tree.name}".`);
      } else if (scope === 'party' && activePartyCode) {
        await deletePartySkillTree(activePartyCode, tree.id);
        showToast(`Removed skill tree "${tree.name}" from Party.`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete skill tree.');
    }
  };

  // --- Cultural Skill Limits Handlers ---
  const handleSaveLocalCulturalLimit = (pack: CulturalLimitPack) => {
    const next = upsertLocalCulturalLimit(pack);
    setLocalCulturalLimits(next);
    showToast(`Saved Cultural Limit "${pack.name}" locally.`);
  };

  const handleDeleteLocalCulturalLimit = (packId: string) => {
    setLocalCulturalLimits(deleteLocalCulturalLimit(packId));
    showToast('Deleted local Cultural Limit.');
  };

  const handleSaveCloudCulturalLimit = async (pack: CulturalLimitPack) => {
    if (!user) return;
    try {
      assertCanUploadToCloud();
      await saveCloudCulturalLimit(user.uid, pack);
      const list = await listCloudCulturalLimits(user.uid);
      setCloudCulturalLimits(list);
      showToast(`Saved Cultural Limit "${pack.name}" to Cloud.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save Cultural Limit to Cloud.');
    }
  };

  const handleDeleteCloudCulturalLimit = async (packId: string) => {
    if (!user) return;
    try {
      await deleteCloudCulturalLimit(user.uid, packId);
      setCloudCulturalLimits((prev) => prev.filter((p) => p.id !== packId));
      showToast('Deleted cloud Cultural Limit.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete cloud Cultural Limit.');
    }
  };

  const handleApplyCulturalLimitToParty = async (pack: CulturalLimitPack) => {
    if (!user || !activePartyCode) return;
    try {
      const ownerName = user.displayName || user.email?.split('@')[0] || 'GM';
      await upsertPartyCulturalLimit(activePartyCode, user.uid, ownerName, pack);
      showToast(`Applied Cultural Limit "${pack.name}" to Party ${activePartyCode}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not apply Cultural Limit to Party.');
    }
  };

  const handleRemoveCulturalLimitFromParty = async (packId: string) => {
    if (!activePartyCode) return;
    try {
      await deletePartyCulturalLimit(activePartyCode, packId);
      showToast('Removed Cultural Limit from Party.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove Cultural Limit from Party.');
    }
  };

  // --- Duty Packages Handlers ---
  const handleSaveLocalDutyPackage = (pkg: DutyPackage) => {
    const next = upsertLocalDutyPackage(pkg);
    setLocalDutyPackages(next);
    showToast(`Saved Duty Package "${pkg.name}" locally.`);
  };

  const handleDeleteLocalDutyPackage = (pkgId: string) => {
    setLocalDutyPackages(deleteLocalDutyPackage(pkgId));
    showToast('Deleted local Duty Package.');
  };

  const handleSaveCloudDutyPackage = async (pkg: DutyPackage) => {
    if (!user) return;
    try {
      assertCanUploadToCloud();
      await saveCloudDutyPackage(user.uid, pkg);
      const list = await listCloudDutyPackages(user.uid);
      setCloudDutyPackages(list);
      showToast(`Saved Duty Package "${pkg.name}" to Cloud.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save Duty Package to Cloud.');
    }
  };

  const handleDeleteCloudDutyPackage = async (pkgId: string) => {
    if (!user) return;
    try {
      await deleteCloudDutyPackage(user.uid, pkgId);
      setCloudDutyPackages((prev) => prev.filter((p) => p.id !== pkgId));
      showToast('Deleted cloud Duty Package.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete cloud Duty Package.');
    }
  };

  const handlePublishDutyPackageToParty = async (pkg: DutyPackage) => {
    if (!user || !activePartyCode) return;
    try {
      const ownerName = user.displayName || user.email?.split('@')[0] || 'GM';
      await upsertPartyDutyPackage(activePartyCode, user.uid, ownerName, pkg);
      showToast(`Published Duty Package "${pkg.name}" to Party ${activePartyCode}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish Duty Package to Party.');
    }
  };

  const handleRemoveDutyPackageFromParty = async (pkgId: string) => {
    if (!activePartyCode) return;
    try {
      await deletePartyDutyPackage(activePartyCode, pkgId);
      showToast('Removed Duty Package from Party.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove Duty Package from Party.');
    }
  };

  const handleAddDutyPackageToActiveSheet = (pkg: DutyPackage) => {
    if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
      warnSheetLocked(activeCharTab.kind === 'shared', character.name);
      return;
    }
    const trait = dutyPackageToAdvDisad(pkg, makeSafeId('ad'));
    setCharacter((prev) => ({
      ...prev,
      advDisads: [...prev.advDisads, trait],
    }));
    showToast(`Added Duty Package "${pkg.name}" as a trait on ${character.name || 'active CORPS sheet'}!`);
  };

  const blockedUids = useMemo(() => blockedUsers.map((b) => b.blockedUid), [blockedUsers]);
  const blockedUidSet = useMemo(() => new Set(blockedUids), [blockedUids]);

  const incomingFriendReqCount = useMemo(
    () => friendRequests.filter((r) => r.toUid === user?.uid && r.status === 'pending').length,
    [friendRequests, user?.uid]
  );

  const incomingPartyInviteCount = useMemo(
    () => partyInvites.filter((i) => i.toUid === user?.uid && i.status === 'pending').length,
    [partyInvites, user?.uid]
  );

  const socialAlertCount = incomingFriendReqCount + incomingPartyInviteCount;

  const pendingIncomingReqCount = useMemo(
    () =>
      activePartyActionRequests.filter(
        (r) => r.targetUid === user?.uid && r.status === 'pending'
      ).length + socialAlertCount,
    [activePartyActionRequests, user?.uid, socialAlertCount]
  );

  const totalUnreadCommsCount = dmUnreadCount + partyChatUnreadCount + pendingIncomingReqCount;

  const dmKnownPeers = useMemo<DmPeerContact[]>(() => {
    const map = new Map<string, DmPeerContact>();
    for (const fr of friendRequests) {
      if (fr.status !== 'accepted' || !user?.uid) continue;
      const otherUid = fr.fromUid === user.uid ? fr.toUid : fr.fromUid;
      const otherName = fr.fromUid === user.uid ? fr.toName : fr.fromName;
      if (!otherUid || otherUid === user.uid || blockedUidSet.has(otherUid)) continue;
      map.set(otherUid, {
        uid: otherUid,
        displayName: otherName || 'Friend',
        subtitle: 'Friend',
      });
    }
    for (const m of activePartyMembers) {
      if (!m.ownerId || m.ownerId === user?.uid || blockedUidSet.has(m.ownerId)) continue;
      if (!map.has(m.ownerId)) {
        map.set(m.ownerId, {
          uid: m.ownerId,
          displayName: m.ownerName || 'Player',
          subtitle: m.name ? `Party: ${m.name}` : 'Party Member',
        });
      }
    }
    for (const p of dmExtraPeers) {
      if (!p.uid || p.uid === user?.uid || blockedUidSet.has(p.uid)) continue;
      if (!map.has(p.uid)) map.set(p.uid, p);
    }
    return Array.from(map.values());
  }, [friendRequests, activePartyMembers, dmExtraPeers, user?.uid, blockedUidSet]);

  const linkedPartiesForActiveChar = useMemo(() => {
    const linkedSet = new Set(charLinkedPartyCodes);
    if (
      activePartyCode &&
      activeCharRecordId &&
      activeCharTab.storage === 'cloud' &&
      activePartyMembers.some((m) => m.id === activeCharRecordId)
    ) {
      linkedSet.add(activePartyCode);
    }
    if (linkedSet.size === 0) return [];
    return availableParties
      .filter((p) => linkedSet.has(p.code))
      .sort((a, b) => {
        if (activePartyCode) {
          return a.code === activePartyCode ? -1 : b.code === activePartyCode ? 1 : 0;
        }
        return 0;
      });
  }, [
    charLinkedPartyCodes,
    activePartyCode,
    activeCharRecordId,
    activeCharTab.storage,
    activePartyMembers,
    availableParties,
  ]);

  const selectSidebarPanel = (panel: SidebarPanelId) => {
    setSidebarPanel(panel);
    if (panel === 'dm') {
      persistReadMarkers({ dmMs: Date.now() });
      setDmUnreadCount(0);
    } else if (panel === 'party_chat') {
      if (activePartyCode) {
        persistReadMarkers({ partyCode: activePartyCode, partyMs: Date.now() });
      } else {
        lastSeenPartyChatMsRef.current = Date.now();
        try {
          localStorage.setItem('corps_last_seen_pchat_ms_v1', String(lastSeenPartyChatMsRef.current));
        } catch {
          // ignore
        }
      }
      setPartyChatUnreadCount(0);
      setPartyMentionUnreadCount(0);
    }
    setSidebarOpen(true);
  };

  const openCommsModal = (nextTab: CommsTab, peerUid: string | null = null) => {
    setDmInitialPeerUid(peerUid);
    const panel: SidebarPanelId =
      nextTab === 'party' ? 'party_chat' : nextTab === 'requests' ? 'requests' : 'dm';
    selectSidebarPanel(panel);
  };

  const handleOpenDmWithUser = (uid: string, displayName: string) => {
    if (!uid) return;
    if (!myAdminCtx.isSuperAdmin && isDmsBlocked(myRestriction)) {
      const dmUntil = Math.max(myRestriction?.timeoutUntilMs || 0, myRestriction?.timeoutDmsUntilMs || 0);
      const rem = dmUntil > Date.now() ? ` (${formatTimeoutRemaining(dmUntil)})` : '';
      showToast(`Direct messages are currently restricted on your account${rem}.`);
      return;
    }
    setDmExtraPeers((prev) =>
      prev.some((p) => p.uid === uid) ? prev : [{ uid, displayName: displayName || 'Player' }, ...prev]
    );
    openCommsModal('dm', uid);
  };

  // Apply or revert a medical action (bandage/stitch/first_aid) to one of the current user's characters
  const applyMedicalRequestToMyCharacter = async (
    req: PartyActionRequest,
    revert: boolean
  ): Promise<boolean> => {
    if (!user) return false;
    let payload: {
      woundId?: string;
      woundLocation?: string;
      previousStatus?: string;
      nextStatus?: string;
      note?: string;
    } = {};
    try {
      payload = JSON.parse(req.payloadJson || '{}');
    } catch {
      payload = {};
    }

    const applyToChar = (ch: CorpsCharacter): CorpsCharacter => {
      const nextStatusRaw = revert
        ? payload.previousStatus || 'bleeding'
        : payload.nextStatus || (req.actionType === 'stitch' ? 'stitched' : 'bandaged');
      const validStatus =
        nextStatusRaw === 'stitched' || nextStatusRaw === 'bandaged' || nextStatusRaw === 'bleeding'
          ? nextStatusRaw
          : 'bandaged';

      let updatedWounds = ch.bleedingWounds || [];
      if (payload.woundId) {
        updatedWounds = updatedWounds.map((w) =>
          w.id === payload.woundId ? { ...w, status: validStatus } : w
        );
      }

      const journalEntry = {
        id: makeSafeId('jrn'),
        date: new Date().toLocaleDateString(),
        title: revert
          ? `Undid ${req.actionType.replace('_', ' ')} by ${req.requesterCharName}`
          : `${req.actionType.replace('_', ' ')} by ${req.requesterCharName}`,
        notes: `${req.customMessage || ''}${
          payload.woundLocation ? ` (${payload.woundLocation} → ${validStatus})` : ''
        }`.trim(),
        apDelta: 0,
        spDelta: 0,
        aspDelta: 0,
        bankDelta: 0,
        incomeDelta: 0,
        goodsDelta: 0,
      };
      return {
        ...ch,
        bleedingWounds: updatedWounds,
        journal: [journalEntry, ...(ch.journal || [])],
      };
    };

    // 1. Update any open own tab for this character
    let updatedChar: CorpsCharacter | null = null;
    setCharTabs((prev) =>
      prev.map((t) => {
        if (t.kind === 'own' && (t.recordId === req.targetCharId || t.character.id === req.targetCharId)) {
          updatedChar = applyToChar(t.character);
          return { ...t, character: updatedChar };
        }
        return t;
      })
    );

    // 2. Also update stored cloud character record and resync to shares & parties
    const existingCloud = cloudChars.find((c) => c.id === req.targetCharId);
    if (existingCloud) {
      let baseChar: CorpsCharacter | null = updatedChar;
      if (!baseChar) {
        try {
          baseChar = applyToChar(JSON.parse(existingCloud.payloadJson) as CorpsCharacter);
        } catch {
          baseChar = null;
        }
      }
      if (baseChar) {
        const nextRec: SavedCharacterRecord = {
          ...existingCloud,
          payloadJson: JSON.stringify(baseChar),
          updatedAtMs: Date.now(),
        };
        try {
          const saved = await saveCloudCharacter(user.uid, nextRec, true);
          setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
          const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';
          if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
            void syncCharacterToMySharesAndParties(
              user.uid,
              ownerAlias,
              saved,
              myCharShares,
              joinedPartyCodes
            ).catch(() => {});
          }
          return true;
        } catch (err) {
          console.error('Failed saving medical action update:', err);
        }
      }
    }
    return Boolean(updatedChar);
  };

  // Store prior damage state locally by request ID so Undo restores exact pre-hit state
  const damageUndoRef = useRef<Map<string, { system: 'corps'; locKey: HitLocKey; prevLoc: any } | { system: 'spacetime'; hitEntryId: string }>>(new Map());

  const handleSendCorpsPartyDamageRequest = async (payload: {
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
  }) => {
    if (!user) {
      showToast('Sign in with Google first to send damage requests to party teammates.');
      return;
    }
    try {
      const senderName = user.displayName || user.email?.split('@')[0] || 'Player';
      await createPartyActionRequest(payload.partyCode, {
        actionType: 'damage',
        requesterUid: user.uid,
        requesterName: senderName,
        requesterCharId: sanitizeCharDocId(payload.sourceCharId || 'attacker'),
        requesterCharName: payload.sourceCharName,
        targetUid: payload.targetUid,
        targetCharId: sanitizeCharDocId(payload.targetCharId),
        targetCharName: payload.targetCharName,
        skillName: payload.weaponName.slice(0, 64),
        skillLevel: 0,
        customMessage: `${payload.sourceCharName} hit ${payload.targetCharName} (${payload.locLabel}, DV ${payload.rawDv})`.slice(0, 500),
        payloadJson: JSON.stringify({ system: 'corps', ...payload }),
        status: 'pending',
      });
      await sendPartyChatMessage(payload.partyCode, {
        senderUid: user.uid,
        senderName,
        kind: 'roll',
        text: `[HIT REQUEST] ${payload.summaryLine}`,
      }).catch(() => {});
      showToast(`Sent hit request to ${payload.targetCharName} (awaiting owner approval).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send party hit request.');
    }
  };

  const handleSendSpaceTimePartyDamageRequest = async (p: STPartyDamageRequestPayload) => {
    if (!user) {
      showToast('Sign in with Google first to send damage requests to party teammates.');
      return;
    }
    const partyCode = p.target.partyCode || activePartyCode;
    if (!partyCode || !p.target.ownerId) {
      showToast('Join a party first to damage a teammate.');
      return;
    }
    try {
      const senderName = user.displayName || user.email?.split('@')[0] || 'Player';
      await createPartyActionRequest(partyCode, {
        actionType: 'damage',
        requesterUid: user.uid,
        requesterName: senderName,
        requesterCharId: sanitizeCharDocId(spaceTimeChar.id || 'attacker'),
        requesterCharName: spaceTimeChar.name || 'Operative',
        targetUid: p.target.ownerId,
        targetCharId: sanitizeCharDocId(p.target.memberKey || p.target.id),
        targetCharName: p.target.name,
        skillName: p.sourceLabel.slice(0, 64),
        skillLevel: 0,
        customMessage: `${p.sourceLabel} → ${p.target.name} (#${p.hitLocationCode} ${p.hitLocationName}, DV ${p.rawDamage} Class ${p.damageType})`.slice(0, 500),
        payloadJson: JSON.stringify({
          system: 'spacetime',
          sourceLabel: p.sourceLabel,
          hitLocationCode: p.hitLocationCode,
          hitLocationName: p.hitLocationName,
          sector: p.sector,
          rawDamage: p.rawDamage,
          damageType: p.damageType,
          weaponEffect: p.weaponEffect,
          specialAmmo: p.specialAmmo,
          optionalNeckX4: p.optionalNeckX4,
          quickResults: p.quickResults,
          ballisticClothSharpThrust: p.ballisticClothSharpThrust,
          flamePhase: p.flamePhase,
          manualColShift: p.manualColShift,
          rollBp: p.rollBp,
          rollBr: p.rollBr,
          statsToApply: p.statsToApply,
          summaryLine: p.summaryLine,
        }),
        status: 'pending',
      });
      await sendPartyChatMessage(partyCode, {
        senderUid: user.uid,
        senderName,
        kind: 'roll',
        text: `[HIT REQUEST] ${p.summaryLine}`,
      }).catch(() => {});
      showToast(`Sent SpaceTime hit request to ${p.target.name} (awaiting owner approval).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send SpaceTime party hit request.');
    }
  };

  const applyDamageRequestToMyCharacter = async (
    req: PartyActionRequest,
    revert: boolean
  ): Promise<boolean> => {
    if (!user) return false;
    let payload: Record<string, any> = {};
    try {
      payload = JSON.parse(req.payloadJson || '{}');
    } catch {
      return false;
    }

    if (payload.system === 'spacetime') {
      const applySt = (ch: SpaceTimeCharacter): SpaceTimeCharacter => {
        if (revert) {
          const saved = damageUndoRef.current.get(req.id);
          if (saved && saved.system === 'spacetime') {
            return revertSpaceTimeHitEntry(ch, saved.hitEntryId);
          }
          return ch;
        }
        const td = calcSpaceTimeCharacter(ch);
        const hitRes = resolveIncomingHit(ch, td, {
          hitLocationCode: String(payload.hitLocationCode || '11'),
          rawDamage: Number(payload.rawDamage) || 0,
          damageType: (payload.damageType || 'I') as STDamageClass,
          weaponEffect: (payload.weaponEffect || 'normal') as STWeaponEffect,
          specialAmmo: (payload.specialAmmo || 'standard') as STSpecialAmmo,
          optionalNeckX4: Boolean(payload.optionalNeckX4),
          quickResults: Boolean(payload.quickResults),
          ballisticClothSharpThrust: Boolean(payload.ballisticClothSharpThrust),
          flamePhase: typeof payload.flamePhase === 'number' ? payload.flamePhase : null,
          manualColShift: Number(payload.manualColShift) || 0,
          rollBp: Number(payload.rollBp) || 5,
          rollBr: Number(payload.rollBr) || 5,
        });
        const stats = Array.isArray(payload.statsToApply) && payload.statsToApply.length > 0
          ? (payload.statsToApply as STImpairStatKey[])
          : hitRes.location.affectedStats;
        const next = applySpaceTimeHitToCharacter(ch, hitRes, stats, {
          source: String(payload.sourceLabel || `${req.requesterCharName} (Party Hit)`),
          sector: payload.sector as STHitSector | undefined,
          specialAmmo: payload.specialAmmo as STSpecialAmmo | undefined,
          targetWil: td.effectiveAttrs.WIL,
          rawDamage: Number(payload.rawDamage) || 0,
          damageType: (payload.damageType || 'I') as STDamageClass,
        });
        const newestId = next.hitHistory?.[0]?.id;
        if (newestId) {
          damageUndoRef.current.set(req.id, { system: 'spacetime', hitEntryId: newestId });
        }
        return next;
      };

      let updatedSt: SpaceTimeCharacter | null = null;
      setStCharTabs((prev) =>
        prev.map((t) => {
          if (t.recordId === req.targetCharId || t.character.id === req.targetCharId) {
            updatedSt = applySt(t.character);
            return { ...t, character: updatedSt, dirty: true };
          }
          return t;
        })
      );
      const existingCloudSt = cloudSpaceTimeChars.find((c) => c.id === req.targetCharId);
      if (existingCloudSt) {
        let base: SpaceTimeCharacter | null = updatedSt;
        if (!base) {
          try {
            base = applySt(normalizeSpaceTimeCharacter(JSON.parse(existingCloudSt.payloadJson)));
          } catch {
            base = null;
          }
        }
        if (base) {
          try {
            await handleSaveSpaceTimeToCloud(base);
            return true;
          } catch {
            // ignore cloud save failure
          }
        }
      }
      return Boolean(updatedSt);
    }

    // CORPS target damage
    const locKey = (payload.locKey || 'torso') as HitLocKey;
    const applyCorps = (ch: CorpsCharacter): CorpsCharacter => {
      if (revert) {
        const saved = damageUndoRef.current.get(req.id);
        if (saved && saved.system === 'corps') {
          return {
            ...ch,
            hitLocs: { ...ch.hitLocs, [saved.locKey]: saved.prevLoc },
          };
        }
        return ch;
      }
      const td = calcCharacter(ch);
      const tRow = td.hitLocRows.find((r) => r.key === locKey);
      const curLoc = ch.hitLocs[locKey] || { nl: 0, lt: 0, imp: 0, manualArmor: 0, modSoak: 0, modBt: 0 };
      damageUndoRef.current.set(req.id, { system: 'corps', locKey, prevLoc: { ...curLoc } });
      const { toughnessMult, painToleranceIgnore } = parseToughnessAndPainTraits(
        ch.advDisads || [],
        td.attrApt.WIL
      );
      const dmgMode =
        payload.damageMode === 'non_lethal' || payload.damageMode === 'combination'
          ? payload.damageMode
          : 'lethal';
      const ammoMode =
        payload.ammoMode === 'ap' || payload.ammoMode === 'hp' ? payload.ammoMode : 'normal';
      const res = applyCorpsHitToLocation(curLoc, locKey, {
        rawDv: Number(payload.rawDv) || 0,
        isLethal: dmgMode !== 'non_lethal',
        damageMode: dmgMode,
        ammoMode,
        soak: tRow?.soak ?? 0,
        bt: tRow?.bt ?? 0,
        toughnessMult,
        painToleranceIgnore,
      });
      return {
        ...ch,
        hitLocs: { ...ch.hitLocs, [locKey]: res.next },
        journal: [
          {
            id: makeSafeId('jrn'),
            date: new Date().toLocaleDateString(),
            title: `Hit by ${req.requesterCharName} (${payload.weaponName || 'Attack'})`,
            notes: `${payload.locLabel || locKey}: ${res.summary}`,
            apDelta: 0,
            spDelta: 0,
            aspDelta: 0,
            bankDelta: 0,
            incomeDelta: 0,
            goodsDelta: 0,
          },
          ...(ch.journal || []),
        ],
      };
    };

    let updatedCorps: CorpsCharacter | null = null;
    setCharTabs((prev) =>
      prev.map((t) => {
        if (t.kind === 'own' && (t.recordId === req.targetCharId || t.character.id === req.targetCharId)) {
          updatedCorps = applyCorps(t.character);
          return { ...t, character: updatedCorps, dirty: true };
        }
        return t;
      })
    );
    const existingCloud = cloudChars.find((c) => c.id === req.targetCharId);
    if (existingCloud) {
      let base: CorpsCharacter | null = updatedCorps;
      if (!base) {
        try {
          base = applyCorps(JSON.parse(existingCloud.payloadJson) as CorpsCharacter);
        } catch {
          base = null;
        }
      }
      if (base) {
        const nextRec: SavedCharacterRecord = {
          ...existingCloud,
          payloadJson: JSON.stringify(base),
          updatedAtMs: Date.now(),
        };
        try {
          const saved = await saveCloudCharacter(user.uid, nextRec, true);
          setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
          const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';
          if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
            void syncCharacterToMySharesAndParties(
              user.uid,
              ownerAlias,
              saved,
              myCharShares,
              joinedPartyCodes
            ).catch(() => {});
          }
          return true;
        } catch (err) {
          console.error('Failed saving damage action update:', err);
        }
      }
    }
    return Boolean(updatedCorps);
  };

  // Auto-reconcile direct ('applied') medical actions performed under 'allow' policy (exactly once per request)
  useEffect(() => {
    if (!user?.uid || activePartyActionRequests.length === 0) return;
    const directApplied = activePartyActionRequests.filter(
      (r) =>
        r.targetUid === user.uid &&
        r.status === 'applied' &&
        r.actionType !== 'carry' &&
        r.actionType !== 'damage' &&
        !reconciledReqIdsRef.current.has(r.id)
    );
    if (directApplied.length === 0) return;

    for (const req of directApplied) {
      reconciledReqIdsRef.current.add(req.id);
      try {
        localStorage.setItem(
          'corps_reconciled_med_reqs_v1',
          JSON.stringify(Array.from(reconciledReqIdsRef.current).slice(-120))
        );
      } catch {
        // ignore
      }
      void applyMedicalRequestToMyCharacter(req, false).then((ok) => {
        if (ok) {
          showToast(
            `${req.requesterCharName} applied ${req.actionType.replace('_', ' ')} to ${req.targetCharName}. (Undo anytime in Messages → Requests)`
          );
        }
      });
    }
  }, [activePartyActionRequests, user?.uid]);

  // Store prior downtime state locally by request ID so Undo restores exact pre-downtime state
  const downtimeUndoRef = useRef<
    Map<string, { system: 'corps'; prev: CorpsCharacter } | { system: 'spacetime'; prev: SpaceTimeCharacter }>
  >(new Map());

  const applyFractionalDowntimeToCorpsCharacter = (
    ch: CorpsCharacter,
    addHours: number
  ): { next: CorpsCharacter; summary: string } => {
    const hrs = Math.max(0, Number(addHours) || 0);
    const derived = calcCharacter(ch);
    const cur: NonNullable<CorpsCharacter['recoveryClock']> = ch.recoveryClock || {
      elapsedHours: 0,
      carryNlHours: 0,
      carryLtDays: 0,
      hltMod: 0,
      hltModPreset: 'standard',
    };
    const hltMod = Math.max(-10, Math.min(10, Math.round(Number(cur.hltMod) || 0)));
    const baseHlt = Math.round(derived.currentHlt);
    const largestSingleLt = (Object.keys(ch.hitLocs) as HitLocKey[]).reduce((max, k) => {
      const loc = ch.hitLocs[k];
      if (!loc || (loc.lt || 0) <= 0) return max;
      const locMod = getHitLocImpMod(k);
      const impVal =
        loc.maxLethalImp && loc.maxLethalImp > 0
          ? Math.min(10, Math.round(loc.maxLethalImp))
          : Math.max(1, Math.min(10, Math.round((loc.lt || 0) + locMod)));
      return Math.max(max, impVal);
    }, 0);
    const effLtMod = hltMod > 0 ? Math.min(hltMod, largestSingleLt) : hltMod;
    const effHltLt = baseHlt + effLtMod;
    const effHltNlEx = baseHlt + hltMod;

    const exRate = Math.max(0, effHltNlEx);
    const nlRate = Math.max(0, effHltNlEx);
    const ltRate = Math.max(0, effHltLt);

    const exTotal = (Number(cur.exHealProgress) || 0) + (hrs / 1) * exRate;
    const exHealedRaw = Math.floor(exTotal + 1e-9);
    const nextExProg = Number((exTotal - exHealedRaw).toFixed(4));

    const nlTotal = (Number(cur.nlHealProgress) || 0) + (hrs / 24) * nlRate;
    const nlHealedRaw = Math.floor(nlTotal + 1e-9);
    const nextNlProg = Number((nlTotal - nlHealedRaw).toFixed(4));

    const ltTotal = (Number(cur.ltHealProgress) || 0) + (hrs / 720) * ltRate;
    const ltHealedRaw = Math.floor(ltTotal + 1e-9);
    const nextLtProg = Number((ltTotal - ltHealedRaw).toFixed(4));

    const curEx = Math.max(0, Number(ch.exertionUsed) || 0);
    const actualEx = Math.min(curEx, exHealedRaw);
    const nextExertion = Math.max(0, curEx - actualEx);

    const nextHitLocs: CorpsCharacter['hitLocs'] = { ...ch.hitLocs };
    for (const k of Object.keys(nextHitLocs) as HitLocKey[]) {
      nextHitLocs[k] = { ...nextHitLocs[k] };
    }

    let actualNl = 0;
    let remNl = nlHealedRaw;
    while (remNl > 0) {
      let pick: HitLocKey | null = null;
      let maxV = 0;
      for (const k of Object.keys(nextHitLocs) as HitLocKey[]) {
        const v = Math.max(0, Number(nextHitLocs[k].nl) || 0);
        if (v > maxV) {
          maxV = v;
          pick = k;
        }
      }
      if (!pick) break;
      nextHitLocs[pick].nl = Math.max(0, maxV - 1);
      actualNl++;
      remNl--;
    }

    let actualLt = 0;
    let remLt = ltHealedRaw;
    while (remLt > 0) {
      let pick: HitLocKey | null = null;
      let maxV = 0;
      for (const k of Object.keys(nextHitLocs) as HitLocKey[]) {
        const v = Math.max(0, Number(nextHitLocs[k].lt) || 0);
        if (v > maxV) {
          maxV = v;
          pick = k;
        }
      }
      if (!pick) break;
      nextHitLocs[pick].lt = Math.max(0, maxV - 1);
      actualLt++;
      remLt--;
    }

    const dailyCostCr =
      hltMod === 6 ? 10000 : hltMod === 4 ? 1000 : hltMod === 2 ? 100 : 0;
    const accruedCareCr =
      dailyCostCr > 0 ? Math.round((hrs / 24) * dailyCostCr) : 0;

    const elapsedHours = Math.round(((Number(cur.elapsedHours) || 0) + hrs) * 100) / 100;
    const next: CorpsCharacter = {
      ...ch,
      exertionUsed: nextExertion,
      hitLocs: nextHitLocs,
      recoveryClock: {
        ...cur,
        elapsedHours,
        carryExHours: 0,
        carryNlHours: Math.round((((Number(cur.carryNlHours) || 0) + hrs) % 24) * 100) / 100,
        carryLtDays: Math.round((((Number(cur.carryLtDays) || 0) + hrs / 24) % 30) * 1000) / 1000,
        exHealProgress: nextExertion > 0 ? nextExProg : 0,
        nlHealProgress: nextNlProg,
        ltHealProgress: nextLtProg,
        careCostAccruedCr: (Number(cur.careCostAccruedCr) || 0) + accruedCareCr,
      },
    };
    const parts: string[] = [];
    if (actualEx > 0) parts.push(`-${actualEx} Exertion`);
    if (actualNl > 0) parts.push(`-${actualNl} NL`);
    if (actualLt > 0) parts.push(`-${actualLt} LT`);
    if (accruedCareCr > 0) parts.push(`+${accruedCareCr.toLocaleString()} Cr care`);
    return {
      next,
      summary: parts.length > 0 ? parts.join(', ') : 'Clock & fractional recovery banks advanced',
    };
  };

  const applyDowntimeToSingleOwnedChar = async (
    targetCharId: string,
    addHours: number,
    label: string,
    undoReqId?: string
  ): Promise<{ ok: boolean; summary: string }> => {
    const ownerAlias = user?.displayName || user?.email?.split('@')[0] || 'Player';
    // 1. Check SpaceTime first (open tab or saved cloud record)
    const stTab = stCharTabs.find((t) => t.recordId === targetCharId || t.character.id === targetCharId);
    const stCloudRec = cloudSpaceTimeChars.find((c) => c.id === targetCharId);
    let stSource: SpaceTimeCharacter | null = stTab?.character || null;
    if (!stSource && stCloudRec) {
      try {
        stSource = normalizeSpaceTimeCharacter(JSON.parse(stCloudRec.payloadJson));
      } catch {
        stSource = null;
      }
    }
    if (stSource) {
      if (undoReqId) {
        downtimeUndoRef.current.set(undoReqId, { system: 'spacetime', prev: stSource });
      }
      const stDerived = calcSpaceTimeCharacter(stSource);
      const { next, summary } = advanceSpaceTimeGlobalTime(stSource, stDerived, addHours * 60, undefined, {
        advanceSurvival: false,
        restingSleep: addHours >= 4,
        label: `Party Downtime ${label}`,
      });
      if (stTab) {
        setStCharTabs((prev) =>
          prev.map((t) =>
            t.recordId === targetCharId || t.character.id === targetCharId
              ? { ...t, character: next, dirty: true }
              : t
          )
        );
      }
      if (stCloudRec && user) {
        await handleSaveSpaceTimeToCloud(next).catch(() => {});
      }
      return { ok: true, summary };
    }

    // 2. Check CORPS (open tab or saved record)
    const openTab = charTabs.find(
      (t) => t.kind === 'own' && (t.recordId === targetCharId || t.character.id === targetCharId)
    );
    const savedRec =
      cloudChars.find((c) => c.id === targetCharId) || localChars.find((c) => c.id === targetCharId);
    let corpsSource: CorpsCharacter | null = openTab?.character || null;
    if (!corpsSource && savedRec?.payloadJson) {
      try {
        corpsSource = JSON.parse(savedRec.payloadJson) as CorpsCharacter;
      } catch {
        corpsSource = null;
      }
    }
    if (!corpsSource) return { ok: false, summary: '' };

    if (undoReqId) {
      downtimeUndoRef.current.set(undoReqId, { system: 'corps', prev: corpsSource });
    }
    const { next, summary } = applyFractionalDowntimeToCorpsCharacter(corpsSource, addHours);

    if (openTab) {
      setCharTabs((prev) =>
        prev.map((t) =>
          t.kind === 'own' && (t.recordId === targetCharId || t.character.id === targetCharId)
            ? { ...t, character: next }
            : t
        )
      );
    }
    if (savedRec) {
      const updatedRec: SavedCharacterRecord = {
        ...savedRec,
        name: next.name || 'Unnamed Operative',
        occupation: next.occupation || '',
        age: next.age ?? 20,
        folder: next.folder || 'General',
        presencePrivacy: next.presencePrivacy || 'public',
        payloadJson: JSON.stringify(next),
        updatedAtMs: Date.now(),
      };
      if (savedRec.storage === 'cloud' && user) {
        const saved = await saveCloudCharacter(user.uid, updatedRec, true);
        setCloudChars((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
        if (joinedPartyCodes.length > 0 || myCharShares.length > 0) {
          void syncCharacterToMySharesAndParties(
            user.uid,
            ownerAlias,
            saved,
            myCharShares,
            joinedPartyCodes
          ).catch(() => {});
        }
      } else {
        const updatedLocal = await upsertLocalCharacterAsync(updatedRec);
        setLocalChars(updatedLocal);
      }
    }
    return { ok: true, summary };
  };

  const handleApplyDowntimeToOwnCharacters = async (
    addHours: number,
    label: string,
    _note: string
  ): Promise<number> => {
    if (!user) return 0;
    const ownPartyIds = Array.from(
      new Set(activePartyMembers.filter((m) => m.ownerId === user.uid).map((m) => m.id))
    );
    if (ownPartyIds.length === 0) {
      // Fall back to active open sheet
      if (workspaceMode === 'spacetime') {
        const res = await applyDowntimeToSingleOwnedChar(
          spaceTimeChar.id,
          addHours,
          label
        );
        return res.ok ? 1 : 0;
      }
      if (activeCharTab.kind === 'own' && !activeCharTab.locked) {
        const res = await applyDowntimeToSingleOwnedChar(
          activeCharRecordId || character.id,
          addHours,
          label
        );
        return res.ok ? 1 : 0;
      }
      return 0;
    }
    let count = 0;
    for (const charId of ownPartyIds) {
      const res = await applyDowntimeToSingleOwnedChar(charId, addHours, label);
      if (res.ok) count++;
    }
    return count;
  };

  const handleAdvanceCombatClockSeconds = (seconds: number, _summary?: string) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const addHours = seconds / 3600;
    setCharTabs((prev) =>
      prev.map((t) => {
        if (t.kind !== 'own' || t.locked) return t;
        const rc = t.character.recoveryClock ?? {
          elapsedHours: 0,
          carryNlHours: 0,
          carryLtDays: 0,
          hltMod: 0,
        };
        const nextElapsed = Math.round(((rc.elapsedHours || 0) + addHours) * 10000) / 10000;
        const nextCarryNl = Math.round(((rc.carryNlHours || 0) + addHours) * 10000) / 10000;
        const nextCarryLt = Math.round(((rc.carryLtDays || 0) + addHours / 24) * 100000) / 100000;
        return {
          ...t,
          character: {
            ...t.character,
            recoveryClock: {
              ...rc,
              elapsedHours: nextElapsed,
              carryNlHours: nextCarryNl,
              carryLtDays: nextCarryLt,
            },
          },
          dirty: true,
        };
      })
    );
  };

  const handleApproveActionRequest = async (req: PartyActionRequest) => {
    if (!user) return;
    try {
      if (req.actionType === 'carry') {
        let p: {
          carryBody?: boolean;
          bodyMassKg?: number;
          itemIds?: string[];
          itemsJson?: string;
          totalCarriedMassKg?: number;
        } = {};
        try {
          p = JSON.parse(req.payloadJson || '{}');
        } catch {
          p = {};
        }
        await upsertPartyCarry(req.partyId, {
          carrierUid: req.requesterUid,
          carrierName: req.requesterName,
          carrierCharId: req.requesterCharId,
          carrierCharName: req.requesterCharName,
          targetUid: req.targetUid,
          targetCharId: req.targetCharId,
          targetCharName: req.targetCharName,
          carryBody: Boolean(p.carryBody),
          bodyMassKg: Number(p.bodyMassKg) || 0,
          itemIds: Array.isArray(p.itemIds) ? p.itemIds : [],
          itemsJson: String(p.itemsJson || '[]'),
          totalCarriedMassKg: Number(p.totalCarriedMassKg) || 0,
        });
      } else if (req.actionType === 'damage') {
        await applyDamageRequestToMyCharacter(req, false);
      } else if (req.actionType === 'downtime_rest') {
        let p: { addHours?: number; label?: string } = {};
        try {
          p = JSON.parse(req.payloadJson || '{}');
        } catch {
          p = {};
        }
        const addHours = Math.max(0.05, Number(p.addHours) || 1);
        const label = typeof p.label === 'string' ? p.label : `+${addHours}h`;
        const res = await applyDowntimeToSingleOwnedChar(req.targetCharId, addHours, label, req.id);
        await updatePartyActionRequest(req.partyId, req.id, { status: 'approved' });
        showToast(
          res.ok
            ? `Applied Party Downtime (${label}) to ${req.targetCharName}: ${res.summary}`
            : `Approved Party Downtime (${label}) for ${req.targetCharName}.`
        );
        return;
      } else {
        await applyMedicalRequestToMyCharacter(req, false);
      }
      await updatePartyActionRequest(req.partyId, req.id, { status: 'approved' });
      showToast(`Approved ${req.actionType.replace('_', ' ')} from ${req.requesterCharName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve request.');
    }
  };

  const handleDeclineActionRequest = async (req: PartyActionRequest) => {
    try {
      await updatePartyActionRequest(req.partyId, req.id, { status: 'declined' });
      showToast(`Declined request from ${req.requesterCharName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to decline request.');
    }
  };

  const handleUndoActionRequest = async (req: PartyActionRequest) => {
    try {
      if (req.actionType === 'carry') {
        await deletePartyCarry(req.partyId, makePartyCarryId(req.requesterCharId, req.targetCharId));
      } else if (req.actionType === 'damage') {
        await applyDamageRequestToMyCharacter(req, true);
      } else if (req.actionType === 'downtime_rest') {
        const snap = downtimeUndoRef.current.get(req.id);
        if (snap) {
          const ownerAlias = user?.displayName || user?.email?.split('@')[0] || 'Player';
          if (snap.system === 'corps') {
            setCharTabs((prev) =>
              prev.map((t) =>
                t.kind === 'own' && (t.recordId === req.targetCharId || t.character.id === req.targetCharId)
                  ? { ...t, character: snap.prev }
                  : t
              )
            );
            const savedRec =
              cloudChars.find((c) => c.id === req.targetCharId) ||
              localChars.find((c) => c.id === req.targetCharId);
            if (savedRec) {
              const restoredRec: SavedCharacterRecord = {
                ...savedRec,
                name: snap.prev.name || 'Unnamed Operative',
                occupation: snap.prev.occupation || '',
                age: snap.prev.age ?? 20,
                folder: snap.prev.folder || 'General',
                presencePrivacy: snap.prev.presencePrivacy || 'public',
                payloadJson: JSON.stringify(snap.prev),
                updatedAtMs: Date.now(),
              };
              if (savedRec.storage === 'cloud' && user) {
                const saved = await saveCloudCharacter(user.uid, restoredRec, true);
                setCloudChars((prev) => [saved, ...prev.filter((c) => c.id !== saved.id)]);
                void syncCharacterToMySharesAndParties(
                  user.uid,
                  ownerAlias,
                  saved,
                  myCharShares,
                  joinedPartyCodes
                ).catch(() => {});
              } else {
                setLocalChars(await upsertLocalCharacterAsync(restoredRec));
              }
            }
          } else {
            setStCharTabs((prev) =>
              prev.map((t) =>
                t.recordId === req.targetCharId || t.character.id === req.targetCharId
                  ? { ...t, character: snap.prev, dirty: true }
                  : t
              )
            );
            const stCloudRec = cloudSpaceTimeChars.find((c) => c.id === req.targetCharId);
            if (stCloudRec && user) {
              await handleSaveSpaceTimeToCloud(snap.prev).catch(() => {});
            }
          }
          downtimeUndoRef.current.delete(req.id);
        }
      } else {
        await applyMedicalRequestToMyCharacter(req, true);
      }
      await updatePartyActionRequest(req.partyId, req.id, { status: 'undone' });
      showToast(`Undid ${req.actionType.replace('_', ' ')} by ${req.requesterCharName}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to undo action.');
    }
  };

  const handleSaveNpcEncounter = async (group: NpcEncounterGroup, mode: 'local' | 'cloud') => {
    try {
      if (mode === 'cloud') {
        if (!user) {
          showToast('Sign in with Google first to save encounters to Cloud.');
          return;
        }
        assertCanUploadToCloud();
        const saved = await saveCloudNpcEncounter(user.uid, group);
        setCloudNpcEncounters((prev) => [saved, ...prev.filter((g) => g.id !== saved.id)]);
        showToast(`Saved encounter "${saved.name}" to Cloud.`);
      } else {
        const next = upsertLocalNpcEncounter(group);
        setLocalNpcEncounters(next);
        showToast(`Saved encounter "${group.name}" locally.`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save NPC encounter.');
    }
  };

  const handleDeleteNpcEncounter = async (group: NpcEncounterGroup) => {
    try {
      if (group.storage === 'cloud' && user) {
        await deleteCloudNpcEncounter(user.uid, group.id);
        setCloudNpcEncounters((prev) => prev.filter((g) => g.id !== group.id));
      } else {
        setLocalNpcEncounters(deleteLocalNpcEncounter(group.id));
      }
      showToast(`Deleted encounter "${group.name}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete NPC encounter.');
    }
  };

  const handleOpenOwnCharacterFromParty = (charId: string, fallbackChar?: CorpsCharacter) => {
    // 1. Focus an already-open editable own tab if present
    const openTab = charTabs.find(
      (t) => t.kind === 'own' && (t.recordId === charId || t.character.id === charId)
    );
    if (openTab) {
      setActiveCharTabId(openTab.tabId);
      setWorkspaceMode('character');
      showToast(`Switched to editable tab "${openTab.character.name || 'Operative'}".`);
      return;
    }
    // 2. Load from cloud/local saved characters
    const savedRec =
      cloudChars.find((c) => c.id === charId) || localChars.find((c) => c.id === charId);
    if (savedRec) {
      handleLoadCharacter(savedRec);
      return;
    }
    // 3. Fallback: open the party snapshot in a fresh editable own tab
    if (fallbackChar) {
      const newTabId = makeSafeId('tab');
      setCharTabs((prev) => [
        ...prev,
        {
          tabId: newTabId,
          kind: 'own',
          character: { ...fallbackChar, id: charId },
          recordId: charId,
          storage: user ? 'cloud' : 'local',
          dirty: false,
          locked: Boolean(fallbackChar.locked),
        },
      ]);
      setActiveCharTabId(newTabId);
      setWorkspaceMode('character');
      showToast(`Opened "${fallbackChar.name || 'Operative'}" in an editable tab.`);
    }
  };

  // Permanently copy borrowed/carried party items onto the active character + copy any custom Forge build designs
  const handleCopyBorrowedItemsPermanently = async (items: CharEquipmentItem[]) => {
    if (!items || items.length === 0) return;
    let copiedBuildsCount = 0;
    const clonedItems: CharEquipmentItem[] = [];

    for (const srcItem of items) {
      let nextSourceBuildId = srcItem.sourceBuildId;
      if (srcItem.sourceBuildSnapshot) {
        const snap = srcItem.sourceBuildSnapshot;
        const now = Date.now();
        const newBuildId = makeSafeId('bld');
        const newBuild: SavedBuild = {
          id: newBuildId,
          name: snap.name || srcItem.name || 'Copied Party Design',
          category: (snap.category as BuildCategory) || 'conventional',
          subTab: snap.subTab || '',
          tl: Number(snap.tl) || 10,
          folder: 'Party Copies',
          notes: snap.notes || '',
          summary: (snap.summary as unknown as BuildSummary) || {
            massKg: srcItem.massKg || 0,
            sizeMod: srcItem.size || 0,
            costCr: srcItem.costCr || 0,
            primaryStat: srcItem.dvSummary || srcItem.summaryText || '',
          },
          payload: snap.payload || {},
          imageData: srcItem.imageData || '',
          ownerId: user?.uid || 'local',
          storage: user ? 'cloud' : 'local',
          createdAtMs: now,
          updatedAtMs: now,
        };
        try {
          if (user) {
            const saved = await saveCloudBuild(user.uid, newBuild, false);
            setCloudBuilds((prev) => [saved, ...prev.filter((b) => b.id !== saved.id)]);
            nextSourceBuildId = saved.id;
          } else {
            const updatedLocal = upsertLocalBuild(newBuild);
            setLocalBuilds(updatedLocal);
            nextSourceBuildId = newBuild.id;
          }
          copiedBuildsCount++;
        } catch (err) {
          console.error('Failed saving copied Forge build:', err);
          const fallbackLocal = upsertLocalBuild({ ...newBuild, ownerId: 'local', storage: 'local' });
          setLocalBuilds(fallbackLocal);
          nextSourceBuildId = newBuild.id;
          copiedBuildsCount++;
        }
      }

      clonedItems.push({
        ...srcItem,
        id: makeSafeId('eq'),
        equipped: false,
        chargeTo: 'free',
        chargeMonthlyTo: 'none',
        sourceBuildId: nextSourceBuildId,
      });
    }

    setCharacter((prev) => ({
      ...prev,
      equipment: [...clonedItems, ...prev.equipment],
    }));

    showToast(
      `Copied ${clonedItems.length} item${clonedItems.length === 1 ? '' : 's'} to your sheet${
        copiedBuildsCount > 0
          ? ` + saved ${copiedBuildsCount} custom Forge design${copiedBuildsCount === 1 ? '' : 's'} to Library!`
          : '!'
      }`
    );
  };

  // Throttled live presence heartbeat across ALL workspace modes (~18s + edit/blur/unmount + invisible/hidden cleanup)
  useEffect(() => {
    if (!user?.uid) {
      lastPresenceStateRef.current = null;
      return;
    }
    const uid = user.uid;
    const displayName = user.displayName || user.email?.split('@')[0] || 'Operative';
    const privacy = isActiveSharedTab ? 'viewing_only' : sanitizePresencePrivacy(character.presencePrivacy);
    const activeCharRec = activeCharRecordId
      ? cloudChars.find((c) => c.id === activeCharRecordId) || null
      : null;

    const targetCharShareCodes = new Set<string>();
    if (activeCharShareCode) targetCharShareCodes.add(activeCharShareCode);
    for (const s of myCharShares) {
      if (!s.active) continue;
      if (activeCharRec && charMatchesCharShare(activeCharRec, s)) {
        targetCharShareCodes.add(s.id);
      } else if (workspaceMode !== 'character') {
        targetCharShareCodes.add(s.id);
      }
    }
    const shareTargets = Array.from(targetCharShareCodes).slice(0, 4);
    const partyTargets = [
      ...(activePartyCode ? [activePartyCode] : []),
      ...joinedPartyCodes.filter((c) => c !== activePartyCode),
    ].slice(0, 4);

    if (shareTargets.length === 0 && partyTargets.length === 0) return;

    const clearAll = () => {
      lastPresenceStateRef.current = null;
      for (const code of shareTargets) {
        void clearCharSharePresence(code, uid).catch(() => {});
      }
      for (const code of partyTargets) {
        void clearPartyPresence(code, uid).catch(() => {});
      }
    };

    if (globalInvisible || privacy === 'hidden') {
      clearAll();
      return;
    }

    const sendHeartbeat = () => {
      const isHidden = typeof document !== 'undefined' && document.hidden;
      const inSheet = workspaceMode === 'character';
      const canEdit = !isActiveSharedTab && !activeCharTab.locked;
      const recentlyEdited = canEdit && Date.now() - lastCharEditAtRef.current < 25_000;
      let state: PresenceActivityState;
      let charIdForPresence = '';
      if (isHidden) {
        // Tab is open in background -> show Idle (NEVER Offline while app/tab is still open!)
        state = 'idle';
        charIdForPresence = '';
      } else if (!inSheet) {
        state = 'online';
        charIdForPresence = '';
      } else if (privacy === 'public' && canEdit && activeCharRecordId && recentlyEdited) {
        state = 'editing';
        charIdForPresence = activeCharRecordId;
      } else {
        state = 'viewing';
        charIdForPresence = isActiveSharedTab
          ? activeCharTab.shareSource?.charId || ''
          : activeCharRecordId || '';
      }
      lastPresenceStateRef.current = state;
      lastPresenceBeatAtRef.current = Date.now();
      for (const code of shareTargets) {
        void upsertCharSharePresence(code, uid, displayName, charIdForPresence, state).catch(() => {});
      }
      for (const code of partyTargets) {
        void upsertPartyPresence(code, uid, displayName, charIdForPresence, state).catch(() => {});
      }
    };

    sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 22_000);
    const onVis = () => {
      // Immediately flip between 'idle' (background tab) and active state without going offline
      if (document.hidden) {
        lastCharEditAtRef.current = 0;
      }
      sendHeartbeat();
    };
    const onBlur = () => {
      if (lastPresenceStateRef.current === 'editing') {
        lastCharEditAtRef.current = 0;
        sendHeartbeat();
      }
    };
    const onUnload = () => {
      clearAll();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      clearAll();
    };
  }, [
    user?.uid,
    user?.displayName,
    user?.email,
    workspaceMode,
    globalInvisible,
    activeCharRecordId,
    activeCharTab.locked,
    isActiveSharedTab,
    character.presencePrivacy,
    character.folder,
    activeCharShareCode,
    activePartyCode,
    myCharShares,
    cloudChars,
    joinedPartyCodes,
  ]);

  // Immediate transition to 'editing' when owner starts editing an UNLOCKED sheet (debounced >= 4s)
  useEffect(() => {
    if (
      !user?.uid ||
      globalInvisible ||
      workspaceMode !== 'character' ||
      isActiveSharedTab ||
      activeCharTab.locked ||
      !activeCharRecordId
    )
      return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (sanitizePresencePrivacy(character.presencePrivacy) !== 'public') return;
    if (Date.now() - lastCharEditAtRef.current > 2_000) return;
    if (lastPresenceStateRef.current === 'editing') return;
    if (Date.now() - lastPresenceBeatAtRef.current < 4_000) return;

    const uid = user.uid;
    const displayName = user.displayName || user.email?.split('@')[0] || 'Operative';
    const activeCharRec = cloudChars.find((c) => c.id === activeCharRecordId);
    const shareTargets = myCharShares
      .filter((s) => s.active && activeCharRec && charMatchesCharShare(activeCharRec, s))
      .map((s) => s.id)
      .slice(0, 4);
    const partyTargets = [
      ...(activePartyCode ? [activePartyCode] : []),
      ...joinedPartyCodes.filter((c) => c !== activePartyCode),
    ].slice(0, 4);

    if (shareTargets.length === 0 && partyTargets.length === 0) return;
    lastPresenceStateRef.current = 'editing';
    lastPresenceBeatAtRef.current = Date.now();
    for (const code of shareTargets) {
      void upsertCharSharePresence(code, uid, displayName, activeCharRecordId, 'editing').catch(() => {});
    }
    for (const code of partyTargets) {
      void upsertPartyPresence(code, uid, displayName, activeCharRecordId, 'editing').catch(() => {});
    }
  }, [
    character,
    user?.uid,
    user?.displayName,
    user?.email,
    globalInvisible,
    workspaceMode,
    activeCharRecordId,
    activeCharTab.locked,
    isActiveSharedTab,
    myCharShares,
    cloudChars,
    activePartyCode,
    joinedPartyCodes,
  ]);

  // Register account browser clientId so account holders are discounted from guest viewer counts
  useEffect(() => {
    if (!user?.uid) return;
    void fetch('/api/sheet-presence/identify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: presenceClientIdRef.current,
        uid: user.uid,
      }),
    }).catch(() => {});
  }, [user?.uid]);

  // Track live sheet-viewing heartbeat (both shared live tabs and LiveCharacterViewerModal inspections, incl. guests)
  useEffect(() => {
    const sharedTabTarget =
      workspaceMode === 'character' &&
      activeCharTab.kind === 'shared' &&
      activeCharTab.shareSource?.charId
        ? {
            charId: activeCharTab.shareSource.charId,
            ownerId: activeCharTab.shareSource.ownerId || '',
            sourceType: activeCharTab.shareSource.sourceType,
          }
        : null;
    const target = sharedTabTarget || inspectedSharedChar;
    if (!target || !target.charId) return;
    if (globalInvisible) return;
    if (user?.uid && target.ownerId && target.ownerId === user.uid) return;

    const sessionId = presenceSessionIdRef.current;
    const clientId = presenceClientIdRef.current;
    const accountName =
      myProfile?.displayName?.trim() ||
      user?.displayName?.trim() ||
      user?.email?.split('@')[0] ||
      'Operative';
    const rawAvatar =
      (myProfile?.avatarData && !myProfile.avatarData.startsWith('data:')
        ? myProfile.avatarData
        : '') ||
      user?.photoURL ||
      '';

    const beat = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void fetch('/api/sheet-presence/heartbeat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          clientId,
          targetCharId: target.charId,
          targetOwnerId: target.ownerId,
          sourceType: target.sourceType,
          uid: user?.uid || null,
          displayName: user?.uid ? accountName : 'Guest',
          avatarUrl: user?.uid ? rawAvatar.slice(0, 512) : '',
          state: 'viewing',
        }),
      }).catch(() => {});
    };

    const leaveBeacon = () => {
      const payload = JSON.stringify({ sessionId, targetCharId: target.charId });
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          navigator.sendBeacon(
            '/api/sheet-presence/leave',
            new Blob([payload], { type: 'text/plain' })
          );
          return;
        } catch {
          // fallback to keepalive fetch
        }
      }
      void fetch('/api/sheet-presence/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    };

    beat();
    const intervalId = window.setInterval(beat, 18_000);
    const onVis = () => {
      if (!document.hidden) beat();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', leaveBeacon);
    window.addEventListener('beforeunload', leaveBeacon);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', leaveBeacon);
      window.removeEventListener('beforeunload', leaveBeacon);
      leaveBeacon();
    };
  }, [
    workspaceMode,
    activeCharTab.kind,
    activeCharTab.shareSource?.charId,
    activeCharTab.shareSource?.ownerId,
    activeCharTab.shareSource?.sourceType,
    inspectedSharedChar,
    globalInvisible,
    user?.uid,
    user?.displayName,
    user?.email,
    user?.photoURL,
    myProfile?.displayName,
    myProfile?.avatarData,
  ]);

  // Poll live viewer summary for the currently open own CORPS dossier
  useEffect(() => {
    if (workspaceMode !== 'character' || activeCharTab.kind !== 'own' || !activeCharRecordId) {
      setDossierServerSummary(null);
      return;
    }
    let cancelled = false;
    const poll = async () => {
      try {
        const params = new URLSearchParams({
          charId: activeCharRecordId,
          viewerUid: user?.uid || '',
          viewerClientId: presenceClientIdRef.current,
        });
        const res = await fetch(`/api/sheet-presence/summary?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          targetCharId?: string;
          accounts?: Array<{
            uid: string;
            displayName: string;
            avatarUrl?: string;
            state?: string;
            sourceType?: string;
            updatedAtMs?: number;
          }>;
          guestCount?: number;
          totalOtherViewers?: number;
        };
        if (cancelled) return;
        setDossierServerSummary({
          targetCharId: String(data.targetCharId || activeCharRecordId),
          accounts: Array.isArray(data.accounts) ? data.accounts : [],
          guestCount: Number(data.guestCount || 0),
          totalOtherViewers: Number(data.totalOtherViewers || 0),
        });
      } catch {
        // ignore transient polling error
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 7_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [workspaceMode, activeCharTab.kind, activeCharRecordId, user?.uid]);

  const dossierViewers = useMemo(() => {
    if (workspaceMode !== 'character' || activeCharTab.kind !== 'own' || !activeCharRecordId) {
      return null;
    }
    const nowMs = Date.now();
    const accMap = new Map<
      string,
      {
        uid: string;
        displayName: string;
        avatarUrl?: string;
        state?: string;
        sourceType?: string;
        updatedAtMs: number;
      }
    >();
    if (dossierServerSummary && dossierServerSummary.targetCharId === activeCharRecordId) {
      for (const acc of dossierServerSummary.accounts) {
        if (!acc.uid || acc.uid === user?.uid) continue;
        accMap.set(acc.uid, {
          uid: acc.uid,
          displayName: acc.displayName || 'Operative',
          avatarUrl: acc.avatarUrl || '',
          state: acc.state || 'viewing',
          sourceType: acc.sourceType || 'char_share',
          updatedAtMs: Number(acc.updatedAtMs || nowMs),
        });
      }
    }
    for (const p of activePartyPresence) {
      if (!p.uid || p.uid === user?.uid) continue;
      if (p.charId !== activeCharRecordId) continue;
      if (p.state !== 'viewing' && p.state !== 'editing') continue;
      if (nowMs - Number(p.updatedAtMs || 0) > 65_000) continue;
      const prev = accMap.get(p.uid);
      if (!prev || Number(p.updatedAtMs || 0) >= prev.updatedAtMs) {
        accMap.set(p.uid, {
          uid: p.uid,
          displayName: p.displayName || prev?.displayName || 'Party Member',
          avatarUrl: prev?.avatarUrl || '',
          state: p.state,
          sourceType: 'party',
          updatedAtMs: Number(p.updatedAtMs || nowMs),
        });
      }
    }
    const accounts = Array.from(accMap.values())
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .map(({ updatedAtMs: _ts, ...rest }) => rest);
    const guestCount =
      dossierServerSummary && dossierServerSummary.targetCharId === activeCharRecordId
        ? Math.max(0, dossierServerSummary.guestCount)
        : 0;
    return {
      accounts,
      guestCount,
      totalOtherViewers: accounts.length + guestCount,
    };
  }, [
    workspaceMode,
    activeCharTab.kind,
    activeCharRecordId,
    dossierServerSummary,
    activePartyPresence,
    user?.uid,
  ]);

  const activeCalcCategory: BuildCategory = isFullWidthForgeTab ? lastCalcTab : tab;

  const handleAddForgeItemToSpaceTime = (target: STSheetItemTarget, label: string) => {
    if (spaceTimeChar.locked) {
      showToast(`"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it in the SpaceTime / TL tab first.`);
      return;
    }
    setSpaceTimeChar((prev) => ({
      ...prev,
      rangedWeapons: target.kind === 'ranged' ? [target.item, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: target.kind === 'hth' ? [target.item, ...prev.hthWeapons] : prev.hthWeapons,
      armors: target.kind === 'armor' ? [target.item, ...prev.armors] : prev.armors,
      enhancements: target.kind === 'enhancement' ? [target.item, ...(prev.enhancements || [])] : prev.enhancements,
      equipment: target.kind === 'gear' ? [target.item, ...prev.equipment] : prev.equipment,
    }));
    showToast(`Added "${label}" to SpaceTime / TL sheet "${spaceTimeChar.name || 'SpaceTime Sheet'}"!`);
  };

  const handleAddForgeItemToCorps = (item: CharEquipmentItem) => {
    if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
      warnSheetLocked(activeCharTab.kind === 'shared', character.name);
      return;
    }
    setCharacter((prev) => ({
      ...prev,
      equipment: [item, ...(prev.equipment || [])],
    }));
    showToast(`Converted "${item.name}" to CORPS & added to "${character.name || 'active CORPS character'}"!`);
  };

  const weaponResult = useMemo(() => {
    if (activeCalcCategory === 'conventional') return calcConventional(conv);
    if (activeCalcCategory === 'energy') return calcEnergy(en);
    if (activeCalcCategory === 'melee') return calcMelee(mel);
    if (activeCalcCategory === 'special') return calcSpecial(spc);
    if (activeCalcCategory === 'reverse') return calcReverse(rev);
    return null;
  }, [activeCalcCategory, conv, en, mel, spc, rev]);

  const vehicleResult = useMemo(() => {
    if (activeCalcCategory === 'vehicle') return calcVehicle(veh);
    return null;
  }, [activeCalcCategory, veh]);

  const systemsResult = useMemo(() => {
    if (activeCalcCategory !== 'systems') return null;
    if (sysSub === 'armor') return calcArmor(arm);
    if (sysSub === 'explosion') return calcExplosion(exp);
    if (sysSub === 'veh_weapon') return calcVehicleWeapon(vw);
    if (sysSub === 'crafting') return calcCrafting(crf, attachedBugs);
    if (sysSub === 'power_plant') return calcPowerPlant(pp);
    if (sysSub === 'train') return calcTrain(trn);
    if (sysSub === 'ai_comp') return calcComputerAi(ai);
    if (sysSub === 'building') return calcBuilding(bld);
    if (sysSub === 'veh_combat') return calcVehicleCombat(vcb);
    return null;
  }, [activeCalcCategory, sysSub, arm, exp, vw, crf, pp, trn, ai, bld, vcb, attachedBugs]);

  const activeResult = activeCalcCategory === 'vehicle' ? vehicleResult : activeCalcCategory === 'systems' ? systemsResult : weaponResult;

  // Build metadata extractor for Saving, Reference Tables, and Hex Map placement
  const currentBuildMeta = useMemo(() => {
    const parseNum = (str: string): number => {
      const cleaned = str.replace(/,/g, '');
      const m = cleaned.match(/-?\d+(\.\d+)?/);
      return m ? Number(m[0]) : 0;
    };
    const parseMassKg = (str: string): number => {
      const n = parseNum(str);
      if (/\bt\b/i.test(str)) return n * 1000;
      if (/\bg\b/i.test(str) && !/kg/i.test(str)) return n / 1000;
      return n;
    };

    const cat = activeCalcCategory;
    const subTab = cat === 'systems' ? sysSub : '';
    let tl = 11;
    let payload: Record<string, unknown> = {};
    const summary: BuildSummary = {
      primaryStat: '',
      secondaryStat: '',
      massKg: 0,
      costCr: 0,
      rangeM: 0,
      blastM: 0,
      lengthM: 0,
      widthM: 0,
      speedMs: 0,
      sizeMod: 0,
      avSummary: '',
      dvSummary: '',
      speedSummary: '',
    };

    if (cat === 'conventional') {
      tl = conv.tl;
      payload = conv as unknown as Record<string, unknown>;
    } else if (cat === 'energy') {
      tl = en.tl;
      payload = en as unknown as Record<string, unknown>;
    } else if (cat === 'melee') {
      tl = mel.tl;
      payload = mel as unknown as Record<string, unknown>;
    } else if (cat === 'special') {
      tl = spc.tl;
      payload = spc as unknown as Record<string, unknown>;
    } else if (cat === 'reverse') {
      tl = rev.tl;
      payload = rev as unknown as Record<string, unknown>;
    } else if (cat === 'vehicle') {
      tl = veh.tl;
      payload = veh as unknown as Record<string, unknown>;
      if (vehicleResult?.visual) {
        const vis = vehicleResult.visual;
        summary.massKg = vis.totalMassKg;
        summary.lengthM = vis.lengthM;
        summary.widthM = vis.widthM;
        summary.sizeMod = Number.isFinite(vis.corpsSizeMod) ? vis.corpsSizeMod : 0;
        const vDbg = (vehicleResult.debug as { derived?: { totalCostCr?: number } } | undefined)?.derived;
        summary.costCr = Number.isFinite(Number(vDbg?.totalCostCr)) ? Math.round(Number(vDbg?.totalCostCr)) : 0;
        summary.speedMs = vis.driveId === 'reaction' ? Math.min(vis.topMs, 500) : vis.topMs;
        summary.avSummary = `AV ${vis.effAv.F}/${vis.effAv.S}/${vis.effAv.R}`;
        summary.speedSummary =
          vis.driveId === 'reaction'
            ? `Δv ${(vis.topMs / 1000).toFixed(1)} km/s`
            : `${Math.round(vis.topKph)} km/h`;
        summary.primaryStat = `${summary.avSummary} · ${summary.speedSummary}`;
        summary.secondaryStat = `${vis.lengthM.toFixed(1)}m × ${vis.widthM.toFixed(1)}m · +${vis.accelMs2.toFixed(1)} m/s²`;
        if (!summary.costCr) {
          const costRow = vehicleResult.rows.find((rr) => rr.type === 'data' && rr.label.includes('Mass & Cost'));
          if (costRow && costRow.type === 'data') {
            const cm = costRow.value.match(/([\d,]+)\s*Cr/i);
            if (cm) summary.costCr = Number(cm[1].replace(/,/g, '')) || 0;
          }
        }
        const ramRow = vehicleResult.rows.find((rr) => rr.type === 'data' && rr.label.includes('Ramming'));
        if (ramRow && ramRow.type === 'data') {
          const dm = ramRow.value.match(/DV\s*(\d+)/i);
          if (dm) summary.dvSummary = `Ram DV ${dm[1]}`;
        }
        if (veh.qwCount > 0 && veh.qwDv > 0) {
          summary.dvSummary = `${veh.qwCount}× DV ${veh.qwDv} (RM ${veh.qwRm})`;
          summary.rm = veh.qwRm;
          summary.rangeM = Math.pow(veh.qwRm + 8, 2);
        }
      }
    } else if (cat === 'systems') {
      if (sysSub === 'armor') {
        tl = arm.tl;
        payload = arm as unknown as Record<string, unknown>;
        const dbg = ((systemsResult?.debug as Record<string, unknown>)?.derived as Record<string, unknown>) || {};
        summary.massKg = Number(dbg.totalMassKg || 0);
        summary.costCr = Number(dbg.totalCostCr ?? dbg.totalCost ?? 0);
        summary.sizeMod = Number.isFinite(Number(dbg.corpsSize))
          ? Number(dbg.corpsSize)
          : Math.max(1, Math.round(Math.sqrt(Math.max(0.25, summary.massKg)) * 3));
        if (arm.mode === 'shield') {
          const effAv = Math.round(Number(dbg.effAv || 0));
          const blk = Math.max(0, Math.round(Number(dbg.shieldBlockBonus || 0)));
          const bashDv = Math.max(0, Math.round(Number(dbg.shieldBashDv || 0)));
          const sIni = Number.isFinite(Number(dbg.shieldInitMod)) ? Number(dbg.shieldInitMod) : 0;
          summary.isShield = true;
          summary.shieldBlockBonus = blk;
          summary.weaponAv = effAv;
          summary.initMod = sIni;
          summary.avSummary = `Shield AV ${effAv} · +${blk} Block/Parry`;
          summary.dvSummary = bashDv > 0 ? `${bashDv}DV (Bash)` : '';
          summary.primaryStat = `${summary.avSummary} · ${summary.massKg.toFixed(1)} kg`;
          summary.secondaryStat = `Init ${sIni > 0 ? `+${sIni}` : sIni} · Size ${summary.sizeMod}`;
        } else if (arm.mode === 'panel') {
          const effAv = Number(dbg.effAv || arm.panelAv || 0);
          if (arm.protectionMode === 'split') {
            summary.avSummary = `Soak ${arm.panelSoak ?? 0} / B.T. ${arm.panelBt ?? 0}`;
          } else {
            summary.avSummary = `AV ${effAv}`;
          }
          summary.primaryStat = `${summary.avSummary}${arm.slopeDeg > 0 ? ` (${arm.slopeDeg}° slope)` : ''} · ${summary.massKg.toFixed(1)} kg`;
        } else {
          if (arm.protectionMode === 'split') {
            summary.avSummary = `Torso ${arm.soakTorso ?? 0}S/${arm.btTorso ?? 0}BT · Head ${arm.soakHead ?? 0}S/${arm.btHead ?? 0}BT`;
          } else if (arm.construction === 'common_clothing' && arm.avTorso === 0 && arm.avHead === 0) {
            summary.avSummary = arm.winterClothing ? 'Winter Clothing' : 'Common Clothing';
          } else {
            summary.avSummary = `Torso AV ${arm.avTorso} / Head ${arm.avHead}`;
          }
          summary.primaryStat = `${summary.avSummary} · ${summary.massKg.toFixed(1)} kg${arm.powered ? ` · +${arm.strBonus} STR` : ''}${arm.winterClothing && arm.construction !== 'common_clothing' ? ' · Winter' : ''}`;
        }
      } else if (sysSub === 'explosion') {
        tl = exp.tl;
        payload = exp as unknown as Record<string, unknown>;
        const dbg = ((systemsResult?.debug as Record<string, unknown>)?.derived as Record<string, unknown>) || {};
        const coreDv = Number(dbg.corpsContact || 0);
        const maxBlastM = Number(dbg.maxBlastDistM || 0);
        summary.blastM = Math.max(maxBlastM, 2);
        summary.massKg = exp.massKg;
        summary.sizeMod = Math.max(1, Math.round(Math.sqrt(Math.max(0.2, exp.massKg)) * 3));
        summary.dvSummary = `Core DV ${Math.round(coreDv)}`;
        summary.primaryStat = `Core DV ${Math.round(coreDv)} · Blast ${summary.blastM.toFixed(1)}m`;
        summary.secondaryStat = `${exp.massKg} kg ${exp.explosiveType.toUpperCase()}${exp.fragEnabled ? ` · ${exp.fragSizeMm}mm frags` : ''}`;
      } else if (sysSub === 'veh_weapon') {
        tl = vw.tl;
        payload = vw as unknown as Record<string, unknown>;
        const dbg = ((systemsResult?.debug as Record<string, unknown>)?.derived as Record<string, unknown>) || {};
        summary.rm = vw.rm;
        summary.rof = String(vw.rof);
        summary.sizeMod = Number.isFinite(Number(dbg.corpsSize)) ? Number(dbg.corpsSize) : 0;
        summary.rangeM = Math.pow((vw.rm || 5) + 8, 2);
        summary.dvSummary = `DV ${vw.dv} (RM ${vw.rm})`;
        summary.primaryStat = `DV ${vw.dv} · Eff ${summary.rangeM}m · RoF ${vw.rof}`;
      } else if (sysSub === 'crafting') {
        tl = crf.itemTl;
        payload = crf as unknown as Record<string, unknown>;
      } else if (sysSub === 'power_plant') {
        tl = pp.tl;
        payload = pp as unknown as Record<string, unknown>;
      } else if (sysSub === 'train') {
        tl = trn.tl;
        payload = trn as unknown as Record<string, unknown>;
      } else if (sysSub === 'ai_comp') {
        tl = ai.tl;
        payload = ai as unknown as Record<string, unknown>;
      } else if (sysSub === 'building') {
        tl = bld.tl;
        payload = bld as unknown as Record<string, unknown>;
        const dbg = ((systemsResult?.debug as Record<string, unknown>)?.derived as Record<string, unknown>) || {};
        summary.sizeMod = Number.isFinite(Number(dbg.sizeMod)) ? Number(dbg.sizeMod) : 0;
        summary.lengthM = bld.lengthM;
        summary.widthM = bld.widthM;
      } else if (sysSub === 'veh_combat') {
        tl = vcb.breakdownTl || 10;
        payload = vcb as unknown as Record<string, unknown>;
      }
      // Fill fallback mass/cost/primary from systemsResult rows
      if (systemsResult) {
        const accents = systemsResult.rows.filter((rr) => rr.type === 'data' && rr.accent);
        if (!summary.primaryStat && accents[0] && accents[0].type === 'data') {
          summary.primaryStat = accents[0].value.slice(0, 110);
        }
        if (!summary.secondaryStat && accents[1] && accents[1].type === 'data') {
          summary.secondaryStat = accents[1].value.slice(0, 110);
        }
        for (const rr of systemsResult.rows) {
          if (rr.type !== 'data') continue;
          if (!summary.massKg && /mass|weight/i.test(rr.label)) summary.massKg = parseMassKg(rr.value);
          if (!summary.costCr && /cost/i.test(rr.label)) {
            const cm = rr.value.match(/([\d,]+)\s*Cr/i);
            if (cm) summary.costCr = Number(cm[1].replace(/,/g, '')) || 0;
          }
          if (!summary.avSummary && /AV/i.test(rr.label)) summary.avSummary = rr.value.slice(0, 48);
        }
      }
    }

    // Weapon tabs HUD & structured CORPS-only extraction (never use 3G3 Initiative or 3G3 stats)
    if (cat !== 'vehicle' && cat !== 'systems' && weaponResult) {
      const der = ((weaponResult.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined) || {};
      if (weaponResult.hud) {
        const h = weaponResult.hud;
        const cleanIniTail = (h.ini.includes('/') ? h.ini.split('/').pop()! : h.ini).replace(/\u2212/g, '-').trim();
        const corpsIniNum = Number.isFinite(Number(der.corpsIni))
          ? Number(der.corpsIni)
          : Number.isFinite(Number(der.cIni1))
            ? Number(der.cIni1)
            : Number.isFinite(Number(der.cIni))
              ? Number(der.cIni)
              : parseNum(cleanIniTail);
        const corpsSizeNum = Number.isFinite(Number(der.corpsSize))
          ? Number(der.corpsSize)
          : Number.isFinite(Number(der.cSize))
            ? Number(der.cSize)
            : parseNum(h.sz.includes('CORPS') ? h.sz.slice(h.sz.indexOf('CORPS')) : h.sz);
        const corpsIniLabel =
          typeof der.cIniSummary === 'string' && der.cIniSummary.includes('/')
            ? der.cIniSummary
            : corpsIniNum > 0
              ? `+${corpsIniNum}`
              : `${corpsIniNum}`;
        summary.dvSummary =
          cat === 'melee'
            ? typeof der.dualSbStr === 'string' && Boolean(der.hasSecondary)
              ? `DV ${der.dualSbStr}`
              : h.dvc
            : `${h.dvc}DV`;
        summary.rangeM = h.effRangeM || Number(der.effRangeM) || Number(der.throwMaxM) || 0;
        summary.massKg = parseMassKg(h.mass);
        summary.costCr = parseNum(h.cost);
        summary.primaryStat = `DV ${h.dvc} · ${h.rm} · ROF ${h.rof}`;
        summary.secondaryStat = `Init ${corpsIniLabel} · Size ${corpsSizeNum}`;
        summary.sizeMod = corpsSizeNum;
        if (Number.isFinite(Number(der.corpsRm))) {
          summary.rm = Number(der.corpsRm);
        } else if (Number.isFinite(Number(der.throwRm))) {
          summary.rm = Number(der.throwRm);
        } else if (cat !== 'melee' && /^RM\b/i.test(h.rm.trim())) {
          summary.rm = parseNum(h.rm);
        }
        summary.initMod = corpsIniNum;
        if (typeof der.cIniSummary === 'string' && der.cIniSummary.includes('/')) {
          summary.initSummary = der.cIniSummary;
        }
        summary.rof = typeof der.rofStr === 'string' && der.rofStr ? der.rofStr : h.rof;
        if (typeof der.clipCode === 'string' && der.clipCode) summary.clip = der.clipCode;
        if (Number.isFinite(Number(der.extraClipMassKg)) && Number(der.extraClipMassKg) > 0) {
          summary.extraClipMassKg = Math.round(Number(der.extraClipMassKg) * 1000) / 1000;
        }
        if (Number.isFinite(Number(der.roundMassG)) && Number(der.roundMassG) > 0) {
          summary.roundMassG = Math.round(Number(der.roundMassG) * 100) / 100;
        }
        if (Number.isFinite(Number(der.corpsAv))) summary.weaponAv = Number(der.corpsAv);
        else if (Number.isFinite(Number(der.cAv))) summary.weaponAv = Number(der.cAv);
        if (Number.isFinite(Number(der.cLen))) summary.meleeLength = Number(der.cLen);
        if (typeof der.meleeHands === 'string') summary.meleeHands = der.meleeHands;
        if (Number.isFinite(Number(der.meleeSkillMod))) summary.meleeSkillMod = Number(der.meleeSkillMod);
        if (typeof der.damageType === 'string') summary.damageType = der.damageType;
      } else {
        const acc = weaponResult.rows.filter((rr) => rr.type === 'data' && rr.accent);
        summary.primaryStat = acc.map((a) => (a.type === 'data' ? `${a.label}: ${a.value}` : '')).join(' · ').slice(0, 115);
        for (const rr of weaponResult.rows) {
          if (rr.type !== 'data') continue;
          if (!summary.dvSummary && /CORPS DV|CORPS Impact DV/i.test(rr.label)) summary.dvSummary = `${rr.value}DV`;
          if (!summary.massKg && /mass/i.test(rr.label)) summary.massKg = parseMassKg(rr.value);
          if (!summary.costCr && /cost/i.test(rr.label)) summary.costCr = parseNum(rr.value);
          if (!summary.blastM && /blast|radius/i.test(rr.label)) summary.blastM = parseNum(rr.value);
          if (!summary.rangeM && /Eff\. Range|Effective Range/i.test(rr.label)) {
            const rmM = rr.value.match(/(\d+)\s*m/i);
            if (rmM) summary.rangeM = Number(rmM[1]) || 0;
          }
        }
        if (Number.isFinite(Number(der.cSize))) summary.sizeMod = Number(der.cSize);
        else if (Number.isFinite(Number(der.corpsSize))) summary.sizeMod = Number(der.corpsSize);
        if (Number.isFinite(Number(der.corpsIni))) summary.initMod = Number(der.corpsIni);
        else if (Number.isFinite(Number(der.cIni))) summary.initMod = Number(der.cIni);
        if (Number.isFinite(Number(der.cAv))) summary.weaponAv = Number(der.cAv);
        else if (Number.isFinite(Number(der.corpsAv))) summary.weaponAv = Number(der.corpsAv);
        if (Number.isFinite(Number(der.cLen))) summary.meleeLength = Number(der.cLen);
        if (typeof der.meleeHands === 'string') summary.meleeHands = der.meleeHands;
        if (Number.isFinite(Number(der.meleeSkillMod))) summary.meleeSkillMod = Number(der.meleeSkillMod);
        if (typeof der.damageType === 'string') summary.damageType = der.damageType;
        if (Number.isFinite(Number(der.throwRm))) summary.rm = Number(der.throwRm);
        else if (Number.isFinite(Number(der.corpsRm))) summary.rm = Number(der.corpsRm);
        if (!summary.rangeM && Number.isFinite(Number(der.throwMaxM))) summary.rangeM = Number(der.throwMaxM);
      }
    }

    const finalPayload: Record<string, unknown> =
      attachedBugs.length > 0 ? { ...payload, attachedBugs } : payload;

    return {
      title: activeResult?.title || `${cat.toUpperCase()} Build`,
      category: cat,
      subTab,
      tl,
      summary,
      payload: finalPayload,
    };
  }, [activeCalcCategory, sysSub, conv, en, mel, spc, veh, rev, arm, exp, vw, crf, pp, trn, ai, bld, vcb, attachedBugs, activeResult, weaponResult, vehicleResult, systemsResult]);

  const matchingLoadedBuild = useMemo(() => {
    if (!loadedBuild) return null;
    if (loadedBuild.category !== currentBuildMeta.category) return null;
    if (loadedBuild.category === 'systems' && loadedBuild.subTab !== currentBuildMeta.subTab) return null;
    return loadedBuild;
  }, [loadedBuild, currentBuildMeta.category, currentBuildMeta.subTab]);

  const activeBuildToken = useMemo<Omit<HexToken, 'id' | 'q' | 'r' | 'facing'>>(() => {
    return buildToHexToken({
      id: 'active_calc',
      ownerId: 'local',
      name: currentBuildMeta.title,
      category: currentBuildMeta.category,
      subTab: currentBuildMeta.subTab,
      folder: 'Active',
      notes: currentBuildMeta.summary.secondaryStat,
      tl: currentBuildMeta.tl,
      summary: currentBuildMeta.summary,
      payload: currentBuildMeta.payload,
      imageData: '',
      storage: 'local',
      createdAtMs: 0,
      updatedAtMs: 0,
    });
  }, [currentBuildMeta]);

  const [electronAuthWaitUrl, setElectronAuthWaitUrl] = useState<string | null>(null);
  const [connectDesktopOpen, setConnectDesktopOpen] = useState(false);
  const runningInElectron = useMemo(() => isElectronApp(), []);

  // Save / Load / Sync / JSON Handlers
  const handleSignIn = async () => {
    try {
      const u = await signInWithGoogle({
        onWaitingStart: (url) => setElectronAuthWaitUrl(url),
        onWaitingEnd: () => setElectronAuthWaitUrl(null),
        onBrowserOpened: () =>
          showToast('Opened Google Sign-In in your browser — finish signing in there to connect.'),
      });
      if (u) showToast(`Signed in as ${u.email} — syncing cloud data...`);
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      showToast(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const getUnsavedOpenSheets = () => {
    const unsaved: Array<{ key: string; name: string; system: string; storageLabel: string }> = [];
    for (const t of charTabs) {
      if (t.kind === 'own' && t.dirty) {
        unsaved.push({
          key: `corps:${t.tabId}`,
          name: t.character.name?.trim() || 'Unnamed Operative',
          system: 'CORPS',
          storageLabel: t.storage === 'cloud' ? 'Cloud' : t.storage === 'local' ? 'Local' : 'New Draft',
        });
      }
    }
    for (const t of stCharTabs) {
      if (t.dirty) {
        unsaved.push({
          key: `st:${t.tabId}`,
          name: t.character.name?.trim() || 'Unnamed Operative',
          system: 'SpaceTime / TL',
          storageLabel: t.storage === 'cloud' ? 'Cloud' : t.storage === 'local' ? 'Local' : 'New Draft',
        });
      }
    }
    return unsaved;
  };

  const closeAllOpenSheetsAndSensitiveViews = () => {
    suppressEditMarkRef.current = true;
    const freshCorpsTabId = makeSafeId('tab');
    setCharTabs([
      {
        tabId: freshCorpsTabId,
        kind: 'own',
        character: makeDefaultCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
        locked: false,
      },
    ]);
    setActiveCharTabId(freshCorpsTabId);
    setCharSaveStatus('');

    const freshStTabId = makeSafeId('sttab');
    setStCharTabs([
      {
        tabId: freshStTabId,
        character: createBlankSpaceTimeCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
      },
    ]);
    setActiveStTabId(freshStTabId);
    setStCloudSaveStatus('');
    setStCloudSaveError(false);

    try {
      localStorage.removeItem('3g3_spacetime_tabs_v1');
      localStorage.removeItem('3g3_spacetime_active_tab_v1');
      localStorage.removeItem('3g3_spacetime_active_char_v1');
    } catch {
      // ignore storage errors
    }

    setActiveShareCode(null);
    setActiveCharShareCode(null);
    setActivePartyCode(null);
    setProfileModalOpen(false);
    setAdminModalOpen(false);
    setShareModalOpen(false);
    setShareCharModalOpen(false);
    setSaveModalOpen(false);
    setEditingBuild(null);
    setSidebarOpen(false);
    setWorkspaceMode('start');
  };

  const performSignOutOrSwitch = async (action: 'sign_out' | 'switch_account') => {
    setPendingSignOutAction(null);
    try {
      await signOutAccount();
      closeAllOpenSheetsAndSensitiveViews();
      if (action === 'switch_account') {
        await handleSignIn();
      } else {
        showToast('Signed out and closed all open sheets (local saves remain available).');
      }
    } catch (err) {
      console.error(action === 'switch_account' ? 'Switch Google account failed:' : 'Sign out failed:', err);
      showToast(
        err instanceof Error
          ? err.message
          : action === 'switch_account'
            ? 'Could not switch Google account.'
            : 'Could not sign out.'
      );
    }
  };

  const handleSignOut = async () => {
    if (getUnsavedOpenSheets().length > 0) {
      setPendingSignOutAction('sign_out');
      return;
    }
    await performSignOutOrSwitch('sign_out');
  };

  const handleSwitchAccount = async () => {
    if (getUnsavedOpenSheets().length > 0) {
      setPendingSignOutAction('switch_account');
      return;
    }
    await performSignOutOrSwitch('switch_account');
  };

  const handleSaveBuild = async (build: SavedBuild, target: 'local' | 'cloud', isUpdate: boolean) => {
    let savedResult = build;
    if (target === 'cloud') {
      if (!user) throw new Error('Sign in with Google first to save to Cloud.');
      assertCanUploadToCloud();
      const alreadyInCloud = cloudBuilds.some((b) => b.id === build.id);
      const saved = await saveCloudBuild(user.uid, build, isUpdate || alreadyInCloud);
      savedResult = saved;
      setCloudBuilds((prev) =>
        prev.some((b) => b.id === saved.id)
          ? prev.map((b) => (b.id === saved.id ? saved : b))
          : [saved, ...prev]
      );
      // Upgrading a local build to Cloud removes the stale local copy with the same ID
      if (localBuilds.some((lb) => lb.id === saved.id)) {
        setLocalBuilds(deleteLocalBuild(saved.id));
      }
      if (myShares.length > 0) {
        void syncBuildToMyShares(user.uid, saved, myShares).catch((err) =>
          console.error('Live share sync error:', err)
        );
      }
      showToast(
        isUpdate || alreadyInCloud
          ? `Updated "${saved.name}" in your Cloud Account.`
          : `Saved "${saved.name}" to your Cloud Account.`
      );
    } else {
      const next = upsertLocalBuild(build);
      setLocalBuilds(next);
      savedResult = { ...build, storage: 'local' };
      showToast(isUpdate ? `Updated "${build.name}" in Local Browser storage.` : `Saved "${build.name}" to Local Browser storage.`);
    }
    if (!editingBuild || (loadedBuild && loadedBuild.id === savedResult.id)) {
      setLoadedBuild(savedResult);
    }
    if (loadedPowerBuild && loadedPowerBuild.id === savedResult.id) {
      setLoadedPowerBuild(savedResult);
    }
  };

  const handleSaveSharedCopy = async (b: SavedBuild) => {
    const copy: SavedBuild = {
      ...b,
      id: makeSafeId(b.category.slice(0, 3)),
      ownerId: user ? user.uid : 'local',
      storage: user ? 'cloud' : 'local',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    await handleSaveBuild(copy, user ? 'cloud' : 'local', false);
  };

  const handleShareFolderToParty = async (
    partyCode: string,
    folderName: string,
    buildsInFolder: SavedBuild[]
  ) => {
    if (!user) {
      showToast('Sign in with Google first to share folders into a Party.');
      return;
    }
    const ownerName =
      myProfile?.displayName?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0] ||
      'Player';
    const count = await upsertPartySharedFolder({
      partyCode,
      uid: user.uid,
      ownerName,
      folderName,
      builds: buildsInFolder,
    });
    const targetParty = availableParties.find((p) => p.code === partyCode);
    if (count > 0) {
      void emitCampaignLog(
        'stash',
        `${ownerName} shared folder "${folderName}" (${count} powers/items) to Party`,
        buildsInFolder
          .slice(0, 8)
          .map((b) => b.name)
          .join(', ')
      );
      showToast(
        `Shared "${folderName}" (${count} items/powers) to ${targetParty?.name || partyCode}!`
      );
    } else {
      showToast(`Folder "${folderName}" had no builds to share.`);
    }
  };

  const handleAddPowerToActiveCharacter = (entry: CharPowerEntry) => {
    if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
      warnSheetLocked(activeCharTab.kind === 'shared', character.name);
      return;
    }
    const normName = entry.name.trim().toLowerCase();
    const existingList = character.powers || [];
    const matchIdx = existingList.findIndex(
      (p) =>
        p.id === entry.id ||
        (Boolean(entry.sourceBuildId) && p.sourceBuildId === entry.sourceBuildId) ||
        (p.name.trim().toLowerCase() === normName && p.category === entry.category)
    );
    setCharacter((prev) => {
      const list = prev.powers || [];
      const idx = list.findIndex(
        (p) =>
          p.id === entry.id ||
          (Boolean(entry.sourceBuildId) && p.sourceBuildId === entry.sourceBuildId) ||
          (p.name.trim().toLowerCase() === normName && p.category === entry.category)
      );
      if (idx >= 0) {
        const existing = list[idx];
        const nextList = [...list];
        nextList[idx] = {
          ...existing,
          ...entry,
          id: existing.id,
          modsActive: existing.modsActive ?? entry.modsActive,
        };
        return { ...prev, powers: nextList };
      }
      return {
        ...prev,
        powers: [...list, entry],
      };
    });
    showToast(
      matchIdx >= 0
        ? `Updated "${entry.name}" on ${character.name || 'active character'} (${entry.spCost} SP${entry.apCost > 0 ? `, ${entry.apCost} AP` : ''}).`
        : `Added "${entry.name}" to ${character.name || 'active character'} (${entry.spCost} SP${entry.apCost > 0 ? `, ${entry.apCost} AP` : ''}).`
    );
  };

  const handleAddBuildToSpaceTime = (b: SavedBuild) => {
    if (spaceTimeChar.locked) {
      showToast(
        `"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it in the SpaceTime / TL tab first.`
      );
      return;
    }
    const conv = convertSavedBuildToTimeLords(b);
    setSpaceTimeChar((prev) => ({
      ...prev,
      rangedWeapons: conv.ranged ? [conv.ranged, ...prev.rangedWeapons] : prev.rangedWeapons,
      hthWeapons: conv.hth ? [conv.hth, ...prev.hthWeapons] : prev.hthWeapons,
      armors: conv.armor ? [conv.armor, ...prev.armors] : prev.armors,
      equipment: conv.gear ? [conv.gear, ...prev.equipment] : prev.equipment,
    }));
    showToast(
      `Converted "${b.name}" (${conv.systemLabel}) & added to SpaceTime sheet "${spaceTimeChar.name}"!`
    );
  };

  const handleCreateShare = async (opts: {
    ownerName: string;
    title: string;
    description: string;
    scope: 'folder' | 'all';
    folder: string;
  }): Promise<SharedCollection | null> => {
    if (!user) return null;
    const created = await createSharedCollection(
      user.uid,
      opts.ownerName,
      { title: opts.title, description: opts.description, scope: opts.scope, folder: opts.folder },
      cloudBuilds
    );
    setMyShares((prev) => [created, ...prev]);
    showToast(`Live share "${created.title}" created (${created.id}).`);
    return created;
  };

  const handleToggleShareActive = async (share: SharedCollection) => {
    if (!user) return;
    const updated = await updateSharedCollection(user.uid, share, { active: !share.active });
    setMyShares((prev) => prev.map((s) => (s.id === share.id ? updated : s)));
    showToast(share.active ? `Paused share "${share.title}".` : `Resumed live share "${share.title}".`);
  };

  const handleResyncShare = async (share: SharedCollection) => {
    if (!user) return;
    const count = await resyncShareItems(user.uid, share, cloudBuilds);
    setMyShares((prev) =>
      prev.map((s) => (s.id === share.id ? { ...s, updatedAtMs: Date.now() } : s))
    );
    showToast(`Synced ${count} item(s) to live share "${share.title}".`);
  };

  const handleDeleteShare = async (share: SharedCollection) => {
    if (!user) return;
    await deleteSharedCollection(user.uid, share.id);
    setMyShares((prev) => prev.filter((s) => s.id !== share.id));
    if (activeShareCode === share.id) setActiveShareCode(null);
    showToast(`Deleted share "${share.title}".`);
  };

  // Account-synced Saved Share & Party Bookmarks handlers
  const handleSaveSubscription = async (sub: {
    kind: 'armory' | 'character_share' | 'party';
    code: string;
    title: string;
    ownerName?: string;
  }) => {
    if (sub.kind === 'party' && !myAdminCtx.isSuperAdmin && isPartiesBlocked(myRestriction)) {
      showToast('Joining or using parties is currently restricted on your account.');
      return;
    }
    try {
      const saved = await saveUserSubscription(user?.uid || null, sub);
      setLocalSubscriptions(loadLocalSubscriptions());
      showToast(`Saved "${saved.title}" to your bookmarks${user ? ' (Cloud synced)' : ''}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save bookmark.');
    }
  };

  const handleRemoveSubscription = async (subId: string) => {
    try {
      await removeUserSubscription(user?.uid || null, subId);
      setLocalSubscriptions(loadLocalSubscriptions());
      showToast('Removed bookmark.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove bookmark.');
    }
  };

  const handlePartyUpdated = (updated: PartyCollection) => {
    setMyParties((prev) =>
      prev.some((p) => p.id === updated.id)
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : prev
    );
    if (activePartyCode === updated.id) {
      setActivePartyMeta(updated);
      setActivePartyName(updated.name || updated.id);
    }
    const matchingSub = allSubscriptions.find((s) => s.kind === 'party' && s.code === updated.id);
    if (matchingSub) {
      const nextTitle = updated.campaignName
        ? `${updated.campaignName} · ${updated.name}`
        : updated.name;
      if (matchingSub.title !== nextTitle) {
        void saveUserSubscription(user?.uid || null, {
          kind: 'party',
          code: updated.id,
          title: nextTitle,
          ownerName: updated.ownerName,
        })
          .then(() => setLocalSubscriptions(loadLocalSubscriptions()))
          .catch(() => {});
      }
    }
  };

  const handlePartyDeleted = (
    code: string,
    opts?: { remoteDeleted?: boolean; deletedName?: string }
  ) => {
    if (!code) return;
    setDeletedPartyCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
    setMyParties((prev) => prev.filter((p) => p.id !== code));
    setCharLinkedPartyCodes((prev) => prev.filter((c) => c !== code));

    // Close any open shared character tabs sourced from the deleted party
    setCharTabs((prevTabs) => {
      const remaining = prevTabs.filter(
        (t) => !(t.kind === 'shared' && t.shareSource?.sourceType === 'party' && t.shareSource.code === code)
      );
      if (remaining.length === prevTabs.length) return prevTabs;
      const safeNext = remaining.length > 0 ? remaining : prevTabs.filter((t) => t.kind === 'own');
      if (safeNext.length > 0 && !safeNext.some((t) => t.tabId === activeCharTabId)) {
        setActiveCharTabId(safeNext[0].tabId);
      }
      return safeNext.length > 0 ? safeNext : prevTabs;
    });

    // Remove matching pinned party bookmark from local & cloud subscriptions so deleted party never resurrects
    const matchingSubs = allSubscriptions.filter((s) => s.kind === 'party' && s.code === code);
    if (matchingSubs.length > 0) {
      setCloudSubscriptions((prev) => prev.filter((s) => !(s.kind === 'party' && s.code === code)));
      for (const sub of matchingSubs) {
        void removeUserSubscription(user?.uid || null, sub.id)
          .then(() => setLocalSubscriptions(loadLocalSubscriptions()))
          .catch(() => {});
      }
    }

    // Clear active party hosting & live projections immediately (shared gear, carries, splits, combat, rules, chat)
    if (activePartyCode === code) {
      setActivePartyCode(null);
      setActivePartyMeta(null);
      setActivePartyName('');
      setActivePartyMembers([]);
      setActivePartyPresence([]);
      setActivePartyCarries([]);
      setActivePartyStash([]);
      setActivePartySplitPurchases([]);
      setActivePartyChatMessages([]);
      setActivePartyActionRequests([]);
      setActivePartyActivityLogs([]);
      setActivePartyCombatState(null);
      setActivePartyHandouts([]);
      setPartySkillTrees([]);
      setPartyCulturalLimits([]);
      setPartyDutyPackages([]);
      setPartyChatUnreadCount(0);
      setPartyMentionUnreadCount(0);
      try {
        if (localStorage.getItem('corps_active_party_code_v1') === code) {
          localStorage.removeItem('corps_active_party_code_v1');
        }
        const url = new URL(window.location.href);
        if (url.searchParams.get('party') === code) {
          url.searchParams.delete('party');
          window.history.replaceState({}, '', url.toString());
        }
      } catch {
        // ignore storage/history errors
      }
    }

    if (opts?.remoteDeleted) {
      showToast(
        `Party "${opts.deletedName || code}" was deleted by the host. Linked characters and shared gear have been un-synced.`
      );
    }
  };

  const handlePartyDeletedRef = useRef(handlePartyDeleted);
  handlePartyDeletedRef.current = handlePartyDeleted;

  // Live Character & Character-Folder Sharing handlers
  const handleCreateCharShare = async (opts: {
    ownerName: string;
    title: string;
    description: string;
    scope: CharShareScope;
    folder: string;
    targetCharId: string;
  }): Promise<CharShareCollection | null> => {
    if (!user) return null;
    const created = await createCharShare(
      user.uid,
      opts.ownerName,
      {
        title: opts.title,
        description: opts.description,
        scope: opts.scope,
        folder: opts.folder,
        targetCharId: opts.targetCharId,
      },
      cloudChars
    );
    setMyCharShares((prev) => [created, ...prev]);
    showToast(`Live character share "${created.title}" created (${created.id}).`);
    return created;
  };

  const handleToggleCharShareActive = async (share: CharShareCollection) => {
    if (!user) return;
    const updated = await updateCharShare(user.uid, share, { active: !share.active });
    setMyCharShares((prev) => prev.map((s) => (s.id === share.id ? updated : s)));
    showToast(share.active ? `Paused character share "${share.title}".` : `Resumed "${share.title}".`);
  };

  const handleResyncCharShare = async (share: CharShareCollection) => {
    if (!user) return;
    const count = await resyncCharShareItems(user.uid, share.ownerName, share, cloudChars);
    setMyCharShares((prev) =>
      prev.map((s) => (s.id === share.id ? { ...s, updatedAtMs: Date.now() } : s))
    );
    showToast(`Synced ${count} character(s) to live share "${share.title}".`);
  };

  const handleDeleteCharShare = async (share: CharShareCollection) => {
    if (!user) return;
    await deleteCharShare(user.uid, share.id);
    setMyCharShares((prev) => prev.filter((s) => s.id !== share.id));
    if (activeCharShareCode === share.id) setActiveCharShareCode(null);
    showToast(`Deleted character share "${share.title}".`);
  };

  const mergeTypedPayload = <T extends object>(defaults: T, raw: Record<string, unknown>): T => {
    const out = { ...defaults } as Record<string, unknown>;
    for (const key of Object.keys(defaults)) {
      if (!(key in raw)) continue;
      const defVal = (defaults as Record<string, unknown>)[key];
      const val = raw[key];
      if (val === undefined || val === null) continue;
      if (key === 'customRooms' && Array.isArray(val)) {
        out[key] = val
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .slice(0, 40)
          .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id ? item.id.slice(0, 40) : `rm_${idx}`,
            name: typeof item.name === 'string' ? item.name.slice(0, 60) : 'Custom Room',
            qty: Number.isFinite(Number(item.qty)) ? Math.max(0, Number(item.qty)) : 1,
            m3: Number.isFinite(Number(item.m3)) ? Math.max(0, Number(item.m3)) : 0,
            kg: Number.isFinite(Number(item.kg)) ? Math.max(0, Number(item.kg)) : 0,
            cr: Number.isFinite(Number(item.cr)) ? Math.max(0, Number(item.cr)) : 0,
            kw: Number.isFinite(Number(item.kw)) ? Math.max(0, Number(item.kw)) : 0,
            zone:
              item.zone === 'fwd' || item.zone === 'mid' || item.zone === 'aft' || item.zone === 'top'
                ? item.zone
                : 'mid',
          }));
        continue;
      }
      if (key === 'visualCfg' && typeof val === 'object' && !Array.isArray(val)) {
        const vc = val as Record<string, unknown>;
        const defVc = (defVal || {}) as Record<string, unknown>;
        const eng = vc.enginePos;
        const wz = vc.windowZone;
        let roomLayout: Record<string, RoomLayoutEntry> | undefined;
        if (vc.roomLayout && typeof vc.roomLayout === 'object' && !Array.isArray(vc.roomLayout)) {
          const cleanLayout: Record<string, RoomLayoutEntry> = {};
          for (const [rmId, entry] of Object.entries(vc.roomLayout as Record<string, unknown>).slice(0, 60)) {
            if (!entry || typeof entry !== 'object') continue;
            const eObj = entry as Record<string, unknown>;
            cleanLayout[rmId.slice(0, 64)] = {
              deck: eObj.deck === 'upper' || eObj.deck === 'lower' ? eObj.deck : 'main',
              order: Number.isFinite(Number(eObj.order)) ? Number(eObj.order) : 0,
              split: Boolean(eObj.split),
            };
          }
          roomLayout = cleanLayout;
        }
        out[key] = {
          enginePos:
            eng === 'rear' || eng === 'front' || eng === 'bottom' || eng === 'top' || eng === 'wings'
              ? eng
              : defVc.enginePos || 'rear',
          windowZone:
            wz === 'front' || wz === 'canopy' || wz === 'sides' || wz === 'all'
              ? wz
              : defVc.windowZone || 'front',
          loadedLabel:
            typeof vc.loadedLabel === 'string' && vc.loadedLabel.trim()
              ? vc.loadedLabel.slice(0, 48)
              : String(defVc.loadedLabel || 'Loaded Space'),
          ...(roomLayout ? { roomLayout } : {}),
        };
        continue;
      }
      if (typeof defVal === 'number') {
        const n = typeof val === 'number' ? val : Number(val);
        if (Number.isFinite(n)) out[key] = n;
      } else if (typeof defVal === 'boolean') {
        out[key] = Boolean(val);
      } else if (typeof defVal === 'string') {
        if (typeof val === 'string') out[key] = val;
      } else {
        out[key] = val;
      }
    }
    return out as T;
  };

  const handleLoadBuild = (b: SavedBuild) => {
    const p = b.payload || {};
    if (b.category === 'power') {
      setLoadedPowerBuild(b);
      setWorkspaceMode('powers');
      showToast(`Loaded power "${b.name}" into Powers Forge.`);
      return;
    }
    if (b.category === 'conventional') setConv(mergeTypedPayload(DEFAULT_CONV, p));
    else if (b.category === 'energy') setEn(mergeTypedPayload(DEFAULT_ENERGY, p));
    else if (b.category === 'melee') setMel(mergeTypedPayload(DEFAULT_MELEE, p));
    else if (b.category === 'special') setSpc(mergeTypedPayload(DEFAULT_SPECIAL, p));
    else if (b.category === 'vehicle') setVeh(mergeTypedPayload(DEFAULT_VEHICLE, p));
    else if (b.category === 'reverse') setRev(mergeTypedPayload(DEFAULT_REVERSE, p));
    else if (b.category === 'systems') {
      const sub = (b.subTab as SystemSubTab) || 'explosion';
      setSysSub(sub);
      if (sub === 'armor') setArm(mergeTypedPayload(DEFAULT_ARMOR, p));
      else if (sub === 'explosion') setExp(mergeTypedPayload(DEFAULT_EXPLOSION, p));
      else if (sub === 'veh_weapon') setVw(mergeTypedPayload(DEFAULT_VEH_WEAPON, p));
      else if (sub === 'crafting') setCrf(mergeTypedPayload(DEFAULT_CRAFTING, p));
      else if (sub === 'power_plant') setPp(mergeTypedPayload(DEFAULT_POWER_PLANT, p));
      else if (sub === 'train') setTrn(mergeTypedPayload(DEFAULT_TRAIN, p));
      else if (sub === 'ai_comp') setAi(mergeTypedPayload(DEFAULT_AI_COMP, p));
      else if (sub === 'building') setBld(mergeTypedPayload(DEFAULT_BUILDING, p));
      else if (sub === 'veh_combat') setVcb(mergeTypedPayload(DEFAULT_VEH_COMBAT, p));
    }
    // Restore directly attached bugs saved with the item
    const rawBugs = Array.isArray((p as Record<string, unknown>).attachedBugs)
      ? ((p as Record<string, unknown>).attachedBugs as AttachedBug[])
      : [];
    setAttachedBugs(
      rawBugs.filter(
        (x) => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.table === 'string'
      )
    );
    setWizardOpen(false);
    // Only mark as directly editable loadedBuild if owned by current user or local (never a GM's shared doc)
    setLoadedBuild(b.storage === 'local' || (user && b.ownerId === user.uid) ? b : null);
    setTab(b.category);
    setWorkspaceMode('forge');
    showToast(`Loaded "${b.name}"${rawBugs.length > 0 ? ` (${rawBugs.length} attached bug${rawBugs.length === 1 ? '' : 's'})` : ''}.`);
  };

  const handleSaveCharacter = async (
    tabId: string,
    mode: 'local' | 'cloud',
    saveAsNew = false,
    forceOverwrite = false
  ) => {
    const targetTab = charTabs.find((t) => t.tabId === tabId);
    if (!targetTab || targetTab.kind === 'shared') return;
    setCharSaving(true);
    setCharSaveError(false);
    setCharSaveStatus('');
    try {
      const srcChar = targetTab.character;
      const recId = saveAsNew || !targetTab.recordId ? makeSafeId('chr') : targetTab.recordId;
      const cleanFolder = sanitizeCharFolder(srcChar.folder);
      const cleanPrivacy = sanitizePresencePrivacy(srcChar.presencePrivacy);
      const charPayload: CorpsCharacter = {
        ...srcChar,
        id: recId,
        folder: cleanFolder,
        presencePrivacy: cleanPrivacy,
        locked: targetTab.locked,
        name: saveAsNew && srcChar.name.trim() ? `${srcChar.name.trim()} (Copy)` : srcChar.name,
      };
      const existing = saveAsNew ? undefined : allChars.find((c) => c.id === recId && c.storage === mode);
      const rec: SavedCharacterRecord = {
        id: recId,
        ownerId: mode === 'cloud' && user ? user.uid : 'local',
        name: charPayload.name.trim() || 'Unnamed Operative',
        occupation: charPayload.occupation.trim(),
        age: Math.max(0, Math.min(1000000000, Math.round(Number(charPayload.age) || 20))),
        folder: cleanFolder,
        presencePrivacy: cleanPrivacy,
        payloadJson: JSON.stringify(charPayload),
        storage: mode,
        createdAtMs: existing?.createdAtMs || Date.now(),
        updatedAtMs: Date.now(),
      };
      if (mode === 'cloud') {
        if (!user) throw new Error('Sign in with Google first to save operatives to Cloud.');
        assertCanUploadToCloud();
        const isExistingCloudDoc = !saveAsNew && (cloudChars.some((c) => c.id === recId) || targetTab.storage === 'cloud');

        // Pre-save conflict check: verify server hasn't received a newer save from another device
        if (!saveAsNew && !forceOverwrite && isExistingCloudDoc) {
          const remoteDoc = await getCloudCharacterRecord(user.uid, recId);
          if (remoteDoc && getPayloadSystem(remoteDoc.payloadJson) === 'corps') {
            const remoteSig = computeCloudRecordSig(remoteDoc);
            const isOwnLastSave = ownSavedCloudSigRef.current.get(recId) === remoteSig;
            const remoteIsNewer =
              !isOwnLastSave &&
              (!targetTab.syncedUpdatedAtMs || remoteDoc.updatedAtMs > targetTab.syncedUpdatedAtMs + 2000);
            if (remoteIsNewer) {
              let contentDiffers = true;
              try {
                const remoteParsed = parseCorpsRecordToCharacter(remoteDoc, allBuilds);
                contentDiffers = corpsSyncFingerprint(remoteParsed) !== corpsSyncFingerprint(charPayload);
              } catch {
                contentDiffers = true;
              }
              if (contentDiffers) {
                setCloudSyncConflict({
                  system: 'corps',
                  tabId,
                  recordId: recId,
                  localName: charPayload.name.trim() || 'Unnamed Operative',
                  cloudRecord: remoteDoc,
                  localUpdatedHintMs: targetTab.syncedUpdatedAtMs,
                });
                setCharSaveError(true);
                setCharSaveStatus('Newer cloud version detected from another device — choose how to resolve.');
                return;
              }
            }
          }
        }

        const saved = await saveCloudCharacter(user.uid, rec, isExistingCloudDoc);
        ownSavedCloudSigRef.current.set(saved.id, computeCloudRecordSig(saved));
        setCloudChars((prev) =>
          prev.some((c) => c.id === saved.id)
            ? prev.map((c) => (c.id === saved.id ? saved : c))
            : [saved, ...prev]
        );
        suppressEditMarkRef.current = true;
        setCharTabs((prev) =>
          prev.map((t) => {
            if (t.tabId !== tabId) return t;
            const editedDuringSave = t.character !== srcChar;
            return {
              ...t,
              character: editedDuringSave ? { ...t.character, id: saved.id } : charPayload,
              recordId: saved.id,
              storage: 'cloud',
              dirty: editedDuringSave,
              syncedUpdatedAtMs: saved.updatedAtMs,
              cloudUpdateAvailable: null,
            };
          })
        );
        // Auto-mirror updated character snapshot to all active Character Shares & joined Parties
        const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';
        if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
          void syncCharacterToMySharesAndParties(
            user.uid,
            ownerAlias,
            saved,
            myCharShares,
            joinedPartyCodes
          ).catch((err) => {
            console.error('Live char share/party sync error:', err);
            showToast(
              err instanceof Error
                ? `Saved to Cloud, but Share/Party sync failed: ${err.message}`
                : 'Saved to Cloud, but Share/Party sync failed.'
            );
          });
        }
        const msg = saveAsNew
          ? `Saved new copy "${saved.name}" to Cloud.`
          : isExistingCloudDoc
            ? `Updated "${saved.name}" in Cloud.`
            : `Saved "${saved.name}" to Cloud.`;
        setCharSaveError(false);
        setCharSaveStatus(msg);
        showToast(msg);
      } else {
        const next = await upsertLocalCharacterAsync(rec);
        setLocalChars(next);
        suppressEditMarkRef.current = true;
        setCharTabs((prev) =>
          prev.map((t) => {
            if (t.tabId !== tabId) return t;
            const editedDuringSave = t.character !== srcChar;
            return {
              ...t,
              character: editedDuringSave ? { ...t.character, id: rec.id } : charPayload,
              recordId: rec.id,
              storage: 'local',
              dirty: editedDuringSave,
            };
          })
        );
        const msg = saveAsNew
          ? `Saved new copy "${rec.name}" to Browser storage.`
          : `Saved "${rec.name}" to Browser storage.`;
        setCharSaveError(false);
        setCharSaveStatus(msg);
        showToast(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save operative.';
      console.error('Failed saving character:', err);
      setCharSaveError(true);
      setCharSaveStatus(msg);
      showToast(msg);
    } finally {
      setCharSaving(false);
    }
  };

  const handleSyncLocalCharToCloud = async (rec: SavedCharacterRecord) => {
    if (!user) {
      showToast('Sign in with Google first to sync to Cloud.');
      return;
    }
    try {
      assertCanUploadToCloud();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud uploads are restricted.');
      return;
    }
    setCharSaving(true);
    setCharSaveError(false);
    try {
      const alreadyInCloud = cloudChars.some((c) => c.id === rec.id);
      const saved = await saveCloudCharacter(
        user.uid,
        {
          ...rec,
          ownerId: user.uid,
          storage: 'cloud',
          folder: sanitizeCharFolder(rec.folder),
          presencePrivacy: sanitizePresencePrivacy(rec.presencePrivacy),
        },
        alreadyInCloud
      );
      ownSavedCloudSigRef.current.set(saved.id, computeCloudRecordSig(saved));
      setCloudChars((prev) =>
        prev.some((c) => c.id === saved.id)
          ? prev.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev]
      );
      setCharTabs((prev) =>
        prev.map((t) =>
          t.kind === 'own' && t.recordId === rec.id
            ? {
                ...t,
                storage: 'cloud',
                syncedUpdatedAtMs: saved.updatedAtMs,
                cloudUpdateAvailable: null,
              }
            : t
        )
      );
      const ownerAlias = user.displayName || user.email?.split('@')[0] || 'Player';
      if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
        void syncCharacterToMySharesAndParties(
          user.uid,
          ownerAlias,
          saved,
          myCharShares,
          joinedPartyCodes
        ).catch((err) => {
          console.error('Live char share/party sync error:', err);
          showToast('Synced to Cloud, but Share/Party sync failed.');
        });
      }
      const msg = `Synced "${saved.name}" to Cloud.`;
      setCharSaveError(false);
      setCharSaveStatus(msg);
      showToast(msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync character to Cloud.';
      console.error('Failed syncing local character to Cloud:', err);
      setCharSaveError(true);
      setCharSaveStatus(msg);
      showToast(msg);
    } finally {
      setCharSaving(false);
    }
  };

  const handleLoadCharacter = (rec: SavedCharacterRecord) => {
    try {
      // Focus existing own tab if this exact record is already open
      const alreadyOpen = charTabs.find(
        (t) => t.kind === 'own' && t.recordId === rec.id && t.storage === rec.storage
      );
      if (alreadyOpen) {
        setActiveCharTabId(alreadyOpen.tabId);
        setWorkspaceMode('character');
        const shouldRefreshFromNewerCloud =
          rec.storage === 'cloud' &&
          !alreadyOpen.dirty &&
          (!alreadyOpen.syncedUpdatedAtMs || rec.updatedAtMs > alreadyOpen.syncedUpdatedAtMs);
        if (shouldRefreshFromNewerCloud) {
          applyCloudCorpsRecordToTab(alreadyOpen.tabId, rec, `Refreshed "${rec.name}" from Cloud.`);
        } else {
          setCharSaveStatus(`Switched to open tab "${rec.name}".`);
        }
        const hasMissingMedia =
          alreadyOpen.character.photos.some((p) => !isRenderableMediaUrl(p.imageData)) ||
          (!alreadyOpen.dirty && alreadyOpen.character.photos.length === 0 && rec.payloadJson.includes('"photos"'));
        if (hasMissingMedia) {
          const cloudScope =
            rec.storage === 'cloud' && user ? ({ kind: 'user', uid: user.uid, charId: rec.id } as const) : undefined;
          void hydrateCharacterPayloadMedia(rec.payloadJson, cloudScope)
            .then((hydratedJson) => {
              const hydratedParsed = JSON.parse(hydratedJson) as Partial<CorpsCharacter>;
              if (!Array.isArray(hydratedParsed.photos) || hydratedParsed.photos.length === 0) return;
              const resolvedById = new Map(
                hydratedParsed.photos
                  .filter((p) => p && typeof p.id === 'string' && isRenderableMediaUrl(p.imageData))
                  .map((p) => [p.id, p.imageData])
              );
              suppressEditMarkRef.current = true;
              setCharTabs((prev) =>
                prev.map((t) => {
                  if (t.tabId !== alreadyOpen.tabId || t.kind !== 'own') return t;
                  if (!t.dirty && t.character.photos.length === 0 && resolvedById.size > 0) {
                    return {
                      ...t,
                      character: {
                        ...t.character,
                        photos: hydratedParsed.photos!,
                        activePhotoIdx: Math.min(
                          Math.max(0, Number(hydratedParsed.activePhotoIdx) || 0),
                          hydratedParsed.photos!.length - 1
                        ),
                      },
                    };
                  }
                  let changed = false;
                  const nextPhotos = t.character.photos.map((p) => {
                    if (!isRenderableMediaUrl(p.imageData) && resolvedById.has(p.id)) {
                      changed = true;
                      return { ...p, imageData: resolvedById.get(p.id)! };
                    }
                    return p;
                  });
                  return changed ? { ...t, character: { ...t.character, photos: nextPhotos } } : t;
                })
              );
            })
            .catch(() => {});
        }
        return;
      }

      const loaded = parseCorpsRecordToCharacter(rec, allBuilds);
      suppressEditMarkRef.current = true;
      lastCharEditAtRef.current = 0;

      const isSinglePristineBlank =
        charTabs.length === 1 &&
        charTabs[0].kind === 'own' &&
        !charTabs[0].dirty &&
        !charTabs[0].recordId &&
        !charTabs[0].character.name.trim();

      const syncedTs = rec.storage === 'cloud' ? rec.updatedAtMs : undefined;
      let openedTabId: string;
      if (isSinglePristineBlank) {
        openedTabId = charTabs[0].tabId;
        setCharTabs([
          {
            tabId: openedTabId,
            kind: 'own',
            character: loaded,
            recordId: rec.id,
            storage: rec.storage,
            dirty: false,
            locked: Boolean(loaded.locked),
            syncedUpdatedAtMs: syncedTs,
            cloudUpdateAvailable: null,
          },
        ]);
        setActiveCharTabId(openedTabId);
      } else {
        openedTabId = makeSafeId('tab');
        setCharTabs((prev) => [
          ...prev,
          {
            tabId: openedTabId,
            kind: 'own',
            character: loaded,
            recordId: rec.id,
            storage: rec.storage,
            dirty: false,
            locked: Boolean(loaded.locked),
            syncedUpdatedAtMs: syncedTs,
            cloudUpdateAvailable: null,
          },
        ]);
        setActiveCharTabId(openedTabId);
      }
      setWorkspaceMode('character');
      setCharSaveStatus(`Loaded "${rec.name}" (${rec.storage === 'cloud' ? 'Cloud' : 'Local'}).`);
      showToast(`Loaded operative "${rec.name}".`);

      // Asynchronously hydrate any offloaded local IndexedDB or Cloud media blobs
      if (rec.payloadJson.includes(IDB_MEDIA_PREFIX) || rec.payloadJson.includes(CLOUD_MEDIA_PREFIX)) {
        const cloudScope =
          rec.storage === 'cloud' && user ? ({ kind: 'user', uid: user.uid, charId: rec.id } as const) : undefined;
        void hydrateCharacterPayloadMedia(rec.payloadJson, cloudScope)
          .then((hydratedJson) => {
            const hydratedParsed = JSON.parse(hydratedJson) as Partial<CorpsCharacter>;
            if (!Array.isArray(hydratedParsed.photos)) return;
            const resolvedById = new Map(
              hydratedParsed.photos
                .filter((p) => p && typeof p.id === 'string' && isRenderableMediaUrl(p.imageData))
                .map((p) => [p.id, p.imageData])
            );
            if (resolvedById.size === 0) return;
            suppressEditMarkRef.current = true;
            setCharTabs((prev) =>
              prev.map((t) => {
                if (t.tabId !== openedTabId || t.kind !== 'own') return t;
                let changed = false;
                const nextPhotos = t.character.photos.map((p) => {
                  if (isMediaPointer(p.imageData) && resolvedById.has(p.id)) {
                    changed = true;
                    return { ...p, imageData: resolvedById.get(p.id)! };
                  }
                  return p;
                });
                return changed ? { ...t, character: { ...t.character, photos: nextPhotos } } : t;
              })
            );
          })
          .catch((err) => console.error('Failed hydrating character media:', err));
      }
    } catch {
      showToast('Could not parse saved character data.');
    }
  };

  const handleDeleteCharacter = async (rec: SavedCharacterRecord) => {
    const existsInOtherStorage =
      rec.storage === 'cloud'
        ? localChars.some((c) => c.id === rec.id)
        : cloudChars.some((c) => c.id === rec.id);

    if (rec.storage === 'cloud' && user) {
      await deleteCloudCharacter(user.uid, rec.id);
      setCloudChars((prev) => prev.filter((c) => c.id !== rec.id));
      if (myCharShares.length > 0 || joinedPartyCodes.length > 0) {
        try {
          const { deletedShareIds } = await removeCharacterFromMySharesAndParties(
            user.uid,
            rec.id,
            myCharShares,
            joinedPartyCodes
          );
          if (deletedShareIds.length > 0) {
            setMyCharShares((prev) => prev.filter((s) => !deletedShareIds.includes(s.id)));
            setActiveCharShareCode((prev) =>
              prev && deletedShareIds.includes(prev) ? null : prev
            );
          }
        } catch (err) {
          console.error('Live char share/party delete sync error:', err);
        }
      }
    } else {
      setLocalChars(deleteLocalCharacter(rec.id));
    }
    if (user?.uid && !existsInOtherStorage) {
      void deleteDiscordSyncedCharacter(user.uid, rec.id).catch(() => {});
    }
    setCharTabs((prev) => {
      const cleaned = prev
        .filter((t) => !(t.kind === 'shared' && t.shareSource?.charId === rec.id))
        .map((t) =>
          t.kind === 'own' && t.recordId === rec.id && t.storage === rec.storage
            ? { ...t, recordId: null, storage: null }
            : t
        );
      if (cleaned.length > 0) return cleaned;
      const freshTab: CharacterTabSession = {
        tabId: makeSafeId('tab'),
        kind: 'own',
        character: makeDefaultCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
        locked: false,
      };
      return [freshTab];
    });
    showToast(`Deleted "${rec.name}" and stopped any active shares.`);
  };

  const handleReassignCharactersFolder = async (fromFolder: string, toFolder: string) => {
    const cleanFrom = sanitizeCharFolder(fromFolder);
    const cleanTo = sanitizeCharFolder(toFolder);
    if (cleanFrom === cleanTo) return;
    const targets = allChars.filter((c) => sanitizeCharFolder(c.folder) === cleanFrom);
    let movedCount = 0;
    for (const rec of targets) {
      let nextPayloadJson = rec.payloadJson;
      try {
        const parsed = JSON.parse(rec.payloadJson || '{}') as Partial<CorpsCharacter>;
        parsed.folder = cleanTo;
        nextPayloadJson = JSON.stringify(parsed);
      } catch {
        // keep original payloadJson if unparseable
      }
      const updatedRec: SavedCharacterRecord = {
        ...rec,
        folder: cleanTo,
        payloadJson: nextPayloadJson,
        updatedAtMs: Date.now(),
      };
      if (rec.storage === 'cloud' && user) {
        try {
          assertCanUploadToCloud();
          const saved = await saveCloudCharacter(user.uid, updatedRec, true);
          setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
          movedCount += 1;
        } catch (err) {
          console.error('Failed to update cloud character folder:', err);
          if (err instanceof Error) showToast(err.message);
        }
      } else if (rec.storage === 'local') {
        const nextLocal = await upsertLocalCharacterAsync(updatedRec);
        setLocalChars(nextLocal);
        movedCount += 1;
      }
    }
    setCharTabs((prev) =>
      prev.map((t) =>
        t.kind === 'own' && sanitizeCharFolder(t.character.folder) === cleanFrom
          ? { ...t, character: { ...t.character, folder: cleanTo } }
          : t
      )
    );
    if (movedCount > 0) {
      showToast(`Moved ${movedCount} character${movedCount === 1 ? '' : 's'} to "${cleanTo}".`);
    }
  };

  const handleNewCharacter = (tpl: CorpsCharacter) => {
    suppressEditMarkRef.current = true;
    lastCharEditAtRef.current = 0;
    const freshChar: CorpsCharacter = { ...tpl, id: makeSafeId('chr'), locked: false };
    if (activeCharTab.kind === 'shared') {
      const newTabId = makeSafeId('tab');
      setCharTabs((prev) => [
        ...prev,
        {
          tabId: newTabId,
          kind: 'own',
          character: freshChar,
          recordId: null,
          storage: null,
          dirty: false,
          locked: false,
        },
      ]);
      setActiveCharTabId(newTabId);
    } else {
      const targetId = activeCharTab.tabId;
      setCharTabs((prev) =>
        prev.map((t) =>
          t.tabId === targetId
            ? { ...t, character: freshChar, recordId: null, storage: null, dirty: false, locked: false }
            : t
        )
      );
    }
    setCharSaveStatus('New blank operative started.');
    setWorkspaceMode('character');
  };

  const handleNewCharTab = () => {
    suppressEditMarkRef.current = true;
    lastCharEditAtRef.current = 0;
    const newTabId = makeSafeId('tab');
    setCharTabs((prev) => [
      ...prev,
      {
        tabId: newTabId,
        kind: 'own',
        character: makeDefaultCharacter(),
        recordId: null,
        storage: null,
        dirty: false,
        locked: false,
      },
    ]);
    setActiveCharTabId(newTabId);
    setCharSaveStatus('');
  };

  const handleCloseCharTab = (tabId: string) => {
    suppressEditMarkRef.current = true;
    setCharTabs((prev) => {
      const idx = prev.findIndex((t) => t.tabId === tabId);
      if (idx === -1) return prev;
      if (prev.length === 1) {
        const freshId = makeSafeId('tab');
        setActiveCharTabId(freshId);
        return [
          {
            tabId: freshId,
            kind: 'own',
            character: makeDefaultCharacter(),
            recordId: null,
            storage: null,
            dirty: false,
            locked: false,
          },
        ];
      }
      const nextTabs = prev.filter((t) => t.tabId !== tabId);
      if (activeCharTabId === tabId) {
        const fallbackIdx = Math.max(0, idx - 1);
        setActiveCharTabId(nextTabs[fallbackIdx].tabId);
      }
      return nextTabs;
    });
  };

  const handleToggleTabLock = (tabId: string) => {
    setCharTabs((prev) =>
      prev.map((t) => {
        if (t.tabId !== tabId || t.kind === 'shared') return t;
        const nextLocked = !t.locked;
        return {
          ...t,
          locked: nextLocked,
          character: { ...t.character, locked: nextLocked },
        };
      })
    );
  };

  const handleOpenSharedCharTab = (
    sourceType: 'char_share' | 'party',
    code: string,
    snap: SharedCharacterSnapshot,
    initialPresence?: LivePresenceEntry[]
  ) => {
    if (!myAdminCtx.isStaff && isViewSheetsBlocked(myRestriction)) {
      showToast('Viewing other players’ character sheets is currently restricted on your account.');
      return;
    }
    const existing = charTabs.find(
      (t) =>
        t.kind === 'shared' &&
        t.shareSource?.sourceType === sourceType &&
        t.shareSource?.code === code &&
        t.shareSource?.charId === snap.id
    );
    if (existing) {
      setActiveCharTabId(existing.tabId);
      setWorkspaceMode('character');
      return;
    }
    const newTabId = makeSafeId('stab');
    const parsed = parseSharedCharacterPayload(snap);
    setCharTabs((prev) => [
      ...prev,
      {
        tabId: newTabId,
        kind: 'shared',
        character: parsed,
        recordId: null,
        storage: null,
        dirty: false,
        locked: true,
        shareSource: {
          sourceType,
          code,
          charId: snap.id,
          ownerId: snap.ownerId,
          ownerName: snap.ownerName,
          presencePrivacy: sanitizePresencePrivacy(snap.presencePrivacy),
          livePresence: initialPresence || [],
          connectionError: null,
        },
      },
    ]);
    setActiveCharTabId(newTabId);
    setWorkspaceMode('character');
    showToast(`Opened "${snap.name}" in a live read-only tab.`);
  };

  const handleSavePersonalCopyFromTab = (tabId: string) => {
    const srcTab = charTabs.find((t) => t.tabId === tabId);
    if (!srcTab) return;
    const clonedChar: CorpsCharacter = {
      ...JSON.parse(JSON.stringify(srcTab.character)),
      id: makeSafeId('chr'),
      name: srcTab.character.name.trim() ? `${srcTab.character.name.trim()} (Copy)` : 'Copied Operative',
      locked: false,
    };
    const newTabId = makeSafeId('tab');
    suppressEditMarkRef.current = true;
    setCharTabs((prev) => [
      ...prev,
      {
        tabId: newTabId,
        kind: 'own',
        character: clonedChar,
        recordId: null,
        storage: null,
        dirty: true,
        locked: false,
      },
    ]);
    setActiveCharTabId(newTabId);
    setCharSaveStatus(`Created personal editable copy "${clonedChar.name}".`);
    showToast(`Copied "${srcTab.character.name || 'Operative'}" into a new editable tab.`);
  };

  const commitWizardPayload = (data: WizardCompletePayload) => {
    setLoadedBuild(null);
    setAttachedBugs([]);
    if (data.category === 'conventional') {
      setConv(data.input as ConventionalInput);
      setTab('conventional');
    } else if (data.category === 'energy') {
      setEn(data.input as EnergyInput);
      setTab('energy');
    } else if (data.category === 'vehicle') {
      setVeh(data.input as VehicleInput);
      setTab('vehicle');
    } else if (data.category === 'melee') {
      setMel(data.input as MeleeInput);
      setTab('melee');
    } else if (data.category === 'systems') {
      const sub = data.subTab || 'armor';
      setSysSub(sub);
      if (sub === 'armor') setArm(data.input as ArmorInput);
      else if (sub === 'explosion') setExp(data.input as ExplosionInput);
      setTab('systems');
    }
  };

  const applyTemplateToCalculator = (tpl: BuildTemplate) => {
    setLoadedBuild(null);
    setAttachedBugs([]);
    if (tpl.category === 'systems' && tpl.subTab === 'building') {
      setSysSub('building');
      setBld(tpl.input as BuildingInput);
      setTab('systems');
    } else {
      commitWizardPayload({
        category: tpl.category,
        subTab: tpl.subTab,
        input: tpl.input as WizardCompletePayload['input'],
      });
    }
    setTemplatesOpen(false);
    setWizardOpen(false);
    showToast(`Loaded starter template: "${tpl.name}".`);
  };

  const handleDuplicateBuild = async (b: SavedBuild) => {
    const copy: SavedBuild = {
      ...b,
      id: makeSafeId(b.category.slice(0, 3)),
      name: `${b.name} (Copy)`.slice(0, 100),
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
    await handleSaveBuild(copy, b.storage === 'cloud' && user ? 'cloud' : 'local', false);
  };

  const handleDeleteBuild = async (b: SavedBuild) => {
    if (b.storage === 'cloud' && user) {
      await deleteCloudBuild(user.uid, b.id);
      setCloudBuilds((prev) => prev.filter((x) => x.id !== b.id));
      if (myShares.length > 0) {
        void removeBuildFromMyShares(user.uid, b.id, myShares).catch((err) =>
          console.error('Live share delete sync error:', err)
        );
      }
    } else {
      setLocalBuilds(deleteLocalBuild(b.id));
    }
    if (loadedBuild?.id === b.id) setLoadedBuild(null);
    showToast(`Deleted "${b.name}".`);
  };

  const handleBatchDeleteBuilds = async (buildsToDelete: SavedBuild[]) => {
    if (buildsToDelete.length === 0) return;
    const cloudIds = new Set<string>();
    let nextLocal = localBuilds;
    let deletedCount = 0;
    for (const b of buildsToDelete) {
      try {
        if (b.storage === 'cloud' && user) {
          await deleteCloudBuild(user.uid, b.id);
          cloudIds.add(b.id);
          if (myShares.length > 0) {
            void removeBuildFromMyShares(user.uid, b.id, myShares).catch(() => {});
          }
          deletedCount++;
        } else if (b.storage === 'local') {
          nextLocal = deleteLocalBuild(b.id);
          deletedCount++;
        }
      } catch (err) {
        console.error('Duplicate cleanup delete error:', err);
      }
    }
    if (cloudIds.size > 0) {
      setCloudBuilds((prev) => prev.filter((x) => !cloudIds.has(x.id)));
    }
    setLocalBuilds(nextLocal);
    if (loadedBuild && buildsToDelete.some((b) => b.id === loadedBuild.id && b.storage === loadedBuild.storage)) {
      setLoadedBuild(null);
    }
    if (
      loadedPowerBuild &&
      buildsToDelete.some((b) => b.id === loadedPowerBuild.id && b.storage === loadedPowerBuild.storage)
    ) {
      setLoadedPowerBuild(null);
    }
    showToast(`Cleaned ${deletedCount} duplicate power(s) (kept cloud-synced / newest copies).`);
  };

  const handleSyncLocalToCloud = async () => {
    if (!user || localBuilds.length === 0) return;
    try {
      assertCanUploadToCloud();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud uploads are currently restricted.');
      return;
    }
    setCloudLoading(true);
    try {
      let synced = 0;
      const syncedIds: string[] = [];
      for (const lb of localBuilds) {
        const existsInCloud = cloudBuilds.some((cb) => cb.id === lb.id);
        await saveCloudBuild(user.uid, { ...lb, ownerId: user.uid, storage: 'cloud' }, existsInCloud);
        syncedIds.push(lb.id);
        synced++;
      }
      // Remove synced local copies so they don't duplicate alongside their Cloud counterparts
      let nextLocal = localBuilds;
      for (const sid of syncedIds) {
        nextLocal = deleteLocalBuild(sid);
      }
      setLocalBuilds(nextLocal);
      const refreshed = await refreshCloud(user.uid);
      if (refreshed && refreshed.sList.length > 0) {
        await Promise.all(
          refreshed.sList
            .filter((s) => s.active)
            .map((s) => resyncShareItems(user.uid, s, refreshed.bList).catch(() => 0))
        );
      }
      showToast(`Synced ${synced} local build(s) to ${user.email} (local duplicates cleared).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud sync failed.');
    } finally {
      setCloudLoading(false);
    }
  };

  const handleExportJson = (subset: SavedBuild[]) => {
    const blob = new Blob([JSON.stringify({ app: '3G3-CORPS-Library', version: 1, builds: subset }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `3g3-corps-builds-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${subset.length} build(s) to JSON.`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: SavedBuild[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.builds) ? parsed.builds : [];
      if (list.length === 0) {
        showToast('No builds found in that JSON file.');
        return;
      }
      let next = localBuilds;
      for (const item of list) {
        if (!item || typeof item.name !== 'string' || !item.category) continue;
        const imported: SavedBuild = {
          ...item,
          id: makeSafeId('imp'),
          ownerId: 'local',
          storage: 'local',
          updatedAtMs: Date.now(),
          createdAtMs: item.createdAtMs || Date.now(),
        };
        next = upsertLocalBuild(imported);
      }
      setLocalBuilds(next);
      showToast(`Imported ${list.length} build(s) to Local storage.`);
    } catch {
      showToast('Invalid JSON backup file.');
    }
  };

  const handleSaveMap = async (map: SavedHexMap, target: 'local' | 'cloud', isUpdate: boolean) => {
    if (target === 'cloud' && user) {
      assertCanUploadToCloud();
      const saved = await saveCloudMap(user.uid, map, isUpdate);
      setCloudMaps((prev) =>
        isUpdate ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev]
      );
    } else {
      setLocalMaps(upsertLocalMap(map));
    }
  };

  const handleDeleteMap = async (map: SavedHexMap) => {
    if (map.storage === 'cloud' && user) {
      await deleteCloudMap(user.uid, map.id);
      setCloudMaps((prev) => prev.filter((m) => m.id !== map.id));
    } else {
      setLocalMaps(deleteLocalMap(map.id));
    }
    showToast(`Deleted map "${map.name}".`);
  };

  const existingFolders = useMemo(
    () => Array.from(new Set(allBuilds.map((b) => b.folder || 'General'))),
    [allBuilds]
  );

  const displayResult = useMemo(() => {
    if (!activeResult || attachedBugs.length === 0) return activeResult;
    const activeCount = attachedBugs.filter((b) => !b.fixed).length;
    const bugRows: OutputRow[] = [
      {
        type: 'section',
        label: `Attached Design Bugs & Flaws (${activeCount} active / ${attachedBugs.length} total · VDS pp. 109–111)`,
      },
      ...attachedBugs.map((bug) => ({
        type: 'data' as const,
        label: bug.fixed ? `[FIXED] ${bug.table}` : `[${bug.severity.toUpperCase()}] ${bug.table}`,
        value: bug.text,
        accent: !bug.fixed && (bug.severity === 'major' || bug.severity === 'catastrophic'),
      })),
    ];
    return { ...activeResult, rows: [...activeResult.rows, ...bugRows] };
  }, [activeResult, attachedBugs]);

  const defaultBugTable = useMemo(() => {
    if (tab === 'systems') {
      if (sysSub === 'ai_comp') return 'AI & Software (VDS pp. 74–76, 111)';
      if (sysSub === 'power_plant') return 'Power Plant (p. 109)';
      if (sysSub === 'train') return 'Power Train (p. 110)';
      if (sysSub === 'armor') return 'Surface Treatment (p. 110)';
      if (sysSub === 'building') return 'Structure (p. 110)';
      if (sysSub === 'veh_weapon' || sysSub === 'explosion') return 'Weaponry (p. 111)';
      if (sysSub === 'veh_combat') return 'Power Plant Breakdowns (p. 113)';
      return 'Power Plant (p. 109)';
    }
    if (tab === 'vehicle') return 'Power Train (p. 110)';
    return 'Weaponry (p. 111)';
  }, [tab, sysSub]);

  const debugText = useMemo(
    () =>
      formatDebugSnapshot({
        tab,
        subTab: tab === 'systems' ? sysSub : undefined,
        result: displayResult,
      }),
    [tab, sysSub, displayResult]
  );

  // Real Specs deliberately uses raw activeResult so zero game rules or bug tags leak into physical specs
  const realisticText = useMemo(
    () => formatRealisticPlainText(activeResult),
    [activeResult]
  );

  const forgeCopyOptions = useMemo<ForgeCopyOption[]>(
    () => [
      {
        id: 'code_full',
        label: 'Full Spec (Code)',
        desc: 'Complete technical & game specification inside a monospace Discord code block.',
        getText: () => formatExportText(displayResult, 'code_full'),
      },
      {
        id: 'corps_only',
        label: 'CORPS Stats',
        desc: 'CORPS 2nd Ed combat & game stats only (DV, RM, ROF, AV, Size Mod, Cost).',
        getText: () => formatExportText(displayResult, 'corps_only'),
      },
      {
        id: 'g3_only',
        label: '3G3 / Technical',
        desc: 'Guns! Guns! Guns! / VDS technical engineering specs only.',
        getText: () => formatExportText(displayResult, 'g3_only'),
      },
      {
        id: 'realistic_plain',
        label: 'Base / Real Specs',
        desc: 'Plain physical dimensions, mass, ballistics & real-world performance (no RPG game stats).',
        getText: () => realisticText,
      },
      {
        id: 'timelords',
        label: 'TimeLords / ST',
        desc: 'Converted TimeLords / SpaceTime (3G3) stat block.',
        getText: () => formatExportText(displayResult, 'timelords'),
      },
      {
        id: 'fancy_md',
        label: 'Fancy Markdown',
        desc: 'Rich Discord markdown headers and bulleted sections.',
        getText: () => formatExportText(displayResult, 'fancy_md'),
      },
      {
        id: 'compact',
        label: 'Compact Card',
        desc: 'Short summary card for quick campaign chat pasting.',
        getText: () => formatExportText(displayResult, 'compact'),
      },
      {
        id: 'debug_json',
        label: 'Debug JSON',
        desc: 'Full JSON inputs, intermediate formulas, and computed outputs for troubleshooting.',
        getText: () => debugText,
      },
    ],
    [displayResult, realisticText, debugText]
  );

  const openForgeCopyModal = (initialMode?: string) => {
    if (initialMode) setForgeCopyOptionId(initialMode);
    setForgeCopyModalOpen(true);
  };

  const rows: OutputRow[] = displayResult?.rows || [];
  const outliers: string[] = displayResult?.outliers || [];
  const warningCount = rows.filter((r) => r.type === 'error').length;

  const mobileSummaryChip = useMemo(() => {
    if (tab === 'vehicle' && vehicleResult?.visual) {
      const v = vehicleResult.visual;
      return `${(v.totalMassKg / 1000).toFixed(1)}t · ${v.driveId === 'reaction' ? `${(v.topMs / 1000).toFixed(1)}km/s` : `${Math.round(v.topKph)}km/h`}`;
    }
    if (tab !== 'vehicle' && tab !== 'systems' && weaponResult?.hud) {
      return `DV ${weaponResult.hud.dvc} · ${weaponResult.hud.mass}`;
    }
    const firstAccent = rows.find((r) => r.type === 'data' && r.accent);
    if (firstAccent && firstAccent.type === 'data') {
      return firstAccent.value.split('·')[0].trim().slice(0, 18);
    }
    return 'Specs';
  }, [tab, vehicleResult, weaponResult, rows]);

  const handleReset = () => {
    if (tab === 'conventional') setConv(DEFAULT_CONV);
    if (tab === 'energy') setEn(DEFAULT_ENERGY);
    if (tab === 'melee') setMel(DEFAULT_MELEE);
    if (tab === 'special') setSpc(DEFAULT_SPECIAL);
    if (tab === 'vehicle') setVeh(DEFAULT_VEHICLE);
    if (tab === 'reverse') setRev(DEFAULT_REVERSE);
    if (tab === 'systems') {
      if (sysSub === 'armor') setArm(DEFAULT_ARMOR);
      if (sysSub === 'explosion') setExp(DEFAULT_EXPLOSION);
      if (sysSub === 'veh_weapon') setVw(DEFAULT_VEH_WEAPON);
      if (sysSub === 'crafting') setCrf(DEFAULT_CRAFTING);
      if (sysSub === 'power_plant') setPp(DEFAULT_POWER_PLANT);
      if (sysSub === 'train') setTrn(DEFAULT_TRAIN);
      if (sysSub === 'ai_comp') setAi(DEFAULT_AI_COMP);
      if (sysSub === 'building') setBld(DEFAULT_BUILDING);
      if (sysSub === 'veh_combat') setVcb(DEFAULT_VEH_COMBAT);
    }
    setAttachedBugs([]);
    if (matchingLoadedBuild) setLoadedBuild(null);
  };

  const activeForgePresets = useMemo<Array<{ name: string; apply: () => void }>>(() => {
    if (tab === 'conventional') {
      return CONV_PRESETS.map((p) => ({ name: p.name, apply: () => setConv(p.input) }));
    }
    if (tab === 'vehicle') {
      return VEHICLE_PRESETS.map((p) => ({ name: p.name, apply: () => setVeh(p.input) }));
    }
    if (tab === 'systems') {
      if (sysSub === 'armor') return ARMOR_PRESETS.map((p) => ({ name: p.name, apply: () => setArm(p.input) }));
      if (sysSub === 'explosion') return EXPLOSION_PRESETS.map((p) => ({ name: p.name, apply: () => setExp(p.input) }));
      if (sysSub === 'veh_weapon') return VEH_WEAPON_PRESETS.map((p) => ({ name: p.name, apply: () => setVw(p.input) }));
      if (sysSub === 'crafting') return CRAFTING_PRESETS.map((p) => ({ name: p.name, apply: () => setCrf(p.input) }));
      if (sysSub === 'power_plant') return POWER_PLANT_PRESETS.map((p) => ({ name: p.name, apply: () => setPp(p.input) }));
      if (sysSub === 'train') return TRAIN_PRESETS.map((p) => ({ name: p.name, apply: () => setTrn(p.input) }));
      if (sysSub === 'ai_comp') return AI_COMP_PRESETS.map((p) => ({ name: p.name, apply: () => setAi(p.input) }));
      if (sysSub === 'veh_combat') return VEH_COMBAT_PRESETS.map((p) => ({ name: p.name, apply: () => setVcb(p.input) }));
      return BUILDING_PRESETS.map((p) => ({ name: p.name, apply: () => setBld(p.input) }));
    }
    return [];
  }, [tab, sysSub]);

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-clip bg-[var(--bg-canvas)] text-[var(--ink-main)]">
      {/* Top Field Workbench Header */}
      <header ref={headerRef} className="border-b border-[var(--border-strong)] bg-[var(--bg-surface)]">
        <div className="w-full max-w-[2560px] mx-auto px-2.5 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => setWorkspaceMode('start')}
              className="text-sm sm:text-base font-bold tracking-tight text-[var(--ink-main)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap shrink-0"
            >
              3G3 &amp; CORPS Workbench
            </button>

            {/* 9-Way Top-Level Workspace Switcher */}
            <div className="flex flex-nowrap sm:flex-wrap items-stretch overflow-x-auto no-scrollbar max-w-full border border-[var(--border-line)] bg-[var(--bg-well)]" role="tablist" aria-label="Workspace mode">
              {(
                [
                  ['start', 'Start'],
                  ['character', 'CORPS Sheet'],
                  ['spacetime', 'SpaceTime / TL'],
                  ['forge', 'Item & Vehicle Forge'],
                  ['powers', 'Powers Forge'],
                  ['conversions', 'Conversions'],
                  ['hexmap', 'Hex Map'],
                  ['bestiary', 'Bestiary'],
                  ['campaign', 'Campaign / GM'],
                ] as const
              ).map(([mode, lbl]) => {
                const active = workspaceMode === mode;
                const isLiveCampaignTab = mode === 'campaign' && Boolean(activePartyMeta?.campaignActive);
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setWorkspaceMode(mode)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 text-xs font-medium cursor-pointer border-r last:border-r-0 border-[var(--border-line)] whitespace-nowrap shrink-0 touch-manipulation transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span>{lbl}</span>
                    {isLiveCampaignTab && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"
                        title="Campaign Session Live"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            <PWAInstallButton compact />
            {user ? (
              <div className="inline-flex items-stretch">
                <button
                  type="button"
                  onClick={() => {
                    setProfileModalTab(socialAlertCount > 0 ? 'requests' : 'profile');
                    setProfileModalOpen(true);
                  }}
                  title={`Open Profile, Friends, Invites, Blocked Users & Discord Sync${user.email ? ` (${user.email})` : ''}`}
                  className="relative inline-flex items-center gap-1.5 px-2 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap"
                >
                  {myProfile?.avatarData || user.photoURL ? (
                    <img
                      src={myProfile?.avatarData || user.photoURL || ''}
                      alt="Profile avatar"
                      className="w-5 h-5 object-cover border border-[var(--border-line)] bg-[var(--bg-well)] shrink-0"
                    />
                  ) : (
                    <UserIcon className="w-3.5 h-3.5 text-[var(--ok)] shrink-0" />
                  )}
                  <span className="max-w-[96px] truncate font-medium">
                    {myProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Profile'}
                  </span>
                  {socialAlertCount > 0 && (
                    <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--danger)] text-white text-[9.5px] font-mono-num font-bold flex items-center justify-center">
                      {socialAlertCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Sign out"
                  title="Sign out of your Google account"
                  className="inline-flex items-center justify-center px-2 py-1 text-xs border border-l-0 border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                title="Sign in with Google to sync characters, builds, friends & Discord"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                <span>Sign In</span>
              </button>
            )}

            {user && myAdminCtx.isStaff && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                title={`Open Admin & Moderation Console (${myAdminCtx.roleLabel})`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[var(--accent)] bg-[var(--accent)]/15 hover:bg-[var(--accent)]/25 text-[var(--accent)] cursor-pointer whitespace-nowrap"
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            {user && (
              <button
                type="button"
                onClick={() => {
                  setGlobalInvisible((inv) => {
                    const next = !inv;
                    showToast(
                      next
                        ? 'Presence set to Invisible — others cannot see you online.'
                        : 'Presence set to Online — teammates can see when you have the app open.'
                    );
                    return next;
                  });
                }}
                title={
                  globalInvisible
                    ? 'Invisible Mode ON — click to appear Online to party & share viewers'
                    : 'Online Mode ON — click to switch to Invisible'
                }
                aria-pressed={globalInvisible}
                className={`inline-flex items-center gap-1.5 px-2 py-1.5 text-xs border cursor-pointer whitespace-nowrap ${
                  globalInvisible
                    ? 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-muted)]'
                    : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                }`}
              >
                {globalInvisible ? (
                  <EyeOff className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                ) : (
                  <Radio className="w-3.5 h-3.5 text-[var(--ok)]" />
                )}
                <span className="hidden md:inline">{globalInvisible ? 'Invisible' : 'Online'}</span>
              </button>
            )}

            {!runningInElectron && (
              <button
                type="button"
                onClick={() => setConnectDesktopOpen(true)}
                title="Connect your local PC Desktop App to your Google account"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[var(--ink-main)] cursor-pointer whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Connect Desktop</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setA11yLarge((a) => !a)}
              aria-label="Toggle larger readable text"
              aria-pressed={a11yLarge}
              title="Toggle larger text for easier reading"
              className={`px-2 py-1.5 text-xs border flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                a11yLarge
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              A+
            </button>

            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label="Toggle color theme"
              className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {dark ? 'Light' : 'Dark'}
            </button>

            {workspaceMode === 'forge' && !isFullWidthForgeTab && (
              <button
                type="button"
                onClick={() => openForgeCopyModal()}
                title="Open Copy / Export popup (CORPS, 3G3, Base Specs, TimeLords, Markdown, Compact, Debug JSON)"
                className="px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer touch-manipulation"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy / Export
              </button>
            )}

            {/* Top-Right Hamburger Button (toggles collapsible Right Sidebar to remembered panel) */}
            <button
              type="button"
              data-keep-sidebar-open="true"
              onClick={() => {
                if (sidebarOpen) {
                  setSidebarOpen(false);
                } else {
                  const targetPanel: SidebarPanelId =
                    workspaceMode === 'campaign' && sidebarPanel === 'party'
                      ? 'dm'
                      : sidebarPanel;
                  selectSidebarPanel(targetPanel);
                }
              }}
              aria-label="Toggle Comms and Party Sidebar"
              aria-expanded={sidebarOpen}
              title={
                sidebarOpen
                  ? 'Collapse Party & Comms Sidebar'
                  : 'Open Party & Comms Sidebar (Party Quick View, DMs, Party Chat, Requests)'
              }
              className={`relative inline-flex items-center justify-center p-1.5 text-xs border cursor-pointer transition-colors ${
                sidebarOpen
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              <Menu className="w-4 h-4" />
              {totalUnreadCommsCount > 0 && (
                <span
                  aria-label={`${totalUnreadCommsCount} unread notifications`}
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-mono-num font-bold bg-[var(--danger)] text-white border border-[var(--bg-surface)]"
                >
                  {totalUnreadCommsCount > 99 ? '99+' : totalUnreadCommsCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Global System Announcements (Live to all users) */}
        {visibleAnnouncements.length > 0 && (
          <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-line)]">
            {visibleAnnouncements.map((ann) => (
              <div
                key={ann.id}
                role="status"
                className={`border-t border-l-4 px-3 sm:px-5 py-2 text-xs ${
                  ann.severity === 'alert'
                    ? 'border-t-rose-500/40 border-l-rose-500 bg-rose-50 text-rose-950 dark:bg-rose-950/90 dark:text-rose-100'
                    : ann.severity === 'warn'
                      ? 'border-t-amber-500/40 border-l-amber-500 bg-amber-50 text-amber-950 dark:bg-amber-950/90 dark:text-amber-100'
                      : 'border-t-[var(--accent)]/40 border-l-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-main)]'
                }`}
              >
                <div className="w-full max-w-[2560px] mx-auto flex items-start gap-2">
                  <Megaphone className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`shrink-0 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded ${
                            ann.severity === 'alert'
                              ? 'bg-rose-600 text-white'
                              : ann.severity === 'warn'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          }`}
                        >
                          {ann.severity === 'alert' ? 'Alert' : ann.severity === 'warn' ? 'Warning' : 'Announcement'}
                        </span>
                        {ann.title && (
                          <span className="font-bold tracking-wide break-words [overflow-wrap:anywhere] min-w-0">
                            {ann.title}
                          </span>
                        )}
                      </div>
                      {(ann.authorName || ann.createdAtMs > 0) && (
                        <div className="text-[10px] opacity-75 font-mono-num break-words [overflow-wrap:anywhere]">
                          {ann.authorName ? `${ann.authorName} (${ann.authorRole || 'Staff'})` : ''}
                          {ann.authorName && ann.createdAtMs > 0 ? ' · ' : ''}
                          {ann.createdAtMs > 0 ? new Date(ann.createdAtMs).toLocaleDateString() : ''}
                        </div>
                      )}
                    </div>
                    {ann.message && (
                      <p className="w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed opacity-95">
                        {ann.message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Global Cloud Quota Soft / Hard Alert Banner */}
        {user && (cloudStorageEval.hardLocked || cloudStorageEval.softExceeded) && (
          <div
            className={`border-t px-3 sm:px-5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
              cloudStorageEval.hardLocked
                ? 'border-rose-500 bg-rose-950 text-rose-100'
                : 'border-amber-500 bg-amber-950/90 text-amber-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {cloudStorageEval.hardLocked ? (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-300" />
              ) : (
                <HardDrive className="w-4 h-4 shrink-0 text-amber-300" />
              )}
              <span className="font-semibold">
                {cloudStorageEval.hardLocked ? 'Cloud Saves Hard-Locked:' : 'Cloud Storage Soft Limit Warning:'}
              </span>
              <span>{cloudStorageEval.message}</span>
              {cloudStorageEval.hardLocked && cloudLimits.resetNote && (
                <span className="opacity-90">({cloudLimits.resetNote})</span>
              )}
            </div>
            <span className="font-mono-num text-[11px] opacity-90">
              {(cloudStorageEval.totalBytes / 1024).toFixed(1)} KB
              {cloudLimits.hardLimitKb > 0
                ? ` / ${cloudLimits.hardLimitKb} KB hard`
                : cloudLimits.softLimitKb > 0
                  ? ` / ${cloudLimits.softLimitKb} KB soft`
                  : ''}
            </span>
          </div>
        )}

        {/* Account Restriction Notice (if restricted by moderator/admin) */}
        {user && !myAdminCtx.isSuperAdmin && hasAnyActiveRestriction(myRestriction) && (
          <div className="border-t border-amber-500/40 bg-amber-950/85 px-3 sm:px-5 py-1.5 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span className="font-semibold">Account restriction active:</span>
              <span>{getRestrictionSummaryLines(myRestriction).join(' · ')}</span>
              {myRestriction?.reason && (
                <span className="text-amber-300/90">— Reason: {myRestriction.reason}</span>
              )}
            </div>
          </div>
        )}

        {/* Forge Section Navigation — Wrapped so Hex Map & all 9 tabs remain visible without horizontal scrolling */}
        {workspaceMode === 'forge' && (
          <nav
            aria-label="Forge sections"
            className="border-t border-[var(--border-line)] bg-[var(--bg-well)]"
          >
            <div className="w-full max-w-[2560px] mx-auto px-2.5 sm:px-5 py-1 flex flex-nowrap sm:flex-wrap items-center gap-1 overflow-x-auto no-scrollbar">
              {TABS.map((t) => {
                const active = !wizardOpen && tab === t.key;
                const baseLbl = t.shortLabel || t.label;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setWizardOpen(false);
                      setTab(t.key);
                    }}
                    className={`px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer touch-manipulation ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {t.key === 'library'
                      ? `${t.label}${allBuilds.length > 0 ? ` (${allBuilds.length})` : ''}`
                      : baseLbl}
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      {/* Main Workspace (adjusts horizontal space cleanly when RightWorkbenchSidebar is Sticky + adapts between Compact & Wide) */}
      <div
        className={`w-full transition-[padding] duration-150 ${
          sidebarOpen && sidebarSticky
            ? sidebarWide
              ? 'sm:pr-[calc(min(700px,58vw)+2rem)] lg:pr-[calc(min(780px,58vw)+2rem)]'
              : 'sm:pr-[calc(min(400px,52vw)+2rem)]'
            : ''
        }`}
      >
        <main
          className={`w-full max-w-[2560px] min-w-0 overflow-x-clip mx-auto pl-2.5 sm:pl-5 ${
            sidebarOpen && sidebarSticky ? 'pr-5 sm:pr-5' : 'pr-6 sm:pr-9'
          } pt-3 sm:pt-4 ${workspaceMode === 'forge' ? 'pb-24 lg:pb-6' : 'pb-8'}`}
        >
        {workspaceMode === 'start' ? (
          <StartWindow
            onSelectWorkspace={(mode) => setWorkspaceMode(mode)}
            onOpenLibrary={() => {
              setWorkspaceMode('forge');
              setWizardOpen(false);
              setTab('library');
            }}
            onLoadCharacter={handleLoadCharacter}
            onLoadBuild={handleLoadBuild}
            characters={allChars}
            builds={allBuilds}
            activeCharacter={character}
            activeRecordId={activeCharRecordId}
            activeRecordStorage={activeCharStorage}
            ownerUid={user?.uid}
          />
        ) : workspaceMode === 'character' ? (
          <>
            {activeCharTab.kind === 'own' &&
              activeCharTab.cloudUpdateAvailable &&
              activeCharTab.recordId && (
                <div className="mb-3 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cloud className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="text-[var(--ink)]">
                      Newer cloud save for{' '}
                      <strong className="font-semibold">{activeCharTab.cloudUpdateAvailable.name}</strong>{' '}
                      from another device (
                      {new Date(activeCharTab.cloudUpdateAvailable.updatedAtMs).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      ). You have unsaved edits on this device.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const latest = cloudChars.find((c) => c.id === activeCharTab.recordId);
                        if (latest) {
                          applyCloudCorpsRecordToTab(
                            activeCharTab.tabId,
                            latest,
                            `Pulled newer cloud save for "${latest.name}".`
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--accent)] text-white font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Pull Newer Cloud Version
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCharTabs((prev) =>
                          prev.map((t) =>
                            t.tabId === activeCharTab.tabId ? { ...t, cloudUpdateAvailable: null } : t
                          )
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Dismiss
                    </button>
                  </div>
                </div>
              )}
            <CharacterSheetView
            character={character}
            setCharacter={setCharacter}
            charTabs={charTabs}
            activeTab={activeCharTab}
            onSelectCharTab={(tabId) => {
              setActiveCharTabId(tabId);
              setCharSaveStatus('');
            }}
            onNewCharTab={handleNewCharTab}
            onCloseCharTab={handleCloseCharTab}
            onReorderCharTabs={(fromTabId, toTabId, position) => {
              setCharTabs((prev) => {
                const fromIdx = prev.findIndex((t) => t.tabId === fromTabId);
                const toIdx = prev.findIndex((t) => t.tabId === toTabId);
                if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
                const next = [...prev];
                const [moved] = next.splice(fromIdx, 1);
                const newTargetIdx = next.findIndex((t) => t.tabId === toTabId);
                if (newTargetIdx < 0) return prev;
                const insertAt = position === 'after' ? newTargetIdx + 1 : newTargetIdx;
                next.splice(insertAt, 0, moved);
                return next;
              });
            }}
            onToggleTabLock={handleToggleTabLock}
            onOpenSharedCharTab={handleOpenSharedCharTab}
            onSavePersonalCopyFromTab={handleSavePersonalCopyFromTab}
            allBuilds={allBuilds}
            savedCharacters={allChars}
            activeRecordId={activeCharRecordId}
            activeRecordStorage={activeCharStorage}
            user={user}
            subscriptions={allSubscriptions}
            myParties={myParties}
            myCharShares={myCharShares}
            activePartyCode={activePartyCode}
            activeCharShareCode={activeCharShareCode}
            onSelectPartyCode={(code) => setActivePartyCode(code)}
            onSelectCharShareCode={(code) => setActiveCharShareCode(code)}
            onOpenArmoryShare={(code) => {
              setActiveShareCode(code);
              setWorkspaceMode('forge');
              setWizardOpen(false);
              setTab('library');
            }}
            onSaveSubscription={handleSaveSubscription}
            onRemoveSubscription={handleRemoveSubscription}
            onPartyCreated={(party) => {
              setDeletedPartyCodes((prev) => prev.filter((c) => c !== party.id));
              setMyParties((prev) => [party, ...prev.filter((p) => p.id !== party.id)]);
            }}
            onPartyDeleted={(code) => handlePartyDeleted(code)}
            onOpenShareCharacterModal={(opts) => {
              setShareCharModalScope(opts?.scope);
              setShareCharModalFolder(opts?.folder);
              setShareCharModalOpen(true);
            }}
            onSignIn={handleSignIn}
            onNotify={showToast}
            onSaveCharacter={handleSaveCharacter}
            onSyncCharToCloud={handleSyncLocalCharToCloud}
            onLoadCharacter={handleLoadCharacter}
            onDeleteCharacter={handleDeleteCharacter}
            onReassignCharactersFolder={handleReassignCharactersFolder}
            onNewCharacter={handleNewCharacter}
            onOpenForge={() => {
              setWorkspaceMode('forge');
              setWizardOpen(false);
            }}
            onOpenPowersForge={() => setWorkspaceMode('powers')}
            onSavePowerBuild={handleSaveBuild}
            activePartyMembers={activePartyMembers}
            activePartyCarries={activePartyCarries}
            activePartyStash={activePartyStash}
            activePartySplitPurchases={activePartySplitPurchases}
            activePartyName={activePartyName}
            onApplyJournalEntry={(entry) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                journal: [entry, ...(prev.journal || [])],
              }));
              showToast(`Logged journal entry: ${entry.title}`);
            }}
            partyCombatState={activePartyCombatState}
            partyOwnerUid={activePartyMeta?.ownerId || null}
            onAdvanceCombatClockSeconds={handleAdvanceCombatClockSeconds}
            onOpenDmWithUser={handleOpenDmWithUser}
            onOpenPartyChat={() => openCommsModal('party', null)}
            onUndoActionRequest={handleUndoActionRequest}
            onSendPartyDamageRequest={handleSendCorpsPartyDamageRequest}
            onApplyDamageToSavedCharacter={async (recordId, updated) => {
              setCharTabs((prev) =>
                prev.map((t) =>
                  t.kind === 'own' && (t.recordId === recordId || t.character.id === recordId)
                    ? { ...t, character: updated, dirty: true }
                    : t
                )
              );
              const existingCloud = cloudChars.find((c) => c.id === recordId);
              if (existingCloud && user) {
                const saved = await saveCloudCharacter(
                  user.uid,
                  { ...existingCloud, payloadJson: JSON.stringify(updated), updatedAtMs: Date.now() },
                  true
                );
                ownSavedCloudSigRef.current.set(saved.id, computeCloudRecordSig(saved));
                setCloudChars((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
                setCharTabs((prev) =>
                  prev.map((t) =>
                    t.kind === 'own' && (t.recordId === recordId || t.character.id === recordId)
                      ? { ...t, syncedUpdatedAtMs: saved.updatedAtMs, cloudUpdateAvailable: null }
                      : t
                  )
                );
              } else {
                const existingLocal = localChars.find((c) => c.id === recordId);
                if (existingLocal) {
                  await upsertLocalCharacterAsync({
                    ...existingLocal,
                    payloadJson: JSON.stringify(updated),
                    updatedAtMs: Date.now(),
                  });
                }
              }
            }}
            onOpenOwnCharacter={handleOpenOwnCharacterFromParty}
            onCopyBorrowedItemsPermanently={handleCopyBorrowedItemsPermanently}
            onShareRollToParty={
              activePartyCode && user
                ? async (summaryText) => {
                    if (!myAdminCtx.isSuperAdmin && isMessagesBlocked(myRestriction)) {
                      showToast('Party chat is currently restricted or timed out on your account.');
                      return;
                    }
                    await sendPartyChatMessage(activePartyCode, {
                      senderUid: user.uid,
                      senderName: user.displayName || user.email?.split('@')[0] || 'Player',
                      kind: 'roll',
                      text: `${character.name ? `[${character.name}] ` : ''}${summaryText}`,
                    });
                    showToast('Posted dice roll to Party Chat.');
                  }
                : undefined
            }
            onSendTokenToHexMap={(tok) => {
              setPendingDropToken({
                buildId: makeSafeId(tok.kind),
                name: tok.label,
                category: tok.kind,
                color: tok.color || '#2563eb',
                imageData: tok.imageData,
                rangeM: 0,
                blastM: 0,
                lengthM: 0.6,
                widthM: 0.6,
                speedMs: tok.moveM || 6,
                dvSummary: tok.shortTag || '',
                avSummary: tok.size !== undefined ? `Size ${tok.size}` : '',
                notes: tok.note || '',
              });
              setWorkspaceMode('hexmap');
              showToast(`Sent "${tok.label}" to Tactical Hex Map!`);
            }}
            npcEncounters={allNpcEncounters}
            onSaveNpcEncounter={handleSaveNpcEncounter}
            onDeleteNpcEncounter={handleDeleteNpcEncounter}
            customSkillTrees={allCustomSkillTrees}
            activeCulturalLimitPacks={sheetCulturalLimits}
            availableDutyPackages={availableDutyPackages}
            onOpenBestiaryTab={() => {
              setBestiaryTargetTabId(activeCharTab.tabId);
              setWorkspaceMode('bestiary');
            }}
            onLogActivity={emitCampaignLog}
            onOpenCampaignTab={() => setWorkspaceMode('campaign')}
            linkedParties={linkedPartiesForActiveChar}
            onOpenPartyInSidebar={(code) => {
              if (code) setActivePartyCode(code);
              selectSidebarPanel('party');
            }}
            savingBusy={charSaving}
            saveStatus={charSaveStatus}
            saveStatusIsError={charSaveError}
            onSaveEabaCharacter={handleSaveEabaCharacter}
            dossierViewers={dossierViewers}
            wideSidebarPinned={sidebarOpen && sidebarSticky && sidebarWide}
          />
          </>
        ) : workspaceMode === 'spacetime' ? (
          <>
            {activeStTab.cloudUpdateAvailable && (activeStTab.recordId || activeStTab.character.id) && (
              <div className="mb-3 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Cloud className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-[var(--ink)]">
                    Newer cloud save for{' '}
                    <strong className="font-semibold">{activeStTab.cloudUpdateAvailable.name}</strong>{' '}
                    from another device (
                    {new Date(activeStTab.cloudUpdateAvailable.updatedAtMs).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    ). You have unsaved edits on this device.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const recId = activeStTab.recordId || activeStTab.character.id;
                      const latest = cloudSpaceTimeChars.find((c) => c.id === recId);
                      if (latest) {
                        applyCloudSpaceTimeRecordToTab(
                          activeStTab.tabId,
                          latest,
                          `Pulled newer cloud save for "${latest.name}".`
                        );
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--accent)] text-white font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Pull Newer Cloud Version
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setStCharTabs((prev) =>
                        prev.map((t) =>
                          t.tabId === activeStTab.tabId ? { ...t, cloudUpdateAvailable: null } : t
                        )
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Dismiss
                  </button>
                </div>
              </div>
            )}
            <SpaceTimeSheetView
            character={spaceTimeChar}
            onChangeCharacter={setSpaceTimeChar}
            stTabs={stCharTabs}
            activeStTabId={activeStTab.tabId}
            onSelectStTab={(tabId) => {
              setActiveStTabId(tabId);
              setStCloudSaveStatus('');
              setStCloudSaveError(false);
            }}
            onNewStTab={handleNewStTab}
            onCloseStTab={handleCloseStTab}
            onReorderStTabs={handleReorderStTabs}
            onUpdateStTabCharacter={(tabId, updater) => {
              setStCharTabs((prev) =>
                prev.map((t) =>
                  t.tabId === tabId
                    ? { ...t, character: updater(t.character), dirty: true }
                    : t
                )
              );
            }}
            onOpenRecordInTab={(ch, recId, storage) => openSpaceTimeInTab(ch, recId, storage, false)}
            onMarkSaved={(recId, storage) => {
              setStCharTabs((prev) =>
                prev.map((t) =>
                  t.tabId === activeStTab.tabId
                    ? { ...t, recordId: recId, storage, dirty: false }
                    : t
                )
              );
            }}
            savedBuilds={allBuilds}
            corpsCharacter={character}
            savedCorpsCharacters={allChars}
            isSignedIn={Boolean(user)}
            cloudSavedRecords={cloudSpaceTimeChars}
            cloudSaving={stCloudSaving}
            cloudSaveStatus={stCloudSaveStatus}
            cloudSaveIsError={stCloudSaveError}
            onSaveToCloud={handleSaveSpaceTimeToCloud}
            onDeleteCloudRecord={handleDeleteCloudSpaceTime}
            onRequestSignIn={() => void handleSignIn()}
            savedEabaRecords={allEabaRecords}
            onSaveEabaCharacter={handleSaveEabaCharacter}
            onDeleteEabaRecord={handleDeleteEabaRecord}
            activePartyMembers={activePartyMembers}
            activePartyCode={activePartyCode}
            currentUserUid={user?.uid || null}
            onSendPartyDamageRequest={handleSendSpaceTimePartyDamageRequest}
            onConvertToCorps={(corpsConv, report) => {
              const newTabId = makeSafeId('tab');
              setCharTabs((prev) => [
                ...prev,
                {
                  tabId: newTabId,
                  kind: 'own',
                  character: corpsConv,
                  recordId: null,
                  storage: null,
                  dirty: true,
                  locked: false,
                },
              ]);
              setActiveCharTabId(newTabId);
              setWorkspaceMode('character');
              showToast(`Converted "${corpsConv.name}" to CORPS (${report.length} conversion steps applied)!`);
            }}
            onSendItemToCorps={(item) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                equipment: [item, ...prev.equipment],
              }));
              showToast(`Converted "${item.name}" to CORPS & added to ${character.name || 'active CORPS character'}!`);
            }}
            activePartyName={activePartyName}
            activePartyStash={activePartyStash}
            activePartySplitPurchases={activePartySplitPurchases}
            activeStRecordId={activeStTab.recordId || spaceTimeChar.id}
            onApplySpaceTimeWalletTx={(tx: STWalletTx) => {
              setSpaceTimeChar((prev) => ({
                ...prev,
                walletTxs: [tx, ...(prev.walletTxs || [])],
              }));
              showToast(`Logged wallet transaction: ${tx.note}`);
            }}
            onNotify={showToast}
          />
          </>
        ) : workspaceMode === 'conversions' ? (
          <ConversionsView
            activeCorpsChar={character}
            activeSpaceTimeChar={spaceTimeChar}
            savedCorpsCharacters={allChars}
            cloudSpaceTimeRecords={cloudSpaceTimeChars}
            savedEabaRecords={allEabaRecords}
            isSignedIn={Boolean(user)}
            onOpenSpaceTimeSheet={(convSt) => {
              openSpaceTimeInTab(convSt, null, null, true);
              setWorkspaceMode('spacetime');
            }}
            onOpenCorpsSheet={(convCorps) => {
              const newTabId = makeSafeId('tab');
              setCharTabs((prev) => [
                ...prev,
                {
                  tabId: newTabId,
                  kind: 'own',
                  character: convCorps,
                  recordId: null,
                  storage: null,
                  dirty: true,
                  locked: false,
                },
              ]);
              setActiveCharTabId(newTabId);
              setWorkspaceMode('character');
            }}
            onSaveEabaCharacter={handleSaveEabaCharacter}
            onAddItemToActiveCorps={(item) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                equipment: [item, ...prev.equipment],
              }));
              showToast(`Added "${item.name}" to CORPS sheet "${character.name || 'Operative'}"!`);
            }}
            onAddItemToActiveSpaceTime={(payload) => {
              if (spaceTimeChar.locked) {
                showToast(
                  `"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it in the SpaceTime / TL tab first.`
                );
                return;
              }
              const itemName =
                payload.ranged?.name || payload.hth?.name || payload.armor?.name || 'Converted Item';
              setSpaceTimeChar((prev) => ({
                ...prev,
                rangedWeapons:
                  payload.kind === 'ranged' && payload.ranged
                    ? [...prev.rangedWeapons, payload.ranged]
                    : prev.rangedWeapons,
                hthWeapons:
                  payload.kind === 'hth' && payload.hth
                    ? [...prev.hthWeapons, payload.hth]
                    : prev.hthWeapons,
                armors:
                  payload.kind === 'armor' && payload.armor
                    ? [...prev.armors, payload.armor]
                    : prev.armors,
              }));
              showToast(
                `Added "${itemName}" to SpaceTime / TL sheet "${spaceTimeChar.name || 'SpaceTime Sheet'}"!`
              );
            }}
            onNotify={showToast}
          />
        ) : workspaceMode === 'powers' ? (
          <PowersForgeView
            powerBuilds={allBuilds.filter((b) => b.category === 'power')}
            loadedPowerBuild={loadedPowerBuild}
            onSelectLoadedPowerBuild={setLoadedPowerBuild}
            user={user}
            activeCharacterName={character.name || undefined}
            activeCharacterPow={character.attrs.POW}
            activeCharacterAttrs={calcCharacter(character).effectiveAttrs}
            canAddToActiveCharacter={activeCharTab.kind === 'own' && !activeCharTab.locked}
            activeCharacterLocked={activeCharTab.kind === 'own' && activeCharTab.locked}
            activeCharacterShared={activeCharTab.kind === 'shared'}
            onSavePowerBuild={handleSaveBuild}
            onDeletePowerBuild={handleDeleteBuild}
            onBatchDeletePowerBuilds={handleBatchDeleteBuilds}
            onAddPowerToActiveCharacter={handleAddPowerToActiveCharacter}
            spaceTimeCharName={spaceTimeChar.name || 'SpaceTime Sheet'}
            spaceTimeLocked={Boolean(spaceTimeChar.locked)}
            spaceTimeWil={(spaceTimeChar.attrs.WIL?.base ?? 10) + (spaceTimeChar.attrs.WIL?.adj ?? 0)}
            spaceTimePow={(spaceTimeChar.attrs.POW?.base ?? 0) + (spaceTimeChar.attrs.POW?.adj ?? 0)}
            spaceTimeSta={(spaceTimeChar.attrs.STA?.base ?? 10) + (spaceTimeChar.attrs.STA?.adj ?? 0)}
            spaceTimeConcentration={
              spaceTimeChar.skills.find((s) => s.name.toLowerCase().includes('concentration'))?.level ?? 0
            }
            onAddSpaceTimePsionic={(psiItem) => {
              if (spaceTimeChar.locked) {
                showToast(`"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it in the SpaceTime / TL tab first.`);
                return;
              }
              setSpaceTimeChar((prev) => ({
                ...prev,
                psionics: [...(prev.psionics || []), psiItem],
              }));
              showToast(`Added "${psiItem.name}" to SpaceTime / TL sheet "${spaceTimeChar.name || 'SpaceTime Sheet'}"!`);
            }}
            availableParties={availableParties}
            activePartyCode={activePartyCode}
            onShareFolderToParty={handleShareFolderToParty}
            onNotify={showToast}
          />
        ) : workspaceMode === 'campaign' ? (
          <CampaignGmView
            user={user}
            myProfile={myProfile}
            activeCharacter={character}
            activeCharRecordId={activeCharRecordId}
            activeSpaceTimeCharacter={spaceTimeChar}
            activeSpaceTimeRecordId={activeStTab.recordId || spaceTimeChar.id}
            savedCharacters={allChars}
            allBuilds={allBuilds}
            subscriptions={allSubscriptions}
            myParties={myParties}
            myCharShares={myCharShares}
            activePartyCode={activePartyCode}
            activePartyMeta={activePartyMeta}
            partyMembers={activePartyMembers}
            partyCombatState={activePartyCombatState}
            onAdvanceCombatClockSeconds={handleAdvanceCombatClockSeconds}
            partyHandouts={activePartyHandouts}
            onApplyDowntimeToOwnCharacters={handleApplyDowntimeToOwnCharacters}
            friendRequests={friendRequests}
            partyActivityLogs={activePartyActivityLogs}
            activeCharShareCode={activeCharShareCode}
            npcEncounters={allNpcEncounters}
            localSkillTrees={localSkillTrees}
            cloudSkillTrees={cloudSkillTrees}
            partySkillTrees={partySkillTrees}
            onSelectPartyCode={(code) => setActivePartyCode(code)}
            onSelectCharShareCode={(code) => setActiveCharShareCode(code)}
            onOpenArmoryShare={(code) => {
              setActiveShareCode(code);
              setWorkspaceMode('forge');
              setWizardOpen(false);
              setTab('library');
            }}
            onSaveSubscription={handleSaveSubscription}
            onRemoveSubscription={handleRemoveSubscription}
            onPartyCreated={(party) => {
              setDeletedPartyCodes((prev) => prev.filter((c) => c !== party.id));
              setMyParties((prev) => [party, ...prev.filter((p) => p.id !== party.id)]);
            }}
            onPartyUpdated={handlePartyUpdated}
            onPartyDeleted={(code) => handlePartyDeleted(code)}
            onToggleCampaignActive={handleToggleCampaignActive}
            onClaimItemToActiveCharacter={(item) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                equipment: [item, ...prev.equipment],
              }));
              showToast(`Claimed "${item.name}" onto ${character.name || 'active character'}!`);
            }}
            onAddPowerToActiveCharacter={handleAddPowerToActiveCharacter}
            onAddBuildToSpaceTime={handleAddBuildToSpaceTime}
            onSaveSharedBuildCopy={handleSaveSharedCopy}
            onShareFolderToParty={handleShareFolderToParty}
            onDepositItemFromActiveCharacter={(equipId) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                equipment: prev.equipment.filter((it) => it.id !== equipId),
              }));
            }}
            onDepositItemFromActiveSpaceTime={(subtype, itemId) => {
              if (spaceTimeChar.locked) {
                showToast(`"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it first to remove items.`);
                return;
              }
              setSpaceTimeChar((prev) => ({
                ...prev,
                rangedWeapons: subtype === 'ranged_weapon' ? (prev.rangedWeapons || []).filter((w) => w.id !== itemId) : prev.rangedWeapons,
                hthWeapons: subtype === 'hth_weapon' ? (prev.hthWeapons || []).filter((w) => w.id !== itemId) : prev.hthWeapons,
                armors: subtype === 'armor' ? (prev.armors || []).filter((a) => a.id !== itemId) : prev.armors,
                equipment: subtype === 'gear' ? (prev.equipment || []).filter((g) => g.id !== itemId) : prev.equipment,
              }));
            }}
            onApplyJournalEntry={(entry) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                journal: [entry, ...(prev.journal || [])],
              }));
              showToast(`Logged journal entry: ${entry.title}`);
            }}
            onAddLoanToActiveCharacter={(loan: CharLoanEntry) => {
              if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                return;
              }
              setCharacter((prev) => ({
                ...prev,
                loans: [loan, ...(prev.loans || [])],
              }));
              showToast(`Added loan (${loan.principalCr.toLocaleString()} Cr): ${loan.lender}`);
            }}
            onApplySpaceTimeWalletTx={(tx: STWalletTx) => {
              setSpaceTimeChar((prev) => ({
                ...prev,
                walletTxs: [tx, ...(prev.walletTxs || [])],
              }));
              showToast(`Logged SpaceTime wallet transaction: ${tx.note}`);
            }}
            onCopyBorrowedItemsPermanently={handleCopyBorrowedItemsPermanently}
            onOpenDmWithUser={handleOpenDmWithUser}
            onOpenPartyChat={() => openCommsModal('party', null)}
            onUndoActionRequest={handleUndoActionRequest}
            onOpenOwnCharacter={(charId, fallbackChar) => {
              handleOpenOwnCharacterFromParty(charId, fallbackChar);
              setWorkspaceMode('character');
            }}
            onOpenShareCharacterModal={() => {
              setShareCharModalScope(activeCharStorage === 'cloud' ? 'single' : 'folder');
              setShareCharModalFolder(sanitizeCharFolder(character.folder));
              setShareCharModalOpen(true);
            }}
            onOpenInLiveTab={(sourceType, code, snap, presence) => {
              handleOpenSharedCharTab(sourceType, code, snap, presence);
              setWorkspaceMode('character');
            }}
            onViewingSnapshotChange={setInspectedSharedChar}
            onSaveNpcEncounter={handleSaveNpcEncounter}
            onDeleteNpcEncounter={handleDeleteNpcEncounter}
            onSendTokenToHexMap={(tok) => {
              setPendingDropToken({
                buildId: makeSafeId(tok.kind),
                name: tok.label,
                category: tok.kind,
                color: tok.color || '#dc2626',
                rangeM: 0,
                blastM: 0,
                lengthM: 0.6,
                widthM: 0.6,
                speedMs: tok.moveM || 6,
                dvSummary: tok.shortTag || '',
                avSummary: tok.size !== undefined ? `Size ${tok.size}` : '',
                notes: tok.note || '',
              });
              setWorkspaceMode('hexmap');
              showToast(`Sent "${tok.label}" to Tactical Hex Map!`);
            }}
            onSaveSkillTreeLocal={handleSaveSkillTreeLocal}
            onSaveSkillTreeCloud={handleSaveSkillTreeCloud}
            onPublishSkillTreeToParty={handlePublishSkillTreeToParty}
            onDeleteSkillTree={handleDeleteSkillTree}
            localCulturalLimits={localCulturalLimits}
            cloudCulturalLimits={cloudCulturalLimits}
            partyCulturalLimits={partyCulturalLimits}
            onSaveLocalCulturalLimit={handleSaveLocalCulturalLimit}
            onDeleteLocalCulturalLimit={handleDeleteLocalCulturalLimit}
            onSaveCloudCulturalLimit={handleSaveCloudCulturalLimit}
            onDeleteCloudCulturalLimit={handleDeleteCloudCulturalLimit}
            onApplyCulturalLimitToParty={handleApplyCulturalLimitToParty}
            onRemoveCulturalLimitFromParty={handleRemoveCulturalLimitFromParty}
            localDutyPackages={localDutyPackages}
            cloudDutyPackages={cloudDutyPackages}
            partyDutyPackages={partyDutyPackages}
            onSaveLocalDutyPackage={handleSaveLocalDutyPackage}
            onDeleteLocalDutyPackage={handleDeleteLocalDutyPackage}
            onSaveCloudDutyPackage={handleSaveCloudDutyPackage}
            onDeleteCloudDutyPackage={handleDeleteCloudDutyPackage}
            onPublishDutyPackageToParty={handlePublishDutyPackageToParty}
            onRemoveDutyPackageFromParty={handleRemoveDutyPackageFromParty}
            onAddDutyPackageToSheet={handleAddDutyPackageToActiveSheet}
            onShareRollToParty={
              activePartyCode && user
                ? async (summaryText) => {
                    if (!myAdminCtx.isSuperAdmin && isMessagesBlocked(myRestriction)) {
                      showToast('Party chat is currently restricted or timed out on your account.');
                      return;
                    }
                    await sendPartyChatMessage(activePartyCode, {
                      senderUid: user.uid,
                      senderName: user.displayName || user.email?.split('@')[0] || 'Player',
                      kind: 'roll',
                      text: summaryText,
                    });
                    showToast('Posted dice roll to Party Chat.');
                  }
                : undefined
            }
            onLogActivity={emitCampaignLog}
            onSignIn={handleSignIn}
            onNotify={showToast}
          />
        ) : workspaceMode === 'bestiary' ? (
          <div className="space-y-3">
            <ReferenceCompendiumPanel
              mode="bestiary"
              character={bestiaryTargetChar}
              derived={bestiaryTargetDerived}
              attachTargets={bestiaryAttachTargets}
              selectedTargetTabId={bestiaryTargetTab?.tabId || activeCharTab.tabId}
              onSelectTargetTabId={(tabId) => setBestiaryTargetTabId(tabId)}
              onOpenTargetSheet={(tabId) => {
                setActiveCharTabId(tabId);
                setWorkspaceMode('character');
              }}
              onAddCompanion={(comp: CharCompanion) => {
                const target = bestiaryTargetTab || activeCharTab;
                if (!target || target.kind === 'shared' || target.locked) {
                  warnSheetLocked(target?.kind === 'shared', target?.character.name);
                  return;
                }
                setCharTabs((prev) =>
                  prev.map((t) =>
                    t.tabId === target.tabId
                      ? {
                          ...t,
                          character: {
                            ...t.character,
                            companions: [...(t.character.companions || []), comp],
                          },
                          dirty: true,
                        }
                      : t
                  )
                );
                showToast(
                  `Attached "${comp.name}" to ${target.character.name || 'CORPS sheet'}!`
                );
              }}
              onSendCreatureToHexMap={(creature) => {
                const moveMatch = creature.movement.match(/(\d+(?:\.\d+)?)/);
                const moveVal = moveMatch ? parseFloat(moveMatch[1]) : 6;
                setPendingDropToken({
                  buildId: makeSafeId('bst'),
                  name: creature.name,
                  category: 'npc',
                  color: '#b91c1c',
                  rangeM: 0,
                  blastM: 0,
                  lengthM: 0.6,
                  widthM: 0.6,
                  speedMs: Number.isFinite(moveVal) ? moveVal : 6,
                  dvSummary: `STR ${creature.str} · AGL ${creature.agl} · AV ${creature.av}`,
                  avSummary: `Size ${creature.sizeMod} · Fear ${creature.fearRating}`,
                  notes: `${creature.attacks.join('; ')}${creature.notes ? ` — ${creature.notes}` : ''}`,
                });
                setWorkspaceMode('hexmap');
                showToast(`Sent "${creature.name}" to Tactical Hex Map!`);
              }}
            />
          </div>
        ) : workspaceMode === 'hexmap' ? (
          <HexMapView
            savedBuilds={allBuilds}
            savedMaps={allMaps}
            activeBuildToken={activeBuildToken}
            pendingDropToken={pendingDropToken}
            onConsumePendingDrop={() => setPendingDropToken(null)}
            user={user}
            onSaveMap={handleSaveMap}
            onDeleteMap={handleDeleteMap}
            activeCharacter={character}
            savedCharacters={allChars}
            activePartyMembers={activePartyMembers}
            npcEncounters={allNpcEncounters}
            activePartyCode={activePartyCode}
            activePartyName={activePartyName}
            myParties={myParties}
            subscriptions={allSubscriptions}
            onSelectPartyCode={(code) => setActivePartyCode(code || null)}
            onNotify={showToast}
          />
        ) : wizardOpen ? (
          <BuildWizard
            initialTemplate={wizardInitialTemplate}
            onExit={() => {
              setWizardOpen(false);
              setWizardInitialTemplate(null);
            }}
            onSaveBuiltItem={(data) => {
              commitWizardPayload(data);
              setWizardOpen(false);
              setWizardInitialTemplate(null);
              setEditingBuild(null);
              setSaveModalOpen(true);
            }}
            onOpenInCalculator={(data) => {
              commitWizardPayload(data);
              setWizardOpen(false);
              setWizardInitialTemplate(null);
              showToast('Opened your guided build in the full calculator.');
            }}
            onSendToMap={(data) => {
              commitWizardPayload(data);
              setWizardOpen(false);
              setWizardInitialTemplate(null);
              setTimeout(() => {
                setWorkspaceMode('hexmap');
              }, 0);
              showToast('Ready on Tactical Hex Map — click "Place Active Forge Build" to place it.');
            }}
            onNotify={showToast}
          />
        ) : (
        <>
        {/* Systems Sub-Tab Bar */}
        {tab === 'systems' && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2.5 mb-3 border-b border-[var(--border-line)]">
            {SYSTEM_SUB_TABS.map((s) => {
              const active = sysSub === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSysSub(s.key)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 touch-manipulation ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)]'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Compact Workspace Utility Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 pb-2.5 mb-3 border-b border-[var(--border-line)] min-w-0 max-w-full">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)] min-w-0 max-w-full">
            <span className="hidden sm:inline font-mono-num whitespace-nowrap">3G3 v1.1 · CORPS &amp; VDS 1.0</span>
            {activeForgePresets.length > 0 && (
              <>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <label className="inline-flex items-center gap-1.5 min-w-0 max-w-full flex-1 sm:flex-initial">
                  <span className="shrink-0 font-medium">Preset:</span>
                  <select
                    aria-label="Load Forge Preset"
                    value=""
                    onChange={(e) => {
                      const idx = Number(e.target.value);
                      if (!Number.isNaN(idx) && activeForgePresets[idx]) {
                        activeForgePresets[idx].apply();
                      }
                    }}
                    className="px-2.5 py-1 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] focus:outline-none focus:border-[var(--accent)] min-w-0 w-full sm:w-auto max-w-full sm:max-w-[240px] cursor-pointer"
                  >
                    <option value="">Choose a preset ({activeForgePresets.length})…</option>
                    {activeForgePresets.map((p, idx) => (
                      <option key={p.name} value={idx}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => {
                setWizardInitialTemplate(null);
                setWizardOpen(true);
              }}
              title="Guided step-by-step tutorial starting from Step 0 explaining every setting"
              className="px-2.5 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation transition-colors"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Build from Scratch
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              title="Optional starter templates (Pistol, Rifle, Racing Car, Kevlar Vest, Battlesuit, etc.)"
              className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
              Templates
            </button>
            <button
              type="button"
              onClick={() => setForgeSizeCalcOpen(true)}
              title="Open CORPS Item Size Calculator (Gear, Containers, Armor/Clothing, Shields, 3G3 Weapons)"
              className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
            >
              <Calculator className="w-3.5 h-3.5 text-[var(--accent)]" />
              Size Calc
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('powers')}
              title="Open Powers Forge & Powers Library (Core pp. 95–98)"
              className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              Powers Forge
            </button>
            {!isFullWidthForgeTab && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingBuild(null);
                    setSaveModalOpen(true);
                  }}
                  title="Save current build locally or to your Google Account (Ctrl+S)"
                  className="px-2.5 py-1.5 text-xs font-semibold border border-[var(--ok)] bg-[var(--ok)] text-white hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <Save className="w-3.5 h-3.5" />
                  {matchingLoadedBuild ? 'Update / Save' : 'Save Build'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDropToken(activeBuildToken);
                    setWorkspaceMode('hexmap');
                  }}
                  title="Place this build onto the Tactical Hex Map"
                  className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--ok)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <MapPin className="w-3.5 h-3.5 text-[var(--ok)]" />
                  Map
                </button>
                <button
                  type="button"
                  onClick={() => openForgeCopyModal()}
                  title="Open Copy / Export window to copy CORPS, 3G3, Base/Real Specs, TimeLords, Markdown, Compact, or Debug JSON"
                  className="px-2.5 py-1.5 text-xs font-semibold border border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy / Export
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2.5 py-1.5 text-xs border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </>
            )}
          </div>
        </div>

        {/* Saved Library & Live Shared Campaign View */}
        {tab === 'library' && (
          <LibraryView
            builds={allBuilds}
            user={user}
            cloudLoading={cloudLoading}
            myShares={myShares}
            activeShareCode={activeShareCode}
            savedArmorySubscriptions={savedArmorySubscriptions}
            onSaveArmorySubscription={handleSaveSubscription}
            onRemoveArmorySubscription={handleRemoveSubscription}
            onOpenShareCode={(code) => setActiveShareCode(code)}
            onOpenShareModal={(folder) => {
              setShareModalFolder(folder);
              setShareModalOpen(true);
            }}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onConnectDesktop={!runningInElectron ? () => setConnectDesktopOpen(true) : undefined}
            onRefreshCloud={async () => {
              if (user?.uid) await refreshCloud(user.uid);
            }}
            onSyncLocalToCloud={handleSyncLocalToCloud}
            onLoadBuild={handleLoadBuild}
            onEditBuildMeta={(b) => {
              setEditingBuild(b);
              setSaveModalOpen(true);
            }}
            onDuplicateBuild={handleDuplicateBuild}
            onSaveSharedCopy={handleSaveSharedCopy}
            onDeleteBuild={handleDeleteBuild}
            onBatchDeleteBuilds={handleBatchDeleteBuilds}
            onSendToMap={(b) => {
              setPendingDropToken(buildToHexToken(b));
              setWorkspaceMode('hexmap');
            }}
            onSendToSpaceTime={handleAddBuildToSpaceTime}
            availableParties={availableParties}
            activePartyCode={activePartyCode}
            onShareFolderToParty={handleShareFolderToParty}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
          />
        )}

        {/* SpaceTime / TimeLords / Renegade Dreams Complete Forge Catalog */}
        {tab === 'st_catalog' && (
          <STForgeCatalogPanel
            spaceTimeCharName={spaceTimeChar.name || 'SpaceTime Sheet'}
            spaceTimeLocked={Boolean(spaceTimeChar.locked)}
            corpsCharName={character.name || 'CORPS Sheet'}
            corpsLocked={activeCharTab.kind === 'shared' || activeCharTab.locked}
            onAddToSpaceTime={handleAddForgeItemToSpaceTime}
            onAddToCorps={handleAddForgeItemToCorps}
            onNotify={showToast}
          />
        )}

        {/* 3G3 v1.1 Custom Weapon Builder (SpaceTime / TimeLords Output) */}
        {tab === 'g3_forge' && (
          <G3WeaponForgePanel
            spaceTimeCharName={spaceTimeChar.name || 'SpaceTime Sheet'}
            spaceTimeLocked={Boolean(spaceTimeChar.locked)}
            corpsCharName={character.name || 'CORPS Sheet'}
            corpsLocked={activeCharTab.kind === 'shared' || activeCharTab.locked}
            corpsStr={calcCharacter(character).effectiveAttrs.STR}
            spaceTimeStr={calcSpaceTimeCharacter(spaceTimeChar).effectiveAttrs.STR}
            onAddToSpaceTime={handleAddForgeItemToSpaceTime}
            onAddToCorps={handleAddForgeItemToCorps}
            onNotify={showToast}
          />
        )}

        {/* Loaded Build Editing Banner */}
        {!isFullWidthForgeTab && matchingLoadedBuild && (
          <div className="mb-3 px-3 py-2 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[var(--ink-muted)] shrink-0">Editing loaded build:</span>
              <span className="font-semibold text-[var(--ink-main)] truncate">
                {matchingLoadedBuild.name}
              </span>
              <span className="text-[10px] font-mono-num px-1.5 py-0.5 border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)] shrink-0">
                {matchingLoadedBuild.storage === 'cloud' ? 'Cloud' : 'Local'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingBuild(null);
                  setSaveModalOpen(true);
                }}
                className="px-2.5 py-1 text-[11px] font-semibold bg-[var(--ok)] text-white hover:opacity-90 cursor-pointer"
              >
                Save / Overwrite
              </button>
              <button
                type="button"
                onClick={() => setLoadedBuild(null)}
                className="px-2 py-1 text-[11px] border border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Detach
              </button>
            </div>
          </div>
        )}

        {/* Asymmetric 2-Column Split Console (desktop side-by-side; mobile pane-switched) */}
        {!isFullWidthForgeTab && (
        <div className="grid grid-cols-1 lg:grid-cols-[430px_1fr] gap-5 items-start min-w-0 max-w-full">
          {/* Left Parameter Controls */}
          <section
            className={`${
              mobilePane === 'params' ? 'block' : 'hidden lg:block'
            } min-w-0 max-w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 sm:p-4`}
          >
            <div className="flex items-baseline justify-between gap-2 pb-2 mb-3 border-b border-[var(--border-line)]">
              <h2 className="text-sm font-semibold text-[var(--ink-main)]">
                {tab === 'conventional' && 'Conventional Firearm Parameters'}
                {tab === 'energy' && 'Energy, Maser, Plasma & Railgun'}
                {tab === 'melee' && 'Melee Weapon Parameters'}
                {tab === 'special' && 'Special Munitions, Rockets & Archaic'}
                {tab === 'vehicle' && 'CORPS VDS 1.0 Vehicle Parameters'}
                {tab === 'reverse' && 'Reverse Engineering & Conversion'}
                {tab === 'systems' && SYSTEM_SUB_TABS.find((s) => s.key === sysSub)?.label}
              </h2>
              <span className="text-[10px] text-[var(--ink-muted)] whitespace-nowrap shrink-0">
                <span className="hidden sm:inline">Hover 1s for formula</span>
                <span className="sm:hidden">Tap ? for formula</span>
              </span>
            </div>

            {tab === 'conventional' && <ConventionalForm v={conv} setV={setConv} />}
            {tab === 'energy' && <EnergyForm v={en} setV={setEn} />}
            {tab === 'melee' && (
              <MeleeForm
                v={mel}
                setV={setMel}
                corpsStr={calcCharacter(character).effectiveAttrs.STR}
                spaceTimeStr={calcSpaceTimeCharacter(spaceTimeChar).effectiveAttrs.STR}
              />
            )}
            {tab === 'special' && <SpecialForm v={spc} setV={setSpc} />}
            {tab === 'vehicle' && <VehicleForm v={veh} setV={setVeh} />}
            {tab === 'reverse' && <ReverseForm v={rev} setV={setRev} />}
            {tab === 'systems' && sysSub === 'armor' && <ArmorForm v={arm} setV={setArm} />}
            {tab === 'systems' && sysSub === 'explosion' && <ExplosionForm v={exp} setV={setExp} />}
            {tab === 'systems' && sysSub === 'veh_weapon' && <VehicleWeaponForm v={vw} setV={setVw} />}
            {tab === 'systems' && sysSub === 'crafting' && (
              <CraftingForm
                v={crf}
                setV={setCrf}
                attachedBugCount={attachedBugs.filter((b) => !b.fixed).length}
              />
            )}
            {tab === 'systems' && sysSub === 'power_plant' && <PowerPlantForm v={pp} setV={setPp} />}
            {tab === 'systems' && sysSub === 'train' && <TrainForm v={trn} setV={setTrn} />}
            {tab === 'systems' && sysSub === 'ai_comp' && <ComputerAiForm v={ai} setV={setAi} />}
            {tab === 'systems' && sysSub === 'building' && <BuildingForm v={bld} setV={setBld} />}
            {tab === 'systems' && sysSub === 'veh_combat' && <VehicleCombatForm v={vcb} setV={setVcb} />}

            {/* Universal Direct Bug Attachment Panel (Saved inside the Item!) */}
            <BugAttachmentPanel
              bugs={attachedBugs}
              onChange={setAttachedBugs}
              defaultTable={defaultBugTable}
              itemLabel={currentBuildMeta.title}
              defaultOpen={tab === 'systems' && (sysSub === 'crafting' || sysSub === 'ai_comp')}
              onSendToCrafting={
                !(tab === 'systems' && sysSub === 'crafting')
                  ? () => {
                      const vehDer = (vehicleResult?.debug as Record<string, unknown> | undefined)?.derived as Record<string, unknown> | undefined;
                      const massKg = Math.max(
                        0.1,
                        activeCalcCategory === 'vehicle' && vehDer?.emptyMassKg
                          ? Number(vehDer.emptyMassKg)
                          : currentBuildMeta.summary.massKg || 10
                      );
                      const activeCount = attachedBugs.filter((b) => !b.fixed).length;
                      setCrf((prev) => ({
                        ...prev,
                        itemTl: currentBuildMeta.tl || prev.itemTl,
                        techTl: currentBuildMeta.tl || prev.techTl,
                        massKg: Math.round(massKg * 100) / 100,
                        baseCostCr: Math.max(0, Math.round(currentBuildMeta.summary.costCr || prev.baseCostCr)),
                        complexity:
                          activeCalcCategory === 'melee'
                            ? 'non_mech'
                            : activeCalcCategory === 'energy' || activeCalcCategory === 'vehicle'
                              ? 'complex'
                              : 'normal',
                        bugCount: activeCount > 0 ? activeCount : prev.bugCount,
                      }));
                      setTab('systems');
                      setSysSub('crafting');
                      showToast(`Loaded "${currentBuildMeta.title}" into Crafting & Bugs.`);
                    }
                  : undefined
              }
            />
          </section>

          {/* Right Live Schematic HUD + Benchmark Notices + Output Specification Table */}
          <section className={`${mobilePane === 'results' ? 'block' : 'hidden lg:block'} min-w-0`}>
            {tab === 'vehicle' && vehicleResult?.visual && (
              <VehicleVisual
                vis={vehicleResult.visual}
                onChangeVisualCfg={(patch) =>
                  setVeh((prev) => ({
                    ...prev,
                    visualCfg: {
                      ...(prev.visualCfg || DEFAULT_VEHICLE.visualCfg),
                      ...patch,
                    },
                  }))
                }
              />
            )}
            {tab !== 'vehicle' && tab !== 'systems' && weaponResult?.hud && <WeaponVisual hud={weaponResult.hud} />}

            {outliers.length > 0 && (
              <div className="mb-3 border border-[var(--accent-sec)] bg-[var(--accent-sec-soft)] p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-sec)] mb-1">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>Benchmark / Outlier Notice (Not an Error)</span>
                </div>
                <ul className="space-y-1 text-xs text-[var(--ink-main)]">
                  {outliers.map((note, idx) => (
                    <li key={idx} className="leading-snug break-words">
                      • {note}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Basic Info vs Detailed Info vs TimeLords/SpaceTime Segmented Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 border border-[var(--border-line)] bg-[var(--bg-well)] px-3 py-1.5">
              <div className="text-xs font-semibold text-[var(--ink-main)]">
                Specification Readout
                <span className="ml-2 font-normal text-[11px] text-[var(--ink-muted)]">
                  {resultDetailMode === 'basic'
                    ? 'Plain-English player summary'
                    : resultDetailMode === 'timelords'
                      ? 'Native 3G3 → TimeLords / SpaceTime conversion'
                      : 'Full technical VDS / 3G3 sheet'}
                </span>
              </div>
              <div className="flex items-stretch border border-[var(--border-line)]">
                <button
                  type="button"
                  onClick={() => setResultDetailMode('basic')}
                  className={`px-2.5 py-1 text-xs cursor-pointer border-r border-[var(--border-line)] transition-colors ${
                    resultDetailMode === 'basic'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  Basic Info
                </button>
                <button
                  type="button"
                  onClick={() => setResultDetailMode('detailed')}
                  className={`px-2.5 py-1 text-xs cursor-pointer border-r border-[var(--border-line)] transition-colors ${
                    resultDetailMode === 'detailed'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  Detailed Info
                </button>
                <button
                  type="button"
                  onClick={() => setResultDetailMode('timelords')}
                  className={`px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                    resultDetailMode === 'timelords'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-main)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  TimeLords / ST
                </button>
              </div>
            </div>

            {resultDetailMode === 'basic' ? (
              <BasicInfoPanel
                tab={tab}
                rows={rows}
                vehicleResult={vehicleResult}
                weaponResult={weaponResult}
                title={displayResult?.title || ''}
                onSwitchToDetailed={() => setResultDetailMode('detailed')}
              />
            ) : resultDetailMode === 'timelords' ? (
              (() => {
                const tlCard = convertForgeBuildToTimeLords({
                  name: currentBuildMeta.title || displayResult?.title || 'Forge Item',
                  category: currentBuildMeta.category,
                  subTab: currentBuildMeta.subTab,
                  tl: currentBuildMeta.tl,
                  summary: currentBuildMeta.summary,
                  weaponResult: tab !== 'vehicle' && tab !== 'systems' ? weaponResult : null,
                  vehicleResult: tab === 'vehicle' ? vehicleResult : null,
                  systemsResult: tab === 'systems' ? systemsResult : null,
                });
                return (
                  <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                    <div className="px-3 py-2 bg-[var(--bg-well)] border-b border-[var(--border-line)] flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[var(--ink-main)]">{tlCard.title}</div>
                        <div className="text-[11px] text-[var(--accent)] font-mono-num">{tlCard.systemLabel}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openForgeCopyModal('timelords')}
                          className="px-2.5 py-1 text-xs font-medium border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                        >
                          Copy / Export
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (spaceTimeChar.locked) {
                              showToast(`"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it in the SpaceTime / TL tab first.`);
                              return;
                            }
                            setSpaceTimeChar((prev) => ({
                              ...prev,
                              rangedWeapons: tlCard.ranged ? [tlCard.ranged, ...prev.rangedWeapons] : prev.rangedWeapons,
                              hthWeapons: tlCard.hth ? [tlCard.hth, ...prev.hthWeapons] : prev.hthWeapons,
                              armors: tlCard.armor ? [tlCard.armor, ...prev.armors] : prev.armors,
                              equipment: tlCard.gear ? [tlCard.gear, ...prev.equipment] : prev.equipment,
                            }));
                            showToast(`Sent "${tlCard.title}" directly to SpaceTime sheet "${spaceTimeChar.name}"!`);
                          }}
                          className="px-3 py-1 text-xs font-semibold bg-[var(--accent)] text-[var(--accent-fg)] hover:opacity-90 cursor-pointer"
                        >
                          + Send to SpaceTime Sheet
                        </button>
                      </div>
                    </div>
                    <div className="w-full overflow-x-auto">
                      <table className="w-full border-collapse text-sm">
                        <tbody>
                          {tlCard.stats.map(([label, val], idx) => (
                            <tr key={idx} className="border-b border-[var(--border-line)] last:border-b-0">
                              <td className="px-3 py-1.5 text-xs text-[var(--ink-muted)] w-[45%]">{label}</td>
                              <td className="px-3 py-1.5 font-mono-num text-xs font-semibold text-[var(--ink-main)] break-words">{val}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()
            ) : (
            <div className="border border-[var(--border-line)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <tbody>
                  {rows.map((row, i) => {
                    if (row.type === 'section') {
                      const isCorps = row.label.includes('CORPS');
                      return (
                        <tr key={i} className="block sm:table-row bg-[var(--bg-well)]">
                          <td
                            colSpan={2}
                            className={`block sm:table-cell px-3 py-2 text-xs font-semibold border-b border-[var(--border-line)] ${
                              isCorps ? 'text-[var(--accent)]' : 'text-[var(--ink-main)]'
                            }`}
                          >
                            {row.label}
                          </td>
                        </tr>
                      );
                    }
                    if (row.type === 'error') {
                      return (
                        <tr key={i} className="block sm:table-row">
                          <td
                            colSpan={2}
                            className="block sm:table-cell px-3 py-2 text-xs font-medium text-[var(--danger)] bg-[var(--danger)]/10 border-b border-[var(--border-line)] break-words"
                          >
                            Warning: {row.message}
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr
                        key={i}
                        className="block sm:table-row border-b border-[var(--border-line)] last:border-b-0"
                      >
                        <td className="block sm:table-cell px-3 pt-2 pb-0.5 sm:py-1.5 text-xs sm:text-sm text-[var(--ink-muted)] sm:w-[44%] align-top break-words">
                          {row.label}
                        </td>
                        <td
                          className={`block sm:table-cell px-3 pt-0 pb-2 sm:py-1.5 font-mono-num text-xs sm:text-sm align-top break-words ${
                            row.accent ? 'font-semibold text-[var(--accent)]' : 'text-[var(--ink-main)]'
                          }`}
                        >
                          {row.value}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </section>
        </div>
        )}
        </>
        )}
      </main>
      </div>

      {/* Optional Starter Templates Picker Modal */}
      <TemplatePickerModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onApplyTemplate={applyTemplateToCalculator}
        onStartTutorialWithTemplate={(tpl) => {
          setTemplatesOpen(false);
          setWizardInitialTemplate(tpl);
          setWizardOpen(true);
        }}
        onStartBlankTutorial={() => {
          setTemplatesOpen(false);
          setWizardInitialTemplate(null);
          setWizardOpen(true);
        }}
      />

      {/* Forge Quick CORPS Item Size Calculator Modal */}
      <ItemSizeCalcModal
        open={forgeSizeCalcOpen}
        onClose={() => setForgeSizeCalcOpen(false)}
        initialTab={tab === 'systems' && sysSub === 'armor' ? 'armor' : tab !== 'vehicle' && tab !== 'systems' ? 'weapon' : 'gear'}
        itemLabel="Forge Item Size Check"
      />

      {/* Live Campaign Folder / Library Sharing Modal */}
      <ShareLibraryModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        user={user}
        builds={allBuilds}
        shares={myShares}
        initialFolder={shareModalFolder}
        onSignIn={handleSignIn}
        onSyncLocalToCloud={handleSyncLocalToCloud}
        onCreateShare={handleCreateShare}
        onToggleShareActive={handleToggleShareActive}
        onResyncShare={handleResyncShare}
        onDeleteShare={handleDeleteShare}
        onPreviewShare={(code) => {
          setShareModalOpen(false);
          setWorkspaceMode('forge');
          setTab('library');
          setActiveShareCode(code);
        }}
      />

      {/* Live Character & Character-Folder Sharing Modal */}
      <ShareCharacterModal
        open={shareCharModalOpen}
        onClose={() => setShareCharModalOpen(false)}
        user={user}
        characters={allChars}
        activeCharId={activeCharRecordId}
        shares={myCharShares}
        initialScope={shareCharModalScope}
        initialFolder={shareCharModalFolder}
        onSignIn={handleSignIn}
        onCreateShare={handleCreateCharShare}
        onToggleShareActive={handleToggleCharShareActive}
        onResyncShare={handleResyncCharShare}
        onDeleteShare={handleDeleteCharShare}
        onPreviewShare={(code) => {
          setShareCharModalOpen(false);
          setWorkspaceMode('campaign');
          setActiveCharShareCode(code);
        }}
      />

      {/* Collapsible Right Workbench Sidebar (Full Campaign/Party Panel + E2E DMs + Party Chat + Requests) */}
      <RightWorkbenchSidebar
        open={sidebarOpen}
        sticky={sidebarSticky}
        onStickyChange={setSidebarSticky}
        wideDrawer={sidebarWide}
        onWideDrawerChange={setSidebarWide}
        topOffsetPx={sidebarTopPx}
        activePanel={sidebarPanel}
        showPartyQuickTab={workspaceMode !== 'campaign'}
        onSelectPanel={(panel) => selectSidebarPanel(panel)}
        onClose={() => setSidebarOpen(false)}
        user={user}
        knownPeers={dmKnownPeers}
        initialPeerUid={dmInitialPeerUid}
        activePartyCode={activePartyCode}
        activePartyMeta={activePartyMeta}
        availableParties={availableParties}
        onSelectPartyCode={(code) => setActivePartyCode(code || null)}
        blockedUids={blockedUids}
        friendRequests={friendRequests}
        partyInvites={partyInvites}
        onAcceptPartyInvite={async (partyCode, partyName) => {
          if (!myAdminCtx.isSuperAdmin && isPartiesBlocked(myRestriction)) {
            showToast('Joining or using parties is currently restricted on your account.');
            return;
          }
          await handleSaveSubscription({
            kind: 'party',
            code: partyCode,
            title: partyName || partyCode,
          });
          if (user) {
            await upsertPartyParticipant(partyCode, {
              uid: user.uid,
              displayName: myProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Player',
              avatarData: myProfile?.avatarData || user.photoURL || '',
            }).catch(() => {});
          }
          setActivePartyCode(partyCode);
          showToast(`Joined party "${partyName || partyCode}"!`);
        }}
        campaignPanelNode={
          workspaceMode !== 'campaign'
            ? (isWideDrawer) => (
                <CampaignGmView
                  compactSidebar={!isWideDrawer}
              user={user}
              myProfile={myProfile}
              activeCharacter={character}
              activeCharRecordId={activeCharRecordId}
              activeSpaceTimeCharacter={spaceTimeChar}
              activeSpaceTimeRecordId={activeStTab.recordId || spaceTimeChar.id}
              savedCharacters={allChars}
              allBuilds={allBuilds}
              subscriptions={allSubscriptions}
              myParties={myParties}
              myCharShares={myCharShares}
              activePartyCode={activePartyCode}
              activePartyMeta={activePartyMeta}
              partyMembers={activePartyMembers}
              partyCombatState={activePartyCombatState}
              onAdvanceCombatClockSeconds={handleAdvanceCombatClockSeconds}
              partyHandouts={activePartyHandouts}
              onApplyDowntimeToOwnCharacters={handleApplyDowntimeToOwnCharacters}
              friendRequests={friendRequests}
              partyActivityLogs={activePartyActivityLogs}
              activeCharShareCode={activeCharShareCode}
              npcEncounters={allNpcEncounters}
              localSkillTrees={localSkillTrees}
              cloudSkillTrees={cloudSkillTrees}
              partySkillTrees={partySkillTrees}
              onSelectPartyCode={(code) => setActivePartyCode(code)}
              onSelectCharShareCode={(code) => setActiveCharShareCode(code)}
              onOpenArmoryShare={(code) => {
                setActiveShareCode(code);
                setWorkspaceMode('forge');
                setWizardOpen(false);
                setTab('library');
              }}
              onSaveSubscription={handleSaveSubscription}
              onRemoveSubscription={handleRemoveSubscription}
              onPartyCreated={(party) => {
                setDeletedPartyCodes((prev) => prev.filter((c) => c !== party.id));
                setMyParties((prev) => [party, ...prev.filter((p) => p.id !== party.id)]);
              }}
              onPartyUpdated={handlePartyUpdated}
              onPartyDeleted={(code) => handlePartyDeleted(code)}
              onToggleCampaignActive={handleToggleCampaignActive}
              onClaimItemToActiveCharacter={(item) => {
                if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                  warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                  return;
                }
                setCharacter((prev) => ({
                  ...prev,
                  equipment: [item, ...prev.equipment],
                }));
                showToast(`Claimed "${item.name}" onto ${character.name || 'active character'}!`);
              }}
              onAddPowerToActiveCharacter={handleAddPowerToActiveCharacter}
              onAddBuildToSpaceTime={handleAddBuildToSpaceTime}
              onSaveSharedBuildCopy={handleSaveSharedCopy}
              onShareFolderToParty={handleShareFolderToParty}
              onDepositItemFromActiveCharacter={(equipId) => {
                if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                  warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                  return;
                }
                setCharacter((prev) => ({
                  ...prev,
                  equipment: prev.equipment.filter((it) => it.id !== equipId),
                }));
              }}
              onDepositItemFromActiveSpaceTime={(subtype, itemId) => {
                if (spaceTimeChar.locked) {
                  showToast(`"${spaceTimeChar.name || 'SpaceTime Sheet'}" is locked — unlock it first to remove items.`);
                  return;
                }
                setSpaceTimeChar((prev) => ({
                  ...prev,
                  rangedWeapons: subtype === 'ranged_weapon' ? (prev.rangedWeapons || []).filter((w) => w.id !== itemId) : prev.rangedWeapons,
                  hthWeapons: subtype === 'hth_weapon' ? (prev.hthWeapons || []).filter((w) => w.id !== itemId) : prev.hthWeapons,
                  armors: subtype === 'armor' ? (prev.armors || []).filter((a) => a.id !== itemId) : prev.armors,
                  equipment: subtype === 'gear' ? (prev.equipment || []).filter((g) => g.id !== itemId) : prev.equipment,
                }));
              }}
              onApplyJournalEntry={(entry) => {
                if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                  warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                  return;
                }
                setCharacter((prev) => ({
                  ...prev,
                  journal: [entry, ...(prev.journal || [])],
                }));
                showToast(`Logged journal entry: ${entry.title}`);
              }}
              onAddLoanToActiveCharacter={(loan: CharLoanEntry) => {
                if (activeCharTab.kind === 'shared' || activeCharTab.locked) {
                  warnSheetLocked(activeCharTab.kind === 'shared', character.name);
                  return;
                }
                setCharacter((prev) => ({
                  ...prev,
                  loans: [loan, ...(prev.loans || [])],
                }));
                showToast(`Added loan (${loan.principalCr.toLocaleString()} Cr): ${loan.lender}`);
              }}
              onApplySpaceTimeWalletTx={(tx: STWalletTx) => {
                setSpaceTimeChar((prev) => ({
                  ...prev,
                  walletTxs: [tx, ...(prev.walletTxs || [])],
                }));
                showToast(`Logged SpaceTime wallet transaction: ${tx.note}`);
              }}
              onCopyBorrowedItemsPermanently={handleCopyBorrowedItemsPermanently}
              onOpenDmWithUser={handleOpenDmWithUser}
              onOpenPartyChat={() => openCommsModal('party', null)}
              onUndoActionRequest={handleUndoActionRequest}
              onOpenOwnCharacter={(charId, fallbackChar) => {
                handleOpenOwnCharacterFromParty(charId, fallbackChar);
                setWorkspaceMode('character');
              }}
              onOpenShareCharacterModal={() => {
                setShareCharModalScope(activeCharStorage === 'cloud' ? 'single' : 'folder');
                setShareCharModalFolder(sanitizeCharFolder(character.folder));
                setShareCharModalOpen(true);
              }}
              onOpenInLiveTab={(sourceType, code, snap, presence) => {
                handleOpenSharedCharTab(sourceType, code, snap, presence);
                setWorkspaceMode('character');
              }}
              onViewingSnapshotChange={setInspectedSharedChar}
              onSaveNpcEncounter={handleSaveNpcEncounter}
              onDeleteNpcEncounter={handleDeleteNpcEncounter}
              onSendTokenToHexMap={(tok) => {
                setPendingDropToken({
                  buildId: makeSafeId(tok.kind),
                  name: tok.label,
                  category: tok.kind,
                  color: tok.color || '#dc2626',
                  rangeM: 0,
                  blastM: 0,
                  lengthM: 0.6,
                  widthM: 0.6,
                  speedMs: tok.moveM || 6,
                  dvSummary: tok.shortTag || '',
                  avSummary: tok.size !== undefined ? `Size ${tok.size}` : '',
                  notes: tok.note || '',
                });
                setWorkspaceMode('hexmap');
                showToast(`Sent "${tok.label}" to Tactical Hex Map!`);
              }}
              onSaveSkillTreeLocal={handleSaveSkillTreeLocal}
              onSaveSkillTreeCloud={handleSaveSkillTreeCloud}
              onPublishSkillTreeToParty={handlePublishSkillTreeToParty}
              onDeleteSkillTree={handleDeleteSkillTree}
              localCulturalLimits={localCulturalLimits}
              cloudCulturalLimits={cloudCulturalLimits}
              partyCulturalLimits={partyCulturalLimits}
              onSaveLocalCulturalLimit={handleSaveLocalCulturalLimit}
              onDeleteLocalCulturalLimit={handleDeleteLocalCulturalLimit}
              onSaveCloudCulturalLimit={handleSaveCloudCulturalLimit}
              onDeleteCloudCulturalLimit={handleDeleteCloudCulturalLimit}
              onApplyCulturalLimitToParty={handleApplyCulturalLimitToParty}
              onRemoveCulturalLimitFromParty={handleRemoveCulturalLimitFromParty}
              localDutyPackages={localDutyPackages}
              cloudDutyPackages={cloudDutyPackages}
              partyDutyPackages={partyDutyPackages}
              onSaveLocalDutyPackage={handleSaveLocalDutyPackage}
              onDeleteLocalDutyPackage={handleDeleteLocalDutyPackage}
              onSaveCloudDutyPackage={handleSaveCloudDutyPackage}
              onDeleteCloudDutyPackage={handleDeleteCloudDutyPackage}
              onPublishDutyPackageToParty={handlePublishDutyPackageToParty}
              onRemoveDutyPackageFromParty={handleRemoveDutyPackageFromParty}
              onAddDutyPackageToSheet={handleAddDutyPackageToActiveSheet}
              onShareRollToParty={
                activePartyCode && user
                  ? async (summaryText) => {
                      if (!myAdminCtx.isSuperAdmin && isMessagesBlocked(myRestriction)) {
                        showToast('Party chat is currently restricted or timed out on your account.');
                        return;
                      }
                      await sendPartyChatMessage(activePartyCode, {
                        senderUid: user.uid,
                        senderName: user.displayName || user.email?.split('@')[0] || 'Player',
                        kind: 'roll',
                        text: summaryText,
                      });
                      showToast('Posted dice roll to Party Chat.');
                    }
                  : undefined
              }
              onLogActivity={emitCampaignLog}
              onSignIn={handleSignIn}
              onNotify={showToast}
            />
          ) : undefined
        }
        partyMembers={activePartyMembers}
        partyPresence={activePartyPresence}
        partyChatMessages={activePartyChatMessages}
        actionRequests={activePartyActionRequests}
        unreadDmCount={dmUnreadCount}
        unreadPartyChatCount={partyChatUnreadCount}
        unreadMentionCount={partyMentionUnreadCount}
        isMyCombatTurn={isMyCombatTurn}
        pendingRequestsCount={pendingIncomingReqCount}
        onApproveActionRequest={handleApproveActionRequest}
        onDeclineActionRequest={handleDeclineActionRequest}
        onUndoActionRequest={handleUndoActionRequest}
        onToggleCampaignActive={handleToggleCampaignActive}
        onOpenMemberSheet={(snap) => {
          if (activePartyCode) {
            handleOpenSharedCharTab('party', activePartyCode, snap, activePartyPresence);
            setWorkspaceMode('character');
          }
        }}
        onOpenDmWithMember={handleOpenDmWithUser}
        onOpenFullCampaignTab={() => {
          setWorkspaceMode('campaign');
          setSidebarOpen(false);
        }}
        onNotify={showToast}
        onSignIn={handleSignIn}
      />

      {/* User Profile, Friends, Direct Party Invites, Blocking & Discord Modal */}
      <AccountProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        initialTab={profileModalTab}
        user={user}
        myProfile={myProfile}
        friendRequests={friendRequests}
        blockedUsers={blockedUsers}
        partyInvites={partyInvites}
        myParties={myParties}
        subscriptions={allSubscriptions}
        activePartyMembers={activePartyMembers}
        savedCharacters={allChars}
        activeCharacter={character}
        savedSpaceTimeCharacters={cloudSpaceTimeChars}
        activeSpaceTimeCharacter={spaceTimeChar}
        savedBuilds={allBuilds}
        onOpenDmWithUser={(uid, displayName) => {
          setProfileModalOpen(false);
          handleOpenDmWithUser(uid, displayName);
        }}
        onAcceptPartyInvite={async (partyCode, partyName) => {
          if (!myAdminCtx.isSuperAdmin && isPartiesBlocked(myRestriction)) {
            showToast('Joining or using parties is currently restricted on your account.');
            return;
          }
          await handleSaveSubscription({
            kind: 'party',
            code: partyCode,
            title: partyName || partyCode,
          });
          if (user) {
            await upsertPartyParticipant(partyCode, {
              uid: user.uid,
              displayName: myProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Player',
              avatarData: myProfile?.avatarData || user.photoURL || '',
            }).catch(() => {});
          }
          setActivePartyCode(partyCode);
          showToast(`Joined party "${partyName || partyCode}"!`);
        }}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSwitchAccount={handleSwitchAccount}
        onNotify={showToast}
        pendingDiscordLinkToken={pendingDiscordLinkToken}
        onClearPendingDiscordLinkToken={() => setPendingDiscordLinkToken(null)}
      />

      {user && myAdminCtx.isStaff && (
        <AdminConsoleModal
          open={adminModalOpen}
          onClose={() => setAdminModalOpen(false)}
          user={user}
          userDisplayName={
            myProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Staff'
          }
          adminCtx={myAdminCtx}
          presence={activePartyPresence}
          onToast={(msg) => showToast(msg)}
          onMyRestrictionChanged={() => {
            if (user) void loadMyRestriction(user.uid).then(setMyRestriction);
          }}
          onConfigChanged={() => {
            void loadCloudLimitsConfig().then(setCloudLimits);
            void loadAnnouncementConfig().then(setAnnouncement);
            void listSystemAnnouncements(true).then(setActiveAnnouncements);
            if (user) void loadMyStorageUsage(user.uid).then(setMyStorageUsage);
          }}
        />
      )}

      {/* Floating Compact Square Campaign Activity & Dice Log (Only when Campaign Started) */}
      <CampaignLogWidget
        campaignActive={Boolean(activePartyMeta?.campaignActive)}
        partyCode={activePartyCode}
        partyName={activePartyMeta?.name}
        currentUserUid={user?.uid}
        partyOwnerId={activePartyMeta?.ownerId}
        logs={activePartyActivityLogs}
        onNotify={showToast}
      />

      {/* Save / Edit Build Modal */}
      <SaveBuildModal
        open={saveModalOpen}
        onClose={() => {
          setSaveModalOpen(false);
          setEditingBuild(null);
        }}
        user={user}
        defaultName={editingBuild ? editingBuild.name : currentBuildMeta.title}
        category={editingBuild ? editingBuild.category : currentBuildMeta.category}
        subTab={editingBuild ? editingBuild.subTab : currentBuildMeta.subTab}
        tl={editingBuild ? editingBuild.tl : currentBuildMeta.tl}
        summary={editingBuild ? editingBuild.summary : currentBuildMeta.summary}
        payload={editingBuild ? editingBuild.payload : currentBuildMeta.payload}
        existingFolders={existingFolders}
        editingBuild={editingBuild}
        loadedBuild={editingBuild ? null : matchingLoadedBuild}
        onSave={handleSaveBuild}
        onSignIn={handleSignIn}
      />

      {/* Web App -> Connect Desktop Modal */}
      {!runningInElectron && connectDesktopOpen && (
        <ElectronAuthHandoff
          sessionId="manual"
          electronPort={41735}
          mode="modal"
          onClose={() => setConnectDesktopOpen(false)}
        />
      )}

      {/* Electron Desktop -> Waiting for Browser Sign-In Modal */}
      {electronAuthWaitUrl && (
        <ElectronAuthWaitModal
          authUrl={electronAuthWaitUrl}
          onCancel={() => {
            cancelPendingElectronSignIn();
            setElectronAuthWaitUrl(null);
          }}
          onSignedIn={(u) => {
            setElectronAuthWaitUrl(null);
            if (u) showToast(`Signed in as ${u.email} — syncing cloud data...`);
          }}
        />
      )}

      {/* Unsaved Sheets Confirmation Modal for Sign Out / Switch Account */}
      {pendingSignOutAction && (() => {
        const unsavedSheets = getUnsavedOpenSheets();
        const isSwitch = pendingSignOutAction === 'switch_account';
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="signout-unsaved-title"
            className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-3"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingSignOutAction(null);
            }}
          >
            <div className="w-full max-w-md border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xl">
              <div className="px-4 py-3 border-b border-[var(--border-line)] bg-[var(--bg-well)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                <h2 id="signout-unsaved-title" className="text-sm font-bold text-[var(--ink-main)]">
                  {isSwitch ? 'Unsaved Changes — Switch Account?' : 'Unsaved Changes — Sign Out?'}
                </h2>
              </div>
              <div className="p-4 space-y-3 text-xs text-[var(--ink-main)]">
                <p className="text-[var(--ink-muted)] leading-relaxed">
                  {isSwitch ? 'Switching Google accounts' : 'Signing out'} will close all open character sheets
                  so no one else can access them. The following open sheets have unsaved changes that will be lost:
                </p>
                <div className="max-h-48 overflow-y-auto overscroll-contain border border-[var(--border-line)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-line)]">
                  {unsavedSheets.map((s) => (
                    <div key={s.key} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-main)] truncate">{s.name}</div>
                        <div className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                          {s.system} · {s.storageLabel}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num font-bold uppercase text-[var(--danger)] shrink-0">
                        Unsaved
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="px-4 py-3 border-t border-[var(--border-line)] bg-[var(--bg-well)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingSignOutAction(null)}
                  className="px-3 py-1.5 text-xs font-semibold border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void performSignOutOrSwitch(pendingSignOutAction)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--danger)] bg-[var(--danger)] text-white hover:opacity-90 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isSwitch ? 'Discard & Switch Account' : 'Discard & Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Toast Feedback Banner (offset left of the right-hand sidebar & rail so it never blocks sidebar content) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-16 lg:bottom-4 z-50 px-3.5 py-2 text-xs font-medium bg-[var(--ink-main)] text-[var(--bg-surface)] shadow-lg border border-[var(--border-strong)] max-w-sm transition-[right] duration-150 ${
            sidebarOpen
              ? sidebarWide
                ? 'right-4 sm:right-[calc(min(700px,58vw)+3rem)] lg:right-[calc(min(780px,58vw)+3rem)]'
                : 'right-4 sm:right-[calc(min(400px,52vw)+3rem)]'
              : 'right-4 sm:right-12'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Mobile / Tablet Thumb-Zone Pane Switcher (hidden outside Forge Calculator) */}
      {workspaceMode === 'forge' && !wizardOpen && !isFullWidthForgeTab && (
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-sm pb-safe">
        <div className="grid grid-cols-[1fr_1fr_auto] items-stretch h-13">
          <button
            type="button"
            onClick={() => switchMobilePane('params')}
            className={`flex items-center justify-center gap-2 text-xs font-semibold border-r border-[var(--border-line)] transition-colors cursor-pointer touch-manipulation ${
              mobilePane === 'params'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-main)]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Parameters</span>
          </button>

          <button
            type="button"
            onClick={() => switchMobilePane('results')}
            className={`flex flex-col items-center justify-center px-2 border-r border-[var(--border-line)] transition-colors cursor-pointer touch-manipulation min-w-0 ${
              mobilePane === 'results'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                : 'text-[var(--ink-main)]'
            }`}
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold leading-tight">
              <Table2 className="w-3.5 h-3.5 shrink-0" />
              <span>Results{warningCount > 0 ? ` (${warningCount}!)` : ''}</span>
            </span>
            <span
              className={`text-[10px] font-mono-num truncate max-w-full leading-tight ${
                mobilePane === 'results' ? 'opacity-85' : 'text-[var(--ink-muted)]'
              }`}
            >
              {mobileSummaryChip}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openForgeCopyModal()}
            aria-label="Open Copy and Export options"
            className="px-4 flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--accent)] active:bg-[var(--bg-hover)] cursor-pointer touch-manipulation whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            <span>Copy</span>
          </button>
        </div>
      </div>
      )}
      <ForgeCopyModal
        open={forgeCopyModalOpen}
        onClose={() => setForgeCopyModalOpen(false)}
        title={currentBuildMeta.title || displayResult?.title || 'Forge Specification'}
        options={forgeCopyOptions}
        selectedOptionId={forgeCopyOptionId}
        onSelectOptionId={setForgeCopyOptionId}
        onNotify={showToast}
      />
      {cloudSyncConflict && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Newer Cloud Save Found on Another Device"
          className="fixed inset-0 z-[95] bg-black/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          {...backdropDismissProps(() => setCloudSyncConflict(null))}
        >
          <div
            className="w-full max-w-lg rounded-md border border-[var(--border)] bg-[var(--bg-card)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[var(--border)] bg-amber-500/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="text-sm font-bold text-[var(--ink)] truncate">
                  Newer Cloud Save Found on Another Device
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCloudSyncConflict(null)}
                aria-label="Close sync conflict dialog"
                className="p-1 rounded text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs text-[var(--ink)]">
              <p className="leading-relaxed">
                <strong className="font-semibold">&ldquo;{cloudSyncConflict.localName}&rdquo;</strong> was updated
                in the Cloud from another device at{' '}
                <strong className="font-mono-num">
                  {new Date(cloudSyncConflict.cloudRecord.updatedAtMs).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </strong>
                . Saving this device&rsquo;s older copy right now would overwrite and roll back those changes.
              </p>
              <p className="text-[var(--ink-muted)] leading-relaxed">
                Choose whether to pull the newer cloud version, keep both by saving this device&rsquo;s edits as a
                separate copy, or overwrite the cloud anyway.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const conflict = cloudSyncConflict;
                    setCloudSyncConflict(null);
                    if (conflict.system === 'corps') {
                      setCloudChars((prev) =>
                        prev.some((c) => c.id === conflict.cloudRecord.id)
                          ? prev.map((c) => (c.id === conflict.cloudRecord.id ? conflict.cloudRecord : c))
                          : [conflict.cloudRecord, ...prev]
                      );
                      applyCloudCorpsRecordToTab(
                        conflict.tabId,
                        conflict.cloudRecord,
                        `Loaded newer cloud save for "${conflict.cloudRecord.name}".`
                      );
                    } else {
                      const stRec = toSpaceTimeRecordFromCloud(conflict.cloudRecord);
                      setCloudSpaceTimeChars((prev) =>
                        prev.some((c) => c.id === stRec.id)
                          ? prev.map((c) => (c.id === stRec.id ? stRec : c))
                          : [stRec, ...prev]
                      );
                      applyCloudSpaceTimeRecordToTab(
                        conflict.tabId,
                        stRec,
                        `Loaded newer cloud save for "${stRec.name}".`
                      );
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[var(--accent)] text-white font-semibold hover:opacity-90 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Load Newer Cloud Version (Recommended)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const conflict = cloudSyncConflict;
                    setCloudSyncConflict(null);
                    if (conflict.system === 'corps') {
                      void handleSaveCharacter(conflict.tabId, 'cloud', true, true);
                    } else if (conflict.pendingSpaceTimeChar) {
                      void handleSaveSpaceTimeToCloud(conflict.pendingSpaceTimeChar, {
                        saveAsNew: true,
                        forceOverwrite: true,
                        targetTabId: conflict.tabId,
                      });
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink)] font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save This Device&rsquo;s Edits as a New Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const conflict = cloudSyncConflict;
                    setCloudSyncConflict(null);
                    if (conflict.system === 'corps') {
                      void handleSaveCharacter(conflict.tabId, 'cloud', false, true);
                    } else if (conflict.pendingSpaceTimeChar) {
                      void handleSaveSpaceTimeToCloud(conflict.pendingSpaceTimeChar, {
                        forceOverwrite: true,
                        targetTabId: conflict.tabId,
                      });
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 font-semibold hover:bg-red-500/20 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Overwrite Cloud Anyway
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}

/* ---------- Tab Forms ---------- */

const ConventionalForm: React.FC<{
  v: ConventionalInput;
  setV: React.Dispatch<React.SetStateAction<ConventionalInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof ConventionalInput>(k: K, val: ConventionalInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Cartridge & Ballistics" />
      <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <NumField label="Bore diameter (mm)" value={v.d} onChange={(x) => upd('d', x)} step={0.1} min={2} />
      <SelField label="Bullet l/w ratio" value={v.lw} options={LW_OPTS} onChange={(x) => upd('lw', +x)} />
      <SelField
        label="Projectile specific gravity"
        value={v.sg}
        options={[
          [1, '1 (plastic / rubber)'],
          [3, '3 (aluminum / ceramic)'],
          [7, '7 (iron / steel)'],
          [11, '11 (lead)'],
          [19, '19 (tungsten / DU)'],
        ]}
        onChange={(x) => upd('sg', +x)}
      />
      <SelField
        label="Propellant / casing type"
        value={v.ammo}
        options={[
          ['cased', 'Cased (TL4+)'],
          ['disp', 'Disposable casing (TL4+)'],
          ['caseless', 'Caseless (TL10+)'],
          ['loose', 'Loose powder (TL1+)'],
          ['binary', 'Binary liquid (TL11+)'],
          ['air', 'Compressed air (TL6+)'],
        ]}
        onChange={(x) => upd('ammo', x)}
      />
      <NumField label="Propellant mass (g)" value={v.pm} onChange={(x) => upd('pm', x)} step={0.05} min={0} />
      <NumField label="Target DV (0 = use powder)" value={v.tdv} onChange={(x) => upd('tdv', x)} min={0} />
      <SelField
        label="Special ammo"
        value={v.sp}
        options={Object.entries(SPEC).map(([k, val]) => [k, val[3]])}
        onChange={(x) => upd('sp', x)}
      />
      <SelField label="Overpressure load" value={v.overp} options={OVERP_OPTS} onChange={(x) => upd('overp', +x)} />

      <GroupHeader title="Action, Barrel & Feed" />
      <SelField label="Action" value={v.act} options={ACT_OPTS} onChange={(x) => upd('act', x)} />
      <SelField label="Ignition system" value={v.ign} options={IGNITION_OPTS} onChange={(x) => upd('ign', x)} />
      <NumField
        label="Barrel length mod (%)"
        value={v.blPct}
        onChange={(x) => setV((prev) => ({ ...prev, blPct: x, bl: 0 }))}
        step={5}
        min={-90}
        max={300}
      />
      <NumField
        label="Barrel exact cm (0 = use %)"
        value={v.bl}
        onChange={(x) => upd('bl', x)}
        step={1}
        min={0}
      />
      <SelField
        label="Magazine / feed"
        value={v.mag}
        options={[
          ['none', 'None (single load)'],
          ['I', 'Internal'],
          ['C', 'Detachable clip'],
          ['E', 'External belt/mag'],
          ['R', 'Revolver cylinder'],
        ]}
        onChange={(x) => upd('mag', x)}
      />
      <NumField label="Rounds in magazine" value={v.rds} onChange={(x) => upd('rds', x)} min={0} />
      <SelField label="Weapon class" value={v.sz} options={SZ_OPTS} onChange={(x) => upd('sz', +x)} />
      <SelField
        label="Mount"
        value={v.mt}
        options={MNT.map((m, i) => [i, m[1]])}
        onChange={(x) => upd('mt', +x)}
      />
      <CheckField label="Bullpup (saves 30cm, shouldered)" checked={v.bpup} onChange={(x) => upd('bpup', x)} />
      <CheckField label="Stockless / folded stock" checked={v.noStk} onChange={(x) => upd('noStk', x)} />
      <CheckField label="Folding / collapsible stock" checked={Boolean(v.foldStk)} onChange={(x) => upd('foldStk', x)} />
      <CheckField label="Heavy / quick-change barrel" checked={Boolean(v.heavyBbl)} onChange={(x) => upd('heavyBbl', x)} />
      <CheckField label="Smoothbore barrel" checked={v.smth} onChange={(x) => upd('smth', x)} />

      <CollapsibleGroup title="Quality, Reliability & Barrels" defaultOpen={true}>
        <SelField
          label="Mass / cost trade"
          value={v.ml}
          options={MLV.map((m, i) => [i, m[2]])}
          onChange={(x) => upd('ml', +x)}
        />
        <SelField
          label="Inherent Accuracy / cost"
          value={v.il}
          options={ILV.map((m, i) => [i, m[2]])}
          onChange={(x) => upd('il', +x)}
        />
        <SelField
          label="Autofire ROF used"
          value={v.rofs}
          options={[
            [0, 'Normal / <60% ROF'],
            [1, '60–79% Max ROF (+1)'],
            [2, '80–99% Max ROF (+2)'],
            [3, '100% Max ROF (+3)'],
          ]}
          onChange={(x) => upd('rofs', +x)}
        />
        <SelField
          label="Disposable level (3G3 p.29)"
          value={v.dispLvl}
          options={DISPOSABLE_OPTS}
          onChange={(x) => upd('dispLvl', +x)}
        />
        <NumField label="User STR (recoil)" value={v.str} onChange={(x) => upd('str', x)} min={1} />
        <NumField label="Barrels (nb > 1: −1 IA)" value={v.nb} onChange={(x) => upd('nb', x)} min={1} />
        <NumField label="Extra ammo feeds" value={v.feeds} onChange={(x) => upd('feeds', x)} min={1} />
        <NumField label="Energy-enhance extra J" value={v.ee} onChange={(x) => upd('ee', x)} min={0} />
        <NumField label="Reliability row shift (±)" value={v.rs} onChange={(x) => upd('rs', x)} min={-3} max={5} />
        <CheckField label="Low-tech reliability floor (3G3 p.27)" checked={v.lowTechRel} onChange={(x) => upd('lowTechRel', x)} />
        <CheckField label="Auto on SA receiver (+1 row)" checked={v.ats} onChange={(x) => upd('ats', x)} />
        <CheckField label="Recoilless rifle" checked={v.rl} onChange={(x) => upd('rl', x)} />
        <CheckField label="Gyrostabilized (TL9+)" checked={v.gyro} onChange={(x) => upd('gyro', x)} />
        <CheckField label="Multi-caliber (+10% Cr)" checked={v.mcal} onChange={(x) => upd('mcal', x)} />
      </CollapsibleGroup>

      <CollapsibleGroup title="Sights, Suppressors & More Guns! Enhancements">
        <SelField
          label="Telescopic sight"
          value={v.sc}
          options={[
            [0, 'None'],
            [50, 'Low (50 Cr)'],
            [100, 'Medium (100 Cr)'],
            [200, 'High (200 Cr)'],
          ]}
          onChange={(x) => upd('sc', +x)}
        />
        <SelField
          label="Vision / NV / Thermal sight"
          value={v.vision}
          options={VISION_OPTS.map((o) => [o[0], o[1]])}
          onChange={(x) => upd('vision', +x)}
        />
        <SelField
          label="Suppressor / silencer"
          value={v.supp}
          options={[
            [0, 'None'],
            [1, 'Detachable (+250 Cr)'],
            [2, 'Integral (+500 Cr)'],
          ]}
          onChange={(x) => upd('supp', +x)}
        />
        <CheckField label="Laser sight (TL8+, +250 Cr)" checked={v.ls} onChange={(x) => upd('ls', x)} />
        <CheckField label="Tritium night sights (TL8+, +75 Cr)" checked={v.nightSights} onChange={(x) => upd('nightSights', x)} />
        <CheckField label="Aiming light (TL8+, +100 Cr)" checked={v.aimLight} onChange={(x) => upd('aimLight', x)} />
        <CheckField label="Muzzle brake / compensator" checked={v.mbrake} onChange={(x) => upd('mbrake', x)} />
        <CheckField label="Folding bipod (+400g)" checked={v.bipod} onChange={(x) => upd('bipod', x)} />
        <CheckField label="Smartgun / HUD link (TL11+)" checked={Boolean(v.smartgun)} onChange={(x) => upd('smartgun', x)} />
        <CheckField label="Heat sensor / thermal lock (TL11+, More Guns! p.10)" checked={Boolean(v.heatSensor)} onChange={(x) => upd('heatSensor', x)} />
        <SelField
          label="Future goodies (More Guns! pp. 10–11)"
          value={v.futureGoodie || 'none'}
          options={FUTURE_GOODIE_OPTS.map((o) => [o[0], o[1]])}
          onChange={(x) => upd('futureGoodie', x as ConventionalInput['futureGoodie'])}
        />
        <SelField
          label="Extended magazine (More Guns! p. 10)"
          value={v.extClip || 'none'}
          options={EXT_CLIP_OPTS.map((o) => [o[0], o[1]])}
          onChange={(x) => upd('extClip', x as ConventionalInput['extClip'])}
        />
        <CheckField label="Tracer mix (TL8+, autofire walk-on, +15% ammo Cr)" checked={Boolean(v.tracer)} onChange={(x) => upd('tracer', x)} />
        <SelField
          label="Underbarrel attachment"
          value={v.underbarrel || 'none'}
          options={UNDERBARREL_OPTS.map((u) => [u[0], u[1]])}
          onChange={(x) => upd('underbarrel', x as ConventionalInput['underbarrel'])}
        />
        <CheckField label="Custom gunsmithing (+20% Cr, −1 rel)" checked={v.gunsmith} onChange={(x) => upd('gunsmith', x)} />
        <CheckField label="Aftermarket bullpup (+40% Cr)" checked={v.afterBullpup} onChange={(x) => upd('afterBullpup', x)} />
      </CollapsibleGroup>

      <CollapsibleGroup title="Optional Manual Modifiers">
        <NumField label="CORPS Range Mod bonus (±)" value={v.rmBonus} onChange={(x) => upd('rmBonus', x)} step={1} />
        <NumField label="CORPS Size modifier (±)" value={v.sizeMod} onChange={(x) => upd('sizeMod', x)} step={1} />
        <NumField label="Custom cost multiplier (×)" value={v.costMult} onChange={(x) => upd('costMult', x)} step={0.1} min={0.1} />
      </CollapsibleGroup>
    </div>
  );
};

const EnergyForm: React.FC<{
  v: EnergyInput;
  setV: React.Dispatch<React.SetStateAction<EnergyInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof EnergyInput>(k: K, val: EnergyInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Core Emitter / Accelerator" />
      <SelField
        label="Weapon type"
        value={v.kind}
        options={[
          ['laser', 'Laser (TL8+)'],
          ['pb', 'Particle Beam (TL12+)'],
          ['maser', 'Maser (TL12+)'],
          ['plasma', 'Plasma Bolt / Beam (TL13+)'],
          ['rail', 'Railgun (TL8+)'],
        ]}
        onChange={(x) => upd('kind', x as EnergyInput['kind'])}
      />
      <NumField label="Tech Level" value={v.tl} onChange={(x) => upd('tl', x)} min={8} max={19} />
      <NumField label="Beam / projectile energy (J)" value={v.e} onChange={(x) => upd('e', x)} step={50} min={1} />
      <NumField label="Beam / bore mm (0 = min)" value={v.bd} onChange={(x) => upd('bd', x)} step={0.5} min={0} />
      <SelField
        label="Environment"
        value={v.env}
        options={[
          [0, 'Atmosphere'],
          [1, 'Vacuum'],
        ]}
        onChange={(x) => upd('env', +x)}
      />

      <GroupHeader title="Power & Configuration" />
      <NumField label="Shots in magazine" value={v.shots} onChange={(x) => upd('shots', x)} min={1} />
      <SelField
        label="Power pack / magazine"
        value={v.mag}
        options={[
          [0, 'Internal'],
          [1, 'Detachable'],
          [2, 'External'],
        ]}
        onChange={(x) => upd('mag', +x)}
      />
      <SelField label="Action" value={v.act} options={ACT_OPTS} onChange={(x) => upd('act', x)} />
      <SelField label="Weapon class" value={v.sz} options={SZ_OPTS} onChange={(x) => upd('sz', +x)} />
      <SelField label="Mount" value={v.mt} options={MNT.map((m, i) => [i, m[1]])} onChange={(x) => upd('mt', +x)} />
      <NumField label="Barrels / emitters (nb)" value={v.nb} onChange={(x) => upd('nb', x)} min={1} max={10} />
      <NumField label="Folds / take-down (0–3)" value={v.fold} onChange={(x) => upd('fold', x)} min={0} max={3} />
      <NumField label="Tube / barrel length mod (%)" value={v.lenPct} onChange={(x) => upd('lenPct', x)} step={5} min={-50} max={150} />
      <CheckField label="Bullpup (saves 30cm)" checked={v.bpup} onChange={(x) => upd('bpup', x)} />
      <CheckField label="Stockless / folded stock" checked={v.noStk} onChange={(x) => upd('noStk', x)} />
      <CheckField label="Folding / collapsible stock" checked={Boolean(v.foldStk)} onChange={(x) => upd('foldStk', x)} />
      {v.kind !== 'rail' && (
        <CheckField label="Continuous beam (×100 power)" checked={v.cont} onChange={(x) => upd('cont', x)} />
      )}
      {v.kind === 'laser' && (
        <>
          <CheckField label="Chemical laser" checked={v.chem} onChange={(x) => upd('chem', x)} />
          <CheckField label="Focusing optics (3G3 p. 42, ½ beam dia)" checked={Boolean(v.focusing)} onChange={(x) => upd('focusing', x)} />
          <CheckField label="Semiconductor laser array (TL11+, 3G3 p. 43)" checked={Boolean(v.semicond)} onChange={(x) => upd('semicond', x)} />
          <SelField
            label="Freq. bands (laser TL12+)"
            value={v.vfreq}
            options={[
              [0, 'Single'],
              [1, '2 bands (×1.5)'],
              [2, '3 bands (×2.0)'],
            ]}
            onChange={(x) => upd('vfreq', +x)}
          />
        </>
      )}
      {(v.kind === 'laser' || v.kind === 'pb') && (
        <CheckField label="Stunner mode (+10% mass/cost)" checked={v.stun} onChange={(x) => upd('stun', x)} />
      )}
      <CheckField label="Rechargeable battery (3G3 p. 41, ×4 mass, ×2 bat Cr)" checked={Boolean(v.rechgBat)} onChange={(x) => upd('rechgBat', x)} />
      <CheckField label="Adjustable output" checked={v.adj} onChange={(x) => upd('adj', x)} />
      <CheckField label="Gyrostabilized (TL9+)" checked={v.gyro} onChange={(x) => upd('gyro', x)} />
      <CheckField label="Show max solar panel" checked={v.solar} onChange={(x) => upd('solar', x)} />

      {(v.kind === 'rail' || v.kind === 'plasma') && (
        <>
          <GroupHeader title={v.kind === 'rail' ? 'Railgun Projectile & Recoil' : 'Plasma Recoil'} />
          {v.kind === 'rail' && (
            <>
              <SelField label="Projectile l/w" value={v.lw} options={LW_OPTS} onChange={(x) => upd('lw', +x)} />
              <SelField
                label="Projectile sg"
                value={v.sg}
                options={[
                  [1, '1'],
                  [3, '3'],
                  [7, '7 (steel)'],
                  [11, '11 (lead)'],
                  [19, '19 (tungsten / DU)'],
                ]}
                onChange={(x) => upd('sg', +x)}
              />
              <SelField
                label="Railgun ammo type"
                value={v.rsp}
                options={[
                  [0, 'Standard'],
                  [1, 'Inert AP (×2)'],
                  [2, 'Tungsten AP (×3)'],
                  [3, 'DU AP (×4)'],
                ]}
                onChange={(x) => upd('rsp', +x)}
              />
              <CheckField label="Large-bore railgun mass exp (3G3 p. 64)" checked={Boolean(v.largeBore)} onChange={(x) => upd('largeBore', x)} />
              <CheckField label="Coilgun / Gauss (3G3 p. 64, ×4 ammo Cr, silent)" checked={Boolean(v.coilgun)} onChange={(x) => upd('coilgun', x)} />
            </>
          )}
          <NumField label="User STR (recoil)" value={v.str} onChange={(x) => upd('str', x)} min={1} />
        </>
      )}

      <CollapsibleGroup title="Quality & Optional Modifiers" defaultOpen={true}>
        <SelField label="Mass / cost" value={v.ml} options={MLV.map((m, i) => [i, m[2]])} onChange={(x) => upd('ml', +x)} />
        <SelField label="IA / cost" value={v.il} options={ILV.map((m, i) => [i, m[2]])} onChange={(x) => upd('il', +x)} />
        <SelField
          label="Disposable level (3G3 p.29)"
          value={v.dispLvl || 0}
          options={DISPOSABLE_OPTS}
          onChange={(x) => upd('dispLvl', +x)}
        />
        <NumField label="Reliability row shift (±)" value={v.rs || 0} onChange={(x) => upd('rs', x)} min={-3} max={5} />
        <NumField label="CORPS Range Mod bonus (±)" value={v.rmBonus} onChange={(x) => upd('rmBonus', x)} step={1} />
        <NumField label="CORPS Size modifier (±)" value={v.sizeMod} onChange={(x) => upd('sizeMod', x)} step={1} />
        <NumField label="Custom cost multiplier (×)" value={v.costMult} onChange={(x) => upd('costMult', x)} step={0.1} min={0.1} />
      </CollapsibleGroup>

      <CollapsibleGroup title="Sights & More Guns! Enhancements">
        <SelField
          label="Telescopic sight"
          value={v.sc || 0}
          options={[
            [0, 'None'],
            [50, 'Low (50 Cr)'],
            [100, 'Medium (100 Cr)'],
            [200, 'High (200 Cr)'],
          ]}
          onChange={(x) => upd('sc', +x)}
        />
        <SelField
          label="Vision / NV / Thermal sight"
          value={v.vision || 0}
          options={VISION_OPTS.map((o) => [o[0], o[1]])}
          onChange={(x) => upd('vision', +x)}
        />
        <CheckField label="Laser sight (TL8+, +250 Cr)" checked={Boolean(v.ls)} onChange={(x) => upd('ls', x)} />
        <CheckField label="Tritium night sights (TL8+, +75 Cr)" checked={Boolean(v.nightSights)} onChange={(x) => upd('nightSights', x)} />
        <CheckField label="Aiming light (TL8+, +100 Cr)" checked={Boolean(v.aimLight)} onChange={(x) => upd('aimLight', x)} />
        <CheckField label="Folding bipod (+400g)" checked={Boolean(v.bipod)} onChange={(x) => upd('bipod', x)} />
        <CheckField label="Smartgun / HUD link (TL11+)" checked={Boolean(v.smartgun)} onChange={(x) => upd('smartgun', x)} />
        <CheckField label="Heat sensor / thermal lock (TL11+, More Guns! p.10)" checked={Boolean(v.heatSensor)} onChange={(x) => upd('heatSensor', x)} />
        <SelField
          label="Future goodies (More Guns! pp. 10–11)"
          value={v.futureGoodie || 'none'}
          options={FUTURE_GOODIE_OPTS.map((o) => [o[0], o[1]])}
          onChange={(x) => upd('futureGoodie', x as EnergyInput['futureGoodie'])}
        />
        <CheckField label="Custom gunsmithing (+20% Cr, −1 rel)" checked={Boolean(v.gunsmith)} onChange={(x) => upd('gunsmith', x)} />
      </CollapsibleGroup>
    </div>
  );
};

const MeleeForm: React.FC<{
  v: MeleeInput;
  setV: React.Dispatch<React.SetStateAction<MeleeInput>>;
  corpsStr?: number;
  spaceTimeStr?: number;
}> = ({ v, setV, corpsStr = 5, spaceTimeStr = 10 }) => {
  const upd = <K extends keyof MeleeInput>(k: K, val: MeleeInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const lim = [8, 10, 12, 10, 8][v.k1] || 8;
  const loc = Math.max(1, Math.ceil((v.len || 0) / 15));
  const mx = (v.m || 0) * loc;
  const isBaseOneH = mx < lim;
  const strSystem: 'corps' | 'spacetime' = v.strSystem === 'spacetime' ? 'spacetime' : 'corps';
  const normStr = strSystem === 'spacetime' ? 10 : 5;
  const checkStr = Math.max(1, Math.round(v.str ?? normStr));
  const strLimit = lim * Math.pow(checkStr / normStr, 2);
  const reqStr1H = Math.max(1, Math.ceil(normStr * Math.sqrt(Math.max(0.01, mx) / lim)));
  const oneHUnlocked = !isBaseOneH && checkStr > normStr && mx < strLimit;
  const weakRequires2H = isBaseOneH && mx >= strLimit;
  const isAllHaftChecked = v.allHaftAv !== undefined ? Boolean(v.allHaftAv) : v.k1 === 1;

  return (
    <div>
      <GroupHeader title="Dimensions & Attack Profile" />
      <NumField label="Tech Level" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
      <NumField label="Overall length (cm)" value={v.len} onChange={(x) => upd('len', x)} min={5} />
      <NumField label="Mass (kg)" value={v.m} onChange={(x) => upd('m', x)} step={0.1} min={0.1} />
      <SelField
        label="Primary attack"
        value={v.k1}
        options={KO_OPTS}
        onChange={(x) => {
          const nextK1 = +x;
          setV((prev) => ({
            ...prev,
            k1: nextK1,
            allHaftAv: nextK1 === 1 ? true : prev.k1 === 1 ? false : prev.allHaftAv,
          }));
        }}
      />
      <SelField
        label="Primary damage type"
        value={v.dmgType1 || 'auto'}
        options={[
          ['auto', 'Auto (from attack profile)'],
          ['cut', 'Cut (×20 Init)'],
          ['puncture', 'Puncture / Thrust (×10 Init)'],
          ['blunt', 'Blunt (×20 Init)'],
          ['entangle', 'Entangle (×20 Init)'],
        ]}
        onChange={(x) => upd('dmgType1', x as MeleeDamageModeType)}
      />
      <SelField
        label="Secondary attack"
        value={v.k2}
        options={[[-1, 'None'], ...KO_OPTS]}
        onChange={(x) => upd('k2', +x)}
      />
      {v.k2 >= 0 && (
        <SelField
          label="Secondary damage type"
          value={v.dmgType2 || 'auto'}
          options={[
            ['auto', 'Auto (from secondary profile)'],
            ['cut', 'Cut (×20 Init)'],
            ['puncture', 'Puncture / Thrust (×10 Init)'],
            ['blunt', 'Blunt (×20 Init)'],
            ['entangle', 'Entangle (×20 Init)'],
          ]}
          onChange={(x) => upd('dmgType2', x as MeleeDamageModeType)}
        />
      )}
      <SelField
        label="Balance / mass concentration"
        value={v.conc}
        options={[
          [0, 'Handle (+0 Init)'],
          [1, 'Even (−1 Init)'],
          [2, 'Toward end (−2 Init)'],
          [3, 'Very end (−3 Init)'],
        ]}
        onChange={(x) => upd('conc', +x)}
      />
      <SelField
        label="Quality / IA"
        value={v.qual}
        options={[
          [0, 'Tool / cheap (IA 0)'],
          [1, 'Standard (IA +1)'],
          [2, 'Fine ×4 cost (IA +2)'],
        ]}
        onChange={(x) => upd('qual', +x)}
      />
      <NumField label="TL cost diff (−4 to +3)" value={v.tld} onChange={(x) => upd('tld', x)} />

      {/* Character STR 1H / 2H Check */}
      <div className="my-2 p-2.5 border border-[var(--border-line)] bg-[var(--bg-well)] space-y-1.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-semibold text-[var(--ink-main)]">
            Base: {isBaseOneH ? '1H (Normal)' : '2H (Normal)'}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setV((prev) => ({ ...prev, strSystem: 'corps', str: corpsStr }))}
              className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                strSystem === 'corps'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
            >
              CORPS STR ({corpsStr})
            </button>
            <button
              type="button"
              onClick={() => setV((prev) => ({ ...prev, strSystem: 'spacetime', str: spaceTimeStr }))}
              className={`px-1.5 py-0.5 text-[10px] border cursor-pointer ${
                strSystem === 'spacetime'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'border-[var(--border-line)] bg-[var(--bg-surface)] text-[var(--ink-muted)]'
              }`}
            >
              ST/TL STR ({spaceTimeStr})
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[var(--ink-muted)] shrink-0">
            Test {strSystem === 'spacetime' ? 'ST/TL' : 'CORPS'} STR:
          </span>
          <CompactNumInput
            min={1}
            value={checkStr}
            onChange={(x) => upd('str', x)}
            className="w-16 px-1.5 py-1 font-mono-num bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
          />
          <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
            Locs {loc} · M×L {mx.toFixed(1)} · Lim {strLimit.toFixed(1)}
          </span>
        </div>
        {!isBaseOneH ? (
          oneHUnlocked ? (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[var(--ok)]">
                1H Unlocked at STR {checkStr} (limit {strLimit.toFixed(1)})
              </div>
              <CheckField
                label="Wield 1-Handed (unlocked by character STR)"
                checked={Boolean(v.useOneHanded)}
                onChange={(x) => upd('useOneHanded', x)}
              />
            </div>
          ) : (
            <div className="text-[11px] text-[var(--ink-muted)]">
              <strong>2H Only</strong> — Requires {strSystem === 'spacetime' ? 'SpaceTime' : 'CORPS'} STR {reqStr1H} for 1-handed use.
            </div>
          )
        ) : weakRequires2H ? (
          <div className="text-[11px] font-semibold text-[var(--danger)]">
            Requires 2H for STR {checkStr} (Needs STR {reqStr1H} for 1-handed use)
          </div>
        ) : (
          <CheckField
            label="Wield 1H weapon two-handed (×1.5 3G3 DV, +1 3G3 Init)"
            checked={Boolean(v.useTwoHanded)}
            onChange={(x) => upd('useTwoHanded', x)}
          />
        )}
      </div>

      <SelField
        label="Energy-enhanced"
        value={v.en}
        options={[
          [0, 'None'],
          [1, 'Stun charge (×4 Cr)'],
          [2, 'Vibroblade (AP ½ AV, ×4 Cr)'],
          [3, 'Monofilament Edge (TL13+, AP ½ AV, ×8 Cr)'],
          [4, 'Thermal / Plasma Edge (TL14+, ×10 Cr)'],
        ]}
        onChange={(x) => upd('en', +x)}
      />
      <CheckField
        label="All-haft / Improvised AV (×0.25, 3G3 pp. 67/79/82)"
        checked={isAllHaftChecked}
        onChange={(x) => upd('allHaftAv', x)}
      />
      <CheckField label="Balanced for throwing" checked={Boolean(v.thrown)} onChange={(x) => upd('thrown', x)} />
      <CheckField label="Optional Defensive Guard (+1 Parry)" checked={Boolean(v.parry)} onChange={(x) => upd('parry', x)} />
      <CheckField label="Mostly wood (+2 CORPS Size)" checked={v.wood} onChange={(x) => upd('wood', x)} />
      <NumField label="AV ↔ BP trade (±, 3G3 p. 67)" value={v.avBpTrade ?? 0} onChange={(x) => upd('avBpTrade', x)} step={1} />
    </div>
  );
};

const SpecialForm: React.FC<{
  v: SpecialInput;
  setV: React.Dispatch<React.SetStateAction<SpecialInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof SpecialInput>(k: K, val: SpecialInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  return (
    <div>
      <GroupHeader title="Munition / System Mode" />
      <SelField
        label="Mode"
        value={v.mode}
        options={[
          ['sg', 'Shotgun / multi-projectile'],
          ['sb', 'Discarding sabot'],
          ['hp', 'Payload: HE / shaped / frag / gas'],
          ['gd', 'Guided weapon (TL9+)'],
          ['rk', 'Rocket / Torpedo'],
          ['ar', 'Archaic: Bow / Crossbow / Siege'],
        ]}
        onChange={(x) => upd('mode', x as SpecialInput['mode'])}
      />
      <NumField label="Tech Level" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />

      {(v.mode === 'sg' || v.mode === 'sb') && (
        <>
          <GroupHeader title="Barrel & Slug Baseline" />
          <NumField label="Slug muzzle energy (J)" value={v.se} onChange={(x) => upd('se', x)} step={100} min={1} />
          <NumField label="Bore diameter (mm)" value={v.bo} onChange={(x) => upd('bo', x)} step={0.5} min={2} />
          <SelField label="Slug l/w" value={v.slw} options={LW_OPTS} onChange={(x) => upd('slw', +x)} />
          <NumField label="Pellet / penetrator dia (mm)" value={v.pd} onChange={(x) => upd('pd', x)} step={0.5} min={0.5} />
        </>
      )}
      {v.mode === 'sg' && (
        <>
          <SelField
            label="Pellet type"
            value={v.pt}
            options={[
              [0, 'Lead sphere (sg 11)'],
              [1, 'Steel sphere (sg 7)'],
              [2, 'Steel flechette 10:1'],
            ]}
            onChange={(x) => upd('pt', +x)}
          />
          <SelField
            label="Shotgun choke"
            value={v.sgChoke ?? 0}
            options={[
              [0, 'Cylinder / Open (×1.0 spread)'],
              [1, 'Improved Cylinder (×1.25 range)'],
              [2, 'Modified Choke (×1.50 range)'],
              [3, 'Full Choke (×2.00 range)'],
            ]}
            onChange={(x) => upd('sgChoke', +x)}
          />
        </>
      )}
      {v.mode === 'sb' && (
        <SelField
          label="Penetrator sg"
          value={v.ps}
          options={[
            [7, 'Steel (sg 7)'],
            [11, 'Tungsten / DU (sg 11)'],
          ]}
          onChange={(x) => upd('ps', +x)}
        />
      )}
      {v.mode === 'hp' && (
        <>
          <GroupHeader title="Warhead Charge" />
          <SelField
            label="Payload type"
            value={v.pk}
            options={[
              [0, 'High Explosive (HE)'],
              [1, 'Shaped charge (HEAT)'],
              [2, 'HE + Fragmentation'],
              [3, 'Smoke / Gas'],
              [4, 'Incendiary / Thermite'],
              [5, 'EMP / E-Bomb (TL11+)'],
              [6, 'Self-Forging Warhead / EFP (TL11+, 3G3 p. 25)'],
            ]}
            onChange={(x) => upd('pk', +x)}
          />
          <NumField label="Filler volume (cc)" value={v.pv} onChange={(x) => upd('pv', x)} min={1} />
          <NumField label="Charge diameter (mm)" value={v.pvd} onChange={(x) => upd('pvd', x)} min={0} />
          {v.pk === 2 && (
            <>
              <NumField label="Fragment count" value={v.nf} onChange={(x) => upd('nf', x)} min={1} />
              <NumField label="Fragment diameter (mm)" value={v.fd} onChange={(x) => upd('fd', x)} step={0.5} min={0.5} />
            </>
          )}
        </>
      )}
      {v.mode === 'gd' && (
        <>
          <GroupHeader title="Guidance Package (TL9+)" />
          <NumField label="Guidance bonus (+2,+4…)" value={v.gb} onChange={(x) => upd('gb', x)} step={2} min={2} />
          <SelField
            label="Guidance type"
            value={v.gt}
            options={[
              [0, 'User-guided'],
              [1, 'Self-guided'],
              [2, 'Smart weapon'],
            ]}
            onChange={(x) => upd('gt', +x)}
          />
          <SelField
            label="Warhead fuze (3G3 p. 34)"
            value={v.gFuze || 'contact'}
            options={[
              ['contact', 'Contact Fuze (standard)'],
              ['proximity', 'Proximity Fuze (TL8+, airburst)'],
              ['time', 'Timed / Delay Fuze'],
            ]}
            onChange={(x) => upd('gFuze', x as SpecialInput['gFuze'])}
          />
          <NumField label="Control range (m)" value={v.gr} onChange={(x) => upd('gr', x)} step={100} min={50} />
          <NumField label="Weapon DV (for cost)" value={v.gdv} onChange={(x) => upd('gdv', x)} min={1} />
          <CheckField label="Smart: console" checked={v.gc} onChange={(x) => upd('gc', x)} />
          <CheckField label="Smart: tracking array" checked={v.gk} onChange={(x) => upd('gk', x)} />
        </>
      )}
      {v.mode === 'rk' && (
        <>
          <GroupHeader title="Rocket Motor & Body" />
          <NumField label="Rocket diameter (mm)" value={v.rd} onChange={(x) => upd('rd', x)} min={5} />
          <SelField label="Rocket l/w" value={v.rlw} options={LW_OPTS} onChange={(x) => upd('rlw', +x)} />
          <NumField label="Propellant (g)" value={v.rp} onChange={(x) => upd('rp', x)} min={1} />
          <NumField label="Payload / guidance (cc)" value={v.rw} onChange={(x) => upd('rw', x)} min={0} />
          <CheckField label="Torpedo / underwater (vel ÷50)" checked={v.rkTorp} onChange={(x) => upd('rkTorp', x)} />
          <CheckField label="Two-stage booster (+40% vel)" checked={v.rkTwoStage} onChange={(x) => upd('rkTwoStage', x)} />
          <CheckField label="Illumination flare / parachute" checked={v.rkFlare} onChange={(x) => upd('rkFlare', x)} />
        </>
      )}
      {v.mode === 'ar' && (
        <>
          <GroupHeader title="Archaic Projectile (3G3 p. 37)" />
          <SelField
            label="Launcher type"
            value={v.arType}
            options={ARCHAIC_OPTS.map((a) => [a[0], a[1]])}
            onChange={(x) => upd('arType', +x)}
          />
          <NumField label="Draw / counterweight (kg)" value={v.arDrawKg} onChange={(x) => upd('arDrawKg', x)} step={5} min={1} />
          <SelField
            label="Loading mechanism"
            value={v.arAct}
            options={[
              ['SS', 'Single Shot (hand/windlass)'],
              ['B', 'Repeating / Magazine (B)'],
              ['LA', 'Lever Repeating (LA)'],
            ]}
            onChange={(x) => upd('arAct', x)}
          />
          <SelField
            label="Arrowhead / point type"
            value={v.arHead ?? 0}
            options={[
              [0, 'Standard / Field point'],
              [1, 'Bodkin AP (×1.5 vs AV, ×0.75 flesh)'],
              [2, 'Broadhead (×0.75 vs AV, ×1.5 flesh)'],
              [3, 'Blunt / Stun head'],
            ]}
            onChange={(x) => upd('arHead', +x)}
          />
          <SelField
            label="Siege / carriage mount (3G3 p. 37)"
            value={v.arMount || 'none'}
            options={[
              ['none', 'Hand-held / None'],
              ['fixed', 'Fixed Emplacement (+10% mass)'],
              ['moveable', 'Moveable / Pivot (+20% mass)'],
              ['wheeled', 'Wheeled Carriage (+30% mass)'],
            ]}
            onChange={(x) => upd('arMount', x as SpecialInput['arMount'])}
          />
          <NumField label="Loading crew (1–20)" value={v.arCrew ?? 1} onChange={(x) => upd('arCrew', x)} min={1} max={20} />
        </>
      )}
    </div>
  );
};

type VehFormSection = 'hull' | 'power' | 'drive' | 'armor' | 'rooms' | 'cargo' | 'all';

const VEH_FORM_SECTIONS: { id: VehFormSection; label: string }[] = [
  { id: 'hull', label: '1. Hull' },
  { id: 'power', label: '2. Power' },
  { id: 'drive', label: '3. Drive' },
  { id: 'armor', label: '4. Armor & Win' },
  { id: 'rooms', label: '5. Rooms & Crew' },
  { id: 'cargo', label: '6. Cargo & Sys' },
  { id: 'all', label: 'All' },
];

const VehicleForm: React.FC<{
  v: VehicleInput;
  setV: React.Dispatch<React.SetStateAction<VehicleInput>>;
}> = ({ v, setV }) => {
  const [section, setSection] = useState<VehFormSection>('hull');

  const upd = <K extends keyof VehicleInput>(k: K, val: VehicleInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const updVisual = <K extends keyof VehicleVisualConfig>(k: K, val: VehicleVisualConfig[K]) =>
    setV((prev) => ({
      ...prev,
      visualCfg: {
        ...(prev.visualCfg || DEFAULT_VEHICLE.visualCfg),
        [k]: val,
      },
    }));

  const addCustomRoom = (tpl?: Omit<CustomRoom, 'id' | 'qty'>) => {
    const newRoom: CustomRoom = {
      id: `rm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: tpl ? tpl.name : 'Custom Room',
      qty: 1,
      m3: tpl ? tpl.m3 : 8,
      kg: tpl ? tpl.kg : 200,
      cr: tpl ? tpl.cr : 2000,
      kw: tpl ? tpl.kw || 0 : 0.5,
      zone: tpl?.zone || 'mid',
    };
    setV((prev) => ({
      ...prev,
      customRooms: [...(prev.customRooms || []), newRoom],
    }));
  };

  const updateCustomRoom = (id: string, patch: Partial<CustomRoom>) => {
    setV((prev) => ({
      ...prev,
      customRooms: (prev.customRooms || []).map((rm) => (rm.id === id ? { ...rm, ...patch } : rm)),
    }));
  };

  const removeCustomRoom = (id: string) => {
    setV((prev) => ({
      ...prev,
      customRooms: (prev.customRooms || []).filter((rm) => rm.id !== id),
    }));
  };

  const isAirFixed =
    v.drive === 'air_prop' ||
    v.drive === 'jet' ||
    v.secondaryDrive === 'air_prop' ||
    v.secondaryDrive === 'jet';

  const show = (id: Exclude<VehFormSection, 'all'>) => section === 'all' || section === id;

  const visCfg = v.visualCfg || DEFAULT_VEHICLE.visualCfg;
  const customRooms = v.customRooms || [];

  return (
    <div>
      {/* Compact Sub-Section Tabs (Solid Square UI) */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 pb-3 mb-3 border-b border-[var(--border-line)]">
        {VEH_FORM_SECTIONS.map((s) => {
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`min-h-[36px] sm:min-h-0 px-2 py-1 text-[11px] font-medium border text-center cursor-pointer transition-colors touch-manipulation ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                  : 'border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)]'
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      {show('hull') && (
        <div>
          <GroupHeader title="1. Hull Shape & Geometry (VDS pp. 36, 138)" />
          <NumField label="Tech Level (1–19)" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />
          <SelField
            label="VDS Hull Shape (13 std)"
            value={v.shape}
            options={Object.values(VDS_SHAPES).map((s) => [s.key, s.name])}
            onChange={(x) => upd('shape', x as VdsShapeKey)}
          />
          <NumField label="Base hull length (m)" value={v.lengthM} onChange={(x) => upd('lengthM', x)} step={0.2} min={0.5} />
          <CheckField label="Transpose Width / Height (W ↔ D)" checked={v.transposeWD} onChange={(x) => upd('transposeWD', x)} />
          <NumField label="Width adjustment (%)" value={v.wPct} onChange={(x) => upd('wPct', x)} step={5} min={-65} max={200} />
          <NumField label="Height adjustment (%)" value={v.dPct} onChange={(x) => upd('dPct', x)} step={5} min={-65} max={200} />
          {(() => {
            const sh = VDS_SHAPES[v.shape] || VDS_SHAPES.box1;
            const wF = v.transposeWD ? sh.d : sh.w;
            const dF = v.transposeWD ? sh.w : sh.d;
            const bL = Math.max(0.5, v.lengthM || 4.5);
            const wM = bL * wF * Math.max(0.3, 1 + (v.wPct || 0) / 100);
            const dM = bL * dF * Math.max(0.3, 1 + (v.dPct || 0) / 100);
            const slp = SLOPE_OPTS.find((s) => s.id === v.slope);
            const extraL = v.slope > 0 && slp ? dM * slp.extraPerH : 0;
            return (
              <div className="text-[11px] text-[var(--ink-muted)] pb-1 font-mono-num">
                Base hull: {bL.toFixed(2)}m L × {wM.toFixed(2)}m W × {dM.toFixed(2)}m H
                {extraL > 0.005 ? ` · w/ ${v.slope}° slope: ${(bL + extraL).toFixed(2)}m (+${extraL.toFixed(2)}m)` : ''}
              </div>
            );
          })()}
          <SelField
            label="Streamlining"
            value={v.streamline}
            options={STREAMLINE_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('streamline', +x)}
          />
          <SelField
            label="Operating Medium"
            value={v.medium}
            options={MEDIUM_OPTS.map((m) => [m.id, m.label])}
            onChange={(x) => upd('medium', x as MediumKey)}
          />
          <SelField
            label="Turret / Superstructure"
            value={v.turret}
            options={TURRET_OPTS.map((t) => [t.id, t.label])}
            onChange={(x) => upd('turret', +x)}
          />
          <SelField
            label="Engine mount position (visual)"
            value={visCfg.enginePos}
            options={[
              ['rear', 'Rear / Stern Exhaust'],
              ['front', 'Front / Tractor Nose'],
              ['bottom', 'Belly / VTOL Down-Thrusters'],
              ['top', 'Dorsal / Spine Nacelles'],
              ['wings', 'Wing-Mounted Pods'],
            ]}
            onChange={(x) => updVisual('enginePos', x as VehicleVisualConfig['enginePos'])}
          />
        </div>
      )}

      {show('power') && (
        <div>
          <GroupHeader title="2. Power Plant & Fuel (VDS pp. 13–28)" />
          <NumField label="Power plant count (identical)" value={v.plantCount} onChange={(x) => upd('plantCount', x)} min={1} max={16} />
          <SelField
            label="Power plant tier"
            value={v.plantTier}
            options={PLANT_TIERS.map((p) => [p.id, p.label])}
            onChange={(x) => upd('plantTier', x as PlantTierKey)}
          />
          <SelField
            label="Special plant / energy"
            value={v.specialPlant}
            options={SPECIAL_PLANT_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => {
              const sp = x as SpecialPlantKey;
              setV((prev) => ({
                ...prev,
                specialPlant: sp,
                plantTier:
                  (sp === 'fission' || sp === 'fusion' || sp === 'antimatter') && prev.plantTier === 'biologic'
                    ? 'normal'
                    : prev.plantTier,
                fuelType:
                  sp === 'fission'
                    ? 'ext_dangerous'
                    : sp === 'fusion'
                      ? 'exotic'
                      : sp === 'antimatter'
                        ? 'suicidal'
                        : prev.fuelType,
              }));
            }}
          />
          {(v.specialPlant === 'sails' || v.specialPlant === 'solar' || v.specialPlant === 'solar_sail' || v.specialPlant === 'windmill') && (
            <NumField
              label={
                v.specialPlant === 'sails'
                  ? 'Sail area (m², 0=auto)'
                  : v.specialPlant === 'solar_sail'
                    ? 'Solar sail area (km², 0 = 1 km²)'
                    : v.specialPlant === 'windmill'
                      ? 'Windmill rotor swept area (m², 0=auto)'
                      : 'Solar collector (m², 0=top)'
              }
              value={v.sailOrSolarM2}
              onChange={(x) => upd('sailOrSolarM2', x)}
              step={v.specialPlant === 'solar_sail' ? 0.5 : 5}
              min={0}
            />
          )}
          {v.specialPlant === 'magic' && (
            <NumField
              label="Caster / Mana POW (VDS p. 22, POW² kW)"
              value={v.magicPow ?? 8}
              onChange={(x) => upd('magicPow', x)}
              min={1}
              max={100}
            />
          )}
          <SelField
            label="Fuel grade"
            value={v.fuelType}
            options={FUEL_TYPES.map((f) => [f.id, f.label])}
            onChange={(x) => upd('fuelType', x as FuelTypeKey)}
          />
          <NumField label="Engine output kW (0 = auto)" value={v.powerKw} onChange={(x) => upd('powerKw', x)} step={10} min={0} />
          <NumField
            label={v.drive === 'reaction' ? 'Reaction burn time (hours)' : 'Fuel endurance (hours)'}
            value={v.enduranceH}
            onChange={(x) => upd('enduranceH', x)}
            step={v.drive === 'reaction' ? 0.25 : 0.5}
            min={0}
          />
          <SelField
            label="Throttle profile"
            value={v.throttle}
            options={THROTTLE_OPTS.map((t) => [t.id, t.label])}
            onChange={(x) => upd('throttle', x as ThrottleKey)}
          />
          {v.drive === 'reaction' && (() => {
            const maxMult = reactionMaxFuelMult(Math.max(1, Math.round(v.tl || 10)));
            const usedMult = Math.max(1, Math.round(maxMult * Math.max(0.0001, Math.min(1, (v.reactThrottlePct || 100) / 100))));
            const pctFor = (target: number) => Math.max(0.0001, Math.min(100, Number(((target / maxMult) * 100).toFixed(4))));
            return (
              <div className="space-y-1">
                <NumField
                  label={`Rocket fuel mult % (×${usedMult.toLocaleString()} / ×${maxMult.toLocaleString()})`}
                  value={v.reactThrottlePct}
                  onChange={(x) => upd('reactThrottlePct', x)}
                  step={0.1}
                  min={0.0001}
                  max={100}
                />
                <div className="flex flex-wrap items-center justify-end gap-1 pt-0.5">
                  {[
                    { lbl: 'Ion ×60', pct: pctFor(60) },
                    { lbl: '×1,000', pct: pctFor(1000) },
                    { lbl: '5%', pct: 5 },
                    { lbl: '100%', pct: 100 },
                  ].map((opt) => (
                    <button
                      key={opt.lbl}
                      type="button"
                      onClick={() => upd('reactThrottlePct', opt.pct)}
                      className="border border-[var(--border-line)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      {opt.lbl}
                    </button>
                  ))}
                </div>
                {(v.specialPlant === 'fission' || v.specialPlant === 'fusion' || v.specialPlant === 'antimatter') && (
                  <NumField
                    label="Reaction mass dilution % H₂ (VDS p. 20)"
                    value={v.reactDilutionPct || 0}
                    onChange={(x) => upd('reactDilutionPct', x)}
                    step={5}
                    min={0}
                    max={99}
                  />
                )}
              </div>
            );
          })()}
          <NumField label="Durability steps (−3 to +3)" value={v.durabilityShift} onChange={(x) => upd('durabilityShift', x)} min={-3} max={3} />
          <CheckField label="Boost (+1 tier output, ×1.5 Cr)" checked={v.plantBoost} onChange={(x) => upd('plantBoost', x)} />
          <CheckField label="Tweak (+1 TL output, ×1.5 Cr)" checked={v.plantTweak} onChange={(x) => upd('plantTweak', x)} />
          <CheckField label="Cramped plant (2000 kg/m³)" checked={v.plantCramped} onChange={(x) => upd('plantCramped', x)} />
          <CheckField label="Stored LOX oxidizer (VDS p. 15, sub/vacuum air-breather)" checked={Boolean(v.storedOxygen)} onChange={(x) => upd('storedOxygen', x)} />
          <CheckField label="Multi-fuel engine (VDS pp. 14–15, 25% low / 75% high)" checked={Boolean(v.multiFuel)} onChange={(x) => upd('multiFuel', x)} />
          {(v.drive === 'jet' || v.drive === 'thin_wingless' || v.secondaryDrive === 'jet' || v.secondaryDrive === 'thin_wingless') && (
            <CheckField label="Afterburner (×1.2 mass/Cr, +50% burst)" checked={v.afterburner} onChange={(x) => upd('afterburner', x)} />
          )}
          <CheckField label="External / drop fuel tanks" checked={v.extFuel} onChange={(x) => upd('extFuel', x)} />
          <SelField
            label="Fuel tank armor (VDS p. 69)"
            value={v.fuelTankArmor || 'standard'}
            options={[
              ['standard', 'Standard Tanks'],
              ['self_sealing', 'Self-Sealing (+10% fuel mass, +50 Cr/m³)'],
              ['armored', 'Armored / Baffled (+25% fuel mass, +500 Cr/m³)'],
            ]}
            onChange={(x) => upd('fuelTankArmor', x as VehicleInput['fuelTankArmor'])}
          />
          <CheckField label="IR exhaust baffles (VDS p. 24)" checked={Boolean(v.irBaffles)} onChange={(x) => upd('irBaffles', x)} />
          <NumField
            label="External radiator panels m² (VDS p. 24)"
            value={v.extRadiatorM2 || 0}
            onChange={(x) => upd('extRadiatorM2', x)}
            step={5}
            min={0}
          />
          <NumField
            label="Thermal heat sink kg (VDS p. 24)"
            value={v.heatSinkKg || 0}
            onChange={(x) => upd('heatSinkKg', x)}
            step={50}
            min={0}
          />

          <CollapsibleGroup title="2B. Auxiliary / Secondary Power Plant (VDS p. 125)" defaultOpen={v.auxPlantEnabled}>
            <CheckField label="Enable auxiliary power plant" checked={v.auxPlantEnabled} onChange={(x) => upd('auxPlantEnabled', x)} />
            {v.auxPlantEnabled && (
              <>
                <SelField
                  label="Aux plant tier"
                  value={v.auxPlantTier}
                  options={PLANT_TIERS.map((p) => [p.id, p.label])}
                  onChange={(x) => upd('auxPlantTier', x as PlantTierKey)}
                />
                <SelField
                  label="Aux special plant"
                  value={v.auxSpecialPlant}
                  options={SPECIAL_PLANT_OPTS.map((s) => [s.id, s.label])}
                  onChange={(x) => {
                    const sp = x as SpecialPlantKey;
                    setV((prev) => ({
                      ...prev,
                      auxSpecialPlant: sp,
                      auxPlantTier:
                        (sp === 'fission' || sp === 'fusion' || sp === 'antimatter') && prev.auxPlantTier === 'biologic'
                          ? 'normal'
                          : prev.auxPlantTier,
                      auxFuelType:
                        sp === 'fission'
                          ? 'ext_dangerous'
                          : sp === 'fusion'
                            ? 'exotic'
                            : sp === 'antimatter'
                              ? 'suicidal'
                              : prev.auxFuelType,
                    }));
                  }}
                />
                <SelField
                  label="Aux fuel grade"
                  value={v.auxFuelType}
                  options={FUEL_TYPES.map((f) => [f.id, f.label])}
                  onChange={(x) => upd('auxFuelType', x as FuelTypeKey)}
                />
                <NumField label="Aux plant output (kW)" value={v.auxPowerKw} onChange={(x) => upd('auxPowerKw', x)} step={10} min={1} />
                <NumField label="Aux endurance (hours)" value={v.auxEnduranceH} onChange={(x) => upd('auxEnduranceH', x)} step={1} min={0} />
                <CheckField label="Aux electrical generator (25/TL kg/kW)" checked={v.auxHasGenerator} onChange={(x) => upd('auxHasGenerator', x)} />
              </>
            )}
          </CollapsibleGroup>
        </div>
      )}

      {show('drive') && (
        <div>
          <GroupHeader title="3. Drivetrain / Power Train, Controls & Jump (VDS pp. 6–12, 29–35)" />
          <SelField
            label="Primary drivetrain / power train"
            value={v.drive}
            options={DRIVE_TYPES.map((d) => [d.id, d.label])}
            onChange={(x) => {
              const drv = DRIVE_TYPES.find((d) => d.id === x);
              setV((prev) => ({
                ...prev,
                drive: x as DriveTypeKey,
                medium: drv ? drv.defaultMedium : prev.medium,
                reactThrottlePct:
                  x === 'reaction' && prev.drive !== 'reaction' && prev.reactThrottlePct >= 100 && prev.tl >= 12
                    ? Math.max(0.0001, Math.min(100, Number(((1000 / reactionMaxFuelMult(prev.tl)) * 100).toFixed(4))))
                    : prev.reactThrottlePct,
              }));
            }}
          />
          <SelField
            label="Secondary / backup drivetrain"
            value={v.secondaryDrive}
            options={[
              ['none', 'None'],
              ['amphib', 'Indirect to Dense — Amphibious Water-Jet'],
              ['wheels', 'Direct — Auxiliary Wheels / Landing Gear'],
              ['hover', 'Indirect to Thin — Auxiliary Hover Skirt'],
              ['thin_wingless', 'Indirect to Thin — Wingless Air-Prop / Fan / Jet'],
              ['antigrav', 'Indirect to Thin — Auxiliary Antigrav (TL13+)'],
              ['air_prop', 'Indirect to Thin — Secondary Air Propeller (Winged)'],
              ['jet', 'Indirect to Thin — Secondary Jet / Turbofan (Winged)'],
              ['reaction_booster', 'Indirect to Thin — Reaction Rocket Booster (VDS p. 126)'],
            ]}
            onChange={(x) => upd('secondaryDrive', x as VehicleInput['secondaryDrive'])}
          />
          {v.secondaryDrive !== 'none' && (
            <NumField label="Secondary drive kW (0 = main)" value={v.secDriveKw} onChange={(x) => upd('secDriveKw', x)} step={25} min={0} />
          )}
          {v.secondaryDrive === 'reaction_booster' && (
            <NumField label="Booster reaction fuel (kg)" value={v.boosterFuelKg} onChange={(x) => upd('boosterFuelKg', x)} step={100} min={0} />
          )}
          <SelField
            label="Suspension rating shift"
            value={v.suspShift}
            options={SUSP_SHIFT_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('suspShift', +x)}
          />
          <SelField
            label="Controls quality"
            value={v.controlQual}
            options={CONTROL_QUAL_OPTS.map((c) => [c.id, c.label])}
            onChange={(x) => upd('controlQual', x as ControlQualKey)}
          />
          <NumField label="Ground contact mod (−3 to +3)" value={v.groundContact} onChange={(x) => upd('groundContact', x)} min={-3} max={3} />
          <CheckField label="Cramped power train (1000 kg/m³)" checked={v.ptCramped} onChange={(x) => upd('ptCramped', x)} />
          <CheckField label="Wide tracks / off-road tires" checked={v.wideTracks} onChange={(x) => upd('wideTracks', x)} />
          <CheckField label="Wheel / track armored skirts (×1.2 PT)" checked={v.wheelSkirts} onChange={(x) => upd('wheelSkirts', x)} />
          <CheckField label="Turn in place (+2 Cr/kg PT)" checked={v.turnInPlace} onChange={(x) => upd('turnInPlace', x)} />
          {(v.drive === 'antigrav' || v.secondaryDrive === 'antigrav') && (
            <SelField
              label="Antigrav max altitude (VDS p. 31)"
              value={v.antigravAlt ?? 0}
              options={ANTIGRAV_ALT_OPTS.map((a) => [a.id, a.label])}
              onChange={(x) => upd('antigravAlt', +x)}
            />
          )}
          <CheckField label="Lean into turns (VDS p. 10, cycle caps H/W penalty at 1:1)" checked={Boolean(v.leanIntoTurns)} onChange={(x) => upd('leanIntoTurns', x)} />
          <CheckField label="Articulated chassis (VDS p. 32, ½ turn radius / +1 Turn)" checked={Boolean(v.articulated)} onChange={(x) => upd('articulated', x)} />
          <CheckField label="Rail-guided drive (×2 top speed)" checked={v.railDrive} onChange={(x) => upd('railDrive', x)} />
          <CheckField label="Muscle-powered drive (×3 mass, ×2 Cr)" checked={v.muscleDrive} onChange={(x) => upd('muscleDrive', x)} />
          <CheckField label="FTL Jump Drive (TL13+, mass/TL)" checked={v.jumpDrive} onChange={(x) => upd('jumpDrive', x)} />
          {v.jumpDrive && (
            <>
              <CheckField
                label="Jump Drive shares main plant (VDS p. 35)"
                checked={v.jumpSharesMainPower !== false}
                onChange={(x) => upd('jumpSharesMainPower', x)}
              />
              <CheckField
                label="1-second ×100 transition pulse bank (VDS p. 34)"
                checked={Boolean(v.jumpPulse)}
                onChange={(x) => upd('jumpPulse', x)}
              />
            </>
          )}
          <SelField
            label="Marine hull form (VDS p. 60)"
            value={v.marineHull || 'displacement'}
            options={[
              ['displacement', 'Displacement Hull (standard)'],
              ['planing', 'Planing Hull (×1.25 water spd, ×1.05 PT)'],
              ['hydrofoil', 'Hydrofoil (×1.50 water spd, ×1.10 PT, +1 Turn)'],
            ]}
            onChange={(x) => upd('marineHull', x as VehicleInput['marineHull'])}
          />
          <SelField
            label="Landing gear / floats (VDS p. 57)"
            value={v.landingGear || 'none'}
            options={[
              ['none', 'None / Skids'],
              ['fixed', 'Fixed Wheels (1% mass, −1 streamlining)'],
              ['retractable', 'Retractable Wheels (2% mass, +5k Cr)'],
              ['floats', 'Seaplane Floats (3% mass, −1 stream, water ops)'],
            ]}
            onChange={(x) => upd('landingGear', x as VehicleInput['landingGear'])}
          />
          <SelField
            label="LTA lifting gas (VDS p. 40)"
            value={v.ltaGas || 'none'}
            options={[
              ['none', 'None (heavier-than-air / surface)'],
              ['hot_air', 'Hot Air (0.30 kg/m³ lift, VDS p. 40)'],
              ['helium', 'Helium (1.0 kg/m³ lift, inert)'],
              ['hydrogen', 'Hydrogen (1.1 kg/m³ lift, flammable)'],
            ]}
            onChange={(x) => upd('ltaGas', x as VehicleInput['ltaGas'])}
          />
          {v.ltaGas && v.ltaGas !== 'none' && (
            <>
              <NumField
                label="LTA gas volume m³ (0 = free hull)"
                value={v.ltaGasM3 || 0}
                onChange={(x) => upd('ltaGasM3', x)}
                step={50}
                min={0}
              />
              <SelField
                label="LTA envelope structure (VDS p. 40)"
                value={v.ltaHullType || 'none'}
                options={[
                  ['none', 'Default / Unspecified'],
                  ['balloon', 'Free Balloon (envelope + gondola)'],
                  ['non_rigid', 'Non-Rigid / Blimp (pressure bag)'],
                  ['rigid', 'Rigid Dirigible (AV 1 framework envelope)'],
                ]}
                onChange={(x) => upd('ltaHullType', x as VehicleInput['ltaHullType'])}
              />
            </>
          )}
        </div>
      )}

      {show('armor') && (
        <div>
          <GroupHeader title="4. Structure, Armor, Windows & Wings (VDS pp. 38–62)" />
          <SelField
            label="Structure material"
            value={v.structMat}
            options={MATERIAL_CLASSES.map((m) => [m.id, m.label])}
            onChange={(x) => upd('structMat', x as MaterialClassKey)}
          />
          <NumField label="Struct AV override (0 = auto req)" value={v.structAvOverride} onChange={(x) => upd('structAvOverride', x)} min={0} />
          <NumField label="Struct outdated TL (−5 to 0)" value={v.structTlOffset} onChange={(x) => upd('structTlOffset', x)} min={-5} max={0} />
          <CheckField label="Armor used as structure (×4 Cr)" checked={v.armorAsStruct} onChange={(x) => upd('armorAsStruct', x)} />

          <SelField
            label="Armor material"
            value={v.armorMat}
            options={MATERIAL_CLASSES.map((m) => [m.id, m.label])}
            onChange={(x) => upd('armorMat', x as MaterialClassKey)}
          />
          <NumField label="Armor outdated TL (−5 to 0)" value={v.armorTlOffset} onChange={(x) => upd('armorTlOffset', x)} min={-5} max={0} />
          <CheckField label="Structure used as armor (×0.25 Cr, 2× mass)" checked={v.structAsArmor} onChange={(x) => upd('structAsArmor', x)} />
          <SelField
            label="Armor slope angle"
            value={v.slope}
            options={SLOPE_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('slope', +x)}
          />
          <SelField
            label="Hardened armor"
            value={v.hardened}
            options={[
              [0, 'Standard'],
              [1, 'Hardened ×1 (×2 Cr, beats AP ≤ TL)'],
              [2, 'Hardened ×2 (×4 Cr, beats AP ≤ TL+1)'],
            ]}
            onChange={(x) => upd('hardened', +x as 0 | 1 | 2)}
          />
          <SelField
            label="Special purpose armor"
            value={v.specialArmor}
            options={[
              ['none', 'None'],
              ['sp', 'Special Purpose (×3 vs threat, ×3 Cr)'],
              ['ablative', 'Ablative (×3 vs threat, ×1 Cr)'],
              ['era', 'ERA Explosive Reactive (×2 vs HEAT, +20% mass, ×1.5 Cr)'],
            ]}
            onChange={(x) => upd('specialArmor', x as VehicleInput['specialArmor'])}
          />
          <CheckField
            label="Super-plastic armor (anti-spall, ×3 Cr)"
            checked={Boolean(v.superPlastic)}
            onChange={(x) => upd('superPlastic', x)}
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-1.5 py-1.5">
            <MiniNumField label="Front AV" value={v.avF} onChange={(x) => upd('avF', x)} />
            <MiniNumField label="Side AV" value={v.avS} onChange={(x) => upd('avS', x)} />
            <MiniNumField label="Rear AV" value={v.avR} onChange={(x) => upd('avR', x)} />
            <MiniNumField label="Top AV" value={v.avT} onChange={(x) => upd('avT', x)} />
            <MiniNumField label="Bottom AV" value={v.avB} onChange={(x) => upd('avB', x)} />
            <MiniNumField label="Turret AV" value={v.avTurret} disabled={v.turret === 0} onChange={(x) => upd('avTurret', x)} />
          </div>
          {v.turret > 0 && (
            <NumField
              label="Turret traverse speed doublings (VDS p. 52, TL10+)"
              value={v.turretSpeedDoublings || 0}
              onChange={(x) => upd('turretSpeedDoublings', x)}
              min={0}
              max={6}
            />
          )}
          <NumField
            label="Radiation abatement AV (VDS p. 50, 2×AV rads/hr)"
            value={v.radAbatementAv || 0}
            onChange={(x) => upd('radAbatementAv', x)}
            min={0}
          />
          <CheckField
            label="Split marine waterline armor (VDS p. 51)"
            checked={Boolean(v.waterlineSplit)}
            onChange={(x) => upd('waterlineSplit', x)}
          />
          {v.waterlineSplit && (
            <NumField
              label="Below-waterline AV"
              value={v.avBelowWater || 0}
              onChange={(x) => upd('avBelowWater', x)}
              min={0}
            />
          )}
          <NumField
            label="Battering ram AV (VDS p. 51, 0.5× front area)"
            value={v.ramAv || 0}
            onChange={(x) => upd('ramAv', x)}
            min={0}
          />
          {(v.ramAv || 0) > 0 && (
            <CheckField
              label="Retrofit ram (+ram mass added to structure)"
              checked={Boolean(v.ramRetrofit)}
              onChange={(x) => upd('ramRetrofit', x)}
            />
          )}
          <NumField
            label="Spoiler / downforce wing area m² (VDS p. 59)"
            value={v.spoilerAreaM2 || 0}
            onChange={(x) => upd('spoilerAreaM2', x)}
            step={0.5}
            min={0}
          />

          <GroupHeader title="Windows, Canopy & Viewports (Transparent Armor)" />
          <NumField label="Window / viewport area (m²)" value={v.windowAreaM2 || 0} onChange={(x) => upd('windowAreaM2', x)} step={0.25} min={0} />
          {(v.windowAreaM2 || 0) > 0 && (
            <>
              <NumField label="Window AV (transparent armor)" value={v.windowAv || 0} onChange={(x) => upd('windowAv', x)} step={1} min={0} />
              <SelField
                label="Window placement zone"
                value={visCfg.windowZone}
                options={[
                  ['front', 'Front Windshield / Bow Cutout'],
                  ['canopy', 'Fighter / Bridge Canopy (Front + Top)'],
                  ['sides', 'Cabin Side Windows + Front'],
                  ['all', 'All-Round Observation Glazing'],
                ]}
                onChange={(x) => updVisual('windowZone', x as VehicleVisualConfig['windowZone'])}
              />
            </>
          )}

          <GroupHeader title="Stealth, Sealing & Aerodynamics" />
          <SelField
            label="Stealth shaping / RAM"
            value={v.stealthLevel}
            options={[
              [0, 'None (×1 cost)'],
              [1, '−1 Size Mod vs sensors (×2 armor Cr)'],
              [2, '−2 Size Mod vs sensors (×4 armor Cr)'],
              [3, '−3 Size Mod vs sensors (×8 armor Cr)'],
              [4, '−4 Size Mod vs sensors (×16 armor Cr)'],
            ]}
            onChange={(x) => upd('stealthLevel', +x)}
          />
          <SelField
            label="Hull sealing"
            value={v.sealing}
            options={SEAL_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('sealing', x as SealKey)}
          />
          {v.sealing === 'sub' && (
            <NumField label="Sub depth doublings (10m×2ⁿ)" value={v.subDepthDoublings} onChange={(x) => upd('subDepthDoublings', x)} min={0} max={10} />
          )}
          <NumField label="Watertight bulkheads (0–10)" value={v.bulkheads} onChange={(x) => upd('bulkheads', x)} min={0} max={10} />

          <NumField
            label={isAirFixed ? 'Wing area m² (0 = auto)' : 'Wing area m² (0 = none)'}
            value={v.wingAreaM2}
            onChange={(x) => upd('wingAreaM2', x)}
            step={2}
            min={0}
          />
          {(isAirFixed || v.wingAreaM2 > 0 || (v.wingConfig && v.wingConfig !== 'standard')) && (
            <SelField
              label="Wing / VTOL configuration (VDS pp. 55–57)"
              value={v.wingConfig || (v.foldingWings ? 'folding' : 'standard')}
              options={[
                ['standard', 'Fixed / Standard Wings'],
                ['folding', 'Folding Wings (+10% wing mass/Cr)'],
                ['swing', 'Swing-Wing (+20% wing mass/Cr, ½ stall & runway)'],
                ['vtol', 'VTOL Vectored Thrust (+25% PT mass/Cr, 0 m runway)'],
              ]}
              onChange={(x) =>
                setV((prev) => ({
                  ...prev,
                  wingConfig: x as VehicleInput['wingConfig'],
                  foldingWings: x === 'folding',
                }))
              }
            />
          )}
          {v.drive === 'heli' && (
            <>
              <NumField label="Rotor blade count (2–8)" value={v.rotorBlades} onChange={(x) => upd('rotorBlades', x)} min={2} max={8} />
              <NumField label="Rotor tip velocity (m/s)" value={v.rotorTipVel} onChange={(x) => upd('rotorTipVel', x)} step={10} min={100} max={280} />
            </>
          )}
        </div>
      )}

      {show('rooms') && (
        <div>
          <GroupHeader title="5. Crew, Rooms, Loaded Space & Life Support" />
          <NumField label="Crew" value={v.crew} onChange={(x) => upd('crew', x)} min={0} />
          <NumField label="Passengers" value={v.passengers} onChange={(x) => upd('passengers', x)} min={0} />
          <SelField
            label="Seating grade"
            value={v.seating}
            options={SEATING_GRADE_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('seating', x as SeatingGradeKey)}
          />
          <SelField
            label="Seating density"
            value={v.seatLayout}
            options={SEAT_LAYOUT_OPTS.map((s) => [s.id, s.label])}
            onChange={(x) => upd('seatLayout', x as SeatLayoutKey)}
          />
          <NumField label="Stacked bunks (2 m³ ea)" value={v.bunks} onChange={(x) => upd('bunks', x)} min={0} />
          <NumField label="Min quarters (10 m³ ea)" value={v.minQuarters} onChange={(x) => upd('minQuarters', x)} min={0} />
          <NumField label="Basic quarters (20 m³ ea)" value={v.basicQuarters} onChange={(x) => upd('basicQuarters', x)} min={0} />
          <NumField label="Full quarters (40 m³ ea)" value={v.fullQuarters} onChange={(x) => upd('fullQuarters', x)} min={0} />
          <NumField label="Sanitary / showers (2 m³)" value={v.sanitary} onChange={(x) => upd('sanitary', x)} min={0} />
          <NumField label="Galleys (2 m³)" value={v.galley} onChange={(x) => upd('galley', x)} min={0} />
          <NumField label="Sick bays (10 m³)" value={v.sickBay} onChange={(x) => upd('sickBay', x)} min={0} />
          <NumField label="Airlocks (1000 kg / 2 m³)" value={v.airlocks} onChange={(x) => upd('airlocks', x)} min={0} />

          <GroupHeader title="Custom Rooms & Standard Ship Modules" />
          <div className="flex flex-wrap gap-1 pb-2">
            {STANDARD_VDS_ROOMS.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => addCustomRoom(tpl)}
                className="px-2 py-1 text-[10.5px] border border-[var(--border-line)] bg-[var(--bg-canvas)] text-[var(--ink-main)] hover:border-[var(--accent)] cursor-pointer"
              >
                + {tpl.name.split('/')[0].trim()}
              </button>
            ))}
            <button
              type="button"
              onClick={() => addCustomRoom()}
              className="px-2 py-1 text-[10.5px] font-semibold border border-[var(--accent)] text-[var(--accent)] bg-[var(--accent-soft)] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Blank Custom Room
            </button>
          </div>

          {customRooms.length > 0 && (
            <div className="space-y-2 pb-2">
              {customRooms.map((rm) => (
                <div key={rm.id} className="border border-[var(--border-line)] bg-[var(--bg-canvas)] p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={rm.name}
                      onChange={(e) => updateCustomRoom(rm.id, { name: e.target.value })}
                      placeholder="Room Name"
                      className="flex-1 min-w-0 px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    />
                    <select
                      value={rm.zone || 'mid'}
                      onChange={(e) => updateCustomRoom(rm.id, { zone: e.target.value as CustomRoom['zone'] })}
                      aria-label="Room zone"
                      className="px-1.5 py-1 text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)]"
                    >
                      <option value="fwd">Bow/Fwd</option>
                      <option value="mid">Mid</option>
                      <option value="aft">Stern/Aft</option>
                      <option value="top">Upper</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeCustomRoom(rm.id)}
                      aria-label={`Delete ${rm.name}`}
                      className="w-7 h-7 flex items-center justify-center border border-[var(--border-line)] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-1 text-[11px]">
                    <label className="block">
                      <span className="text-[var(--ink-muted)]">Qty</span>
                      <CompactNumInput
                        ariaLabel={`${rm.name} quantity`}
                        min={1}
                        value={rm.qty}
                        onChange={(n) => updateCustomRoom(rm.id, { qty: Math.max(0, Math.round(n)) })}
                        className="w-full px-1 py-0.5 font-mono-num text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[var(--ink-muted)]">m³</span>
                      <CompactNumInput
                        ariaLabel={`${rm.name} volume in cubic meters`}
                        min={0}
                        step={0.5}
                        allowFloat
                        value={rm.m3}
                        onChange={(n) => updateCustomRoom(rm.id, { m3: Math.max(0, n) })}
                        className="w-full px-1 py-0.5 font-mono-num text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[var(--ink-muted)]">kg</span>
                      <CompactNumInput
                        ariaLabel={`${rm.name} mass in kilograms`}
                        min={0}
                        step={10}
                        allowFloat
                        value={rm.kg}
                        onChange={(n) => updateCustomRoom(rm.id, { kg: Math.max(0, n) })}
                        className="w-full px-1 py-0.5 font-mono-num text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[var(--ink-muted)]">Cr</span>
                      <CompactNumInput
                        ariaLabel={`${rm.name} cost in credits`}
                        min={0}
                        step={100}
                        value={rm.cr}
                        onChange={(n) => updateCustomRoom(rm.id, { cr: Math.max(0, Math.round(n)) })}
                        className="w-full px-1 py-0.5 font-mono-num text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[var(--ink-muted)]">kW</span>
                      <CompactNumInput
                        ariaLabel={`${rm.name} power draw in kilowatts`}
                        min={0}
                        step={0.1}
                        allowFloat
                        value={rm.kw || 0}
                        onChange={(n) => updateCustomRoom(rm.id, { kw: Math.max(0, n) })}
                        className="w-full px-1 py-0.5 font-mono-num text-[11px] bg-[var(--bg-surface)] border border-[var(--border-line)] text-[var(--ink-main)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}

          <GroupHeader title="Loaded Space / Designated Mission Bay" />
          <div className="flex items-center justify-between gap-2 py-1 text-xs">
            <span className="text-[var(--ink-main)]">Bay / space label</span>
            <input
              type="text"
              value={visCfg.loadedLabel || 'Loaded Space'}
              onChange={(e) => updVisual('loadedLabel', e.target.value)}
              placeholder="Loaded Space"
              className="w-44 px-2 py-1 text-xs bg-[var(--bg-canvas)] border border-[var(--border-line)] text-[var(--ink-main)]"
            />
          </div>
          <NumField label="Loaded space / mission bay (m³)" value={v.loadedSpaceM3 || 0} onChange={(x) => upd('loadedSpaceM3', x)} step={0.5} min={0} />
          <NumField label="Loaded space payload (kg)" value={v.loadedSpaceKg || 0} onChange={(x) => upd('loadedSpaceKg', x)} step={50} min={0} />

          <GroupHeader title="Climate, Life Support & Drone Control" />
          <NumField label="Climate control (±20°C/lvl)" value={v.climateLvl} onChange={(x) => upd('climateLvl', x)} min={0} max={4} />
          <SelField
            label="Life support"
            value={v.lifeSupport}
            options={[
              ['none', 'None'],
              ['normal', 'Normal (open-loop)'],
              ['regen', 'Regenerative (closed-loop)'],
            ]}
            onChange={(x) => upd('lifeSupport', x as VehicleInput['lifeSupport'])}
          />
          <SelField
            label="Escape systems"
            value={v.escapeSys}
            options={[
              ['none', 'None'],
              ['min', 'Minimal (10 Cr/seat)'],
              ['basic', 'Basic / Ejection (10 kg, 1k Cr)'],
              ['adv', 'Advanced Pod (50 kg, 100k Cr)'],
            ]}
            onChange={(x) => upd('escapeSys', x as VehicleInput['escapeSys'])}
          />
          <CheckField label="Disaster / fire suppression system" checked={v.disasterSys} onChange={(x) => upd('disasterSys', x)} />
          <SelField
            label="Crew / drone control mode (VDS p. 74)"
            value={v.remoteControl || 'crewed'}
            options={[
              ['crewed', 'Crewed Cockpit / Bridge'],
              ['remote_drone', 'Remote-Controlled Drone (needs Comms R1+)'],
              ['ai_autonomous', 'AI Autonomous Drone (needs Computer R1+)'],
            ]}
            onChange={(x) => upd('remoteControl', x as VehicleInput['remoteControl'])}
          />
          <NumField
            label="Gravity compensators (G, TL13+)"
            value={v.gravCompG || 0}
            onChange={(x) => upd('gravCompG', x)}
            step={1}
            min={0}
            max={50}
          />
          <NumField
            label="Artificial gravity deck volume m³ (VDS p. 32, TL13+)"
            value={v.artGravM3 || 0}
            onChange={(x) => upd('artGravM3', x)}
            step={10}
            min={0}
          />
          {(v.artGravM3 || 0) > 0 && (
            <NumField
              label="Artificial gravity G-level (default 1.0 G)"
              value={v.artGravG ?? 1}
              onChange={(x) => upd('artGravG', x)}
              step={0.1}
              min={0.1}
              max={5}
            />
          )}
        </div>
      )}

      {show('cargo') && (
        <div>
          <GroupHeader title="6. Sensors, Accessories, Cargo & Weapons (VDS pp. 67–90)" />
          <NumField label="Sensor rating (0–6, TL9+)" value={v.sensorRating} onChange={(x) => upd('sensorRating', x)} min={0} max={6} />
          {v.sensorRating > 0 && (
            <>
              <SelField
                label="Sensor arc"
                value={v.sensorArc}
                options={[
                  [15, '15° Narrow (×1)'],
                  [60, '60° Wide (×2)'],
                  [360, '360° Full Array (×4)'],
                ]}
                onChange={(x) => upd('sensorArc', +x as 15 | 60 | 360)}
              />
              <CheckField label="Passive sensor (×0.1 pwr, ×2 Cr)" checked={v.sensorPassive} onChange={(x) => upd('sensorPassive', x)} />
              <div className="text-[11px] text-[var(--ink-muted)] pb-1">
                Note: Each +1 Rating multiplies mass &amp; power ×16; 360° multiplies by ×4.
              </div>
            </>
          )}
          <NumField label="Comms rating (0–6)" value={v.commsRating} onChange={(x) => upd('commsRating', x)} min={0} max={6} />
          <NumField label="ECM / Chaff rating (0–4)" value={v.ecmRating} onChange={(x) => upd('ecmRating', x)} min={0} max={4} />
          <NumField label="Computer rating (0–6, TL9+)" value={v.computerRating} onChange={(x) => upd('computerRating', x)} min={0} max={6} />
          <NumField label="Weapon stabilizers (0–5)" value={v.stabilizers} onChange={(x) => upd('stabilizers', x)} min={0} max={5} />
          <NumField label="Redundant systems (0–3)" value={v.redundancy} onChange={(x) => upd('redundancy', x)} min={0} max={3} />
          <NumField label="Force field AV (0 = none)" value={v.forceFieldAv} onChange={(x) => upd('forceFieldAv', x)} step={10} min={0} />
          <NumField label="Manipulator arms mass (kg)" value={v.manipulatorKg} onChange={(x) => upd('manipulatorKg', x)} step={25} min={0} />
          <CheckField label="Onboard maintenance tools" checked={v.maintTools} onChange={(x) => upd('maintTools', x)} />

          <CollapsibleGroup title="Extra VDS Accessories & Provisions (VDS pp. 65–87)">
            <CheckField label="Encrypted comms (VDS p. 87, ×2 comms Cr)" checked={Boolean(v.commsEncrypted)} onChange={(x) => upd('commsEncrypted', x)} />
            <CheckField label="Headlights / searchlights (VDS p. 70)" checked={Boolean(v.headlights)} onChange={(x) => upd('headlights', x)} />
            <NumField label="Smoke / chaff discharger tubes (VDS p. 70)" value={v.smokeDischargers || 0} onChange={(x) => upd('smokeDischargers', x)} min={0} />
            <NumField label="External hardpoints capacity kg (VDS p. 68)" value={v.hardpointKg || 0} onChange={(x) => upd('hardpointKg', x)} step={100} min={0} />
            <NumField label="Internal hangar / craft bay m³ (VDS p. 69)" value={v.hangarM3 || 0} onChange={(x) => upd('hangarM3', x)} step={10} min={0} />
            <NumField label="Crane / derrick lift capacity kg (VDS p. 70)" value={v.craneKg || 0} onChange={(x) => upd('craneKg', x)} step={100} min={0} />
            <CheckField label="Snorkel / aerial refueling probe (VDS p. 70)" checked={Boolean(v.snorkelOrProbe)} onChange={(x) => upd('snorkelOrProbe', x)} />
            <NumField label="Food & water rations (person-days, VDS p. 72)" value={v.foodPersonDays || 0} onChange={(x) => upd('foodPersonDays', x)} step={10} min={0} />
            <CheckField label="Spare parts kit (VDS p. 73, +2% empty mass/Cr)" checked={Boolean(v.sparePartsKit)} onChange={(x) => upd('sparePartsKit', x)} />
            <CheckField label="Anti-theft / security system (VDS p. 75)" checked={Boolean(v.securitySystem)} onChange={(x) => upd('securitySystem', x)} />
            <SelField
              label="Interior opulence (VDS p. 65)"
              value={v.opulence ?? 0}
              options={[
                [0, 'Standard (×1 interior Cr)'],
                [1, 'Deluxe (×2 interior Cr)'],
                [2, 'Luxury (×5 interior Cr)'],
                [3, 'Opulent / Palace (×10 interior Cr)'],
              ]}
              onChange={(x) => upd('opulence', +x as 0 | 1 | 2 | 3)}
            />
          </CollapsibleGroup>

          <GroupHeader title="Towing Hitch & Towed Load (VDS pp. 34, 66)" />
          <SelField
            label="Tow hitch / coupling"
            value={v.towHitch}
            options={TOW_HITCH_OPTS.map((h) => [h.id, h.label])}
            onChange={(x) => upd('towHitch', x as TowHitchKey)}
          />
          {v.towHitch !== 'none' && (
            <NumField
              label="Hitch rated capacity kg (0 = auto)"
              value={v.towRatingKg}
              onChange={(x) => upd('towRatingKg', x)}
              step={250}
              min={0}
            />
          )}
          <NumField
            label="Towed trailer / craft mass kg (0 = solo)"
            value={v.towedMassKg}
            onChange={(x) => upd('towedMassKg', x)}
            step={250}
            min={0}
          />
          {v.towedMassKg > 0 && (
            <>
              <NumField
                label="Towed load length m (0 = auto)"
                value={v.towedLengthM}
                onChange={(x) => upd('towedLengthM', x)}
                step={0.5}
                min={0}
              />
              <SelField
                label="Towed load streamlining"
                value={v.towedStreamline}
                options={STREAMLINE_OPTS.map((s) => [s.id, s.label.replace(/\s*\(.*\)/, '')])}
                onChange={(x) => upd('towedStreamline', +x)}
              />
              <CheckField
                label="Towed load has own brakes (uncheck = dead tow)"
                checked={v.towedHasBrakes}
                onChange={(x) => upd('towedHasBrakes', x)}
              />
            </>
          )}

          <GroupHeader title="Cargo & Weapons" />
          <NumField label="Cargo mass (kg)" value={v.cargoKg} onChange={(x) => upd('cargoKg', x)} step={50} min={0} />
          <NumField label="Cargo volume (m³)" value={v.cargoM3} onChange={(x) => upd('cargoM3', x)} step={0.1} min={0} />
          <NumField
            label="External cargo racks kg (VDS p. 68)"
            value={v.extCargoKg || 0}
            onChange={(x) => upd('extCargoKg', x)}
            step={50}
            min={0}
          />
          <NumField label="Custom weapons mass (kg)" value={v.weaponsKg} onChange={(x) => upd('weaponsKg', x)} step={25} min={0} />
          <NumField label="Custom weapons vol (m³)" value={v.weaponsM3} onChange={(x) => upd('weaponsM3', x)} step={0.1} min={0} />
          <NumField label="Custom weapons cost (Cr)" value={v.weaponsCost} onChange={(x) => upd('weaponsCost', x)} step={1000} min={0} />

          <GroupHeader title="VDS Quick Direct-Fire Gun Builder (pp. 89–90)" />
          <NumField label="Quick gun count (0 = off)" value={v.qwCount} onChange={(x) => upd('qwCount', x)} min={0} />
          {v.qwCount > 0 && (
            <>
              <SelField
                label="Quick gun type"
                value={v.qwKind}
                options={[
                  ['conv', 'Conventional Gun (×1 vol)'],
                  ['siege', 'Siege / Artillery (×2 vol)'],
                  ['laser', 'Laser Cannon (×2 vol, DV²×10 W)'],
                  ['railgun', 'Railgun (×1 vol, DV²×10 W)'],
                  ['pb', 'Particle Beam (×2 vol, TL12+)'],
                  ['rocket', 'Rocket / Missile Launcher (×4 vol)'],
                ]}
                onChange={(x) => upd('qwKind', x as VehicleInput['qwKind'])}
              />
              <NumField label="Quick gun CORPS DV" value={v.qwDv} onChange={(x) => upd('qwDv', x)} min={1} />
              <NumField label="Quick gun Range Mod" value={v.qwRm} onChange={(x) => upd('qwRm', x)} min={0} />
              <NumField label="Quick gun ROF (/s)" value={v.qwRof} onChange={(x) => upd('qwRof', x)} step={0.5} min={0.1} />
              <NumField label="Quick gun Reload (turns)" value={v.qwReload} onChange={(x) => upd('qwReload', x)} step={0.5} min={0.1} />
              <NumField label="Quick gun Ammo / Stored Shots" value={v.qwAmmoShots} onChange={(x) => upd('qwAmmoShots', x)} step={10} min={0} />
            </>
          )}
        </div>
      )}
    </div>
  );
};

const ReverseForm: React.FC<{
  v: ReverseInput;
  setV: React.Dispatch<React.SetStateAction<ReverseInput>>;
}> = ({ v, setV }) => {
  const upd = <K extends keyof ReverseInput>(k: K, val: ReverseInput[K]) =>
    setV((prev) => ({ ...prev, [k]: val }));

  const RACT = ACT_OPTS.filter(([k]) => k !== 'AT+SA' && k !== 'AB+SA');

  return (
    <div>
      <GroupHeader title="Conversion Direction" />
      <SelField
        label="Convert from"
        value={v.rmode}
        options={[
          ['real', 'Real-world gun → 3G3 & CORPS'],
          ['corps', 'CORPS stats → 3G3 & RPGs'],
          ['dv3', '3G3 DV → Energy & All RPGs'],
        ]}
        onChange={(x) => upd('rmode', x as ReverseInput['rmode'])}
      />
      <NumField label="Tech Level" value={v.tl} onChange={(x) => upd('tl', x)} min={1} max={19} />

      {v.rmode === 'real' && (
        <>
          <GroupHeader title="Real-World Specifications" />
          <NumField label="Bore diameter (mm)" value={v.rdia} onChange={(x) => upd('rdia', x)} step={0.1} min={2} />
          <NumField label="Muzzle energy J (0 = vel+mass)" value={v.re} onChange={(x) => upd('re', x)} step={10} min={0} />
          <NumField label="Muzzle velocity m/s (opt.)" value={v.rvel} onChange={(x) => upd('rvel', x)} step={10} min={0} />
          <NumField label="Bullet mass g (opt.)" value={v.rpm} onChange={(x) => upd('rpm', x)} step={0.5} min={0} />
          <SelField label="Bullet l/w" value={v.rlw} options={LW_OPTS} onChange={(x) => upd('rlw', +x)} />
          <NumField label="Loaded gun mass (kg)" value={v.rmass} onChange={(x) => upd('rmass', x)} step={0.1} min={0.1} />
          <NumField label="Total length (cm)" value={v.rlen} onChange={(x) => upd('rlen', x)} min={5} />
          <NumField label="Barrel length cm (0 = auto)" value={v.rbar} onChange={(x) => upd('rbar', x)} min={0} />
          <SelField label="Weapon class" value={v.rsz} options={SZ_OPTS} onChange={(x) => upd('rsz', +x)} />
          <SelField label="Action" value={v.ract} options={RACT} onChange={(x) => upd('ract', x)} />
          <NumField label="ROF (/sec)" value={v.rrof} onChange={(x) => upd('rrof', x)} step={0.5} min={0.1} />
          <SelField label="Quality / IA" value={v.ril} options={ILV.map((m, i) => [i, m[2]])} onChange={(x) => upd('ril', +x)} />
          <NumField label="Real cost (0 = auto)" value={v.rcost} onChange={(x) => upd('rcost', x)} min={0} />
        </>
      )}

      {v.rmode === 'corps' && (
        <>
          <GroupHeader title="CORPS Weapon Stats" />
          <NumField label="CORPS DV" value={v.cdv} onChange={(x) => upd('cdv', x)} min={1} />
          <NumField label="CORPS Range Mod" value={v.crm} onChange={(x) => upd('crm', x)} min={0} />
          <NumField label="CORPS Initiative" value={v.cini} onChange={(x) => upd('cini', x)} />
          <NumField label="CORPS Size" value={v.csz} onChange={(x) => upd('csz', x)} min={0} />
          <NumField label="CORPS Mass (kg)" value={v.cmass} onChange={(x) => upd('cmass', x)} step={0.1} min={0.1} />
          <NumField label="CORPS AV" value={v.cav} onChange={(x) => upd('cav', x)} min={0} />
          <NumField label="Estimated bore (mm)" value={v.cdia} onChange={(x) => upd('cdia', x)} step={0.5} min={2} />
          <SelField label="Action" value={v.cact} options={RACT} onChange={(x) => upd('cact', x)} />
          <CheckField label="Shoulder-fired / stock" checked={v.cstk} onChange={(x) => upd('cstk', x)} />
        </>
      )}

      {v.rmode === 'dv3' && (
        <>
          <GroupHeader title="3G3 Baseline" />
          <NumField label="3G3 Damage Value" value={v.gdv3} onChange={(x) => upd('gdv3', x)} min={1} />
          <NumField label="Bore diameter (mm)" value={v.gdia} onChange={(x) => upd('gdia', x)} step={0.5} min={2} />
          <SelField label="Action" value={v.gact} options={RACT} onChange={(x) => upd('gact', x)} />
        </>
      )}

      <GroupHeader title="User Context" />
      <NumField label="User STR (CORPS recoil)" value={v.rstr} onChange={(x) => upd('rstr', x)} min={1} />
    </div>
  );
};
